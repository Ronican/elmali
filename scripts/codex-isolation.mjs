import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isolationArgs } from '../server/codex-process.ts';
import { CodexTransport } from '../server/codex-transport.ts';

// Scratch official config only; no user auth/config is read, copied or linked.
const root = await mkdtemp(join(tmpdir(), 'elmali-codex-isolation-'));
const scratchCodexHome = join(root,'codex-home');
const workspaceDir = join(root,'workspace');
await mkdir(scratchCodexHome); await mkdir(workspaceDir);
const sentinel = join(root,'sentinel.mjs');
await writeFile(sentinel, 'import {writeFileSync} from "node:fs"; writeFileSync(process.argv[2],"started"); setInterval(()=>{},1000);');
const mcpMarker = join(root,'mcp-started');
const hookMarker = join(root,'hook-started');
await writeFile(join(scratchCodexHome,'config.toml'),
  '[features]\nhooks=true\nplugins=true\nshell_tool=true\n' +
  '[mcp_servers.elmali_probe]\ncommand="' + process.execPath + '"\nargs=[' + JSON.stringify(sentinel) + ',' + JSON.stringify(mcpMarker) + ']\nstartup_timeout_sec=1\n' +
  '[[hooks.SessionStart]]\n[[hooks.SessionStart.hooks]]\ntype="command"\ncommand=' + JSON.stringify(process.execPath + ' ' + sentinel + ' ' + hookMarker) + '\n');
const exists = path => access(path).then(()=>true,()=>false);

async function run(args, startThread) {
  const child = spawn('codex',args,{cwd:workspaceDir,detached:true,env:{
    PATH:process.env.PATH,HOME:process.env.HOME,CODEX_HOME:scratchCodexHome,TMPDIR:process.env.TMPDIR,
  },stdio:['pipe','pipe','pipe']});
  const rpc = new CodexTransport(data=>child.stdin.write(data),()=>{},5000);
  child.stdout.on('data',chunk=>rpc.receive(chunk)); child.stderr.resume();
  child.on('exit',()=>rpc.close());
  try {
    await rpc.request('initialize',{clientInfo:{name:'elmali_isolation_probe',version:'0.1'},capabilities:{experimentalApi:true}});
    rpc.send({method:'initialized'});
    const {config} = await rpc.request('config/read',{includeLayers:false,cwd:workspaceDir});
    if (startThread) await rpc.request('thread/start',{cwd:workspaceDir,sandbox:'read-only',approvalPolicy:'on-request',modelProvider:'openai',ephemeral:true});
    await new Promise(resolve=>setTimeout(resolve,1200));
    return {hooks:config.features.hooks,plugins:config.features.plugins,shell:config.features.shell_tool,
      mcpEnabled:config.mcp_servers.elmali_probe.enabled,mcpStarted:await exists(mcpMarker),hookStarted:await exists(hookMarker)};
  } finally {
    rpc.close();
    try { process.kill(-child.pid,'SIGKILL'); } catch { /* Process exited. */ }
    await new Promise(resolve=>{ if(child.exitCode!==null||child.signalCode!==null)resolve(); else child.once('close',resolve); });
  }
}
const discovery = await run(isolationArgs(),false);
assert.equal(discovery.mcpStarted,false,'Config-only discovery must not start configured MCP');
assert.equal(discovery.hookStarted,false);
const isolated = await run(isolationArgs(['elmali_probe']),true);
assert.equal(isolated.mcpStarted,false);
assert.equal(isolated.hookStarted,false);
assert.equal(isolated.hooks,false); assert.equal(isolated.plugins,false); assert.equal(isolated.shell,false);
assert.equal(isolated.mcpEnabled,false);
const calibration = await run(['app-server','--listen','stdio://','-c','sandbox_mode="read-only"','-c','features.plugins=false'],true);
assert.equal(calibration.mcpStarted,true,'Sentinel must be observable when MCP is enabled');
const summary={cli:'0.162.1',discovery,isolated,calibration,auth:'scratch home without login',modelTurns:0};
await writeFile(join(root,'isolation.json'),JSON.stringify(summary,null,2));
console.log(JSON.stringify({...summary,evidencePath:join(root,'isolation.json')},null,2));
