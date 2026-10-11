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
