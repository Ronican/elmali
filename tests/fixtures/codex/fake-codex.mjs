#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

if(existsSync(join(process.cwd(),'orphan'))) {
  const child=spawn(process.execPath,['-e','process.on("SIGTERM",()=>{}); setInterval(()=>{},1000);'],{stdio:'ignore'});
  appendFileSync(join(process.cwd(),'owned-child-pid'),String(child.pid)+'\n');
}

const overrides = {};
for(let i=0;i<process.argv.length;i++) if(process.argv[i]==='-c'){
  const value=process.argv[++i]; const equals=value.indexOf('=');
  const key=value.slice(0,equals); const raw=value.slice(equals+1);
  try { overrides[key]=JSON.parse(raw); } catch { overrides[key]=raw; }
}
const config = {model_provider:overrides.model_provider,sandbox_mode:overrides.sandbox_mode,forced_login_method:overrides.forced_login_method,
  openai_base_url:overrides.openai_base_url,chatgpt_base_url:overrides.chatgpt_base_url,
  web_search:overrides.web_search,notify:overrides.notify,
  features:Object.fromEntries(Object.entries(overrides).filter(([key])=>key.startsWith('features.')).map(([key,value])=>[key.slice(9),value])),
  mcp_servers:{fixture:{enabled:overrides['mcp_servers.fixture.enabled']??true,command:'never-executed'}}};
if(existsSync(join(process.cwd(),'unsafe'))) config.features.hooks=true;
if(existsSync(join(process.cwd(),'model-settings.json'))) Object.assign(config,JSON.parse(readFileSync(join(process.cwd(),'model-settings.json'),'utf8')));
let threadNumber=0;
const send=message=>process.stdout.write(JSON.stringify(message)+'\n');
createInterface({input:process.stdin}).on('line',line=>{
  const {id,method,params}=JSON.parse(line);
  if(!method || id===undefined)return;
  appendFileSync(join(process.cwd(),'rpc-methods'),method+'\n');
  appendFileSync(join(process.cwd(),'rpc-requests'),JSON.stringify({method,params})+'\n');
  if(method==='initialize')send({id,result:{userAgent:'codex/0.162.1',codexHome:'<fixture>',platformFamily:'unix',platformOs:'macos'}});
  else if(method==='config/read')send({id,result:{config,origins:{},layers:null}});
  else if(method==='account/read')send({id,result:{account:existsSync(join(process.cwd(),'api-key'))?{type:'apiKey'}:{type:'chatgpt',email:'private@example.invalid',planType:'plus'},requiresOpenaiAuth:true}});
  else if(method==='model/list')send({id,result:{data:[{id:'fixture-model',model:'fixture-model',displayName:'Fixture model',isDefault:true,hidden:false,supportedReasoningEfforts:[{reasoningEffort:'low'}]},
    {id:'configured-model',model:'configured-model',displayName:'Configured model',isDefault:false,hidden:false,supportedReasoningEfforts:[{reasoningEffort:'low'},{reasoningEffort:'xhigh'}]}],nextCursor:null}});
  else if(method==='thread/start'||method==='thread/resume'){
    const threadId=method==='thread/start'?'thread-'+(++threadNumber):params.threadId;
    send({id,result:{thread:{id:threadId}}});
    send({method:'thread/started',params:{thread:{id:threadId}}});
  } else if(method==='turn/start'){
    const turn={id:'turn-'+params.threadId,status:'inProgress',items:[]};
    send({id,result:{turn}});
    setTimeout(()=>{
      send({method:'turn/started',params:{threadId:params.threadId,turn}});
      if(params.input[0].text==='hold')return;
      send({method:'item/agentMessage/delta',params:{threadId:params.threadId,turnId:turn.id,itemId:'m',delta:'OK'}});
      send({method:'turn/completed',params:{threadId:params.threadId,turn:{...turn,status:'completed',items:[{type:'agentMessage',id:'m',text:'OK',phase:'final_answer'}]}}});
    },10);
  } else if(method==='turn/interrupt'){
    send({id,result:{}});
    send({method:'turn/completed',params:{threadId:params.threadId,turn:{id:params.turnId,status:'interrupted',items:[]}}});
  } else if(method==='mcpServerStatus/list')send({id,result:{data:[{name:'fixture',tools:{},runtimeStatus:null}],nextCursor:null}});
  else send({id,error:{code:-32601,message:'Unknown method'}});
});
