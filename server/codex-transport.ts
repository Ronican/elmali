import { StringDecoder } from 'node:string_decoder';
import type { ApiError } from '../shared/types.ts';

type FailureCode = Extract<ApiError['error']['code'], 'AUTH_REQUIRED' | 'RATE_LIMITED' | 'PROVIDER_UNAVAILABLE' | 'BUDGET_EXCEEDED'>;
export function failureCode(value: unknown): FailureCode {
  if (value instanceof CodexError) return value.code;
  if (!value) return 'PROVIDER_UNAVAILABLE';
  const info = typeof value === 'object' ? (value as Record<string, unknown>).codexErrorInfo ?? value : value;
  if (info === 'unauthorized') return 'AUTH_REQUIRED';
  if (info === 'usageLimitExceeded' || info === 'rateLimitExceeded') return 'RATE_LIMITED';
  if (info === 'sessionBudgetExceeded') return 'BUDGET_EXCEEDED';
  if (info && typeof info === 'object') {
    for (const variant of Object.values(info)) {
      if (variant && typeof variant === 'object' && 'httpStatusCode' in variant) {
        if (variant.httpStatusCode === 401 || variant.httpStatusCode === 403) return 'AUTH_REQUIRED';
        if (variant.httpStatusCode === 429) return 'RATE_LIMITED';
      }
    }
  }
  return 'PROVIDER_UNAVAILABLE';
}
export class CodexError extends Error {
  readonly code: FailureCode;
  constructor(code: FailureCode) { super(code); this.code = code; }
}

export interface RpcMessage { id?: number | string; method?: string; params?: unknown; result?: unknown; error?: unknown }

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Codex protocol object');
  return value as Record<string, unknown>;
}

export class CodexTransport {
  private decoder = new StringDecoder('utf8');
  private buffer = '';
  private nextId = 0;
  private closed = false;
  private pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();

  readonly write: (data: string) => void;
  readonly onMessage: (message: RpcMessage) => void;
  readonly timeoutMs: number;
  readonly onFailure: (error: Error) => void;
  constructor(write: (data: string) => void, onMessage: (message: RpcMessage) => void,
    timeoutMs = 10_000, onFailure: (error: Error) => void = () => {}) {
    this.write = write; this.onMessage = onMessage; this.timeoutMs = timeoutMs; this.onFailure = onFailure;
  }

  send(message: RpcMessage): void {
    if (this.closed) throw new Error('Codex transport closed');
    this.write(JSON.stringify(message) + '\n');
  }

  request(method: string, params: unknown): Promise<unknown> {
    if (this.closed) return Promise.reject(new Error('Codex transport closed'));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Codex request timed out'));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try { this.send({ id, method, params }); }
      catch { this.close(new Error('Codex write failed')); }
    });
  }

  receive(chunk: Uint8Array): void {
    if (this.closed) return;
    this.buffer += this.decoder.write(Buffer.from(chunk));
    try {
      let newline: number;
      while ((newline = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, newline);
        this.buffer = this.buffer.slice(newline + 1);
        if (Buffer.byteLength(line) > 1_048_576) throw new Error('Codex frame too large');
        const value = record(JSON.parse(line));
        if (value.id !== undefined && typeof value.id !== 'number' && typeof value.id !== 'string') throw new Error('Invalid RPC id');
        if (value.method !== undefined && typeof value.method !== 'string') throw new Error('Invalid RPC method');
        if (!value.method && !('result' in value) && !('error' in value)) throw new Error('Invalid RPC response');
        if (!value.method) {
          const pending = typeof value.id === 'number' ? this.pending.get(value.id) : undefined;
          if (!pending) continue;
          clearTimeout(pending.timer);
          this.pending.delete(value.id as number);
          // Never expose untrusted provider errors or account secrets to consumers.
          if ('error' in value) {
            const error = record(value.error);
            pending.reject(new CodexError(failureCode(error.data)));
          }
          else pending.resolve(value.result);
        } else this.onMessage(value as RpcMessage);
      }
      if (Buffer.byteLength(this.buffer) > 1_048_576) throw new Error('Codex frame too large');
    } catch {
      const error = new Error('Invalid Codex protocol frame');
      this.close(error);
      this.onFailure(error);
    }
  }

  close(error = new Error('Codex transport closed')): void {
    if (this.closed) return;
    this.closed = true;
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    this.pending.clear();
    this.buffer = '';
  }
}
