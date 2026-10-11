import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.ts';
import { createCodexProvider } from '../server/codex.ts';

assert.equal(process.env.ELMALI_CODEX_SMOKE, '1', 'Explicit exclusive real-Codex resource required');
const root = await mkdtemp(join(tmpdir(), 'elmali-t05-live-'));
const provider = createCodexProvider({ workspaceDir: join(root, 'codex-workspace'), requestTimeoutMs: 5000 });
const app = await createApp({ port: 4311, dataDir: root, provider });
const origin = 'http://127.0.0.1:4311';
let resumed;
const guard = setTimeout(() => { void app.close(); void resumed?.close(); }, 90_000);
try {
  await app.listen({ host: '127.0.0.1', port: 4311 });
  const bootstrap = await fetch(`${origin}/api/session`);
  const headers = { origin, cookie: bootstrap.headers.get('set-cookie').split(';')[0], 'x-csrf-token': (await bootstrap.json()).csrfToken, 'content-type': 'application/json' };
  const call = async (path, body) => {
    const response = await fetch(`${origin}${path}`, { headers, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) });
    const result = await response.json(); assert.ok(response.ok, JSON.stringify(result)); return result;
  };
  const connection = await call('/api/status');
  assert.equal(connection.status.connected, true); assert.equal(connection.status.authMethod, 'chatgpt');
  const project = await call('/api/projects', { commandId: 'live-project', name: 'Disposable T05 smoke' });
  const projectId = project.project.id;
  await call(`/api/projects/${projectId}/runs`, { commandId: 'live-run', expectedDraftVersion: 0, mode: 'fast',
    message: 'Create one very short valid Strudel techno bass loop using only built-in synthesizers, no sampled sounds. Return the full candidate with a short Turkish explanation; sourceIds and samples must be empty arrays. No tools or file changes.' });
  let snapshot;
  for (let attempt = 0; attempt < 700; attempt++) {
    snapshot = await call(`/api/projects/${projectId}`);
    if (['completed','failed','cancelled','interrupted'].includes(snapshot.runs[0].status)) break;
    // Unanswered tool or question requests are deliberately not approved by smoke.
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(snapshot.runs[0].status, 'completed', JSON.stringify(snapshot.runs[0]));
  assert.equal(snapshot.proposals.length, 1); assert.equal(snapshot.draft.code, ''); assert.equal(snapshot.draft.version, 0);
  assert.ok(snapshot.proposals[0].candidateCode.length > 0);
  const threadId = snapshot.runs[0].providerIds.threadId;
  assert.ok(threadId);
  await app.close();
  resumed = createCodexProvider({ workspaceDir: join(root, 'codex-workspace'), requestTimeoutMs: 5000 });
  assert.equal((await resumed.connect()).status.authMethod, 'chatgpt');
  assert.equal(await resumed.resumeThread(threadId), threadId);
  const events = []; resumed.subscribe(event => events.push(event));
  await resumed.startTurn({ threadId, deadlineMs: 30_000,
    input: 'Write a long numbered list of 1000 techno rhythm descriptions, plain text only. No tools.' });
  await resumed.cancel(threadId);
  assert.ok(events.some(event => event.type === 'finished' && event.status === 'cancelled'));
  const summary = { authMethod: connection.status.authMethod, models: connection.models.length, realCandidate: snapshot.proposals[0].candidateCode,
    draftUntouched: true, threadId, resumedAcrossProcess: true, cancellationConfirmed: true, audio: 'not_run' };
  const evidencePath = join(root, 'summary.json'); await writeFile(evidencePath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, evidencePath }, null, 2));
} finally { clearTimeout(guard); await app.close(); await resumed?.close(); }
