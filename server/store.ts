import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, realpathSync, existsSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import type { ApiError, AppEvent, Draft, DraftWriteCommand, GenerationMode, Message, Project, Proposal, Revision, Run, ProjectSnapshot } from '../shared/types.ts';
import { sql as initialSql, version as initialVersion } from './migrations/001.ts';
import { sql as knowledgeSql, version as knowledgeVersion } from './migrations/002.ts';
import { sql as durationSql, version as durationVersion } from './migrations/003.ts';

import { sql as samplesSql, version as schemaVersion } from './migrations/004.ts';

export class StoreError extends Error {
  readonly code: ApiError['error']['code'];
  readonly statusCode: number;
  readonly details?: Record<string, unknown>;
  constructor(statusCode: number, code: ApiError['error']['code'], message: string, details?: Record<string, unknown>) {
    super(message); this.statusCode = statusCode; this.code = code; this.details = details;
  }
}
export function assertId(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value)) throw new StoreError(400, 'VALIDATION_FAILED', 'Geçersiz kimlik.');
}
export function assertText(value: unknown, bytes: number): asserts value is string {
  if (typeof value !== 'string' || Buffer.byteLength(value, 'utf8') > bytes) throw new StoreError(400, 'VALIDATION_FAILED', 'Metin boyutu geçersiz.');
}
export function assertVersion(value: unknown): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new StoreError(400, 'VALIDATION_FAILED', 'Geçersiz sürüm.');
}
export const codeHash = (code: string) => createHash('sha256').update(code, 'utf8').digest('hex');
export type { ProjectSnapshot } from '../shared/types.ts';
type EventInput = AppEvent extends infer E ? E extends AppEvent ? Omit<E, 'seq' | 'at'> : never : never;
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
function contained(root: string, path: string) {
  const rel = relative(root, path);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}
