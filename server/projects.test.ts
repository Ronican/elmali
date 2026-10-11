import Fastify from 'fastify';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createStore } from './store.ts';
import { registerProjectRoutes } from './projects.ts';
import { registerLocalSession } from './local-session.ts';

const port = Number(process.env.ELMALI_TEST_PORT ?? 4313);
const host = `127.0.0.1:${port}`; const origin = `http://${host}`;
const cleanups: (() => unknown | Promise<unknown>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function fixture() {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-http-')); cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  const store = createStore({ dataDir }); cleanups.push(() => store.close());
  const app = Fastify({ bodyLimit: 512 * 1024 }); registerLocalSession(app, { origin }); registerProjectRoutes(app, { store }); cleanups.push(() => app.close());
  const bootstrap = await app.inject({ url: '/api/session', headers: { host } });
  const headers = { host, origin, cookie: String(bootstrap.headers['set-cookie']).split(';')[0], 'x-csrf-token': bootstrap.json().csrfToken };
  return { app, store, headers, dataDir };
}
it('HTTP stale draft returns 409 and current version while original persisted code stays intact', async () => {
  const { app, store, headers } = await fixture(); const { project } = store.createProject({ name: 'http', commandId: 'p' });
  store.writeDraft(project.id, { commandId: 'first', code: 'original', expectedVersion: 0 });
  const response = await app.inject({ method: 'PATCH', url: `/api/projects/${project.id}/draft`, headers, payload: { commandId: 'old', code: 'stale', expectedVersion: 0 } });
  expect(response.statusCode).toBe(409);
  expect(response.json()).toMatchObject({ error: { code: 'VERSION_CONFLICT', details: { currentVersion: 1 } } });
  expect(store.getProject(project.id).draft.code).toBe('original');
});

it('creates/lists/opens isolated projects and persists immediate mode selection with conflict and retry', async () => {
  const { app, headers } = await fixture();
  const response = await app.inject({ method: 'POST', url: '/api/projects', headers, payload: { commandId: 'create', name: 'one' } });
  expect(response.statusCode).toBe(201); const snapshot = response.json();
  const retry = await app.inject({ method: 'POST', url: '/api/projects', headers, payload: { name: 'one', commandId: 'create' } });
  expect(retry.json()).toEqual(snapshot);
  const other = await app.inject({ method: 'POST', url: '/api/projects', headers, payload: { commandId: 'other', name: 'two' } });
  expect((await app.inject({ url: '/api/projects', headers })).json()).toHaveLength(2);
  const url = `/api/projects/${snapshot.project.id}`; const payload = { commandId: 'mode', mode: 'fast', expectedSettingsVersion: 0 };
  expect((await app.inject({ method: 'PATCH', url, headers, payload })).json()).toMatchObject({ mode: 'fast', settingsVersion: 1 });
  expect((await app.inject({ method: 'PATCH', url, headers, payload })).json()).toMatchObject({ mode: 'fast', settingsVersion: 1 });
  expect((await app.inject({ method: 'PATCH', url, headers, payload: { ...payload, commandId: 'stale' } })).statusCode).toBe(409);
  expect((await app.inject({ url, headers })).json().project.mode).toBe('fast');
  expect((await app.inject({ url: `/api/projects/${other.json().project.id}`, headers })).json().project.mode).toBe('standard');
});
it('restores revision with history and retries an HTTP draft after a lost response', async () => {
  const { app, headers, store } = await fixture(); const initial = store.createProject({ name: 'history', commandId: 'p' });
  const url = `/api/projects/${initial.project.id}`; const payload = { commandId: 'save', code: 'manual', expectedVersion: 0 };
  const saved = await app.inject({ method: 'PATCH', url: `${url}/draft`, headers, payload });
  expect(saved.statusCode).toBe(200);
  expect((await app.inject({ method: 'PATCH', url: `${url}/draft`, headers, payload })).json()).toEqual(saved.json());
  expect((await app.inject({ method: 'PATCH', url: `${url}/draft`, headers, payload: { ...payload, code: 'different' } })).statusCode).toBe(409);
  const restored = await app.inject({ method: 'POST', url: `${url}/restore`, headers, payload: { commandId: 'restore', revisionId: initial.revisions[0].id, expectedDraftVersion: 1 } });
  expect(restored.statusCode).toBe(200); expect(restored.json().draft).toMatchObject({ version: 2, code: '' }); expect(restored.json().revisions).toHaveLength(2);
});
it.each([
  null, [], {}, { commandId: '../path', name: 'x' }, { commandId: 'p', name: '' },
  { commandId: 'p', name: 'x', path: '/etc/passwd' }, { commandId: 'p', name: 'ş'.repeat(129) },
])('rejects malformed create payload %j without records', async payload => {
  const { app, headers, store } = await fixture();
  const response = await app.inject({ method: 'POST', url: '/api/projects', headers: { ...headers, 'content-type': 'application/json' }, payload: JSON.stringify(payload) });
  // Explicit JSON body exercises the real parser instead of a TypeScript-only shape.
  expect(response.statusCode).toBeGreaterThanOrEqual(400); expect(response.statusCode).toBeLessThan(500); expect(store.listProjects()).toHaveLength(0);
});
it('rejects malformed path/version, UTF8 oversize code, foreign origins, and missing CSRF with typed errors', async () => {
  const { app, headers, store } = await fixture(); const { project } = store.createProject({ name: 'guards', commandId: 'p' });
  const url = `/api/projects/${project.id}/draft`; const payload = { commandId: 'save', code: '', expectedVersion: 0 };
  for (const extra of [{ expectedVersion: -1 }, { expectedVersion: '0' }, { code: 'ş'.repeat(131073) }, { unknown: true }]) {
    const result = await app.inject({ method: 'PATCH', url, headers, payload: { ...payload, ...extra } });
    expect(result.statusCode).toBe(400); expect(result.json().error.code).toBe('VALIDATION_FAILED');
  }
  for (const bad of [{ ...headers, origin: 'null' }, { ...headers, host: 'evil.test:4313' }, { ...headers, 'x-csrf-token': '' }]) {
    expect((await app.inject({ method: 'PATCH', url, headers: bad, payload })).statusCode).toBe(403);
  }
  expect((await app.inject({ url: '/api/projects/a%2Fb', headers })).statusCode).toBe(400);
  expect((await app.inject({ url: '/api/projects/missing', headers })).statusCode).toBe(404);
  expect(store.getProject(project.id).draft.version).toBe(0);
});
it('serves a real isolated loopback HTTP listener on the assigned test port', async () => {
  const { app } = await fixture(); await app.listen({ host: '127.0.0.1', port });
  const response = await fetch(`${origin}/api/session`); const cookie = response.headers.get('set-cookie')!.split(';')[0]; const { csrfToken } = await response.json() as { csrfToken: string };
  const created = await fetch(`${origin}/api/projects`, { method: 'POST', headers: { origin, cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'network', commandId: 'network' }) });
  expect(created.status).toBe(201); expect((await created.json() as { project: { name: string } }).project.name).toBe('network');
});

