import { mkdtemp, readFile, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createCodexProvider } from '../server/codex.ts';

const providers: ReturnType<typeof createCodexProvider>[] = [];
afterEach(async () => { for (const provider of providers.splice(0)) await provider.close(); });
async function fixture(marker?: string, configuredModel?: unknown) {
  const workspaceDir = await mkdtemp(join(tmpdir(), 'elmali-codex-test-'));
  if (marker) await writeFile(join(workspaceDir, marker), '');
  if (configuredModel !== undefined) await writeFile(join(workspaceDir,'model-settings.json'),JSON.stringify({model:configuredModel,model_reasoning_effort:'xhigh'}));
  const codexCommand = resolve('tests/fixtures/codex/fake-codex.mjs');
  await chmod(codexCommand,0o755);
  const provider = createCodexProvider({ workspaceDir,codexCommand,requestTimeoutMs:1000 });
  providers.push(provider);
  return {provider,workspaceDir};
}

it('uses dynamic catalog, masks inherited MCP, streams and resumes without disclosing account details', async () => {
  const {provider} = await fixture();
  const connection=await provider.connect();
  expect(connection.status.authMethod).toBe('chatgpt');
  expect(JSON.stringify(connection)).not.toContain('private@');
  expect(connection.models[0].model).toBe('fixture-model');
  const threadId=await provider.startThread();
  expect(await provider.inspectIsolation(threadId)).toEqual({servers:1,tools:0});
  const finished = new Promise((resolve) => provider.subscribe((event) => { if(event.type==='finished')resolve(event); }));
  await provider.startTurn({threadId,input:'hello',model:'fixture-model',effort:'low'});
  expect(await finished).toMatchObject({status:'completed',text:'OK',threadId});
  await provider.close();
  await provider.connect();
  expect(await provider.resumeThread(threadId)).toBe(threadId);
});

it('api-key auth is disconnected and never starts inference or a fallback', async () => {
  const {provider,workspaceDir}=await fixture('api-key');
  expect((await provider.connect()).status).toEqual({connected:false,authMethod:'unknown',features:[]});
  expect(await readFile(join(workspaceDir,'rpc-methods'),'utf8')).not.toContain('thread/start');
  expect(()=>provider.startTurn({threadId:'foreign',input:'hello'})).toThrow('Unowned');
});

it('refuses unsafe effective configuration before model/thread operations', async () => {
  const {provider,workspaceDir}=await fixture('unsafe');
  await expect(provider.connect()).rejects.toThrow('isolation');
  const methods=await readFile(join(workspaceDir,'rpc-methods'),'utf8');
  expect(methods).not.toContain('model/list');
  expect(methods).not.toContain('thread/start');
});

it('shutdown cancels every owned thread and waits for actual provider interruption', async () => {
  const lifecycle: unknown[]=[];
  const {workspaceDir}=await fixture();
  const provider=createCodexProvider({workspaceDir,codexCommand:resolve('tests/fixtures/codex/fake-codex.mjs'),onLifecycle:event=>lifecycle.push(event)});
  providers.push(provider);
  await provider.connect();
  for(let i=0;i<2;i++) {
    const threadId=await provider.startThread();
    await provider.startTurn({threadId,input:'hold'});
  }
  await provider.close();
  expect(lifecycle.filter((event) => typeof event==='object'&&event!==null&&'status' in event&&event.status==='interrupted')).toHaveLength(2);
});

it('concurrent connect consumers share one initialization/account discovery', async () => {
  const {provider,workspaceDir}=await fixture();
  const results=await Promise.allSettled([provider.connect(),provider.connect()]);
  expect(results.every((result)=>result.status==='fulfilled')).toBe(true);
  const methods=await readFile(join(workspaceDir,'rpc-methods'),'utf8');
  expect(methods.split('\n').filter((method)=>method==='account/read')).toHaveLength(1);
});

it('start, resume and implicit turns honor configured model instead of catalog default without overriding effort', async () => {
  const {provider,workspaceDir}=await fixture(undefined,'configured-model');
  await provider.connect();
  const threadId=await provider.startThread();
  await provider.startTurn({threadId,input:'hold'});
  await provider.close(); await provider.connect();
  await provider.resumeThread(threadId);
  await provider.startTurn({threadId,input:'hold'});
  const requests=(await readFile(join(workspaceDir,'rpc-requests'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
  const work=requests.filter(request=>['thread/start','thread/resume','turn/start'].includes(request.method));
  expect(work.map(request=>request.params.model)).toEqual(Array(4).fill('configured-model'));
  for(const request of work){expect(request.params).not.toHaveProperty('effort');expect(request.params).not.toHaveProperty('reasoningEffort');}
});

it('absent configured model uses catalog default for threads and implicit turns', async () => {
  const {provider,workspaceDir}=await fixture();
  await provider.connect();const threadId=await provider.startThread();await provider.startTurn({threadId,input:'hold'});
  const requests=(await readFile(join(workspaceDir,'rpc-requests'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
  expect(requests.filter(request=>['thread/start','turn/start'].includes(request.method)).map(request=>request.params.model)).toEqual(['fixture-model','fixture-model']);
});

it('unavailable configured model rejects default start and resume instead of silently falling back', async () => {
  const {provider,workspaceDir}=await fixture(undefined,'unavailable-configured-model');await provider.connect();
  await expect(provider.startThread()).rejects.toThrow('Configured model unavailable');
  await expect(provider.resumeThread('persisted-owned-thread')).rejects.toThrow('Configured model unavailable');
  const methods=await readFile(join(workspaceDir,'rpc-methods'),'utf8');
  expect(methods).not.toContain('thread/start');expect(methods).not.toContain('thread/resume');expect(methods).not.toContain('turn/start');
});

it.each([123, {}, []])('rejects malformed configured model %j before any thread or turn', async configuredModel => {
  const {provider,workspaceDir}=await fixture(undefined,configuredModel);
  await expect(provider.connect()).rejects.toThrow('Invalid configured model');
  const methods=await readFile(join(workspaceDir,'rpc-methods'),'utf8');
  expect(methods).not.toContain('thread/start');expect(methods).not.toContain('thread/resume');expect(methods).not.toContain('turn/start');
});

it('explicit caller choices remain validated when a different configured model exists', async () => {
  const {provider,workspaceDir}=await fixture(undefined,'configured-model');await provider.connect();
  await expect(provider.startThread('not-in-catalog')).rejects.toThrow('Model unavailable');
  const threadId=await provider.startThread('fixture-model');
  expect(()=>provider.startTurn({threadId,input:'hold',model:'not-in-catalog'})).toThrow('Model unavailable');
  expect(()=>provider.startTurn({threadId,input:'hold',effort:'xhigh'})).toThrow('Reasoning effort unavailable');
  await provider.startTurn({threadId,input:'hold'});
  const requests=(await readFile(join(workspaceDir,'rpc-requests'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
  expect(requests.filter(request=>['thread/start','turn/start'].includes(request.method)).map(request=>request.params.model)).toEqual(['fixture-model','fixture-model']);
});
