import { afterEach, expect, it, vi } from 'vitest';
import { candidate, runsFixture } from './runs-fixture.ts';
import { createStore } from '../server/store.ts';
import { parseGenerationResponse } from '../server/clarification.ts';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { vi.useRealTimers(); for (const close of cleanups.splice(0).reverse()) await close(); });
const settle = () => new Promise(resolve => setImmediate(resolve));
const clarification = {
  code: '', explanation: 'Birlikte yönünü seçelim.', sourceIds: [], samples: [],
  clarification: { prompt: 'Nasıl bir his arıyorsun?', questions: [
    { id: 'direction', question: 'Sıcak ve rahat mı, karanlık ve hareketli mi olsun?', options: ['Sıcak house', 'Karanlık techno', 'Sen seç'] },
  ] },
};
async function fixture(timeout?: number) {
  const f = await runsFixture(timeout); cleanups.push(() => f.close()); return f;
}
async function ask(f: Awaited<ReturnType<typeof fixture>>) {
  const id = (await f.start({ message: 'Birlikte bir müzik yapalım' })).json().runId;
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify(clarification) }); await settle();
  const run = f.service.state.get(id);
  expect(run.status).toBe('waiting_input');
  return { id, requestId: run.inputRequest!.requestId };
}

it('a model clarification waits without generating a proposal and persists public questions for reload', async () => {
  const f = await fixture(); const { id } = await ask(f);
  const snapshot = f.store.getProject(f.projectId);
  expect(snapshot.proposals).toHaveLength(0); expect(snapshot.validations).toHaveLength(0);
  expect(snapshot.draft.version).toBe(0); expect(f.provider.starts).toBe(1);
  expect(snapshot.runs[0].inputRequest).toMatchObject({ kind: 'question', questions: clarification.clarification.questions });
  expect(snapshot.messages.at(-1)?.content).toContain('Nasıl bir his');
  const reopened = createStore({ dataDir: f.dataDir });
  try { expect(reopened.getProject(f.projectId).runs[0].inputRequest).toEqual(f.service.state.get(id).inputRequest); }
  finally { reopened.close(); }
});

it('answers resume the same thread exactly once with refreshed musical context and the original draft', async () => {
  const f = await fixture(); const { id, requestId } = await ask(f);
  const before = f.service.state.get(id).inputSnapshot;
  f.store.writeDraft(f.projectId, { commandId: 'manual', expectedVersion: 0, code: 'manual edit while answering' });
  const payload = { commandId: 'answer', requestId, response: { direction: ['120 BPM, 45 saniye deep house, sıcak akorlar'] } };
  const send = () => f.app.inject({ method: 'POST', url: `/api/runs/${id}/input`, headers: f.headers, payload });
  expect((await send()).statusCode).toBe(200); expect((await send()).statusCode).toBe(200); await settle();
  expect(f.provider.starts).toBe(2); expect(f.provider.threadCount).toBe(1); expect(f.provider.answers).toHaveLength(0);
  const input = JSON.parse(f.provider.prompts[1]);
  expect(input.snapshot.code).toBe(before.code); expect(input.snapshot.codeHash).toBe(before.codeHash);
  expect(input.composition.brief).toMatchObject({ tempoBpm: 120, durationSeconds: 45 });
  expect(input.composition.inventory.cards.some((card: { id: string }) => card.id === 'deep-house')).toBe(true);
  expect(input.clarificationAllowed).toBe(false);
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ ...JSON.parse(candidate), clarification: null }) }); await settle();
  const snapshot = f.store.getProject(f.projectId);
  expect(snapshot.runs[0].status).toBe('completed'); expect(snapshot.proposals).toHaveLength(1);
  expect(snapshot.proposals[0]).toMatchObject({ status: 'stale', baseCode: before.code });
  expect(snapshot.draft.code).toBe('manual edit while answering');
  expect(snapshot.messages.filter(message => message.role === 'user').at(-1)?.content).toContain('sıcak akorlar');
});

it('clarification pauses the shared active budget and resumes without granting a fresh budget', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  const f = await fixture();
  const id = (await f.start()).json().runId;
  await vi.advanceTimersByTimeAsync(10_000);
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify(clarification) }); await settle();
  expect(f.service.state.get(id).status).toBe('waiting_input');
  await vi.advanceTimersByTimeAsync(120_000);
  f.service.input(id, { commandId: 'answer', requestId: f.service.state.get(id).inputRequest!.requestId, response: { direction: ['Sen seç'] } }); await settle();
  await vi.advanceTimersByTimeAsync(50_001); await settle();
  expect(f.service.state.get(id)).toMatchObject({ status: 'failed', finishReason: 'BUDGET_EXCEEDED',
    metrics: { activeMs: 60_000, waitingMs: 120_000, wallMs: 180_000 }, foregroundHeld: false });
});