it('composes persistent project API in createApp and reopens its temp data after close', async () => {
  const { createApp } = await import('./app.ts');
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-integrated-')); cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  const options = { port, dataDir }; const app = await createApp(options); cleanups.push(() => app.close());
  const bootstrap = await app.inject({ url: '/api/session', headers: { host } });
  expect(bootstrap.statusCode).toBe(200);
  const headers = { host, origin, cookie: String(bootstrap.headers['set-cookie']).split(';')[0], 'x-csrf-token': bootstrap.json().csrfToken };
  const created = await app.inject({ method: 'POST', url: '/api/projects', headers, payload: { commandId: 'composed', name: 'persistent' } });
  expect(created.statusCode).toBe(201); const snapshot = created.json();
  expect((await app.inject({ url: `/api/projects/${snapshot.project.id}`, headers: { host } })).statusCode).toBe(401);
  await app.close(); const reopened = await createApp(options); cleanups.push(() => reopened.close());
  expect((await reopened.inject({ url: '/api/projects', headers })).statusCode).toBe(401);
  const next = await reopened.inject({ url: '/api/session', headers: { host } });
  const result = await reopened.inject({ url: `/api/projects/${snapshot.project.id}`, headers: { host, cookie: String(next.headers['set-cookie']).split(';')[0] } });
  expect(result.json()).toEqual(snapshot);
});
