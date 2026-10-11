import { expect, it } from 'vitest';
import { registration, validationHttpFixture } from './validations-fixture.ts';
it('registers an authenticated runtime via the existing local-session guard', async () => {
  const f = await validationHttpFixture();
  try {
    const response = await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers, payload: registration });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ runtimeEpoch: 1, engineVersion: 'engine', sampleManifestVersion: 'samples' });
  } finally { await f.close(); }
});

import type { AppEvent } from '../shared/types.ts';
import { host, origin, port, result } from './validations-fixture.ts';

it('rejects cross-session renewal/results and requires existing Host/Origin/CSRF guards', async () => {
  const f = await validationHttpFixture();
  try {
    const register = await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers, payload: registration });
    const runtime = register.json(); const other = await f.login();
    const renewUrl = `/api/runtimes/${runtime.runtimeId}`;
    const payload = { commandId: 'renew', runtimeEpoch: 1 };
    expect((await f.app.inject({ method: 'PATCH', url: renewUrl, headers: other, payload })).statusCode).toBe(403);
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    const url = `/api/validations/${assignment.validationId}/result`; const command = result(assignment);
    expect((await f.app.inject({ method: 'POST', url, headers: other, payload: command })).statusCode).toBe(403);
    for (const headers of [{ host }, { ...f.headers, 'x-csrf-token': '' }, { ...f.headers, 'x-csrf-token': other['x-csrf-token'] },
      { ...f.headers, origin: 'null' }, { ...f.headers, host: 'evil:4316' }, { ...f.headers, 'sec-fetch-site': 'cross-site' }]) {
      const response = await f.app.inject({ method: 'POST', url, headers, payload: command });
      expect([401,403]).toContain(response.statusCode);
    }
    expect(f.store.events(f.projectId, 0).filter(e => e.type === 'validation.updated')).toHaveLength(0);
    const accepted = await f.app.inject({ method: 'POST', url, headers: f.headers, payload: command });
    expect(accepted.statusCode).toBe(200); expect(await promise).toEqual(accepted.json());
    expect((await f.app.inject({ method: 'POST', url, headers: f.headers, payload: command })).json()).toEqual(accepted.json());
    expect((await f.app.inject({ method: 'POST', url, headers: f.headers, payload: { ...command, runtimeEpoch: 2 } })).statusCode).toBe(409);
    expect((await f.app.inject({ method: 'POST', url, headers: f.headers, payload: { ...command, commandId: 'late' } })).statusCode).toBe(409);
  } finally { await f.close(); }
});

it.each([null, [], {}, { ...registration, runtimeEpoch: null }, { ...registration, runtimeEpoch: '1' }, { ...registration, runtimeEpoch: -1 },
  { ...registration, engineVersion: 'wrong' }, { ...registration, sampleManifestVersion: 'wrong' }, { ...registration, owner: 'forged' },
])('rejects runtime HTTP schema case %# without granting a lease', async payload => {
  const f = await validationHttpFixture();
  try {
    const response = await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: { ...f.headers, 'content-type': 'application/json' }, payload: JSON.stringify(payload) });
    expect(response.statusCode).toBe(400); expect(response.json().error.code).toBe('VALIDATION_FAILED');
  } finally { await f.close(); }
});

it('rejects forged result schema, identity, project/run substitution and fake prepare audioHealth over HTTP', async () => {
  const f = await validationHttpFixture();
  try {
    const runtime = (await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers, payload: registration })).json();
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    const url = `/api/validations/${assignment.validationId}/result`; const valid = result(assignment);
    const cases: [unknown, number][] = [
      [null,400], [[],400], [{},400], [{ ...valid, runtimeEpoch: null },400], [{ ...valid, runtimeEpoch: 2 },409],
      [{ ...valid, codeHash: 'a'.repeat(64) },409], [{ ...valid, engineVersion: 'wrong' },409], [{ ...valid, sampleManifestVersion: 'wrong' },409],
      [{ ...valid, projectId: f.projectId },400], [{ ...valid, runId: f.run.id },400],
      [{ ...valid, checks: { ...valid.checks, syntax: { status: 'success' } } },400],
      [{ ...valid, checks: { ...valid.checks, audioHealth: { status: 'passed' } } },400],
      [{ ...valid, checks: { ...valid.checks, syntax: { status: 'passed', message: 'ş'.repeat(1025) } } },400],
    ];
    for (const [payload, status] of cases) {
      const response = await f.app.inject({ method: 'POST', url, headers: { ...f.headers, 'content-type': 'application/json' }, payload: JSON.stringify(payload) });
      expect(response.statusCode).toBe(status);
    }
    f.state.save({ ...f.run, status: 'completed' });
    expect((await f.app.inject({ method: 'POST', url, headers: f.headers, payload: valid })).statusCode).toBe(409);
    expect((await promise).checks.runtime.status).toBe('stale');
  } finally { await f.close(); }
});

it('real HTTP/SSE reconnect on assigned test port replays one assignment/result and command receipt', async () => {
  const f = await validationHttpFixture();
  try {
    await f.app.listen({ host: '127.0.0.1', port });
    const bootstrap = await fetch(`${origin}/api/session`);
    const cookie = bootstrap.headers.get('set-cookie')!.split(';')[0]; const csrf = (await bootstrap.json()).csrfToken;
    const headers = { cookie, origin, 'x-csrf-token': csrf, 'content-type': 'application/json' };
    const registered = await fetch(`${origin}/api/runtimes`, { method: 'POST', headers, body: JSON.stringify(registration) });
    expect(registered.status).toBe(201); const runtime = await registered.json();
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    async function read(after: number, until: string) {
      const controller = new AbortController();
      const stream = await fetch(`${origin}/api/projects/${f.projectId}/events`, { headers: { cookie, 'Last-Event-ID': String(after) }, signal: controller.signal });
      expect(stream.status).toBe(200);
      const reader = stream.body!.getReader(); const decoder = new TextDecoder(); let text = '';
      while (!text.includes(until)) text += decoder.decode((await reader.read()).value);
      const events = text.split('\n').filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)) as AppEvent);
      controller.abort(); await reader.cancel().catch(() => {}); return events;
    }
    const first = await read(0, 'validation.requested'); const after = first.at(-1)!.seq;
    const command = result(assignment); const url = `${origin}/api/validations/${assignment.validationId}/result`;
    const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(command) });
    expect(response.status).toBe(200); const receipt = await response.json(); expect(await promise).toEqual(receipt);
    const second = await read(after, 'validation.updated');
    expect(second.map(e => e.type)).toEqual(['validation.updated']); expect(second[0].seq).toBeGreaterThan(after);
    expect((await (await fetch(url, { method: 'POST', headers, body: JSON.stringify(command) })).json())).toEqual(receipt);
    expect(f.store.events(f.projectId, 0).filter(e => e.type === 'validation.updated')).toHaveLength(1);
  } finally { await f.close(); }
});
