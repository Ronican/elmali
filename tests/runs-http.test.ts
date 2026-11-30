import { afterEach, expect, it } from 'vitest';
import type { AppEvent } from '../shared/types.ts';
import { candidate, host, origin, port, runsFixture } from './runs-fixture.ts';
import { CodexError } from '../server/codex-transport.ts';
import { createStore, StoreError } from '../server/store.ts';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function fixture(timeout?: number) { const f = await runsFixture(timeout); cleanups.push(() => f.close()); return f; }
async function preparedReview() {
  const f = await fixture();
  const runtimeId = (await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers,
    payload: { commandId: 'prepared-runtime', runtimeEpoch: 0, engineVersion: f.product.engineVersion, sampleManifestVersion: f.product.sampleManifest.version } })).json().runtimeId;
  const id = (await f.start({ mode: 'standard', runtimeId })).json().runId;
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  const request = f.store.getProject(f.projectId).validationRequests[0].data;
  const response = await f.app.inject({ method: 'POST', url: `/api/validations/${request.validationId}/result`, headers: f.headers, payload: {
    commandId: 'prepared-validation', assignedRuntimeId: request.assignedRuntimeId, runtimeEpoch: request.runtimeEpoch, codeHash: request.codeHash,
    engineVersion: request.engineVersion, sampleManifestVersion: request.sampleManifestVersion,
    checks: { syntax: { status: 'passed' }, runtime: { status: 'passed' }, sample: { status: 'passed' }, audioHealth: { status: 'not_run' } } } });
  expect(response.statusCode).toBe(200); await new Promise(resolve => setImmediate(resolve));
  expect(f.service.state.get(id).status).toBe('running');
  const childId = f.service.state.get(id).providerIds.childThreadIds![0];
  expect(childId).toBe('thread-2');
  return { f, id, childId };
}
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
  const f = await fixture(); await f.app.listen({ host: '127.0.0.1', port });
  const response = await f.start();
  async function read(after: number) {
    const controller = new AbortController();
    const stream = await fetch(`${origin}/api/projects/${f.projectId}/events`, { headers: { host, cookie: f.headers.cookie, 'Last-Event-ID': String(after) }, signal: controller.signal });
    expect(stream.status).toBe(200);
    const target = f.store.getProject(f.projectId).lastSeq;
    const reader = stream.body!.getReader(); const decoder = new TextDecoder(); let text = ''; const events: AppEvent[] = [];
    while ((events.at(-1)?.seq ?? after) < target) {
      text += decoder.decode((await reader.read()).value, { stream: true });
      let end: number;
      while ((end = text.indexOf('\n\n')) >= 0) {
        const frame = text.slice(0, end); text = text.slice(end + 2);
        for (const line of frame.split('\n')) if (line.startsWith('data: ')) events.push(JSON.parse(line.slice(6)) as AppEvent);
      }
    }
    controller.abort(); await reader.cancel().catch(() => {}); return events;
  }
  const first = await read(0); const after = first.at(-1)!.seq;
  f.provider.emit({ type: 'delta', itemId: 'item', text: 'hello' });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  await new Promise(resolve => setImmediate(resolve));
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
  const reviewInput = JSON.parse(f.provider.prompts[1]);
  expect(reviewInput.stage).toBe('PREPARE_ONLY');
  expect(reviewInput.instruction).toContain('before any user-authorized Play or musical listening');
  expect(reviewInput.instruction).toContain('Missing audioHealth or musical listening is expected at this stage and must not itself trigger code repair');
  expect(reviewInput.instruction).toContain('Candidate explanation was authored before these preparation checks');
  expect(reviewInput.instruction).toContain('Concrete code or user-request violations remain blocking');
  expect(reviewInput.instruction).toContain('Do not claim musical quality');
  expect(reviewInput.validation.checks.audioHealth.status).toBe('not_run');
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ summary: 'İstek ve katman kısıtları karşılandı.', issues: [] }) }, run.providerIds.childThreadIds![0]);
  await new Promise(resolve => setImmediate(resolve));
  const snapshot = f.store.getProject(f.projectId);
  expect(snapshot.runs[0].status).toBe('completed');
  expect(snapshot.proposals).toHaveLength(1);
  expect(snapshot.tasks).toContainEqual(expect.objectContaining({ data: expect.objectContaining({ name: 'Bağımsız inceleme', status: 'completed', threadId: 'thread-2', turnId: 'turn-2', result: 'İstek ve katman kısıtları karşılandı.' }) }));
});
it('run receipt replays after runtime lease expires while new commands reject expired runtime', async () => {
  const { vi } = await import('vitest'); vi.useFakeTimers({ toFake: ['Date','setTimeout','clearTimeout'] });
  const f = await fixture();
  try {
    const registered = await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers,
      payload: { commandId: 'runtime', runtimeEpoch: 0, engineVersion: f.product.engineVersion, sampleManifestVersion: f.product.sampleManifest.version } });
    expect(registered.statusCode).toBe(201);
    const runtimeId = registered.json().runtimeId;
    const started = await f.start({ runtimeId }); expect(started.statusCode).toBe(202);
    await vi.advanceTimersByTimeAsync(46_000);
    expect((await f.start({ runtimeId })).json()).toEqual(started.json());
    expect(f.provider.starts).toBe(1);
    expect((await f.start({ commandId: 'new-expired', runtimeId })).statusCode).toBe(409);
  } finally { vi.useRealTimers(); }
});
it('unsupported explicit duration fails with visible scope explanation and no provider turn', async () => {
  const f = await fixture(); const response = await f.start({ message: 'techno 120 seconds' });
  await new Promise(resolve => setImmediate(resolve));
  const run = f.service.state.get(response.json().runId);
  expect(run.status).toBe('failed'); expect(f.provider.starts).toBe(0);
  expect(f.store.getProject(f.projectId).messages.at(-1)?.content).toContain('30–90');
});
it('edit without duration inherits accepted revision while unaccepted duration cannot change working scope', async () => {
  const f = await fixture();
  f.store.commitRevision(f.projectId, { commandId: 'accepted30', code: 'original', origin: 'manual', expectedVersion: 0, durationSeconds: 30 });
  const response = await f.start({ message: 'less bass', expectedDraftVersion: 1 });
  expect(response.statusCode).toBe(202);
  expect(JSON.parse(f.provider.prompts[0]).composition.brief.durationSeconds).toBe(30);
  expect(f.service.state.get(response.json().runId).durationSeconds).toBe(30);
});
it('Standard review cancellation during child start retains global foreground and late outputs cannot write', async () => {
  const f = await fixture(); const started = await f.start({ mode: 'standard' }); const id = started.json().runId;
  let finish!: () => void; f.provider.startGate = new Promise(resolve => { finish = resolve; });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  await new Promise(resolve => setImmediate(resolve));
  const childId = f.service.state.get(id).providerIds.childThreadIds![0];
  const cancelled = f.service.cancel(id, { commandId: 'cancel-child-race' });
  expect((await f.start({ commandId: 'overlap-child' })).json().error.code).toBe('RUN_ACTIVE');
  f.provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"late","issues":[]}' }, childId);
  finish(); await cancelled;
  expect(f.provider.cancelled).toEqual(expect.arrayContaining(['thread', childId]));
  expect(f.store.events(f.projectId).filter(event => event.type === 'task.updated' && event.data.threadId === childId).at(-1)).toMatchObject({ data: { status: 'cancelled', turnId: 'turn-2' } });
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
  const seq = f.store.getProject(f.projectId).lastSeq;
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  expect(f.store.getProject(f.projectId).lastSeq).toBe(seq);
});
it('cancel during child thread creation durably settles the queued task after native cleanup', async () => {
  const f = await fixture(); const started = await f.start({ mode: 'standard' }); const id = started.json().runId;
  let finishThread!: (id: string) => void;
  f.provider.startThread = () => new Promise(resolve => { finishThread = resolve; });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  const queued = f.store.getProject(f.projectId).tasks.find(event => event.data.taskId !== id)!;
  const cancelled = f.service.cancel(id, { commandId: 'queued-child-cancel' });
  try {
    expect(f.store.getProject(f.projectId).tasks.find(event => event.data.taskId === queued.data.taskId)?.data.status).toBe('queued');
    expect((await f.start({ commandId: 'queued-overlap' })).json().error.code).toBe('RUN_ACTIVE');
  } finally { finishThread('late-child'); await cancelled; }
  expect(f.store.events(f.projectId).filter(event => event.type === 'task.updated' && event.data.taskId === queued.data.taskId).at(-1)).toMatchObject({ data: { status: 'cancelled', threadId: 'late-child' } });
  expect(f.provider.cancelled).toContain('late-child');
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
});
it('child question has its own public identity and globally pauses parent and child native timers', async () => {
  const f = await fixture(); const start = await f.start({ mode: 'standard' }); const id = start.json().runId;
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  const childId = f.service.state.get(id).providerIds.childThreadIds![0];
  f.provider.emit({ type: 'input', request: { requestId: 'same-native-request', kind: 'question', prompt: 'keep bass?' }, questions: [{ id: 'bass', question: 'keep bass?', options: [] }] }, childId);
  const requestId = f.service.state.get(id).inputRequest!.requestId;
  expect(requestId).not.toBe('same-native-request');
  expect(f.provider.paused).toEqual(expect.arrayContaining(['thread', childId]));
  f.service.input(id, { commandId: 'answer-child', requestId, response: { bass: ['yes'] } });
  expect(f.provider.answers.at(-1)).toEqual({ bass: ['yes'] });
  expect(f.provider.resumed).toEqual(expect.arrayContaining(['thread', childId]));
  f.provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"bass preserved","issues":[]}' }, childId);
  await new Promise(resolve => setImmediate(resolve));
  expect(f.service.state.get(id).status).toBe('completed');
});
it.each(['RATE_LIMITED','AUTH_REQUIRED'])('typed child %s failure cancels all work without candidate repair', async code => {
  const f = await fixture(); const response = await f.start({ mode: 'standard' });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  const child = f.service.state.get(response.json().runId).providerIds.childThreadIds![0];
  f.provider.emit({ type: 'finished', status: 'failed', text: '', reason: code }, child);
  await new Promise(resolve => setImmediate(resolve));
  expect(f.service.state.get(response.json().runId)).toMatchObject({ status: 'failed', finishReason: code, foregroundHeld: false });
  expect(f.provider.starts).toBe(2); expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
});
it('assigned browser failure repairs new hash once and unavailable browser never becomes a syntax error', async () => {
  const f = await fixture();
  const runtime = (await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers,
    payload: { commandId: 'runtime-validation', runtimeEpoch: 0, engineVersion: f.product.engineVersion, sampleManifestVersion: f.product.sampleManifest.version } })).json();
  const start = await f.start({ runtimeId: runtime.runtimeId, message: 'techno 30 seconds' });
  const submit = async (failed: boolean, commandId: string) => {
    const request = f.store.getProject(f.projectId).validationRequests.at(-1)!.data;
    expect(request.durationSeconds).toBe(30);
    const response = await f.app.inject({ method: 'POST', url: `/api/validations/${request.validationId}/result`, headers: f.headers,
      payload: { commandId, assignedRuntimeId: request.assignedRuntimeId, runtimeEpoch: request.runtimeEpoch, codeHash: request.codeHash,
        engineVersion: request.engineVersion, sampleManifestVersion: request.sampleManifestVersion,
        checks: { syntax: { status: failed ? 'failed' : 'passed', message: failed ? 'Syntax: missing closing bracket' : 'ok' }, runtime: { status: failed ? 'not_run' : 'passed' }, sample: { status: 'passed' }, audioHealth: { status: 'not_run' } } } });
    expect(response.statusCode).toBe(200); await new Promise(resolve => setImmediate(resolve)); return request;
  };
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  const first = await submit(true, 'first-validation');
  expect(f.provider.starts).toBe(2); expect(f.provider.prompts[1]).toContain('missing closing bracket');
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ ...JSON.parse(candidate), code: 'note("d2").s("sine")' }) });
  await new Promise(resolve => setImmediate(resolve)); const next = await submit(false, 'second-validation');
  expect(next.codeHash).not.toBe(first.codeHash);
  expect(f.service.state.get(start.json().runId).status).toBe('completed');
  expect(f.store.getProject(f.projectId).draft.version).toBe(0);
});
it('full 50-message constraints and exact durable rejection/preferences reach the production HTTP prompt', async () => {
  const f = await fixture();
  for (let i = 0; i < 50; i++) f.store.appendMessage(f.projectId, { commandId: `history-${i}`, role: 'user', content: i === 0 ? 'kick ve tempo koru; hi-hat değiştirme' : `normal historical message ${i}`, sourceIds: [] });
  await f.start({ message: 'more hi-hat' });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  const proposal = f.store.getProject(f.projectId).proposals[0];
  await f.app.inject({ method: 'POST', url: `/api/proposals/${proposal.id}/decisions`, headers: f.headers,
    payload: { commandId: 'reject-preference', action: 'reject_all', expectedDraftVersion: 0, expectedProposalVersion: 0 } });
  const next = await f.start({ commandId: 'next-context', message: 'less bass' }); expect(next.statusCode).toBe(202);
  const prompt = JSON.parse(f.provider.prompts.at(-1)!);
  expect(prompt.composition.brief.constraints.map((item: { text: string }) => item.text.trim())).toEqual(expect.arrayContaining(['kick ve tempo koru', 'hi-hat değiştirme']));
  expect(prompt.composition.brief.preserve.map((text: string) => text.trim())).toEqual(expect.arrayContaining(['kick ve tempo koru', 'hi-hat değiştirme']));
  expect(prompt.composition.projectPreferences.decisions[0]).toMatchObject({ intent: 'more hi-hat', applied: false, action: 'reject_all' });
  // The raw decision log is not resent; the bounded projection above carries the durable decision.
  expect(prompt).not.toHaveProperty('decisions');
  expect(f.service.state.get(next.json().runId).compositionInput!.briefInput.messages.length).toBe(52);
});
it.each(['sourceIds','samples'] as const)('live candidate %s must stay in selected inventory through every repair', async field => {
  const f = await fixture(); await f.start();
  const invalid = JSON.stringify({ ...JSON.parse(candidate), [field]: ['invented'] });
  f.provider.emit({ type: 'finished', status: 'completed', text: invalid }); await new Promise(resolve => setImmediate(resolve));
  f.provider.emit({ type: 'finished', status: 'completed', text: invalid }); await new Promise(resolve => setImmediate(resolve));
  expect(f.provider.starts).toBe(2); expect(f.store.getProject(f.projectId).runs[0]).toMatchObject({ status: 'failed', finishReason: 'VALIDATION_FAILED' });
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
});
it.each((['global', 'native-child', 'native-parent', 'native-child-start', 'native-parent-start'] as const).flatMap(ordering =>
  [true, false].map(validated => ({ ordering, validated }))))('deadline during review ($ordering first, validated=$validated) offers only previously browser-validated candidate', async ({ ordering, validated }) => {
  const { vi } = await import('vitest'); vi.useFakeTimers({ toFake: ['Date','setTimeout','clearTimeout'] });
  const scheduled = vi.spyOn(globalThis, 'setTimeout');
  const f = await fixture();
  try {
    let runtimeId: string | undefined;
    if (validated) runtimeId = (await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers,
      payload: { commandId: 'budget-runtime', runtimeEpoch: 0, engineVersion: f.product.engineVersion, sampleManifestVersion: f.product.sampleManifest.version } })).json().runtimeId;
    let finishStart!: () => void;
    if (ordering === 'native-parent-start') f.provider.startGate = new Promise(resolve => { finishStart = resolve; });
    const start = await f.start({ mode: 'standard', ...(runtimeId ? { runtimeId } : {}) }); const id = start.json().runId;
    if (ordering === 'native-parent-start') f.provider.startGate = undefined;
    const draft = f.store.getProject(f.projectId).draft;
    const globalExpiry = scheduled.mock.calls.find(([, delay]) => delay === 180_000)![0] as () => void;
    if (ordering === 'native-child-start') f.provider.startGate = new Promise(resolve => { finishStart = resolve; });
    f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
    if (validated) {
      const request = f.store.getProject(f.projectId).validationRequests[0].data;
      await f.app.inject({ method: 'POST', url: `/api/validations/${request.validationId}/result`, headers: f.headers, payload: {
        commandId: 'budget-validation', assignedRuntimeId: request.assignedRuntimeId, runtimeEpoch: request.runtimeEpoch, codeHash: request.codeHash,
        engineVersion: request.engineVersion, sampleManifestVersion: request.sampleManifestVersion,
        checks: { syntax: { status: 'passed' }, runtime: { status: 'passed' }, sample: { status: 'passed' }, audioHealth: { status: 'not_run' } } } });
      await new Promise(resolve => setImmediate(resolve));
    }
    expect(f.service.state.get(id).providerIds.childThreadIds).toHaveLength(1);
    const reviewInput = JSON.parse(f.provider.prompts[1]);
    expect(reviewInput.stage).toBe('PREPARE_ONLY');
    expect(reviewInput.validation.checks.audioHealth.status).toBe('not_run');
    if (validated) for (const check of ['syntax','runtime','sample']) expect(reviewInput.validation.checks[check].status).toBe('passed');
    expect(reviewInput.candidate.explanation).toBe(JSON.parse(candidate).explanation);
    let finishCancel!: () => void;
    f.provider.cancelGate = new Promise(resolve => { finishCancel = resolve; });
    const childId = f.service.state.get(id).providerIds.childThreadIds![0];
    const childTask = () => f.store.getProject(f.projectId).tasks.find(event => event.data.threadId === childId)!;
    try {
      if (ordering === 'global') await vi.advanceTimersByTimeAsync(180_000);
      else {
        // Move the clock without dispatching timers: native expiry wins deterministically.
        vi.setSystemTime(Date.parse(f.service.state.get(id).deadline));
        if (ordering === 'native-child-start' || ordering === 'native-parent-start') { f.provider.startError = new CodexError('BUDGET_EXCEEDED'); finishStart(); }
        else f.provider.emit({ type: 'finished', status: 'failed', text: '', reason: 'BUDGET_EXCEEDED' }, ordering === 'native-child' ? childId : 'thread');
      }
      await new Promise(resolve => setImmediate(resolve));
      expect(f.service.state.get(id)).toMatchObject({ status: validated ? 'completed' : 'failed', foregroundHeld: true });
      const childFailed = ordering === 'native-child' || ordering === 'native-child-start';
      expect(childTask().data.status).toBe(childFailed ? 'failed' : 'running');
      expect((await f.start({ commandId: 'budget-cleanup-overlap' })).json().error.code).toBe('RUN_ACTIVE');
      const seq = f.store.getProject(f.projectId).lastSeq;
      globalExpiry();
      f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
      f.provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"late","issues":[]}' }, childId);
      expect(f.store.getProject(f.projectId).lastSeq).toBe(seq);
      f.provider.emit({ type: 'finished', status: 'interrupted', text: '' }, childId);
    } finally { finishCancel(); await new Promise(resolve => setImmediate(resolve)); }
    expect(f.service.state.get(id)).toMatchObject({ status: validated ? 'completed' : 'failed', finishReason: validated ? 'budget' : 'BUDGET_EXCEEDED', foregroundHeld: false });
    const rawChild = f.store.events(f.projectId).filter(event => event.type === 'task.updated' && event.data.taskId === childTask().data.taskId).at(-1)!;
    expect(rawChild).toMatchObject({ type: 'task.updated', runId: id, data: { status: ordering === 'native-child' || ordering === 'native-child-start' ? 'failed' : 'interrupted', threadId: childId,
      ...(ordering === 'native-child-start' ? {} : { turnId: 'turn-2' }) } });
    const reopened = createStore({ dataDir: f.dataDir });
    try {
      expect(reopened.getProject(f.projectId).tasks.find(event => event.data.taskId === childTask().data.taskId)).toEqual(rawChild);
      expect(reopened.getProject(f.projectId).runs[0]).toMatchObject({ status: validated ? 'completed' : 'failed', finishReason: validated ? 'budget' : 'BUDGET_EXCEEDED' });
      expect(reopened.getProject(f.projectId).proposals).toHaveLength(validated ? 1 : 0);
    } finally { reopened.close(); }
    const seq = f.store.getProject(f.projectId).lastSeq;
    globalExpiry();
    f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
    f.provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"late","issues":[]}' }, childId);
    expect(f.store.getProject(f.projectId).lastSeq).toBe(seq);
    expect(f.store.getProject(f.projectId).proposals).toHaveLength(validated ? 1 : 0);
    expect(f.store.getProject(f.projectId).draft).toEqual(draft);
    if (validated) expect(f.store.getProject(f.projectId).proposals[0].candidateCode).toBe(JSON.parse(candidate).code);
    expect(f.store.events(f.projectId).filter(event => event.type === 'run.finished')).toHaveLength(1);
    expect(f.store.events(f.projectId).filter(event => event.type === 'proposal.ready')).toHaveLength(validated ? 1 : 0);
    expect(f.provider.starts).toBe(2); expect(f.provider.cancelled).toEqual(expect.arrayContaining(['thread','thread-2']));
  } finally { scheduled.mockRestore(); vi.useRealTimers(); }
});
it.each((['AUTH_REQUIRED', 'RATE_LIMITED', 'PROVIDER_UNAVAILABLE'] as const).flatMap(code =>
  ['thread', 'thread-2'].map(threadId => ({ code, threadId }))))('validated candidate cannot turn $threadId $code into budget success', async ({ code, threadId }) => {
  const { vi } = await import('vitest'); vi.useFakeTimers({ toFake: ['Date','setTimeout','clearTimeout'] });
  try {
    const { f, id } = await preparedReview();
    vi.setSystemTime(Date.parse(f.service.state.get(id).deadline));
    f.provider.emit({ type: 'finished', status: 'failed', text: '', reason: code }, threadId);
    await new Promise(resolve => setImmediate(resolve));
    expect(f.service.state.get(id)).toMatchObject({ status: 'failed', finishReason: code, foregroundHeld: false });
    expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
    expect(f.provider.cancelled).toEqual(expect.arrayContaining(['thread', 'thread-2']));
    expect(f.provider.starts).toBe(2);
  } finally { vi.useRealTimers(); }
});
it.each(['global', 'repair-start', 'parent-completion', 'parent-budget'] as const)('concrete review issue invalidates budget fallback before %s', async expiry => {
  const { vi } = await import('vitest'); vi.useFakeTimers({ toFake: ['Date','setTimeout','clearTimeout'] });
  try {
    const { f, id, childId } = await preparedReview();
    if (expiry === 'repair-start') f.provider.startError = new CodexError('BUDGET_EXCEEDED');
    f.provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"Kick missing","issues":["Preserve kick layer"]}' }, childId);
    await new Promise(resolve => setImmediate(resolve));
    expect(f.provider.prompts.at(-1)).toContain('Preserve kick layer');
    if (expiry === 'global') await vi.advanceTimersByTimeAsync(180_000);
    else if (expiry !== 'repair-start') {
      vi.setSystemTime(Date.parse(f.service.state.get(id).deadline));
      f.provider.emit({ type: 'finished', status: expiry === 'parent-completion' ? 'completed' : 'failed', text: candidate, reason: 'BUDGET_EXCEEDED' });
    }
    await new Promise(resolve => setImmediate(resolve));
    expect(f.service.state.get(id)).toMatchObject({ status: 'failed', finishReason: 'BUDGET_EXCEEDED', foregroundHeld: false });
    const reopened = createStore({ dataDir: f.dataDir });
    try {
      const snapshot = reopened.getProject(f.projectId);
      expect(snapshot.proposals).toHaveLength(0); expect(snapshot.draft.version).toBe(0);
      expect(snapshot.runs[0]).toMatchObject({ status: 'failed', finishReason: 'BUDGET_EXCEEDED', foregroundHeld: false });
      expect(snapshot.tasks.find(event => event.data.threadId === childId)).toMatchObject({ data: { status: 'completed', result: 'Kick missing\nPreserve kick layer' } });
    } finally { reopened.close(); }
    expect(f.provider.starts).toBe(3);
  } finally { vi.useRealTimers(); }
});
it('review notes that need listening do not discard a validated candidate', async () => {
  const { f, id, childId } = await preparedReview();
  const review = f.provider.turns.find(turn => turn.threadId === childId)!;
  expect(review.options.outputSchema).toMatchObject({ properties: { notes: { type: 'array' } }, required: expect.arrayContaining(['notes']) });

  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ summary: 'Kısıtlar karşılandı.', issues: [], notes: ['Piyano yükselişi dinlenerek doğrulanmalı.'] }) }, childId);
  await new Promise(resolve => setImmediate(resolve));

  expect(f.service.state.get(id)).toMatchObject({ status: 'completed', foregroundHeld: false });
  expect(f.provider.prompts.some(prompt => prompt.startsWith('Repair'))).toBe(false);
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(1);
  expect(f.store.getProject(f.projectId).tasks.find(event => event.data.threadId === childId)).toMatchObject({ data: { status: 'completed', result: 'Kısıtlar karşılandı.\nNot: Piyano yükselişi dinlenerek doğrulanmalı.' } });
});
it('Standard review issues use at most two children and two repair turns', async () => {
  const f = await fixture(); const start = await f.start({ mode: 'standard' }); const id = start.json().runId;
  for (let index = 0; index < 2; index++) {
    f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
    const childId = f.service.state.get(id).providerIds.childThreadIds!.at(-1)!;
    f.provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"Constraint missing","issues":["Preserve kick layer"]}' }, childId);
    await new Promise(resolve => setImmediate(resolve));
    expect(f.provider.prompts.at(-1)).toContain('Preserve kick layer');
    expect(f.store.events(f.projectId).filter(event => event.type === 'task.updated' && event.data.threadId === childId).at(-1)).toMatchObject({ data: { status: 'completed', result: 'Constraint missing\nPreserve kick layer' } });
  }
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  expect(f.service.state.get(id).status).toBe('completed');
  expect(f.service.state.get(id).providerIds.childThreadIds).toHaveLength(2);
  expect(f.provider.starts).toBe(5); expect(f.provider.threadCount).toBe(3);
  const reopened = createStore({ dataDir: f.dataDir });
  try {
    expect(reopened.getProject(f.projectId).tasks.filter(event => event.data.taskId !== id)).toHaveLength(2);
    expect(reopened.getProject(f.projectId).tasks.filter(event => event.data.taskId !== id).map(event => event.data.result)).toEqual(['Constraint missing\nPreserve kick layer', 'Constraint missing\nPreserve kick layer']);
  } finally { reopened.close(); }
});
it('completed first child survives native cancellation of a later review', async () => {
  const f = await fixture(); const started = await f.start({ mode: 'standard' }); const id = started.json().runId;
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  f.provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"Kick missing","issues":["Preserve kick"]}' }, 'thread-2');
  await new Promise(resolve => setImmediate(resolve));
  const completed = f.store.getProject(f.projectId).tasks.find(event => event.data.threadId === 'thread-2')!;
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  await f.service.cancel(id, { commandId: 'cancel-later-review' });
  const reopened = createStore({ dataDir: f.dataDir });
  try {
    const tasks = reopened.getProject(f.projectId).tasks;
    expect(tasks.find(event => event.data.threadId === 'thread-2')).toEqual(completed);
    expect(tasks.find(event => event.data.threadId === 'thread-3')?.data.status).toBe('cancelled');
    expect(reopened.events(f.projectId).filter(event => event.type === 'task.updated' && event.data.threadId === 'thread-2').at(-1)).toEqual(completed);
  } finally { reopened.close(); }
});
it('early completion cannot release foreground before original parent start acknowledgment', async () => {
  const f = await fixture(); let finish!: () => void;
  f.provider.startGate = new Promise(resolve => { finish = resolve; });
  const start = await f.start(); const id = start.json().runId;
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
  await new Promise(resolve => setImmediate(resolve));
  expect(f.service.state.get(id).status).toBe('completed');
  expect(f.service.state.get(id).foregroundHeld).toBe(true);
  expect((await f.start({ commandId: 'overlap-early' })).json().error.code).toBe('RUN_ACTIVE');
  finish(); await new Promise(resolve => setImmediate(resolve));
  expect(f.service.state.get(id).foregroundHeld).toBe(false);
});
it('one child cancellation failure still awaits every other native cancellation before foreground release', async () => {
  const f = await fixture(); const started = await f.start({ mode: 'standard' }); const id = started.json().runId;
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
  let finish!: () => void; const gate = new Promise<void>(resolve => { finish = resolve; });
  let finishClose!: () => void; const closeGate = new Promise<void>(resolve => { finishClose = resolve; });
  f.provider.close = async () => { await closeGate; };
  f.provider.cancel = async threadId => { if (threadId === 'thread-2') throw new Error('fixture cancellation failure'); await gate; };
  const cancelled = f.service.cancel(id, { commandId: 'partial-cleanup-failure' });
  await new Promise(resolve => setImmediate(resolve));
  try {
    expect(f.service.state.get(id).foregroundHeld).toBe(true);
    expect(f.store.getProject(f.projectId).tasks.find(event => event.data.threadId === 'thread-2')?.data.status).toBe('running');
    finish(); await new Promise(resolve => setImmediate(resolve));
    expect(f.service.state.get(id).foregroundHeld).toBe(true);
    expect(f.store.events(f.projectId).filter(event => event.type === 'task.updated' && event.data.threadId === 'thread-2').at(-1)).toMatchObject({ data: { status: 'running' } });
  } finally { finish(); finishClose(); await cancelled; }
  expect(f.service.state.get(id).foregroundHeld).toBe(false);
  expect(f.store.events(f.projectId).filter(event => event.type === 'task.updated' && event.data.threadId === 'thread-2').at(-1)).toMatchObject({ data: { status: 'cancelled' } });
});
it('full bounded draft reaches prompt once per snapshot without inflating durable project brief', async () => {
  const f = await fixture(); const code = '// synthetic draft\n' + 'x'.repeat(250_000);
  f.store.writeDraft(f.projectId, { commandId: 'large-draft', code, expectedVersion: 0 });
  const start = await f.start({ message: 'techno preserve existing bass', expectedDraftVersion: 1 });
  expect(start.statusCode).toBe(202);
  expect(f.provider.starts).toBe(1);
  expect(JSON.parse(f.provider.prompts[0]).composition.brief.currentDraft.code).toBe(code);
  expect(Buffer.byteLength(f.store.getProject(f.projectId).project.brief)).toBeLessThanOrEqual(32 * 1024);
  expect(f.store.getProject(f.projectId).project.brief).not.toContain(code);
});
it.each(['120s', '2 minutes', '-30 seconds'])('unsupported explicit duration %s cannot silently become60s', async duration => {
  const f = await fixture(); await f.start({ message: `techno ${duration}` });
  expect(f.provider.starts).toBe(0);
  expect(f.store.getProject(f.projectId).runs[0].status).toBe('failed');
  expect(f.store.getProject(f.projectId).messages.at(-1)?.content).toContain('30–90');
});
it('assigned browser unavailable timeout saves unvalidated text without a code repair', async () => {
  const { vi } = await import('vitest'); vi.useFakeTimers({ toFake: ['Date','setTimeout','clearTimeout'] });
  const f = await fixture();
  try {
    const runtimeId = (await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers,
      payload: { commandId: 'unavailable-runtime', runtimeEpoch: 0, engineVersion: f.product.engineVersion, sampleManifestVersion: f.product.sampleManifest.version } })).json().runtimeId;
    const start = await f.start({ runtimeId });
    f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await new Promise(resolve => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(5001);
    expect(f.service.state.get(start.json().runId).status).toBe('completed');
    expect(f.provider.starts).toBe(1);
    expect(f.store.getProject(f.projectId).validations[0].checks.syntax.status).toBe('unavailable');
    expect(f.store.getProject(f.projectId).draft.version).toBe(0);
  } finally { vi.useRealTimers(); }
});

