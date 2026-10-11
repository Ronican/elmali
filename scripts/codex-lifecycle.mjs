import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCodexProvider } from '../server/codex.ts';

assert.equal(process.env.ELMALI_CODEX_SMOKE, '1', 'Set ELMALI_CODEX_SMOKE=1');
const workspaceDir = await mkdtemp(join(tmpdir(), 'elmali-codex-lifecycle-'));
const lifecycle = [];
const local = [];
const provider = createCodexProvider({ workspaceDir, requestTimeoutMs:5000, onLifecycle:event => lifecycle.push(event) });
provider.subscribe(event => { if (event.type === 'finished') local.push(event); });
const guard = setTimeout(() => { void provider.close(); }, 45_000);
try {
  const { status, models } = await provider.connect();
  assert.equal(status.authMethod, 'chatgpt');
  const model = models.find(entry => entry.isDefault) ?? models[0];
  const ids = [];
  for (let i = 0; i < 2; i++) {
    const id = await provider.startThread(model.model);
    ids.push(id);
    await provider.startTurn({ threadId:id, model:model.model,
      effort:model.efforts.includes('low') ? 'low' : model.efforts[0], deadlineMs:15_000,
      input:'Write a long numbered list of 1000 techno rhythm patterns. Plain text only.' });
  }
  await provider.close();
  await writeFile(join(workspaceDir,'lifecycle.json'), JSON.stringify({ids,lifecycle},null,2));
  for (const id of ids) {
    assert.ok(lifecycle.some(event => event.method === 'thread/started' && event.threadId === id));
    assert.ok(lifecycle.some(event => event.method === 'turn/started' && event.threadId === id));
    assert.ok(lifecycle.some(event => event.method === 'turn/completed' && event.threadId === id && event.status === 'interrupted'), 'Actual interrupted provider notification required');
  }
  assert.ok(!lifecycle.some(event => ['hookPrompt','commandExecution','mcpToolCall','fileChange'].includes(event.itemType)));
  const summary = { cli:'0.162.1', method:'backend-owned-distinct-threads', ids,
    providerInterruptedNotifications:2, lifecycle, localTerminal:local };
  await writeFile(join(workspaceDir,'lifecycle.json'), JSON.stringify(summary,null,2));
  console.log(JSON.stringify({...summary,evidencePath:join(workspaceDir,'lifecycle.json')},null,2));
} finally { clearTimeout(guard); await provider.close(); }
