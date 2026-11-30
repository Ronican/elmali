import type { InputRequest, RunStatus } from '../shared/types.ts';
import { failureCode, record, type CodexTransport, type RpcMessage } from './codex-transport.ts';

export type CodexEvent = { threadId: string; turnId: string } & (
  | { type: 'delta'; itemId: string; text: string }
  | { type: 'input'; request: InputRequest; questions?: { id: string; question: string; options: string[] }[] }
  | { type: 'finished'; status: RunStatus; text: string; reason?: string }
);
// instructions: fixed product context that is identical across requests; providers put it where it can be cached.
// tier 'fast': the provider may use its faster model for this turn (Claude: the fast model; Codex ignores it).
export interface TurnOptions { input: string; instructions?: string; tier?: 'fast'; model?: string; effort?: string; deadlineMs?: number; outputSchema?: unknown; parentTurnId?: string; rootTurnId?: string }
interface ActiveTurn {
  id: string; text: string; status: RunStatus; timer?: NodeJS.Timeout; remainingMs: number; startedAt: number;
  starting: boolean; early: RpcMessage[];
  providerStarted: boolean; providerEnded: boolean; onStarted?: () => void;
  inputs: Map<string, { id: number | string; method: string; questionIds: string[] }>;
}

export class CodexSession {
  private pausedDeadlines = new Set<string>();
  pauseDeadline(threadId: string): void {
    this.pausedDeadlines.add(threadId);
    const turn = this.active.get(threadId);
    if (turn?.timer) { clearTimeout(turn.timer); turn.timer = undefined; turn.remainingMs = Math.max(1, turn.remainingMs - (Date.now() - turn.startedAt)); }
  }
  resumeDeadline(threadId: string, remainingMs?: number): void {
    this.pausedDeadlines.delete(threadId);
    const turn = this.active.get(threadId); if (!turn) return;
    if (remainingMs !== undefined) {
      if (!Number.isFinite(remainingMs) || remainingMs <= 0 || remainingMs > 180_000) throw new Error('Invalid shared remaining budget');
      turn.remainingMs = remainingMs;
    }
    if (turn.status !== 'waiting_input') this.armDeadline(threadId, turn);
  }
  private active = new Map<string, ActiveTurn>();
  private startingThreads = new Set<string>();
  private cancellationWaiters = new Map<string, () => void>();
  private cancelling = new Map<string, ActiveTurn>();
  private inputSequence = 0;
  readonly rpc: Pick<CodexTransport, 'request' | 'send'>;
  readonly emit: (event: CodexEvent) => void;
  readonly abortProcess: () => Promise<void>;
  constructor(rpc: Pick<CodexTransport, 'request' | 'send'>, emit: (event: CodexEvent) => void,
    abortProcess: () => Promise<void> = async () => {}) {
    this.rpc = rpc; this.emit = emit; this.abortProcess = abortProcess;
  }

  async startTurn(threadId: string, options: TurnOptions = { input: 'hello' }): Promise<{ threadId: string; turnId: string }> {
    if (this.active.has(threadId) || this.startingThreads.has(threadId) || this.cancelling.has(threadId)) throw new Error('RUN_ACTIVE');
    // Full prompt includes a 256-KiB draft, chat and bounded brief/retrieval context.
    if (typeof options.input !== 'string' || !options.input.trim() || Buffer.byteLength(options.input) > 1_048_576) throw new Error('Invalid turn input');
    if (options.outputSchema !== undefined && Buffer.byteLength(JSON.stringify(options.outputSchema)) > 32_768) throw new Error('Output schema too large');
    if (options.instructions !== undefined && (typeof options.instructions !== 'string' || Buffer.byteLength(options.instructions) > 262_144)) throw new Error('Invalid turn instructions');
    const text = options.instructions ? `${options.instructions}\n\n${options.input}` : options.input;
    const deadlineMs = options.deadlineMs ?? 60_000;
    if (!Number.isFinite(deadlineMs) || deadlineMs <= 0 || deadlineMs > 180_000) throw new Error('Invalid turn deadline');
    const turn: ActiveTurn = { id: '', text: '', status: 'running', remainingMs: deadlineMs, startedAt: Date.now(), starting: true, early: [], providerStarted: false, providerEnded: false, inputs: new Map() };
    this.active.set(threadId, turn);
    this.startingThreads.add(threadId);
    this.armDeadline(threadId, turn);
    try {
      const response = record(await this.rpc.request('turn/start', {
        threadId, input: [{ type: 'text', text, text_elements: [] }],
        ...(options.model ? { model: options.model } : {}), ...(options.effort ? { effort: options.effort } : {}),
        ...(options.outputSchema !== undefined ? { outputSchema: options.outputSchema } : {}),
        ...(options.parentTurnId ? { parentTurnId: options.parentTurnId } : {}),
        ...(options.rootTurnId ? { rootTurnId: options.rootTurnId } : {}),
      }));
      const result = record(response.turn);
      if (typeof result.id !== 'string' || !result.id) throw new Error('Invalid turn identity');
      turn.id = result.id;
      turn.starting = false;
      for (const event of turn.early) this.receive(event);
      turn.early = [];
      if (this.active.get(threadId) !== turn) {
        if (this.cancelling.get(threadId) === turn) await this.interrupt(threadId, turn);
      }
      return { threadId, turnId: turn.id };
    } catch (error) {
      this.finish(threadId, turn, 'failed', failureCode(error));
      // An ambiguous start may already be running remotely. Retire its owned process.
      await this.abortProcess();
      throw error;
    } finally { this.startingThreads.delete(threadId); this.cancelling.delete(threadId); }
  }

