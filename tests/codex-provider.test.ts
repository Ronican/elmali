import { afterEach, expect, it, vi } from 'vitest';
import { CodexSession, type CodexEvent } from '../server/provider-codex.ts';

it('cancelled turn cannot complete from late provider events', async () => {
  const events: CodexEvent[] = [];
  const rpc = { request: async (method: string) => {
    if (method === 'turn/start') {
      session.receive({ method: 'turn/started', params: { threadId: 't', turn: { id: 'u', status: 'inProgress', items: [] } } });
      return { turn: { id: 'u', status: 'inProgress', items: [] } };
    }
    session.receive({ method: 'turn/completed', params: { threadId: 't', turn: { id: 'u', status: 'interrupted', items: [] } } });
    return {};
  }, send: () => {} };
  const session = new CodexSession(rpc, (event) => events.push(event));
  await session.startTurn('t');
  await session.cancel('t');
  session.receive({ method: 'turn/completed', params: { threadId: 't', turn: { id: 'u', status: 'completed', items: [] } } });
  expect(events.filter((event) => event.type === 'finished').map((event) => event.status)).toEqual(['cancelled']);
});

afterEach(() => vi.useRealTimers());

it('cancel waits for actual turn/started because turn/start acknowledgment can precede activation', async () => {
  vi.useFakeTimers();
  let interrupts = 0;
  const session = new CodexSession({ request: async (method) => {
    if (method === 'turn/start') return { turn: { id: 'u', status: 'inProgress', items: [] } };
    interrupts++;
    session.receive({ method: 'turn/completed', params: { threadId: 't', turn: { id: 'u', status: 'interrupted', items: [] } } });
    return {};
  }, send: () => {} }, () => {});
  await session.startTurn('t');
  const cancelled = session.cancel('t');
  try {
    expect(interrupts).toBe(0);
    session.receive({ method: 'turn/started', params: { threadId: 't', turn: { id: 'u', status: 'inProgress', items: [] } } });
    await cancelled;
    expect(interrupts).toBe(1);
  } finally { await vi.advanceTimersByTimeAsync(2000); await cancelled; }
});

function fixture() {
  const events: CodexEvent[] = [];
  const writes: unknown[] = [];
  const rpc = { request: vi.fn(async (method: string) => {
    if (method === 'turn/start') {
      session.receive({ method: 'turn/started', params: { threadId: 't', turn: { id: 'u', status: 'inProgress', items: [] } } });
      return { turn: { id: 'u', status: 'inProgress', items: [] } };
    }
    session.receive({ method: 'turn/completed', params: { threadId: 't', turn: { id: 'u', status: 'interrupted', items: [] } } });
    return {};
  }), send: (message: unknown) => writes.push(message) };
  const abort = vi.fn(async () => {});
  const session = new CodexSession(rpc, (event) => events.push(event), abort);
  return { session, events, writes, rpc, abort };
}

it('routes matching deltas and terminal assistant text while ignoring other turn/thread identities', async () => {
  const { session, events } = fixture();
  await session.startTurn('t');
  for (const [threadId, turnId, delta] of [['wrong', 'u', 'wrong'], ['t', 'wrong', 'wrong'], ['t', 'u', 'OK']]) {
    session.receive({ method: 'item/agentMessage/delta', params: { threadId, turnId, itemId: 'm', delta } });
  }
  session.receive({ method: 'turn/completed', params: { threadId: 't', turn: { id: 'u', status: 'completed', items: [] } } });
  expect(events).toEqual([
    { type: 'delta', threadId: 't', turnId: 'u', itemId: 'm', text: 'OK' },
    { type: 'finished', threadId: 't', turnId: 'u', status: 'completed', text: 'OK' },
  ]);
});

it('pauses turn deadline for pending questions and rejects a stale answer after cancellation', async () => {
  vi.useFakeTimers();
  const { session, events, writes } = fixture();
  await session.startTurn('t', { input: 'hello', deadlineMs: 100 });
  await vi.advanceTimersByTimeAsync(40);
  session.receive({ id: 7, method: 'item/tool/requestUserInput', params: { threadId: 't', turnId: 'u',
    questions: [{ id: 'q', question: 'Tempo?', options: [{ label: '120' }] }] } });
  await vi.advanceTimersByTimeAsync(1000);
  expect(events.filter((event) => event.type === 'finished')).toEqual([]);
  const requestId = events.find((event) => event.type === 'input')!.request.requestId;
  session.answerInput('t', requestId, { q: ['120'] });
  expect(writes).toContainEqual({ id: 7, result: { answers: { q: { answers: ['120'] } } } });
  await vi.advanceTimersByTimeAsync(59);
  expect(events.filter((event) => event.type === 'finished')).toEqual([]);
  await session.cancel('t');
  expect(() => session.answerInput('t', requestId, { q: ['128'] })).toThrow('Stale');
});

