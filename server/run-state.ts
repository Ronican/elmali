import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { GenerationMode, InputRequest, Run } from '../shared/types.ts';
import { assertId, assertText, assertVersion, StoreError, type Store } from './store.ts';
import type { buildCompositionContext } from './compose.ts';
import type { BriefInput } from './brief.ts';
import { loadProjectPreferences, type PreferenceProjection } from './preferences.ts';

export type RunRecord = Run & { inputRequests?: InputRequest[]; foregroundHeld?: boolean; assistantMessageId?: string;
  clarification?: { requestId: string; prompt: string; questions: NonNullable<InputRequest['questions']>; answers?: Record<string, string[]> };
  runtimeId?: string; composition?: ReturnType<typeof buildCompositionContext>; compositionInput?: { briefInput: BriefInput; projectPreferences: PreferenceProjection; decisions: unknown[]; durationSeconds: number }; durationSeconds?: number };
export const activeRun = (run: Run) => ['queued', 'running', 'waiting_input'].includes(run.status);
export interface StartRunCommand { commandId: string; message: string; mode: GenerationMode; expectedDraftVersion: number; runtimeId?: string }
export function requestBody<T>(input: unknown, fields: string[]): T {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !fields.includes(key))) throw new StoreError(400, 'VALIDATION_FAILED', 'İstek şeması geçersiz.');
  assertId((input as Record<string, unknown>).commandId);
  return input as T;
}
export function routeErrors(app: FastifyInstance) {
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof StoreError) return reply.code(error.statusCode).send({ error: { code: error.code, message: error.message, retryable: false, ...(error.details ? { details: error.details } : {}) } });
    const invalid = error instanceof Error && 'statusCode' in error && [400,413,415].includes(Number(error.statusCode));
    return reply.code(invalid ? Number(error.statusCode) : 500).send({ error: { code: invalid ? 'VALIDATION_FAILED' : 'INTERNAL_ERROR', message: 'İstek tamamlanamadı.', retryable: !invalid } });
  });
}

export function createRunState(store: Store) {
  function get(id: string): RunRecord {
    assertId(id);
    return store.transaction(db => {
      const row = db.prepare('SELECT data FROM runs WHERE id = ?').get(id);
      if (!row) throw new StoreError(404, 'VALIDATION_FAILED', 'Run bulunamadı.');
      return JSON.parse(row.data as string) as RunRecord;
    });
  }
  function save(run: RunRecord) {
    store.transaction(db => db.prepare('UPDATE runs SET data = ? WHERE id = ?').run(JSON.stringify(run), run.id));
    return run;
  }
  function recover() {
    store.transaction(db => {
      for (const row of db.prepare('SELECT data FROM runs').all()) {
        const run = JSON.parse(row.data as string) as RunRecord;
        if (!activeRun(run) && !run.foregroundHeld) continue;
        if (activeRun(run)) {
          run.status = 'interrupted'; run.finishReason = 'BACKEND_RESTART'; run.inputRequests = []; delete run.inputRequest;
          run.foregroundHeld = false;
          store.appendEvent({ type: 'run.finished', projectId: run.projectId, runId: run.id, data: run });
        }
        run.foregroundHeld = false; save(run);
      }
    });
  }
  return {
    get, save, recover,
    start(projectId: string, input: StartRunCommand, validateRuntime?: () => void) {
      assertId(projectId); assertId(input.commandId); assertText(input.message, 32 * 1024); assertVersion(input.expectedDraftVersion);
      if (!input.message.trim() || !['fast', 'standard'].includes(input.mode)) throw new StoreError(400, 'VALIDATION_FAILED', 'Geçersiz üretim isteği.');
      if (input.runtimeId !== undefined && (typeof input.runtimeId !== 'string' || !/^[a-f0-9-]{36}$/.test(input.runtimeId))) throw new StoreError(400, 'VALIDATION_FAILED', 'Runtime kimliği geçersiz.');
      return store.command(input.commandId, { operation: 'startRun', projectId, ...input }, db => {
        validateRuntime?.();
        const snapshot = store.getProject(projectId);
        if (db.prepare("SELECT id FROM runs WHERE json_extract(data,'$.status') IN ('queued','running','waiting_input') OR json_extract(data,'$.foregroundHeld') = 1").get()) throw new StoreError(409, 'RUN_ACTIVE', 'Aktif üretim tamamlanmalı.');
        if (snapshot.draft.version !== input.expectedDraftVersion) throw new StoreError(409, 'VERSION_CONFLICT', 'Taslak sürümü değişti.', { draft: snapshot.draft });
        if (snapshot.proposals.some(p => p.status === 'pending' || p.status === 'stale')) throw new StoreError(409, 'PROPOSAL_STALE', 'Önce açık öneriyi kapatın.');
        const run: RunRecord = { id: randomUUID(), projectId, mode: input.mode, status: 'queued', providerIds: {}, foregroundHeld: true,
          ...(input.runtimeId ? { runtimeId: input.runtimeId } : {}),
          compositionInput: { briefInput: { projectId, request: input.message, draft: snapshot.draft, messages: snapshot.messages, proposals: snapshot.proposals },
            projectPreferences: loadProjectPreferences(store, projectId),
            durationSeconds: snapshot.revisions.find(revision => revision.id === snapshot.project.activeRevisionId)?.durationSeconds ?? 60,
            decisions: db.prepare('SELECT data FROM decisions WHERE projectId=? ORDER BY rowid').all(projectId).map(row => JSON.parse(row.data as string)) },
          deadline: new Date(Date.now() + (input.mode === 'fast' ? 60_000 : 180_000)).toISOString(),
          inputSnapshot: { code: snapshot.draft.code, codeHash: snapshot.draft.codeHash, draftVersion: snapshot.draft.version,
            message: input.message, brief: snapshot.project.brief, sourceIds: [] } };
        db.prepare('INSERT INTO runs VALUES (?,?,?)').run(run.id, projectId, JSON.stringify(run));
        store.appendMessage(projectId, { commandId: randomUUID(), runId: run.id, role: 'user', content: input.message, sourceIds: [] });
        store.appendEvent({ type: 'run.started', projectId, runId: run.id, data: run });
        return run;
      });
    },
  };
}