  private armDeadline(threadId: string, turn: ActiveTurn) {
    clearTimeout(turn.timer); turn.timer = undefined;
    if (this.pausedDeadlines.has(threadId)) return;
    turn.startedAt = Date.now();
    turn.timer = setTimeout(() => { void this.cancel(threadId, 'BUDGET_EXCEEDED'); }, turn.remainingMs);
  }

  private finish(threadId: string, turn: ActiveTurn, status: RunStatus, reason?: string): void {
    if (this.active.get(threadId) !== turn) return;
    clearTimeout(turn.timer);
    this.active.delete(threadId);
    for (const input of turn.inputs.values()) this.deny(input.id, input.method);
    turn.inputs.clear();
    this.emit({ type: 'finished', threadId, turnId: turn.id, status, text: turn.text, ...(reason ? { reason } : {}) });
  }

  private deny(id: number | string, method: string): void {
    try {
      if (method === 'item/tool/requestUserInput') this.rpc.send({ id, result: { answers: {} } });
      else if (method === 'item/permissions/requestApproval') this.rpc.send({ id, result: { permissions: {}, scope: 'turn' } });
      else if (method.endsWith('/requestApproval')) this.rpc.send({ id, result: { decision: 'decline' } });
      else this.rpc.send({ id, error: { code: -32601, message: 'Unsupported client request' } });
    } catch { /* Process already closed; outstanding approvals remain unapproved. */ }
  }

  private async interrupt(threadId: string, turn: ActiveTurn) {
    const turnId = turn.id;
    if (!turn.providerStarted && !turn.providerEnded) {
      let timer: NodeJS.Timeout | undefined;
      const started = await new Promise<boolean>((resolve) => {
        turn.onStarted = () => { clearTimeout(timer); resolve(true); };
        timer = setTimeout(() => resolve(false), 1000);
      });
      turn.onStarted = undefined;
      if (!started) { await this.abortProcess(); return; }
    }
    if (turn.providerEnded) return;
    const key = threadId + ':' + turnId;
    let timer: NodeJS.Timeout | undefined;
    const confirmed = new Promise<boolean>((resolve) => {
      this.cancellationWaiters.set(key, () => { clearTimeout(timer); resolve(true); });
      timer = setTimeout(() => { this.cancellationWaiters.delete(key); resolve(false); }, 1000);
    });
    try {
      await this.rpc.request('turn/interrupt', { threadId, turnId });
      if (!await confirmed) await this.abortProcess();
    } catch { await this.abortProcess(); }
    finally { clearTimeout(timer); this.cancellationWaiters.delete(key); }
  }

  async cancel(threadId: string, reason?: string): Promise<void> {
    const turn = this.active.get(threadId);
    if (!turn) return;
    this.cancelling.set(threadId, turn);
    this.finish(threadId, turn, reason ? 'failed' : 'cancelled', reason);
    if (turn.id) {
      try { await this.interrupt(threadId, turn); }
      finally { this.cancelling.delete(threadId); }
    }
    // A cancelled start receives its ID later and interrupts then, or tears down on RPC timeout.
  }

  async cancelAll(): Promise<void> {
    await Promise.all([...this.active.keys()].map((threadId) => this.cancel(threadId)));
  }

  disconnected(): void {
    for (const [threadId, turn] of this.active) this.finish(threadId, turn, 'interrupted', 'PROVIDER_UNAVAILABLE');
  }

  answerInput(threadId: string, requestId: string, response: unknown): void {
    const turn = this.active.get(threadId);
    const input = turn?.inputs.get(requestId);
    if (!turn || !input) throw new Error('Stale input request');
    if (input.method !== 'item/tool/requestUserInput') {
      if (response !== 'decline' && response !== 'cancel') throw new Error('Tool grants are disabled in isolated runtime');
      this.rpc.send({ id: input.id, result: { decision: response } });
    } else {
      const answers = record(response);
      if (Object.keys(answers).some((key) => !input.questionIds.includes(key))) throw new Error('Unknown question');
      const result: Record<string, { answers: string[] }> = {};
      for (const id of input.questionIds) {
        const answer = answers[id];
        if (!Array.isArray(answer) || answer.some((value) => typeof value !== 'string') || Buffer.byteLength(JSON.stringify(answer)) > 32_768) throw new Error('Invalid question answer');
        result[id] = { answers: answer };
      }
      this.rpc.send({ id: input.id, result: { answers: result } });
    }
    turn.inputs.delete(requestId);
    if (turn.inputs.size === 0) { turn.status = 'running'; this.armDeadline(threadId, turn); }
  }

