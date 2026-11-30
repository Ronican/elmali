import { mkdtempSync, rmSync, lstatSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { candidate, FixtureProvider, host, origin, port } from '../tests/runs-fixture.ts';
import { createStore } from './store.ts';

const cleanups: (() => unknown | Promise<unknown>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
it('product mounts official provider seam, proposals/recovery routes and preserves pending decisions across real SQLite reopen without generation', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-app-runs-')); cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  const provider = new FixtureProvider(); const app = await createApp({ dataDir, port, provider }); cleanups.push(() => app.close());
  const session = await app.inject({ url: '/api/session', headers: { host } });
  const headers = { host, origin, cookie: String(session.headers['set-cookie']).split(';')[0], 'x-csrf-token': session.json().csrfToken };
  const created = await app.inject({ method: 'POST', url: '/api/projects', headers, payload: { commandId: 'p', name: 'product' } });
  const projectId = created.json().project.id; const url = `/api/projects/${projectId}`;
  const generated = await app.inject({ method: 'POST', url: `${url}/runs`, headers, payload: { commandId: 'run', message: 'bass', mode: 'fast', expectedDraftVersion: 0 } });
  expect(generated.statusCode).toBe(202); await new Promise(resolve => setImmediate(resolve));
  provider.emit({ type: 'finished', status: 'completed', text: candidate });
  const snapshot = (await app.inject({ url, headers })).json(); expect(snapshot.proposals).toHaveLength(1);
  const proposalId = snapshot.proposals[0].id;
  const edited = await app.inject({ method: 'PATCH', url: `/api/proposals/${proposalId}`, headers, payload: { commandId: 'edit', candidateCode: 'broken(', expectedProposalVersion: 0 } });
  expect(edited.json()).toMatchObject({ proposal: { version: 1 }, validationStatus: 'not_run' });
  const rejected = await app.inject({ method: 'POST', url: `/api/proposals/${proposalId}/decisions`, headers, payload: { commandId: 'reject', action: 'reject', nextCandidateCode: 'candidate-left', expectedDraftVersion: 0, expectedProposalVersion: 1 } });
  expect(rejected.statusCode).toBe(200);
  await app.close();
  const nextProvider = new FixtureProvider(); const next = await createApp({ dataDir, port, provider: nextProvider }); cleanups.push(() => next.close());
  const nextSession = await next.inject({ url: '/api/session', headers: { host } });
  const fresh = { host, origin, cookie: String(nextSession.headers['set-cookie']).split(';')[0], 'x-csrf-token': nextSession.json().csrfToken };
  const reopened = (await next.inject({ url, headers: fresh })).json();
  expect(reopened.proposals[0]).toMatchObject({ version: 2, status: 'pending', candidateCode: 'candidate-left' }); expect(reopened.draft.code).toBe('');
  expect(reopened.messages.at(-1).content).toBe(JSON.parse(candidate).explanation);
  expect(nextProvider.starts).toBe(0); expect(nextProvider.connections).toBe(0);
  const accepted = await next.inject({ method: 'POST', url: `/api/proposals/${proposalId}/decisions`, headers: fresh, payload: { commandId: 'accept', action: 'accept_all', resolvedCode: 'broken(', expectedDraftVersion: 0, expectedProposalVersion: 2 } });
  expect(accepted.json()).toMatchObject({ draft: { version: 1, code: 'broken(' }, validationStatus: 'not_run' });
  const restore = await next.inject({ method: 'POST', url: `${url}/restore`, headers: fresh, payload: { commandId: 'restore', revisionId: reopened.revisions[0].id, expectedDraftVersion: 1 } });
  expect(restore.json().revisions).toHaveLength(3); expect(restore.json().draft).toMatchObject({ code: '', version: 2 });
  expect(lstatSync(join(dataDir, 'codex-workspace')).isDirectory()).toBe(true); expect(readdirSync(join(dataDir, 'codex-workspace'))).toEqual([]);
});
it.each(['queued','running','waiting_input'] as const)('opening product interrupts persisted %s before snapshot and never connects provider', async status => {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-app-recovery-')); cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  const store = createStore({ dataDir }); const { createRunState } = await import('./run-state.ts'); const state = createRunState(store);
  const { project } = store.createProject({ commandId: 'p', name: 'crashed' });
  const run = state.start(project.id, { commandId: 'r', message: 'before crash', mode: 'fast', expectedDraftVersion: 0 });
  state.save({ ...run, status, inputRequest: { requestId: 'q', kind: 'permission', prompt: 'tool?' } }); store.close();
  const provider = new FixtureProvider(); const app = await createApp({ dataDir, port, provider }); cleanups.push(() => app.close());
  const session = await app.inject({ url: '/api/session', headers: { host } });
  const result = await app.inject({ url: `/api/projects/${project.id}`, headers: { host, cookie: String(session.headers['set-cookie']).split(';')[0] } });
  expect(result.json().runs[0]).toMatchObject({ status: 'interrupted', finishReason: 'BACKEND_RESTART', foregroundHeld: false });
  expect(result.json().runs[0].inputRequest).toBeUndefined(); expect(result.json().messages[0].content).toBe('before crash');
  expect(provider.starts).toBe(0); expect(provider.connections).toBe(0);
});
it('mounted production Fast prompt carries reviewed context and safe knowledge coverage', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-context-http-')); cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  const provider = new FixtureProvider(); const app = await createApp({ dataDir, port, provider }); cleanups.push(() => app.close());
  const session = await app.inject({ url: '/api/session', headers: { host } });
  const headers = { host, origin, cookie: String(session.headers['set-cookie']).split(';')[0], 'x-csrf-token': session.json().csrfToken };
  const knowledge = await app.inject({ url: '/api/knowledge', headers });
  expect(knowledge.statusCode).toBe(200);
  expect(knowledge.json().coverage.length).toBeGreaterThan(10);
  expect(JSON.stringify(knowledge.json())).not.toMatch(/artifactPath|authMethod|SKILL.md|\/Users\//);
  const project = (await app.inject({ method: 'POST', url: '/api/projects', headers, payload: { commandId: 'p', name: 'context' } })).json().project;
  await app.inject({ method: 'POST', url: `/api/projects/${project.id}/runs`, headers,
    payload: { commandId: 'run', message: 'techno 120 bpm 30 seconds', mode: 'fast', expectedDraftVersion: 0 } });
  await new Promise(resolve => setImmediate(resolve));
  const context = JSON.parse(provider.prompts[0]);
  expect(JSON.parse(provider.turns[0].options.instructions!).skill.version).toMatch(/^elmali-strudel-v2:[a-f0-9]{64}$/);
  expect(context.composition).not.toHaveProperty('skill');
  expect(context.composition.inventory.recipes).toHaveLength(3);
  expect(context.composition.inventory.recipes.every((recipe: {status:string}) => recipe.status === 'runtime_verified')).toBe(true);
  expect(context.composition.brief.durationSeconds).toBe(30);
  expect(context.composition.inventory.sourceIds.length).toBeGreaterThan(0);
  provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ ...JSON.parse(candidate), sourceIds: context.composition.inventory.sourceIds.slice(0, 1) }) });
  await new Promise(resolve => setImmediate(resolve));
  const snapshot = (await app.inject({ url: `/api/projects/${project.id}`, headers })).json();
  expect(snapshot.messages.at(-1).sourceIds).toEqual(context.composition.inventory.sourceIds.slice(0, 1));
  expect(snapshot.project.brief).toContain('techno');
  expect(snapshot.validations[0].checks.runtime.status).toBe('not_run');
  expect(snapshot.draft.version).toBe(0);
});
it('explicit AppOptions research seam reaches composition and keeps Standard fixture requests offline', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-app-research-seam-')); cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  const provider = new FixtureProvider(); const modes: string[] = [];
  const researchService = { async run(input: { mode: string }) { modes.push(input.mode); return { sources: [], discoveries: [], searches: 0, opens: 0, gaps: ['EXPLICIT_OFFLINE_RESEARCH_FIXTURE'] }; } };
  const app = await createApp({ dataDir, port, provider, researchService }); cleanups.push(() => app.close());
  const session = await app.inject({ url: '/api/session', headers: { host } });
  const headers = { host, origin, cookie: String(session.headers['set-cookie']).split(';')[0], 'x-csrf-token': session.json().csrfToken };
  for (const mode of ['fast','standard']) {
    const projectId = (await app.inject({ method: 'POST', url: '/api/projects', headers, payload: { commandId: `seam-project-${mode}`, name: mode } })).json().project.id;
    const start = await app.inject({ method: 'POST', url: `/api/projects/${projectId}/runs`, headers,
      payload: { commandId: `seam-run-${mode}`, message: 'unknown style', mode, expectedDraftVersion: 0 } });
    await new Promise(resolve => setImmediate(resolve));
    expect(modes.at(-1)).toBe(mode);
    expect(JSON.parse(provider.prompts.at(-1)!).composition.gaps).toContain('EXPLICIT_OFFLINE_RESEARCH_FIXTURE');
    expect(provider.threadCount).toBe(modes.length);
    await app.inject({ method: 'POST', url: `/api/runs/${start.json().runId}/cancel`, headers, payload: { commandId: `seam-cancel-${mode}` } });
  }
});
