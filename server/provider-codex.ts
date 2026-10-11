import type { InputRequest, RunStatus } from '../shared/types.ts';
import { record, type CodexTransport, type RpcMessage } from './codex-transport.ts';

export type CodexEvent = { threadId: string; turnId: string } & (
  | { type: 'delta'; itemId: string; text: string }
  | { type: 'input'; request: InputRequest; questions?: { id: string; question: string; options: string[] }[] }
  | { type: 'finished'; status: RunStatus; text: string; reason?: string }
);
export interface TurnOptions { input: string; model?: string; effort?: string; deadlineMs?: number; outputSchema?: unknown; parentTurnId?: string; rootTurnId?: string }
interface ActiveTurn {
  id: string; text: string; status: RunStatus; timer?: NodeJS.Timeout; remainingMs: number; startedAt: number;
  starting: boolean; early: RpcMessage[];
  inputs: Map<string, { id: number | string; method: string; questionIds: string[] }>;
}

export class CodexSession {
  private active = new Map<string, ActiveTurn>();
  private startingThreads = new Set<string>();
  private inputSequence = 0;
  readonly rpc: Pick<CodexTransport, 'request' | 'send'>;
  readonly emit: (event: CodexEvent) => void;
  readonly abortProcess: () => Promise<void>;
  constructor(rpc: Pick<CodexTransport, 'request' | 'send'>, emit: (event: CodexEvent) => void,
    abortProcess: () => Promise<void> = async () => {}) {
    this.rpc = rpc; this.emit = emit; this.abortProcess = abortProcess;
  }

  async startTurn(threadId: string, options: TurnOptions = { input: 'hello' }): Promise<{ threadId: string; turnId: string }> {
    if (this.active.has(threadId) || this.startingThreads.has(threadId)) throw new Error('RUN_ACTIVE');
    if (typeof options.input !== 'string' || !options.input.trim() || Buffer.byteLength(options.input) > 32_768) throw new Error('Invalid turn input');
    const deadlineMs = options.deadlineMs ?? 60_000;
    if (!Number.isFinite(deadlineMs) || deadlineMs <= 0 || deadlineMs > 180_000) throw new Error('Invalid turn deadline');
    const turn: ActiveTurn = { id: '', text: '', status: 'running', remainingMs: deadlineMs, startedAt: Date.now(), starting: true, early: [], inputs: new Map() };
    this.active.set(threadId, turn);
    this.startingThreads.add(threadId);
    this.armDeadline(threadId, turn);
    try {
      const response = record(await this.rpc.request('turn/start', {
        threadId, input: [{ type: 'text', text: options.input, text_elements: [] }],
        ...(options.model ? { model: options.model } : {}), ...(options.effort ? { effort: options.effort } : {}),
        ...(options.outputSchema !== undefined ? { outputSchema: options.outputSchema } : {}),
        ...(options.parentTurnId ? { parentTurnId: options.parentTurnId } : {}),
        ...(options.rootTurnId ? { rootTurnId: options.rootTurnId } : {}),
      }));
      const result = record(response.turn);
      if (typeof result.id !== 'string' || !result.id) throw new Error('Invalid turn identity');
      turn.id = result.id;
      turn.starting = false;
      if (this.active.get(threadId) !== turn) {
        await this.interrupt(threadId, turn.id);
      } else {
        for (const event of turn.early) this.receive(event);
        turn.early = [];
      }
      return { threadId, turnId: turn.id };
    } catch (error) {
      this.finish(threadId, turn, 'failed', 'PROVIDER_UNAVAILABLE');
      // An ambiguous start may already be running remotely. Retire its owned process.
      await this.abortProcess();
      throw error;
    } finally { this.startingThreads.delete(threadId); }
  }

  private armDeadline(threadId: string, turn: ActiveTurn) {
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

  private async interrupt(threadId: string, turnId: string) {
    try { await this.rpc.request('turn/interrupt', { threadId, turnId }); }
    catch { await this.abortProcess(); }
  }

  async cancel(threadId: string, reason?: string): Promise<void> {
    const turn = this.active.get(threadId);
    if (!turn) return;
    this.finish(threadId, turn, reason === 'BUDGET_EXCEEDED' ? 'failed' : 'cancelled', reason);
    if (turn.id) await this.interrupt(threadId, turn.id);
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
    const turn = this.active.get(threadId);
    if (!turn) { if (message.id !== undefined) this.deny(message.id, message.method); return; }
    if (turn.starting) {
      if (turn.early.length >= 256) throw new Error('Too many early Codex events');
      turn.early.push(message);
      return;
    }
    const turnId = message.method === 'turn/completed' ? record(params.turn).id : params.turnId;
    if (turnId !== turn.id) { if (message.id !== undefined) this.deny(message.id, message.method); return; }
    if (message.method === 'item/agentMessage/delta') {
      if (typeof params.delta !== 'string' || typeof params.itemId !== 'string') throw new Error('Invalid message delta');
      if (Buffer.byteLength(turn.text) + Buffer.byteLength(params.delta) > 262_144) { void this.cancel(threadId, 'BUDGET_EXCEEDED'); return; }
      turn.text += params.delta;
      this.emit({ type: 'delta', threadId, turnId: turn.id, itemId: params.itemId, text: params.delta });
    } else if (message.method === 'item/completed') {
      const item = record(params.item);
      if (item.type === 'agentMessage' && typeof item.text === 'string' && !turn.text) turn.text = item.text;
    } else if (message.method === 'turn/completed') {
      const result = record(params.turn);
      if (!['completed', 'failed', 'interrupted'].includes(String(result.status))) throw new Error('Invalid turn status');
      if (!turn.text && Array.isArray(result.items)) {
        turn.text = result.items.map(record).filter((item) => item.type === 'agentMessage' && typeof item.text === 'string').map((item) => item.text).join('\n');
      }
      this.finish(threadId, turn, result.status === 'interrupted' ? 'interrupted' : result.status as RunStatus,
        result.status === 'failed' ? 'PROVIDER_UNAVAILABLE' : undefined);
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
      if (turn.status !== 'waiting_input') { clearTimeout(turn.timer); turn.remainingMs = Math.max(1, turn.remainingMs - (Date.now() - turn.startedAt)); }
      turn.status = 'waiting_input';
      this.emit({ type: 'input', threadId, turnId: turn.id,
        request: { requestId, kind: question ? 'question' : 'permission', prompt: question ? questions.map((q) => q.question).join('\n') : 'Codex tool permission', ...(permission ? { options: ['decline', 'cancel'] } : {}) },
        ...(question ? { questions } : {}),
      });
    }
  }
}
