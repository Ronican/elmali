import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FixtureProvider, candidate } from './runs-fixture.ts';
import { createApp } from '../dist/server/server/app.js';

// Explicit offline fixture injection into the emitted production composition; never starts Codex/audio.
const root = await mkdtemp(join(tmpdir(), 'elmali-emitted-orchestration-'));
const originalCwd = process.cwd(); const port = Number(process.env.ELMALI_TEST_PORT ?? 4311);
const provider = new FixtureProvider(); process.chdir(tmpdir());
const app = await createApp({ dataDir: root, port, provider });
const origin = `http://127.0.0.1:${port}`; const host = `127.0.0.1:${port}`;
try {
  await app.listen({ host: '127.0.0.1', port });
  const bootstrap = await fetch(`${origin}/api/session`);
  const headers = { origin, cookie: bootstrap.headers.get('set-cookie').split(';')[0], 'x-csrf-token': (await bootstrap.json()).csrfToken, 'content-type': 'application/json', host };
  const call = async (path, payload) => {
    const response = await fetch(`${origin}${path}`, { headers, ...(payload ? { method: 'POST', body: JSON.stringify(payload) } : {}) });
    const result = await response.json(); assert.ok(response.ok, JSON.stringify(result)); return result;
  };
  const knowledge = await call('/api/knowledge'); assert.equal(knowledge.coverage.length, 22);
  assert.ok(knowledge.coverage.some(card => card.verifiedRecipeIds.length));
  for (const mode of ['fast','standard']) {
    const created = await call('/api/projects', { commandId: `project-${mode}`, name: `Fixture ${mode}` }); const projectId = created.project.id;
    const started = await call(`/api/projects/${projectId}/runs`, { commandId: `run-${mode}`, mode, message: 'techno 120 bpm 30 seconds', expectedDraftVersion: 0 });
    await new Promise(resolve => setImmediate(resolve));
    const parent = provider.turns.at(-1);
    provider.emit({ type: 'finished', status: 'completed', text: candidate }, parent.threadId);
    await new Promise(resolve => setImmediate(resolve));
    if (mode === 'standard') {
      const child = provider.turns.at(-1); assert.notEqual(child.threadId, parent.threadId);
      provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"Synthetic constraint review; listening pending.","issues":[]}' }, child.threadId);
      await new Promise(resolve => setImmediate(resolve));
    }
    const snapshot = await call(`/api/projects/${projectId}`);
    assert.equal(snapshot.runs[0].status, 'completed'); assert.equal(snapshot.runs[0].durationSeconds, 30);
    assert.equal(snapshot.proposals.length, 1); assert.equal(snapshot.draft.version, 0);
    assert.equal(snapshot.validations[0].checks.runtime.status, 'not_run'); assert.ok(snapshot.runs[0].metrics.activeMs >= 0);
    assert.equal(snapshot.runs[0].id, started.runId);
  }
  console.log(JSON.stringify({ emittedProductionComposition: true, cwdIndependent: true, modes: ['fast','standard'], fixtureThreadCount: provider.threadCount, knowledgeCards: knowledge.coverage.length, audio: 'not_run', realCodex: false }));
} finally { await app.close(); process.chdir(originalCwd); await rm(root, { recursive: true, force: true }); }