it('repair turn sends only the concrete repair instruction to the session that already holds the context', async () => {
  const f = await fixture(); await f.start();

  f.provider.emit({ type: 'finished', status: 'completed', text: 'invalid JSON' }); await new Promise(resolve => setImmediate(resolve));

  expect(f.provider.turns[1].threadId).toBe(f.provider.turns[0].threadId);
  expect(f.provider.prompts[1]).toContain('Aday JSON geçersiz');
  expect(f.provider.prompts[1]).not.toContain('"composition"');
  expect(Buffer.byteLength(f.provider.prompts[1])).toBeLessThan(4096);
});
it('review child receives only the request, constraints, candidate and checks', async () => {
  const { f } = await preparedReview();

  const review = JSON.parse(f.provider.prompts[1]);

  expect(review.snapshot).toEqual({ message: 'techno', code: '' });
  expect(review.brief).toEqual(expect.objectContaining({ constraints: expect.any(Array), preserve: expect.any(Array), durationSeconds: expect.any(Number) }));
  expect(review.candidate.code).toEqual(expect.any(String));
  expect(review.validation.checks.syntax.status).toBe('passed');
  expect(review).not.toHaveProperty('composition');
  expect(review).not.toHaveProperty('decisions');
  expect(Buffer.byteLength(f.provider.prompts[1])).toBeLessThan(Buffer.byteLength(f.provider.prompts[0]) / 3);
});
it('composition sends the fixed product context as identical stable instructions, not inside the request', async () => {
  const first = await fixture(); await first.start();
  const second = await fixture(); await second.start({ message: 'sıcak piyano akorları olan bir parça' });

  const [one, two] = [first.provider.turns[0].options, second.provider.turns[0].options];

  expect(one.instructions).toEqual(expect.any(String));
  expect(two.instructions).toBe(one.instructions);
  const stable = JSON.parse(one.instructions!);
  expect(stable).toMatchObject({ skill: { version: first.product.skill!.version, text: first.product.skill!.text }, sampleManifest: first.product.sampleManifest, engineVersion: first.product.engineVersion });
  expect(stable.instruction).toContain('Return one complete Strudel candidate');
  const request = JSON.parse(one.input);
  expect(request).not.toHaveProperty('instruction');
  expect(request.composition).not.toHaveProperty('skill');
  expect(request.composition).not.toHaveProperty('sampleManifest');
  expect(request.composition.inventory).toEqual(expect.any(Object));
  const matched = JSON.parse(two.input).composition;
  expect(matched.skillReferences).toEqual(expect.any(String));
  expect(matched.skillReferences.length).toBeGreaterThan(0);
  expect(matched).not.toHaveProperty('skill');
  expect(stable.skill.text).not.toContain(matched.skillReferences);
});
it('Fast composition and repair ask for the fast tier; Standard turns do not', async () => {
  const { f } = await preparedReview();
  const fast = await fixture(); await fast.start();

  fast.provider.emit({ type: 'finished', status: 'completed', text: 'invalid JSON' }); await new Promise(resolve => setImmediate(resolve));

  expect(fast.provider.turns.map(turn => turn.options.tier)).toEqual(['fast', 'fast']);
  expect(f.provider.turns.map(turn => turn.options.tier)).toEqual([undefined, undefined]);
});
it('Fast composition and review turns use low effort; Standard composition keeps the provider default', async () => {
  const { f } = await preparedReview();
  const fast = await fixture(); await fast.start();

  expect(f.provider.turns[0].options.effort).toBeUndefined();
  expect(f.provider.turns[1].options.effort).toBe('low');
  expect(fast.provider.turns[0].options.effort).toBe('low');
});
