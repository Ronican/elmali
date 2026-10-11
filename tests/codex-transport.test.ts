import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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
