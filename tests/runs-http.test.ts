import { afterEach, expect, it } from 'vitest';
import type { AppEvent } from '../shared/types.ts';
import { candidate, host, origin, runsFixture } from './runs-fixture.ts';
import { CodexError } from '../server/codex-transport.ts';
import { StoreError } from '../server/store.ts';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function fixture(timeout?: number) { const f = await runsFixture(timeout); cleanups.push(() => f.close()); return f; }
it('Fast repairs one invalid candidate through SQLite without children or draft changes', async () => {
  const f = await fixture(); const response = await f.start();
  const draft = f.store.getProject(f.projectId).draft;
  f.provider.emit({ type: 'finished', status: 'completed', text: 'invalid JSON' });
  await new Promise(resolve => setImmediate(resolve));
  expect(f.provider.starts).toBe(2);
  expect(f.service.state.get(response.json().runId).providerIds.childThreadIds ?? []).toHaveLength(0);
  expect(f.provider.prompts[1]).toContain('Aday JSON geçersiz');
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  await new Promise(resolve => setImmediate(resolve));
  expect(f.store.getProject(f.projectId).runs[0].status).toBe('completed');
  expect(f.store.getProject(f.projectId).draft).toEqual(draft);
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(1);
});
it('HTTP generation captures latest saved draft, retry starts once, candidate never writes draft and terminal snapshot persists', async () => {
  const f = await fixture(); const draft = f.store.writeDraft(f.projectId, { commandId: 'd', code: 'manual', expectedVersion: 0 });
  expect((await f.start()).statusCode).toBe(409); expect(f.provider.starts).toBe(0);
  const response = await f.start({ expectedDraftVersion: 1 }); expect(response.statusCode).toBe(202);
  expect((await f.start({ expectedDraftVersion: 1 })).json()).toEqual(response.json()); expect(f.provider.starts).toBe(1);
  expect((await f.start({ commandId: 'second', expectedDraftVersion: 1 })).json().error.code).toBe('RUN_ACTIVE');
  expect(JSON.parse(f.provider.prompts[0]).snapshot).toMatchObject({ code: 'manual', codeHash: draft.codeHash, draftVersion: 1 });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  await new Promise(resolve => setImmediate(resolve));
  const snapshot = f.store.getProject(f.projectId);
  expect(snapshot.draft).toEqual(draft); expect(snapshot.proposals[0]).toMatchObject({ candidateCode: JSON.parse(candidate).code, baseCode: 'manual' });
  expect(snapshot.runs[0].status).toBe('completed'); expect(snapshot.messages.at(-1)?.content).toBe(JSON.parse(candidate).explanation);
  const seq = snapshot.lastSeq;
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  f.provider.emit({ type: 'delta', text: 'late', itemId: 'item' });
  expect(f.store.getProject(f.projectId).lastSeq).toBe(seq);
});
it.each(['bad JSON', '{"code":"x","explanation":"ok","secret":"token"}', '{"code":"","explanation":"ok"}', JSON.stringify({ code: 'ş'.repeat(131073), explanation: 'ok' })])('invalid candidate fails safely without draft or proposal write', async text => {
  const f = await fixture(); const response = await f.start();
  f.provider.emit({ type: 'finished', status: 'completed', text });
  await new Promise(resolve => setImmediate(resolve));
  expect(f.provider.starts).toBe(2);
  f.provider.emit({ type: 'finished', status: 'completed', text });
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  const snapshot = f.store.getProject(f.projectId);
  expect(snapshot.runs[0]).toMatchObject({ status: 'failed', finishReason: 'VALIDATION_FAILED' });
  expect(snapshot.proposals).toHaveLength(0); expect(snapshot.draft.version).toBe(0);
  expect((await f.service.cancel(response.json().runId, { commandId: 'cancel' })).run.status).toBe('failed');
});
it('live question responses preserve identities, reject approval/default/foreign answers and never revive terminal work', async () => {
  const f = await fixture(); const response = await f.start(); const runId = response.json().runId;
  f.provider.emit({ type: 'input', request: { requestId: 'request', kind: 'question', prompt: 'tempo?' }, questions: [{ id: 'tempo', question: 'tempo?', options: ['128'] }] });
  expect(f.store.getProject(f.projectId).runs[0].inputRequest?.questions?.[0].id).toBe('tempo');
  const url = `/api/runs/${runId}/input`;
  const send = (payload: Record<string, unknown>) => f.app.inject({ method: 'POST', url, headers: f.headers, payload });
  expect((await send({ commandId: 'bad', requestId: 'request', response: { other: ['128'] } })).statusCode).toBe(400);
  const payload = { commandId: 'answer', requestId: 'request', response: { tempo: ['128'] } };
  expect((await send(payload)).statusCode).toBe(200); expect((await send(payload)).statusCode).toBe(200); expect(f.provider.answers).toHaveLength(1);
  f.provider.emit({ type: 'input', request: { requestId: 'permission', kind: 'permission', prompt: 'tool?' } });
  expect((await send({ commandId: 'grant', requestId: 'permission', response: 'approve' })).statusCode).toBe(400);
  await f.service.cancel(runId, { commandId: 'cancel' });
  expect((await send({ commandId: 'late', requestId: 'permission', response: 'decline' })).statusCode).toBe(409);
  expect(f.provider.answers).toHaveLength(1);
});
it('waiting provider loss and input timeout fail and release global foreground', async () => {
  for (const loss of [true, false]) {
    const f = await fixture(10); await f.start();
    f.provider.emit({ type: 'input', request: { requestId: 'request', kind: 'permission', prompt: 'tool?' } });
    if (loss) f.provider.emit({ type: 'finished', status: 'interrupted', reason: 'PROVIDER_UNAVAILABLE', text: '' });
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(f.store.getProject(f.projectId).runs[0]).toMatchObject({ status: 'failed', finishReason: loss ? 'PROVIDER_UNAVAILABLE' : 'INPUT_TIMEOUT' });
    expect(f.provider.answers).toHaveLength(0); expect((await f.start({ commandId: 'retry' })).statusCode).toBe(202);
  }
});
it('cancel during start retains foreground until native cleanup and rejects late candidate and child output', async () => {
  const f = await fixture(); let finishStart!: () => void; let finishCancel!: () => void;
  f.provider.startGate = new Promise(resolve => { finishStart = resolve; });
  f.provider.cancelGate = new Promise(resolve => { finishCancel = resolve; });
  const response = await f.start(); const id = response.json().runId;
  const run = f.service.state.get(id); run.providerIds.childThreadIds = ['child-a','child-b']; f.service.state.save(run);
  const cancelling = f.service.cancel(id, { commandId: 'cancel' });
  expect((await f.start({ commandId: 'overlap' })).json().error.code).toBe('RUN_ACTIVE');
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
  finishStart(); await new Promise(resolve => setImmediate(resolve));
  expect((await f.start({ commandId: 'overlap2' })).json().error.code).toBe('RUN_ACTIVE');
  finishCancel(); await cancelling;
  expect(f.provider.cancelled).toEqual(expect.arrayContaining(['thread','child-a','child-b']));
  expect((await f.start({ commandId: 'next' })).statusCode).toBe(202);
});
it('real localhost SSE disconnect/resume replays increasing seq once with no model restart', async () => {
  const f = await fixture(); await f.app.listen({ host: '127.0.0.1', port: 4311 });
  const response = await f.start();
  async function read(after: number) {
    const controller = new AbortController();
    const stream = await fetch(`${origin}/api/projects/${f.projectId}/events`, { headers: { host, cookie: f.headers.cookie, 'Last-Event-ID': String(after) }, signal: controller.signal });
    expect(stream.status).toBe(200);
    const reader = stream.body!.getReader(); const decoder = new TextDecoder(); let text = '';
    while (!text.includes('\ndata:')) text += decoder.decode((await reader.read()).value);
    const events = text.split('\n').filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)) as AppEvent);
    controller.abort(); await reader.cancel().catch(() => {}); return events;
  }
  const first = await read(0); const after = first.at(-1)!.seq;
  f.provider.emit({ type: 'delta', itemId: 'item', text: 'hello' });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  const resumed = await read(after);
  expect(resumed.every(event => event.seq > after)).toBe(true);
  expect(new Set(resumed.map(event => event.seq)).size).toBe(resumed.length);
  expect(resumed.at(-1)!.type).toBe('run.finished'); expect(f.provider.starts).toBe(1);
  expect((await f.app.inject({ method: 'POST', url: `/api/runs/${response.json().runId}/cancel`, headers: f.headers, payload: { commandId: 'terminal' } })).json().run.status).toBe('completed');
});
it('run HTTP boundaries reject malformed IDs/bodies, UTF8 limits, foreign origin and missing CSRF without generation', async () => {
  const f = await fixture(); const url = `/api/projects/${f.projectId}/runs`;
  const valid = { commandId: 'run', message: 'techno', mode: 'fast', expectedDraftVersion: 0 };
  for (const payload of [null, [], {}, { ...valid, unknown: true }, { ...valid, commandId: '../outside' }, { ...valid, message: 'ş'.repeat(16385) }, { ...valid, mode: 'deep' }, { ...valid, expectedDraftVersion: '0' }, { ...valid, message: '' }]) {
    const response = await f.app.inject({ method: 'POST', url, headers: { ...f.headers, 'content-type': 'application/json' }, payload: JSON.stringify(payload) });
    expect(response.statusCode).toBe(400); expect(response.json().error.code).toBe('VALIDATION_FAILED');
  }
  for (const headers of [{ ...f.headers, origin: 'null' }, { ...f.headers, host: 'evil:4311' }, { ...f.headers, 'x-csrf-token': '' }]) {
    expect((await f.app.inject({ method: 'POST', url, headers, payload: valid })).statusCode).toBe(403);
  }
  expect((await f.app.inject({ method: 'POST', url: '/api/projects/a%2Fb/runs', headers: f.headers, payload: valid })).statusCode).toBe(400);
  expect((await f.app.inject({ url: `/api/projects/${f.projectId}/events?after=-1`, headers: f.headers })).statusCode).toBe(400);
  expect((await f.app.inject({ url: `/api/projects/${f.projectId}/events?after=999999`, headers: f.headers })).statusCode).toBe(409);
  expect((await f.app.inject({ url: `/api/projects/${f.projectId}/events`, headers: { host } })).statusCode).toBe(401);
  expect(f.provider.starts).toBe(0); expect(f.store.getProject(f.projectId).runs).toHaveLength(0);
});
it('manual draft edit during provider work yields durable stale proposal; foreign turn is ignored and error details sanitized', async () => {
  const f = await fixture(); await f.start();
  f.store.writeDraft(f.projectId, { commandId: 'manual', code: 'my edit', expectedVersion: 0 });
  for (const listener of f.provider.listeners) listener({ type: 'finished', threadId: 'thread', turnId: 'foreign-turn', status: 'completed', text: candidate });
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  await new Promise(resolve => setImmediate(resolve));
  expect(f.store.getProject(f.projectId).proposals[0].status).toBe('stale'); expect(f.store.getProject(f.projectId).draft.code).toBe('my edit');
});
it('untrusted provider failure never exposes raw reason and command reuse conflicts', async () => {
  const f = await fixture(); const response = await f.start();
  expect((await f.start({ message: 'different' })).json().error.code).toBe('VERSION_CONFLICT');
  f.provider.emit({ type: 'finished', status: 'failed', text: '', reason: 'secret token and stack' });
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  const snapshot = f.store.getProject(f.projectId);
  expect(snapshot.runs[0]).toMatchObject({ status: 'failed', finishReason: 'PROVIDER_UNAVAILABLE' });
  expect(JSON.stringify(snapshot)).not.toContain('secret token');
  expect((await f.app.inject({ method: 'POST', url: `/api/runs/${response.json().runId}/input`, headers: f.headers, payload: { commandId: 'late', requestId: 'q', response: 'approve' } })).statusCode).toBe(409);
});
it('malformed provider question fails safely without persisting unbounded public input or answering', async () => {
  const f = await fixture(); await f.start();
  f.provider.emit({ type: 'input', request: { requestId: 'q', kind: 'question', prompt: 'tempo?' },
    questions: [{ id: 'q', question: 'ş'.repeat(16385), options: [] }] });
  await new Promise(resolve => setImmediate(resolve));
  expect(f.store.getProject(f.projectId).runs[0]).toMatchObject({ status: 'failed', finishReason: 'VALIDATION_FAILED' });
  expect(f.store.getProject(f.projectId).runs[0].inputRequest).toBeUndefined(); expect(f.provider.answers).toHaveLength(0);
});
it.each(['connect','start'] as const)('preserves sanitized typed %s failure code and releases foreground', async phase => {
  for (const code of ['RATE_LIMITED','BUDGET_EXCEEDED','AUTH_REQUIRED','VALIDATION_FAILED'] as const) {
    const f = await fixture();
    const error = code === 'VALIDATION_FAILED' ? new StoreError(400, code, 'Private context detail') : new CodexError(code);
    if (phase === 'connect') f.provider.connectError = error;
    else f.provider.startError = error;
    await f.start();
    expect(f.store.getProject(f.projectId).runs[0]).toMatchObject({ status: 'failed', finishReason: code, foregroundHeld: false });
    expect(JSON.stringify(f.store.getProject(f.projectId))).not.toContain('Private context detail');
    f.provider.connectError = undefined; f.provider.startError = undefined;
    expect((await f.start({ commandId: 'retry' })).statusCode).toBe(202);
  }
});
it('streams only public explanation and reconciles final explanation and citations', async () => {
  const f = await fixture(); await f.start();
  const raw = JSON.stringify({ code: 'SECRET_CODE', explanation: 'Parça "hazır"\nş', sourceIds: [], samples: [] });
  for (const text of raw.match(/.{1,3}/gs)!) f.provider.emit({ type: 'delta', itemId: 'item', text });
  const streamed = f.store.getProject(f.projectId).messages.at(-1)!.content;
  expect(streamed).toBe('Parça "hazır"\nş');
  expect(streamed).not.toContain('SECRET_CODE');
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ ...JSON.parse(raw), explanation: 'Son açıklama' }) });
  await new Promise(resolve => setImmediate(resolve));
  expect(f.store.getProject(f.projectId).messages.at(-1)!.content).toBe('Son açıklama');
});
it('one Fast active budget includes connect and repair; waiting input globally extends deadline', async () => {
  const { vi } = await import('vitest');
  vi.useFakeTimers({ toFake: ['Date','setTimeout','clearTimeout'] });
  const f = await fixture();
  try {
    const response = await f.start(); const id = response.json().runId;
    await vi.advanceTimersByTimeAsync(59_000);
    f.provider.emit({ type: 'input', request: { requestId: 'pause', kind: 'question', prompt: 'tempo?' }, questions: [{ id: 'tempo', question: 'tempo?', options: [] }] });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(f.service.state.get(id).status).toBe('waiting_input');
    f.service.input(id, { commandId: 'answer-pause', requestId: 'pause', response: { tempo: ['120'] } });
    f.provider.emit({ type: 'finished', status: 'completed', text: 'invalid' });
    await new Promise(resolve => setImmediate(resolve));
    expect(f.provider.starts).toBe(2);
    await vi.advanceTimersByTimeAsync(1001);
    expect(f.service.state.get(id)).toMatchObject({ status: 'failed', finishReason: 'BUDGET_EXCEEDED', metrics: { waitingMs: 120_000, activeMs: 60_000, wallMs: 180_000 } });
    expect(f.provider.starts).toBe(2);
  } finally { vi.useRealTimers(); }
});
it('Standard starts distinct actual review thread and merges bounded review before saving candidate', async () => {
  const f = await fixture(); const response = await f.start({ mode: 'standard' });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  await new Promise(resolve => setImmediate(resolve));
  const run = f.service.state.get(response.json().runId);
  expect(run.providerIds.childThreadIds).toHaveLength(1);
  expect(f.provider.turns[1].threadId).not.toBe(f.provider.turns[0].threadId);
  expect(f.provider.prompts[1]).toContain('independent');
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ summary: 'İstek ve katman kısıtları karşılandı.', issues: [] }) }, run.providerIds.childThreadIds![0]);
  await new Promise(resolve => setImmediate(resolve));
  const snapshot = f.store.getProject(f.projectId);
  expect(snapshot.runs[0].status).toBe('completed');
  expect(snapshot.proposals).toHaveLength(1);
  expect(snapshot.tasks).toContainEqual(expect.objectContaining({ data: expect.objectContaining({ name: 'Bağımsız inceleme', status: 'completed', threadId: 'thread-2', turnId: 'turn-2', result: 'İstek ve katman kısıtları karşılandı.' }) }));
});
