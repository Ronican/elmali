import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createApp } from '../server/app.ts';
import { createCodexProvider } from '../server/codex.ts';

assert.equal(process.env.ELMALI_CODEX_SMOKE, '1', 'Explicit exclusive real-Codex resource required');
const root = await mkdtemp(join(tmpdir(), 'elmali-t13-live-'));
const port = Number(process.env.ELMALI_TEST_PORT ?? 4311);
const lifecycle = [];
const provider = createCodexProvider({ workspaceDir: join(root, 'codex-workspace'), requestTimeoutMs: 5000, onLifecycle: event => lifecycle.push(event) });
const app = await createApp({ port, dataDir: root, provider });
const origin = `http://127.0.0.1:${port}`;
const runs = []; let failure;
const guard = setTimeout(() => { void app.close(); }, 360_000);
try {
  await app.listen({ host: '127.0.0.1', port });
  const bootstrap = await fetch(`${origin}/api/session`);
  const headers = { origin, cookie: bootstrap.headers.get('set-cookie').split(';')[0], 'x-csrf-token': (await bootstrap.json()).csrfToken, 'content-type': 'application/json' };
  const call = async (path, body) => {
    const response = await fetch(`${origin}${path}`, { headers, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) });
    const result = await response.json(); assert.ok(response.ok, JSON.stringify(result)); return result;
  };
  async function start(label, mode) {
    const created = await call('/api/projects', { commandId: `project-${label}`, name: `Disposable T13 ${label}` });
    const projectId = created.project.id;
    const started = await call(`/api/projects/${projectId}/runs`, { commandId: `run-${label}`, expectedDraftVersion: 0, mode,
      message: 'Create a very short complete 120 BPM Strudel techno synth bass candidate for 30 seconds, with moderate gain at most0.3. Use a built-in sine synth, no sampled sounds. Preserve the requested fixed 4/4 tempo and duration. Cite only supplied inventory sources, samples empty. Give a short Turkish public explanation. No tools or file changes.' });
    console.log(JSON.stringify({ phase: 'started', label, mode, runId: started.runId }));
    return { projectId, runId: started.runId, label, mode };
  }
  async function watch(run, child = false) {
    for (let attempt = 0; attempt < (run.mode === 'fast' ? 700 : 1900); attempt++) {
      const snapshot = await call(`/api/projects/${run.projectId}`);
      const current = snapshot.runs.find(item => item.id === run.runId);
      assert.notEqual(current.status, 'waiting_input', 'Smoke does not default-answer permissions or questions');
      if (child && snapshot.tasks.some(task => task.runId === run.runId && task.data.name === 'Bağımsız inceleme' && task.data.threadId && task.data.turnId && task.data.status === 'running')) return snapshot;
      if (['completed','failed','cancelled','interrupted'].includes(current.status)) return snapshot;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('Bounded product smoke timed out');
  }
  for (const mode of (process.argv.includes('--cancel-only') ? [] : ['fast','standard'])) {
    const run = await start(mode, mode); const snapshot = await watch(run); const record = snapshot.runs[0];
    runs.push({ label: run.label, mode, runId: record.id, status: record.status, finishReason: record.finishReason, providerIds: record.providerIds,
      metrics: record.metrics, durationSeconds: record.durationSeconds, tasks: snapshot.tasks.map(task => task.data), validation: snapshot.validations.map(value => ({ codeHash: value.codeHash, checks: value.checks })) });
    assert.equal(record.status, 'completed', `Product ${mode} failed with ${record.finishReason}`);
    assert.equal(snapshot.proposals.length, 1); assert.equal(snapshot.draft.code, ''); assert.equal(snapshot.draft.version, 0);
    runs.at(-1).candidateHash = createHash('sha256').update(snapshot.proposals[0].candidateCode).digest('hex');
    runs.at(-1).sourceIds = snapshot.messages.at(-1).sourceIds;
    if (mode === 'standard') {
      assert.ok(record.providerIds.childThreadIds.length >= 1 && record.providerIds.childThreadIds.length <= 2);
      for (const task of snapshot.tasks.filter(task => task.data.name === 'Bağımsız inceleme')) {
        const review = task.data; assert.equal(review.status, 'completed'); assert.ok(review.turnId && review.threadId && review.result);
        assert.notEqual(review.threadId, record.providerIds.threadId);
      }
    }
    console.log(JSON.stringify({ phase: 'candidate', ...runs.at(-1) }));
  }
  const run = await start('cancel', 'standard'); const before = await watch(run, true);
  assert.ok(before.tasks.some(task => task.data.name === 'Bağımsız inceleme' && task.data.status === 'running'), 'Child must actually be active before cancellation');
  const cancelled = await call(`/api/runs/${run.runId}/cancel`, { commandId: 'cancel-native-child' });
  assert.equal(cancelled.run.status, 'cancelled');
  await new Promise(resolve => setTimeout(resolve, 300));
  const after = await call(`/api/projects/${run.projectId}`); const record = after.runs[0];
  assert.equal(record.foregroundHeld, false); assert.equal(after.proposals.length, 0); assert.equal(after.draft.version, 0);
  const childIds = record.providerIds.childThreadIds; assert.ok(childIds.length);
  assert.ok(lifecycle.some(event => event.method === 'turn/completed' && childIds.includes(event.threadId) && event.status === 'interrupted'), 'Actual native child interruption must be observed');
  runs.push({ label: 'cancel', runId: record.id, status: record.status, providerIds: record.providerIds, metrics: record.metrics,
    foregroundReleasedAfterCleanup: true, proposals: 0, nativeInterruption: true });
} catch (error) { failure = error.message; process.exitCode = 1; }
finally {
  clearTimeout(guard); await app.close();
  const summary = { at: new Date().toISOString(), runs, lifecycle, failure: failure ?? null, realCodex: true, audio: 'not_run', musicalQuality: 'not_measured', fixture: false };
  const evidencePath = join(root, 'summary.json'); await writeFile(evidencePath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ evidencePath, result: failure ? 'failed' : 'passed', runs: runs.map(run => ({ label: run.label, status: run.status, providerIds: run.providerIds })), failure: failure ?? null }));
}
