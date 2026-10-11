import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { spawnCodex } from '../server/codex-process.ts';

it('closing or losing the parent terminates an owned descendant that ignores SIGTERM', async () => {
  const workspaceDir=await mkdtemp(join(tmpdir(),'elmali-codex-process-'));
  await writeFile(join(workspaceDir,'orphan'),'');
  const owner=spawnCodex({workspaceDir,codexCommand:resolve('tests/fixtures/codex/fake-codex.mjs')},()=>{},()=>{});
  try {
    await owner.rpc.request('initialize',{clientInfo:{name:'elmali',version:'0.1'}});
    const pid=Number((await readFile(join(workspaceDir,'owned-child-pid'),'utf8')).trim());
    expect(pid).toBeGreaterThan(0);
    await owner.close();
    await new Promise(resolve=>setTimeout(resolve,100));
    expect(()=>process.kill(pid,0)).toThrow();
  } finally { await owner.close(); }
});