it('permission cannot elevate isolated runtime and cancellation denies pending approval', async () => {
  const { session, events, writes } = fixture();
  await session.startTurn('t');
  session.receive({ id: 'approve', method: 'item/fileChange/requestApproval', params: { threadId: 't', turnId: 'u' } });
  const requestId = events.find((event) => event.type === 'input')!.request.requestId;
  expect(() => session.answerInput('t', requestId, 'accept')).toThrow('disabled');
  await session.cancel('t');
  expect(writes).toContainEqual({ id: 'approve', result: { decision: 'decline' } });
});

it('deadline fails the turn and interrupt failure retires the owned process', async () => {
  vi.useFakeTimers();
  const { session, events, rpc, abort } = fixture();
  await session.startTurn('t', { input: 'hello', deadlineMs: 100 });
  rpc.request.mockRejectedValueOnce(new Error('offline'));
  await vi.advanceTimersByTimeAsync(100);
  expect(events).toContainEqual({ type: 'finished', threadId: 't', turnId: 'u', status: 'failed', text: '', reason: 'BUDGET_EXCEEDED' });
  expect(abort).toHaveBeenCalledOnce();
});

it('cancel during turn/start cannot permit a second request that steers the cancelled turn', async () => {
  let complete!: (value: unknown) => void;
  let starts = 0;
  const session = new CodexSession({ request: async (method) => {
    if (method !== 'turn/start') return {};
    starts++;
    if (starts === 1) return new Promise((resolve) => { complete = resolve; });
    return { turn: { id: 'u2', status: 'inProgress', items: [] } };
  }, send: () => {} }, () => {});
  const start = session.startTurn('t');
  await session.cancel('t');
  try {
    await session.startTurn('t').catch(() => {});
    expect(starts).toBe(1);
  } finally {
    complete({ turn: { id: 'u', status: 'inProgress', items: [] } });
    await start;
    await session.cancelAll();
  }
});

it('accepts a legal full draft plus chat in the bounded provider prompt', async () => {
  const {session}=fixture();
  await expect(session.startTurn('t',{input:'x'.repeat(262_144+32_768)})).resolves.toMatchObject({threadId:'t'});
  await session.cancel('t');
});

it('oversized final-only output fails instead of bypassing delta limits', async () => {
  const {session,events}=fixture();
  await session.startTurn('t');
  session.receive({method:'turn/completed',params:{threadId:'t',turn:{id:'u',status:'completed',
    items:[{type:'agentMessage',text:'x'.repeat(262_145)}]}}});
  expect(events.find((event)=>event.type==='finished')).toMatchObject({status:'failed',reason:'VALIDATION_FAILED'});
});

it('provider terminal rate limit remains typed and removes raw error text', async () => {
  const {session,events}=fixture();
  await session.startTurn('t');
  session.receive({method:'turn/completed',params:{threadId:'t',turn:{id:'u',status:'failed',items:[],
    error:{message:'Bearer PRIVATE-secret',codexErrorInfo:'rateLimitExceeded'}}}});
  expect(events.find((event)=>event.type==='finished')).toMatchObject({status:'failed',reason:'RATE_LIMITED'});
  expect(JSON.stringify(events)).not.toContain('PRIVATE-secret');
});
it('backend global pause suspends another native turn timer and resume uses shared remaining budget', async () => {
  vi.useFakeTimers(); const { session, events } = fixture();
  await session.startTurn('t', { input: 'bounded', deadlineMs: 1000 });
  await vi.advanceTimersByTimeAsync(900);
  session.pauseDeadline('t');
  await vi.advanceTimersByTimeAsync(5000);
  expect(events.filter(event => event.type === 'finished')).toHaveLength(0);
  session.resumeDeadline('t', 100);
  await vi.advanceTimersByTimeAsync(100);
  expect(events).toContainEqual(expect.objectContaining({ type: 'finished', reason: 'BUDGET_EXCEEDED' }));
});

it('stable instructions precede the request in the Codex turn input', async () => {
  const params: unknown[] = [];
  const session = new CodexSession({ request: async (method, value) => {
    if (method === 'turn/start') { params.push(value); return { turn: { id: 'u', status: 'inProgress', items: [] } }; }
    return {};
  }, send: () => {} }, () => {});

  await session.startTurn('t', { input: 'istek', instructions: 'sabit bağlam' });

  expect(params).toEqual([expect.objectContaining({ input: [{ type: 'text', text: 'sabit bağlam\n\nistek', text_elements: [] }] })]);
});