function freshDirectory(path: string, sourceDir: string) {
  if (!isAbsolute(path) || path.includes('\0')) throw new StoreError(400, 'VALIDATION_FAILED', 'Mutlak yedek dizini gerekli.');
  const parent = realpathSync(dirname(resolve(path)));
  const target = join(parent, basename(resolve(path)));
  if (contained(sourceDir, target) || contained(target, sourceDir)) throw new StoreError(400, 'VALIDATION_FAILED', 'Ayrı veri dizini gerekli.');
  mkdirSync(target, { mode: 0o700 }); // Exclusive creation prevents replacing existing data or following target symlinks.
  return target;
}
export async function restoreBackup({ backupPath, dataDir }: { backupPath: string; dataDir: string }) {
  if (!isAbsolute(backupPath) || backupPath.includes('\0')) throw new StoreError(400, 'VALIDATION_FAILED', 'Mutlak yedek yolu gerekli.');
  if (lstatSync(backupPath).isSymbolicLink()) throw new StoreError(400, 'VALIDATION_FAILED', 'Yedek symlink olamaz.');
  const sourcePath = realpathSync(backupPath);
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    if (source.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' ||
        ![initialVersion, knowledgeVersion, durationVersion, schemaVersion].includes(Number(source.prepare('PRAGMA user_version').get()?.user_version))) {
      throw new StoreError(400, 'VALIDATION_FAILED', 'Yedek şeması veya bütünlüğü geçersiz.');
    }
    const target = freshDirectory(dataDir, dirname(sourcePath));
    await backup(source, join(target, 'elmali.sqlite'));
    return createStore({ dataDir: target });
  } finally { source.close(); }
}
export function createStore({ dataDir }: { dataDir: string }) {
  if (!isAbsolute(dataDir) || dataDir.includes('\0')) throw new StoreError(400, 'VALIDATION_FAILED', 'Mutlak veri dizini gerekli.');
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  if (lstatSync(dataDir).isSymbolicLink()) throw new StoreError(400, 'VALIDATION_FAILED', 'Veri dizini symlink olamaz.');
  const root = realpathSync(dataDir);
  const path = join(root, 'elmali.sqlite');
  if (existsSync(path) && (!lstatSync(path).isFile() || lstatSync(path).isSymbolicLink())) throw new StoreError(400, 'VALIDATION_FAILED', 'Geçersiz DB dosyası.');
  const db = new DatabaseSync(path, { timeout: 1000 });
  let depth = 0;
  function transaction<T>(work: (db: DatabaseSync) => T): T {
    if (work.constructor.name === 'AsyncFunction') throw new StoreError(400, 'VALIDATION_FAILED', 'Transaction senkron olmalı.');
    const savepoint = `store_${depth}`;
    db.exec(depth === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${savepoint}`);
    depth++;
    try {
      const result = work(db);
      if (result instanceof Promise) throw new StoreError(400, 'VALIDATION_FAILED', 'Transaction senkron olmalı.');
      db.exec(depth === 1 ? 'COMMIT' : `RELEASE ${savepoint}`);
      return result;
    } catch (error) {
      db.exec(depth === 1 ? 'ROLLBACK' : `ROLLBACK TO ${savepoint}; RELEASE ${savepoint}`);
      throw error;
    } finally { depth--; }
  }
  try {
    const originalVersion = Number(db.prepare('PRAGMA user_version').get()?.user_version);
    if ([initialVersion, knowledgeVersion, durationVersion].includes(originalVersion)) {
      // VACUUM INTO includes committed WAL pages in a consistent SQLite snapshot.
      db.prepare('VACUUM INTO ?').run(join(root, `pre-migration-v${originalVersion}-${randomUUID()}.sqlite`));
    }
    transaction(() => {
      const current = Number(db.prepare('PRAGMA user_version').get()?.user_version);
      if (current > schemaVersion) throw new StoreError(400, 'VALIDATION_FAILED', 'DB şeması uygulamadan yeni.');
      if (current === 0) {
        if (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get()) throw new StoreError(400, 'VALIDATION_FAILED', 'Sürümsüz mevcut DB değiştirilmedi.');
        db.exec(initialSql);
        db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(initialVersion, new Date().toISOString());
      }
      if (current < knowledgeVersion) {
        db.exec(knowledgeSql);
        db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(knowledgeVersion, new Date().toISOString());
      }
      if (current < durationVersion) {
        db.exec(durationSql);
        db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(durationVersion, new Date().toISOString());
      }
      if (current < schemaVersion) {
        db.exec(samplesSql);
        db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(schemaVersion, new Date().toISOString());
        db.exec(`PRAGMA user_version = ${schemaVersion}`);
      }
    });
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
  } catch (error) { db.close(); throw error; }
  function command<T>(id: string, payload: unknown, work: (db: DatabaseSync) => T): T {
    assertId(id);
    if (work.constructor.name === 'AsyncFunction') throw new StoreError(400, 'VALIDATION_FAILED', 'Komut senkron olmalı.');
    return transaction(() => {
      const content = canonical(payload);
      const previous = db.prepare('SELECT payload, result FROM commands WHERE id = ?').get(id);
      if (previous) {
        if (previous.payload !== content) throw new StoreError(409, 'VERSION_CONFLICT', 'Komut başka içerikle kullanıldı.', { commandId: id });
        return JSON.parse(previous.result as string) as T;
      }
      const result = work(db);
      if (result instanceof Promise) throw new StoreError(400, 'VALIDATION_FAILED', 'Komut senkron olmalı.');
      db.prepare('INSERT INTO commands VALUES (?,?,?)').run(id, content, JSON.stringify(result));
      return result;
    });
  }
  function project(id: string): Project {
    assertId(id);
    const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    if (!row) throw new StoreError(404, 'VALIDATION_FAILED', 'Proje bulunamadı.');
    return row as unknown as Project;
  }
  function draft(id: string): Draft { return db.prepare('SELECT * FROM drafts WHERE projectId = ?').get(id) as unknown as Draft; }
  function getProject(id: string): ProjectSnapshot {
    return transaction(() => {
      const events = db.prepare("SELECT * FROM events WHERE projectId=? AND type IN ('task.updated','validation.requested','validation.updated') ORDER BY seq").all(id)
        .map(row => ({ seq: Number(row.seq), type: row.type, projectId: id, ...(row.runId ? { runId: row.runId } : {}), at: row.at, data: JSON.parse(row.data as string) }) as AppEvent);
      const runs = db.prepare('SELECT data FROM runs WHERE projectId=? ORDER BY rowid').all(id).map(row => JSON.parse(row.data as string) as Run);
      const tasks = new Map<string, Extract<AppEvent, { type: 'task.updated' }>>();
      const validations = new Map<string, Extract<AppEvent, { type: 'validation.updated' }>['data']>();
      const requests = new Map<string, Extract<AppEvent, { type: 'validation.requested' }>>();
      for (const event of events) {
        if (event.type === 'task.updated') tasks.set(event.data.taskId, event);
        if (event.type === 'validation.requested') requests.set(event.data.validationId, event);
        if (event.type === 'validation.updated') { validations.set(event.data.id, event.data); requests.delete(event.data.id); }
      }
      for (const [key, event] of tasks) {
        const run = runs.find(run => run.id === event.runId);
        if (run && !['queued','running','waiting_input'].includes(run.status) && ['queued','running','waiting_input'].includes(event.data.status)) {
          const child = event.data.taskId !== run.id;
          if (child && 'foregroundHeld' in run && run.foregroundHeld) continue;
          tasks.set(key, { ...event, data: { ...event.data, status: child ? 'interrupted' : run.status, result: run.finishReason ?? 'Run finished.' } });
        }
      }
      return { project: project(id), draft: draft(id),
      tasks: [...tasks.values()], validations: [...validations.values()],
      validationRequests: [...requests.values()].filter(event => runs.some(run => run.id === event.runId && ['queued','running','waiting_input'].includes(run.status))),
      lastSeq: Number(db.prepare('SELECT COALESCE(MAX(seq),0) AS seq FROM events WHERE projectId = ?').get(id)?.seq),
      revisions: db.prepare('SELECT id,projectId,parentId,code,codeHash,origin,createdAt,COALESCE(durationSeconds,60) AS durationSeconds FROM revisions WHERE projectId = ? ORDER BY rowid').all(id) as unknown as Revision[],
      messages: db.prepare('SELECT data FROM messages WHERE projectId = ? ORDER BY rowid').all(id).map(row => JSON.parse(row.data as string) as Message),
      runs,
      proposals: db.prepare('SELECT proposals.data FROM proposals JOIN runs ON proposals.runId = runs.id WHERE runs.projectId = ? ORDER BY proposals.rowid').all(id).map(row => JSON.parse(row.data as string) as Proposal),
    }; });
  }
  function appendEvent(input: EventInput): AppEvent {
    project(input.projectId);
    const at = new Date().toISOString();
    const result = db.prepare('INSERT INTO events(projectId,runId,type,at,data) VALUES (?,?,?,?,?)').run(input.projectId, input.runId ?? null, input.type, at, JSON.stringify(input.data));
    return { ...input, seq: Number(result.lastInsertRowid), at } as AppEvent;
  }
  function checkDraft(id: string, expected: number) {
    assertVersion(expected); project(id);
    const current = draft(id);
    if (current.version !== expected) throw new StoreError(409, 'VERSION_CONFLICT', 'Taslak sürümü değişti.', { currentVersion: current.version, draft: current });
    return current;
  }
  function write(id: string, code: string, expectedVersion: number, acceptingProposalId?: string): Draft {
    assertText(code, 256 * 1024); checkDraft(id, expectedVersion);
    const now = new Date().toISOString();
    db.prepare('UPDATE drafts SET code = ?, version = version + 1, codeHash = ?, updatedAt = ? WHERE projectId = ? AND version = ?').run(code, codeHash(code), now, id, expectedVersion);
    db.prepare('UPDATE projects SET updatedAt = ? WHERE id = ?').run(now, id);
    const updated = draft(id);
    for (const row of db.prepare("SELECT proposals.id,proposals.data FROM proposals JOIN runs ON proposals.runId = runs.id WHERE runs.projectId = ? AND json_extract(proposals.data,'$.status') = 'pending'").all(id)) {
      const proposal = JSON.parse(row.data as string) as Proposal;
      if (proposal.id === acceptingProposalId) continue;
      if (proposal.baseDraftVersion !== updated.version || proposal.baseCodeHash !== updated.codeHash || proposal.baseCode !== updated.code) {
        proposal.status = 'stale';
        db.prepare('UPDATE proposals SET data = ? WHERE id = ?').run(JSON.stringify(proposal), proposal.id);
        appendEvent({ type: 'proposal.updated', projectId: id, runId: proposal.runId, data: proposal });
      }
    }
    appendEvent({ type: 'draft.updated', projectId: id, data: updated });
    return updated;
  }
  function revision(id: string, code: string, origin: Revision['origin'], durationSeconds?: number): Revision {
    durationSeconds ??= Number(db.prepare('SELECT COALESCE(durationSeconds,60) AS duration FROM revisions WHERE id=?').get(project(id).activeRevisionId)?.duration ?? 60);
    if (!Number.isFinite(durationSeconds) || durationSeconds < 30 || durationSeconds > 90) throw new StoreError(400, 'VALIDATION_FAILED', 'Revizyon süresi geçersiz.');
    const value: Revision = { id: randomUUID(), projectId: id, parentId: project(id).activeRevisionId, code, codeHash: codeHash(code), origin, durationSeconds, createdAt: new Date().toISOString() };
    db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?,?,?,?)').run(value.id, id, value.parentId, code, value.codeHash, origin, value.createdAt, durationSeconds);
    db.prepare('UPDATE projects SET activeRevisionId = ?, updatedAt = ? WHERE id = ?').run(value.id, value.createdAt, id);
    appendEvent({ type: 'revision.created', projectId: id, data: value });
    return value;
  }
  return {
    path, transaction, command, appendEvent, getProject,
    close: () => db.close(),
    listProjects: () => db.prepare('SELECT * FROM projects ORDER BY updatedAt DESC, id').all() as unknown as Project[],
    createProject(input: { name: string; commandId: string; brief?: string }) {
      assertText(input.name, 256); assertText(input.brief ?? '', 32 * 1024);
      if (!input.name.trim()) throw new StoreError(400, 'VALIDATION_FAILED', 'Proje adı gerekli.');
      return command(input.commandId, { operation: 'createProject', name: input.name, brief: input.brief ?? '' }, () => {
        const id = randomUUID(); const now = new Date().toISOString();
        db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?)').run(id, input.name, now, now, 'standard', 0, null, input.brief ?? '');
        db.prepare('INSERT INTO drafts VALUES (?,?,?,?,?)').run(id, '', 0, codeHash(''), now);
        revision(id, '', 'manual');
        appendEvent({ type: 'project.created', projectId: id, data: project(id) });
        return getProject(id);
      });
    },
    writeDraft(id: string, input: DraftWriteCommand) {
      assertId(id); assertText(input.code, 256 * 1024); assertVersion(input.expectedVersion);
      return command(input.commandId, { operation: 'writeDraft', projectId: id, ...input }, () => write(id, input.code, input.expectedVersion));
    },
    updateSettings(id: string, input: { commandId: string; mode: GenerationMode; expectedSettingsVersion: number }) {
      assertId(id); assertVersion(input.expectedSettingsVersion);
      if (input.mode !== 'fast' && input.mode !== 'standard') throw new StoreError(400, 'VALIDATION_FAILED', 'Geçersiz mod.');
      return command(input.commandId, { operation: 'updateSettings', projectId: id, ...input }, () => {
        const current = project(id);
        if (current.settingsVersion !== input.expectedSettingsVersion) throw new StoreError(409, 'VERSION_CONFLICT', 'Ayar sürümü değişti.', { currentVersion: current.settingsVersion, project: current });
        db.prepare('UPDATE projects SET mode = ?, settingsVersion = settingsVersion + 1, updatedAt = ? WHERE id = ?').run(input.mode, new Date().toISOString(), id);
        const updated = project(id); appendEvent({ type: 'project.updated', projectId: id, data: updated }); return updated;
      });
    },
    commitRevision(id: string, input: { commandId: string; code: string; expectedVersion: number; origin: 'manual' | 'proposal'; decision?: Record<string, unknown>; proposalId?: string; durationSeconds?: number }) {
      assertId(id); assertText(input.code, 256 * 1024); assertVersion(input.expectedVersion);
      if (input.origin !== 'manual' && input.origin !== 'proposal') throw new StoreError(400, 'VALIDATION_FAILED', 'Geçersiz revizyon kaynağı.');
      return command(input.commandId, { operation: 'commitRevision', projectId: id, ...input }, () => {
        if (input.proposalId !== undefined) {
          assertId(input.proposalId);
          if (input.origin !== 'proposal' || !db.prepare('SELECT proposals.id FROM proposals JOIN runs ON proposals.runId = runs.id WHERE proposals.id = ? AND runs.projectId = ?').get(input.proposalId, id)) throw new StoreError(400, 'VALIDATION_FAILED', 'Öneri aidiyeti geçersiz.');
        }
        write(id, input.code, input.expectedVersion, input.proposalId);
        const created = revision(id, input.code, input.origin, input.durationSeconds);
        if (input.decision) db.prepare('INSERT INTO decisions VALUES (?,?,?,?,?)').run(randomUUID(), id, created.id, input.commandId, JSON.stringify(input.decision));
        return getProject(id);
      });
    },
    restoreRevision(id: string, input: { commandId: string; revisionId: string; expectedDraftVersion: number }) {
      assertId(id); assertId(input.revisionId); assertVersion(input.expectedDraftVersion);
      return command(input.commandId, { operation: 'restoreRevision', projectId: id, ...input }, () => {
        project(id);
        const old = db.prepare('SELECT * FROM revisions WHERE id = ? AND projectId = ?').get(input.revisionId, id) as unknown as Revision | undefined;
        if (!old) throw new StoreError(404, 'VALIDATION_FAILED', 'Revizyon bulunamadı.');
        write(id, old.code, input.expectedDraftVersion); revision(id, old.code, 'restore', old.durationSeconds ?? 60); return getProject(id);
      });
    },
    appendMessage(id: string, input: { commandId: string; role: Message['role']; content: string; sourceIds: string[]; runId?: string }) {
      assertId(id); assertText(input.content, 32 * 1024);
      if (!['user','assistant','system'].includes(input.role) || !Array.isArray(input.sourceIds) || input.sourceIds.length > 256) throw new StoreError(400, 'VALIDATION_FAILED', 'Geçersiz mesaj.');
      input.sourceIds.forEach(assertId); if (input.runId !== undefined) assertId(input.runId);
      return command(input.commandId, { operation: 'appendMessage', projectId: id, ...input }, () => {
        project(id);
        if (input.runId && !db.prepare('SELECT id FROM runs WHERE id = ? AND projectId = ?').get(input.runId, id)) throw new StoreError(404, 'VALIDATION_FAILED', 'Run bulunamadı.');
        const message: Message = { id: randomUUID(), projectId: id, role: input.role, content: input.content, sourceIds: input.sourceIds, createdAt: new Date().toISOString(), ...(input.runId ? { runId: input.runId } : {}) };
        db.prepare('INSERT INTO messages VALUES (?,?,?)').run(message.id, id, JSON.stringify(message));
        db.prepare('INSERT INTO message_search VALUES (?,?,?)').run(message.id, id, message.content);
        appendEvent({ type: 'message.created', projectId: id, data: message }); return message;
      });
    },
    events(id: string, after = 0): AppEvent[] {
      project(id); assertVersion(after);
      return db.prepare('SELECT * FROM events WHERE projectId = ? AND seq > ? ORDER BY seq').all(id, after).map(row => ({ seq: row.seq, projectId: row.projectId, ...(row.runId ? { runId: row.runId } : {}), type: row.type, at: row.at, data: JSON.parse(row.data as string) }) as AppEvent);
    },
    async backupTo(dataDir: string) {
      if (depth !== 0) throw new StoreError(400, 'VALIDATION_FAILED', 'Açık transaction yedeklenemez.');
      const target = freshDirectory(dataDir, root);
      const backupPath = join(target, 'elmali.sqlite'); await backup(db, backupPath); return backupPath;
    },
  };
}
export type Store = ReturnType<typeof createStore>;
