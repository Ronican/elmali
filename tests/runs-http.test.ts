import { afterEach, expect, it } from 'vitest';
import type { AppEvent } from '../shared/types.ts';
import { candidate, host, origin, runsFixture } from './runs-fixture.ts';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function fixture(timeout?: number) { const f = await runsFixture(timeout); cleanups.push(() => f.close()); return f; }
it('HTTP generation captures latest saved draft, retry starts once, candidate never writes draft and terminal snapshot persists', async () => {
  const f = await fixture(); const draft = f.store.writeDraft(f.projectId, { commandId: 'd', code: 'manual', expectedVersion: 0 });
  expect((await f.start()).statusCode).toBe(409); expect(f.provider.starts).toBe(0);
  const response = await f.start({ expectedDraftVersion: 1 }); expect(response.statusCode).toBe(202);
  expect((await f.start({ expectedDraftVersion: 1 })).json()).toEqual(response.json()); expect(f.provider.starts).toBe(1);
  expect((await f.start({ commandId: 'second', expectedDraftVersion: 1 })).json().error.code).toBe('RUN_ACTIVE');
  expect(JSON.parse(f.provider.prompts[0]).snapshot).toMatchObject({ code: 'manual', codeHash: draft.codeHash, draftVersion: 1 });
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate });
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