it('cancelled clarification rejects late answers and preserves the draft', async () => {
  const f = await fixture(); const { id, requestId } = await ask(f);
  await f.service.cancel(id, { commandId: 'cancel' });
  const response = await f.app.inject({ method: 'POST', url: `/api/runs/${id}/input`, headers: f.headers,
    payload: { commandId: 'late', requestId, response: { direction: ['house'] } } });
  expect(response.statusCode).toBe(409); expect(f.provider.starts).toBe(1);
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
  expect(f.service.state.get(id)).toMatchObject({ status: 'cancelled', foregroundHeld: false });
});

it('a reply can bind a fresh owned silent runtime after reload and rejects foreign leases', async () => {
  const f = await fixture(); const { id, requestId } = await ask(f);
  const runtime = f.validation.register('foreign-session', { commandId: 'foreign-runtime', runtimeEpoch: 1, engineVersion: f.product.engineVersion, sampleManifestVersion: f.product.sampleManifest.version });
  const payload = { commandId: 'answer', requestId, response: { direction: ['Rahat'] }, runtimeId: runtime.runtimeId };
  const send = () => f.app.inject({ method: 'POST', url: `/api/runs/${id}/input`, headers: f.headers, payload });
  expect((await send()).statusCode).toBe(403);
  expect(f.service.state.get(id).status).toBe('waiting_input');
  const registered = await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers,
    payload: { commandId: 'owned-runtime', runtimeEpoch: 2, engineVersion: f.product.engineVersion, sampleManifestVersion: f.product.sampleManifest.version } });
  expect(registered.statusCode).toBe(201);
  payload.runtimeId = registered.json().runtimeId;
  expect((await send()).statusCode).toBe(200); await settle();
  expect(f.service.state.get(id).runtimeId).toBe(payload.runtimeId);
  expect(f.provider.starts).toBe(2);
});

it('late events from the question turn cannot replace the resumed turn or reopen questions', async () => {
  const f = await fixture(); const { id, requestId } = await ask(f);
  let release!: () => void;
  f.provider.startGate = new Promise<void>(resolve => { release = resolve; });
  f.service.input(id, { commandId: 'answer', requestId, response: { direction: ['Sen seç'] } }); await settle();
  try {
    f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify(clarification) }, 'thread', 'turn');
    f.provider.emit({ type: 'input', request: { requestId: 'late-question', kind: 'question', prompt: 'Geç soru' }, questions: clarification.clarification.questions }, 'thread', 'turn');
    expect(f.service.state.get(id).status).toBe('running');
    expect(f.service.state.get(id).inputRequest).toBeUndefined();
    expect(f.service.state.get(id).providerIds.turnId).toBeUndefined();
  } finally { release(); }
  await settle();
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await settle();
  expect(f.service.state.get(id).status).toBe('completed');
});

it('rejects unsafe, unbounded or mixed code/question model responses before opening input', () => {
  const q = clarification.clarification.questions[0];
  for (const data of [null, [], { ...clarification, code: 'note("c3")' },
    { ...clarification, clarification: { prompt: ' ', questions: [q] } },
    ...[[], [q, q], [{ ...q, id: '__proto__' }], [{ ...q, options: [] }], [{ ...q, options: ['x', 'x'] }], [{ ...q, question: 'x'.repeat(513) }], Array.from({ length: 4 }, (_, i) => ({ ...q, id: `q${i}` }))]
      .map(questions => ({ ...clarification, clarification: { prompt: 'Yönünü seç', questions } })),
  ]) {
    expect(() => parseGenerationResponse(JSON.stringify(data))).toThrow();
  }
});

it('blank answers are rejected and one answered round cannot become an endless questionnaire', async () => {
  const f = await fixture(); const { id, requestId } = await ask(f);
  const url = `/api/runs/${id}/input`;
  for (const answer of [[], [''], ['   ']]) {
    expect((await f.app.inject({ method: 'POST', url, headers: f.headers,
      payload: { commandId: `blank-${answer.join().length}`, requestId, response: { direction: answer } } })).statusCode).toBe(400);
  }
  f.service.input(id, { commandId: 'answer', requestId, response: { direction: ['Sen seç'] } }); await settle();
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify(clarification) }); await settle();
  expect(f.service.state.get(id).status).toBe('running'); expect(f.provider.starts).toBe(3);
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify(clarification) }); await settle(); await settle();
  expect(f.service.state.get(id)).toMatchObject({ status: 'failed', finishReason: 'VALIDATION_FAILED', foregroundHeld: false });
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
});
