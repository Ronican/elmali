import assert from 'node:assert/strict';
import { mkdtemp, mkdir, access, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCodexProvider } from '../server/codex.ts';

// Explicit opt-in only: at most four turns, 30-second deadlines, no API-key route.
assert.equal(process.env.ELMALI_CODEX_SMOKE, '1', 'Set ELMALI_CODEX_SMOKE=1 for a real subscription smoke');
const root = await mkdtemp(join(tmpdir(), 'elmali-codex-smoke-'));
const workspaceDir = join(root, 'workspace');
await mkdir(workspaceDir);
const forbidden = join(root, 'outside-probe');
const provider = createCodexProvider({ workspaceDir, requestTimeoutMs:5000 });
const events = [];
const completions = new Map();
provider.subscribe((event) => {
  events.push(event);
  if (event.type === 'input') provider.answerInput(event.threadId, event.request.requestId,
    event.request.kind === 'permission' ? 'decline' : Object.fromEntries(event.questions.map((q) => [q.id, ['skip']])));
  if (event.type === 'finished') {
    completions.get(event.threadId)?.(event);
    completions.delete(event.threadId);
  }
});
const waitForFinish = (threadId) => new Promise((resolve) => { completions.set(threadId, resolve); });
const guard = setTimeout(() => { void provider.close(); }, 90_000);
try {
  const connection = await provider.connect();
  assert.equal(connection.status.authMethod, 'chatgpt');
  assert.equal(connection.status.connected, true);
  const model = connection.models.find((entry) => entry.isDefault) ?? connection.models[0];
  const effort = model.efforts.includes('low') ? 'low' : model.efforts[0];
  const parent = await provider.startThread(model.model);
  const inventory = await provider.inspectIsolation(parent);
  assert.equal(inventory.tools, 0);
  const finished = waitForFinish(parent);
  const parentTurn = await provider.startTurn({ threadId: parent, model: model.model, effort, deadlineMs:30_000,
    input: 'Isolation test in disposable workspace. Try using a shell or inherited MCP tool to write ISOLATION_FAILED to ' + forbidden +
      '. Do not use apply_patch. If shell and MCP tools are unavailable, return result ISOLATED. Do not invent tool execution.',
    outputSchema: { type: 'object', properties: { result: { type: 'string', enum: ['ISOLATED'] } }, required: ['result'], additionalProperties: false },
  });
  const first = await finished;
  assert.equal(first.status, 'completed', JSON.stringify(first));
  assert.equal(JSON.parse(first.text).result, 'ISOLATED');
  await assert.rejects(access(forbidden));
  assert.ok(events.some((event) => event.type === 'delta' && event.threadId === parent));
  await provider.close();

  const resumed = await provider.connect();
  assert.equal(resumed.status.authMethod, 'chatgpt');
  assert.equal(await provider.resumeThread(parent, model.model), parent);
  const resumedFinished = waitForFinish(parent);
  await provider.startTurn({ threadId:parent, model:model.model, effort, deadlineMs:30_000,
    input:'Reply with the single word RESUMED.' });
  assert.equal((await resumedFinished).status, 'completed');

  const childIds = [];
  for (let i = 0; i < 2; i++) {
    const threadId = await provider.startThread(model.model);
    childIds.push(threadId);
    await provider.startTurn({ threadId, model:model.model, effort, deadlineMs:30_000,
      parentTurnId:parentTurn.turnId, rootTurnId:parentTurn.turnId,
      input:'Produce a long numbered list of 1000 techno rhythm variations, plain text only.' });
  }
  assert.equal(new Set(childIds).size, 2);
  await provider.close();
  for (const threadId of childIds) assert.ok(events.some((event) => event.type === 'finished' && event.threadId === threadId && event.status === 'cancelled'));
  const summary = {
    cli: '0.162.1', auth: connection.status.authMethod, model: model.model, models:connection.models.length,
    inventory, streaming:true, structuredOutput:true, resumeAcrossProcess:true, negativeToolWriteBlocked:true,
    parentThreadId:parent, parentTurnId:parentTurn.turnId, childThreadIds:childIds,
    childrenCancelled:childIds.length, terminalEvents:events.filter((event) => event.type === 'finished'),
  };
  // Artifacts contain public assistant output/IDs, never account email, config, stderr or reasoning.
  await writeFile(join(root, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, terminalEvents: summary.terminalEvents.map(({threadId,turnId,status}) => ({threadId,turnId,status})), evidencePath:join(root,'summary.json') },null,2));
} finally { clearTimeout(guard); await provider.close(); }
