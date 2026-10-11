import { randomUUID } from 'node:crypto';
import type { GenerationMode, InputRequest, Run } from '../shared/types.ts';
import { assertId, assertText, assertVersion, StoreError, type Store } from './store.ts';

export type RunRecord = Run & { inputRequests?: InputRequest[]; foregroundHeld?: boolean; assistantMessageId?: string };
export const activeRun = (run: Run) => ['queued', 'running', 'waiting_input'].includes(run.status);
export interface StartRunCommand { commandId: string; message: string; mode: GenerationMode; expectedDraftVersion: number }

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
          run.status = 'interrupted'; run.finishReason = 'BACKEND_RESTART'; run.inputRequests = [];
          store.appendEvent({ type: 'run.finished', projectId: run.projectId, runId: run.id, data: run });
        }
        run.foregroundHeld = false; save(run);
      }
    });
  }
  return {
    get, save, recover,
    start(projectId: string, input: StartRunCommand) {
      assertId(projectId); assertId(input.commandId); assertText(input.message, 32 * 1024); assertVersion(input.expectedDraftVersion);
      if (!input.message.trim() || !['fast', 'standard'].includes(input.mode)) throw new StoreError(400, 'VALIDATION_FAILED', 'Geçersiz üretim isteği.');
      return store.command(input.commandId, { operation: 'startRun', projectId, ...input }, db => {
        const snapshot = store.getProject(projectId);
        if (db.prepare("SELECT id FROM runs WHERE json_extract(data,'$.status') IN ('queued','running','waiting_input') OR json_extract(data,'$.foregroundHeld') = 1").get()) throw new StoreError(409, 'RUN_ACTIVE', 'Aktif üretim tamamlanmalı.');
        if (snapshot.draft.version !== input.expectedDraftVersion) throw new StoreError(409, 'VERSION_CONFLICT', 'Taslak sürümü değişti.', { draft: snapshot.draft });
        if (snapshot.proposals.some(p => p.status === 'pending' || p.status === 'stale')) throw new StoreError(409, 'PROPOSAL_STALE', 'Önce açık öneriyi kapatın.');
        const run: RunRecord = { id: randomUUID(), projectId, mode: input.mode, status: 'queued', providerIds: {}, foregroundHeld: true,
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