  receive(message: RpcMessage): void {
    if (!message.method) return;
    const params = record(message.params ?? {});
    const threadId = typeof params.threadId === 'string' ? params.threadId : '';
    if (message.method === 'turn/completed' || message.method === 'turn/started') {
      const id = record(params.turn).id;
      const tracked = this.active.get(threadId) ?? this.cancelling.get(threadId);
      if (typeof id === 'string' && tracked?.id === id) {
        if (message.method === 'turn/started') tracked.providerStarted = true;
        else tracked.providerEnded = true;
        tracked.onStarted?.();
        if (message.method === 'turn/completed') this.cancellationWaiters.get(threadId + ':' + id)?.();
      }
    }
    const turn = this.active.get(threadId);
    if (!turn) {
      const cancelling = this.cancelling.get(threadId);
      if (cancelling?.starting) cancelling.early.push(message);
      if (message.id !== undefined) this.deny(message.id, message.method);
      return;
    }
    if (turn.starting) {
      if (turn.early.length >= 256) throw new Error('Too many early Codex events');
      turn.early.push(message);
      return;
    }
    const turnId = message.method === 'turn/completed' || message.method === 'turn/started' ? record(params.turn).id : params.turnId;
    if (turnId !== turn.id) { if (message.id !== undefined) this.deny(message.id, message.method); return; }
    if (message.method === 'item/agentMessage/delta') {
      if (typeof params.delta !== 'string' || typeof params.itemId !== 'string') throw new Error('Invalid message delta');
      if (Buffer.byteLength(turn.text) + Buffer.byteLength(params.delta) > 262_144) { void this.cancel(threadId, 'BUDGET_EXCEEDED'); return; }
      turn.text += params.delta;
      this.emit({ type: 'delta', threadId, turnId: turn.id, itemId: params.itemId, text: params.delta });
    } else if (message.method === 'item/completed') {
      const item = record(params.item);
      if (item.type === 'agentMessage' && typeof item.text === 'string') {
        if (Buffer.byteLength(item.text) > 262_144) { void this.cancel(threadId, 'VALIDATION_FAILED'); return; }
        if (item.phase === 'final_answer' || !turn.text) turn.text = item.text;
      }
    } else if (message.method === 'turn/completed') {
      const result = record(params.turn);
      if (!['completed', 'failed', 'interrupted'].includes(String(result.status))) throw new Error('Invalid turn status');
      if (Array.isArray(result.items)) {
        const messages = result.items.map(record).filter((item) => item.type === 'agentMessage' && typeof item.text === 'string');
        const final = messages.filter((item) => item.phase === 'final_answer');
        const text = (final.length ? final : messages).map((item) => item.text).join('\n');
        if (Buffer.byteLength(text) > 262_144) { this.finish(threadId, turn, 'failed', 'VALIDATION_FAILED'); return; }
        if (text) turn.text = text;
      }
      this.finish(threadId, turn, result.status === 'interrupted' ? 'interrupted' : result.status as RunStatus,
        result.status === 'failed' ? failureCode(result.error) : undefined);
    } else if (message.id !== undefined) {
      const question = message.method === 'item/tool/requestUserInput';
      const permission = message.method === 'item/commandExecution/requestApproval' || message.method === 'item/fileChange/requestApproval';
      if (!question && !permission) { this.deny(message.id, message.method); return; }
      if (turn.inputs.size >= 8) throw new Error('Too many pending inputs');
      const requestId = `codex-input-${++this.inputSequence}`;
      const questions = question && Array.isArray(params.questions) ? params.questions.map((value) => {
        const q = record(value);
        if (typeof q.id !== 'string' || typeof q.question !== 'string') throw new Error('Invalid question');
        return { id: q.id, question: q.question, options: Array.isArray(q.options) ? q.options.map(record).map((option) => String(option.label)) : [] };
      }) : [];
      turn.inputs.set(requestId, { id: message.id, method: message.method, questionIds: questions.map((q) => q.id) });
      if (turn.timer) { clearTimeout(turn.timer); turn.timer = undefined; turn.remainingMs = Math.max(1, turn.remainingMs - (Date.now() - turn.startedAt)); }
      turn.status = 'waiting_input';
      this.emit({ type: 'input', threadId, turnId: turn.id,
        request: { requestId, kind: question ? 'question' : 'permission', prompt: question ? questions.map((q) => q.question).join('\n') : 'Codex tool permission', ...(permission ? { options: ['decline', 'cancel'] } : {}) },
        ...(question ? { questions } : {}),
      });
    }
  }
}
