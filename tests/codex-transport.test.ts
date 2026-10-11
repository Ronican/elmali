import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { CodexTransport, type RpcMessage } from '../server/codex-transport.ts';

describe('Codex stdio protocol', () => {
  it('decodes a fragmented response and UTF-8 delta without losing identity', async () => {
    const messages: RpcMessage[] = [];
    const writes: string[] = [];
    const rpc = new CodexTransport((data) => writes.push(data), (message) => messages.push(message));
    const response = rpc.request('initialize', { clientInfo: { name: 'elmali', version: '0.1.0' } });
    const bytes = readFileSync(new URL('./fixtures/codex/stream.jsonl', import.meta.url));
    for (let offset = 0; offset < bytes.length; offset += 3) rpc.receive(bytes.subarray(offset, offset + 3));
    expect(await response).toMatchObject({ userAgent: 'codex/0.162.1' });
    expect(messages).toEqual([{ method: 'item/agentMessage/delta', params: {
      threadId: 'thread-fixture', turnId: 'turn-fixture', itemId: 'message-fixture', delta: 'Türkçe 🎵',
    } }]);
    expect(JSON.parse(writes[0])).toMatchObject({ id: 1, method: 'initialize' });
    rpc.close();
  });
});

it('bounds unanswered acknowledgments and discards their late response', async () => {
  vi.useFakeTimers();
  try {
    const rpc=new CodexTransport(()=>{},()=>{},100);
    const result=rpc.request('initialize',{}).catch(error=>error);
    await vi.advanceTimersByTimeAsync(100);
    expect(await result).toMatchObject({message:'Codex request timed out'});
    rpc.receive(Buffer.from('{"id":1,"result":{"late":true}}\n'));
    rpc.close();
  } finally { vi.useRealTimers(); }
});

it('malformed protocol rejects outstanding work without retaining raw data', async () => {
  const failure=vi.fn();
  const rpc=new CodexTransport(()=>{},()=>{},1000,failure);
  const result=rpc.request('initialize',{}).catch(error=>error);
  rpc.receive(Buffer.from('PRIVATE-secret invalid-json\n'));
  expect(await result).toMatchObject({message:'Invalid Codex protocol frame'});
  expect(failure).toHaveBeenCalledOnce();
});

it.each([{ error: null }, { error: [] }, { error: 'PRIVATE-secret' }, { error: 1 }, { error: false }])(
  'rejects all pending callers exactly once after a matched malformed RPC error: %j',
  async ({ error }) => {
    vi.useFakeTimers();
    const failure = vi.fn();
    const resolved = vi.fn();
    const rejected = vi.fn();
    const rpc = new CodexTransport(() => {}, () => {}, 100, failure);
    try {
      void rpc.request('initialize', {}).then(resolved, rejected);
      void rpc.request('account/read', {}).then(resolved, rejected);
      rpc.receive(Buffer.from(JSON.stringify({ id: 1, error }) + '\n'));
      const timersAfterFailure = vi.getTimerCount();
      rpc.close();
      rpc.receive(Buffer.from('{"id":1,"result":{"late":true}}\n'));
      await vi.runAllTimersAsync();

      expect(failure).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: 'Invalid Codex protocol frame' }));
      expect(resolved).not.toHaveBeenCalled();
      expect(rejected).toHaveBeenCalledTimes(2);
      for (const [reason] of rejected.mock.calls) {
        expect(reason).toMatchObject({ message: 'Invalid Codex protocol frame' });
        expect(String(reason)).not.toContain('PRIVATE-secret');
      }
      expect(timersAfterFailure).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      await expect(rpc.request('model/list', {})).rejects.toThrow('Codex transport closed');
    } finally { rpc.close(); vi.useRealTimers(); }
  },
);

it.each([{}, { message: 'PRIVATE-secret', data: null }])(
  'sanitizes a matched RPC error record without closing other pending callers: %j',
  async (error) => {
    vi.useFakeTimers();
    const failure = vi.fn();
    const rpc = new CodexTransport(() => {}, () => {}, 100, failure);
    try {
      const result = rpc.request('turn/start', {}).catch((reason: unknown) => reason);
      const other = rpc.request('account/read', {});
      rpc.receive(Buffer.from(JSON.stringify({ id: 1, error }) + '\n'));
      expect(await result).toMatchObject({ code: 'PROVIDER_UNAVAILABLE', message: 'PROVIDER_UNAVAILABLE' });
      expect(vi.getTimerCount()).toBe(1);
      rpc.receive(Buffer.from('{"id":2,"result":{"ok":true}}\n'));
      expect(await other).toEqual({ ok: true });
      expect(failure).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally { rpc.close(); vi.useRealTimers(); }
  },
);

it('maps subscription authentication and limit RPC errors without leaking raw provider text', async () => {
  for (const [codexErrorInfo, expected] of [['unauthorized', 'AUTH_REQUIRED'], ['usageLimitExceeded', 'RATE_LIMITED']]) {
    const rpc = new CodexTransport(() => {}, () => {});
    const result = rpc.request('turn/start', {}).catch((error: unknown) => error);
    rpc.receive(Buffer.from(JSON.stringify({ id: 1, error: { code: -32000, message: 'Bearer PRIVATE-secret', data: { codexErrorInfo } } }) + '\n'));
    const error = await result;
    expect(error).toMatchObject({ code: expected });
    expect(String(error)).not.toContain('PRIVATE-secret');
    rpc.close();
  }
});
