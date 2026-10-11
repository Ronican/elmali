import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, basename } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createStore } from './store.ts';
import { createRunState } from './run-state.ts';

const cleanups: (() => void)[] = [];
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); });
function fixture() {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-t04-'));
  cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  const store = createStore({ dataDir });
  cleanups.push(() => store.close());
  return { store, dataDir };
}
it.each([true, false])('budget reload never invents child completion while cleanup held=%s', held => {
  const { store, dataDir } = fixture();
  const { project } = store.createProject({ name: 'budget', commandId: 'project' });
  const state = createRunState(store);
  const run = state.start(project.id, { commandId: 'run', message: 'techno', mode: 'standard', expectedDraftVersion: 0 });
  state.save({ ...run, status: 'completed', finishReason: 'budget', foregroundHeld: held });
  store.appendEvent({ type: 'task.updated', projectId: project.id, runId: run.id, data: { taskId: run.id, name: 'Üretim', status: 'running' } });
  store.appendEvent({ type: 'task.updated', projectId: project.id, runId: run.id, data: { taskId: 'unfinished', name: 'Review', status: 'running', threadId: 'native' } });
  const completed = store.appendEvent({ type: 'task.updated', projectId: project.id, runId: run.id, data: { taskId: 'done', name: 'Research', status: 'completed', result: 'Checked' } });
  const reopened = createStore({ dataDir }); cleanups.push(() => reopened.close());
  const snapshot = reopened.getProject(project.id);
  expect(snapshot.runs[0]).toMatchObject({ status: 'completed', finishReason: 'budget' });
  expect(snapshot.tasks.find(event => event.data.taskId === run.id)?.data.status).toBe('completed');
  expect(snapshot.tasks.find(event => event.data.taskId === 'unfinished')?.data.status).toBe(held ? 'running' : 'interrupted');
  expect(snapshot.tasks.find(event => event.data.taskId === 'done')).toEqual(completed);
  expect(reopened.events(project.id).find(event => event.type === 'task.updated' && event.data.taskId === 'unfinished')?.data).toMatchObject({ status: 'running' });
});
it('rejects a stale draft write with current version and preserves the persisted original', () => {
  const { store } = fixture();
  const { project } = store.createProject({ name: 'techno', commandId: 'create' });
  store.writeDraft(project.id, { commandId: 'first', expectedVersion: 0, code: 'original' });
  let error: unknown;
  try { store.writeDraft(project.id, { commandId: 'stale', expectedVersion: 0, code: 'lost' }); } catch (caught) { error = caught; }
  expect(error).toMatchObject({ statusCode: 409, code: 'VERSION_CONFLICT', details: { currentVersion: 1 } });
  expect(store.getProject(project.id).draft).toMatchObject({ code: 'original', version: 1 });
});

it('reopens the real file, preserves schema migration and indexes persisted messages with FTS5', () => {
  const { store, dataDir } = fixture();
  const { project } = store.createProject({ name: 'house', commandId: 'p' });
  store.appendMessage(project.id, { commandId: 'm', role: 'user', content: 'techno house ritim', sourceIds: [] });
  const reopened = createStore({ dataDir }); cleanups.push(() => reopened.close());
  expect(reopened.getProject(project.id).messages[0].content).toBe('techno house ritim');
  reopened.transaction(db => {
    expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(3);
    expect(db.prepare('SELECT count(*) AS n FROM schema_migrations').get()?.n).toBe(3);
    expect(db.prepare('SELECT content FROM message_search WHERE message_search MATCH ? AND projectId = ?').get('techno AND house', project.id)?.content).toBe('techno house ritim');
  });
});
it('two independent writer connections cannot overwrite a newer draft', () => {
  const { store, dataDir } = fixture(); const second = createStore({ dataDir }); cleanups.push(() => second.close());
  const { project } = store.createProject({ name: 'two tabs', commandId: 'p' });
  const firstView = store.getProject(project.id); const secondView = second.getProject(project.id);
  store.writeDraft(project.id, { commandId: 'a', expectedVersion: firstView.draft.version, code: 'winner' });
  expect(() => second.writeDraft(project.id, { commandId: 'b', expectedVersion: secondView.draft.version, code: 'loser' })).toThrow('Taslak sürümü değişti');
  expect(second.getProject(project.id).draft.code).toBe('winner');
});
it('replays a committed command after reopen and lost response without duplicate decision/revision/event', () => {
  const { store, dataDir } = fixture(); const { project } = store.createProject({ name: 'retry', commandId: 'p' });
  const command = { commandId: 'accept', expectedVersion: 0, code: 'broken but saved (', origin: 'proposal' as const, decision: { action: 'accept_all' } };
  const result = store.commitRevision(project.id, command); const before = store.events(project.id);
  const reopened = createStore({ dataDir }); cleanups.push(() => reopened.close());
  expect(reopened.commitRevision(project.id, command)).toEqual(result);
  expect(reopened.events(project.id)).toEqual(before);
  reopened.transaction(db => expect(db.prepare('SELECT count(*) AS n FROM decisions').get()?.n).toBe(1));
  expect(result.revisions).toHaveLength(2);
  expect(() => reopened.commitRevision(project.id, { ...command, code: 'different' })).toThrow('Komut başka içerikle kullanıldı');
});
it('rolls back draft, revision, decision, event and command if decision persistence fails', () => {
  const { store } = fixture(); const { project } = store.createProject({ name: 'rollback', commandId: 'p' });
  const before = store.getProject(project.id); const events = store.events(project.id);
  store.transaction(db => db.exec("CREATE TRIGGER fail_decision BEFORE INSERT ON decisions BEGIN SELECT RAISE(ABORT,'disk failure fixture'); END;"));
  const command = { commandId: 'accept', expectedVersion: 0, code: 'new', origin: 'proposal' as const, decision: { action: 'accept_all' } };
  expect(() => store.commitRevision(project.id, command)).toThrow('disk failure fixture');
  expect(store.getProject(project.id)).toEqual(before); expect(store.events(project.id)).toEqual(events);
  store.transaction(db => {
    expect(db.prepare('SELECT count(*) AS n FROM decisions').get()?.n).toBe(0);
    expect(db.prepare('SELECT id FROM commands WHERE id = ?').get('accept')).toBeUndefined();
    db.exec('DROP TRIGGER fail_decision');
  });
  expect(store.commitRevision(project.id, command).draft.code).toBe('new');
});
it('restores an older revision as new history without mutating either snapshot', () => {
  const { store } = fixture(); const initial = store.createProject({ name: 'history', commandId: 'p' });
  const changed = store.commitRevision(initial.project.id, { commandId: 'edit', code: 'new', expectedVersion: 0, origin: 'manual' });
  const restored = store.restoreRevision(initial.project.id, { commandId: 'restore', revisionId: initial.revisions[0].id, expectedDraftVersion: 1 });
  expect(restored.draft).toMatchObject({ code: '', version: 2 });
  expect(restored.revisions.slice(0, 2)).toEqual(changed.revisions);
  expect(restored.revisions[2]).toMatchObject({ origin: 'restore', parentId: changed.revisions[1].id });
  store.transaction(db => expect(() => db.prepare('UPDATE revisions SET code = ? WHERE id = ?').run('tamper', initial.revisions[0].id)).toThrow('immutable revision'));
});
it('keeps mode and code independent across projects with settings concurrency and idempotent retries', () => {
  const { store } = fixture(); const a = store.createProject({ name: 'a', commandId: 'a' }); const b = store.createProject({ name: 'b', commandId: 'b' });
  const command = { commandId: 'mode', mode: 'fast' as const, expectedSettingsVersion: 0 };
  const result = store.updateSettings(a.project.id, command);
  expect(store.updateSettings(a.project.id, command)).toEqual(result);
  expect(() => store.updateSettings(a.project.id, { ...command, commandId: 'old' })).toThrow('Ayar sürümü değişti');
  expect(store.getProject(b.project.id).project).toMatchObject({ mode: 'standard', settingsVersion: 0 });
  expect(store.getProject(a.project.id).draft.version).toBe(0);
});
it('backup and restore use new separate directories without changing live WAL history', async () => {
  const { store, dataDir } = fixture(); const root = mkdtempSync(join(tmpdir(), 'elmali-backup-')); cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  const initial = store.createProject({ name: 'backup', commandId: 'p' });
  const saved = store.commitRevision(initial.project.id, { commandId: 'v1', code: 'saved', expectedVersion: 0, origin: 'manual' });
  const backupPath = await store.backupTo(join(root, 'backup'));
  store.writeDraft(initial.project.id, { commandId: 'v2', code: 'live', expectedVersion: 1 });
  const { restoreBackup } = await import('./store.ts');
  const restored = await restoreBackup({ backupPath, dataDir: join(root, 'restore') }); cleanups.push(() => restored.close());
  expect(restored.getProject(initial.project.id)).toEqual(saved);
  expect(store.getProject(initial.project.id).draft.code).toBe('live');
  await expect(store.backupTo(dataDir)).rejects.toThrow('Ayrı veri dizini');
  await expect(restoreBackup({ backupPath, dataDir: join(root, 'restore') })).rejects.toThrow();
});
it.each(['../escape', 'a/b', 'a'.repeat(129), '', 'name\0'])('rejects malformed project ID %j', id => {
  const { store } = fixture(); expect(() => store.getProject(id)).toThrow('Geçersiz kimlik');
});
it('rejects oversized UTF8 code/chat and unsafe versions at the store boundary', () => {
  const { store } = fixture(); const { project } = store.createProject({ name: 'limits', commandId: 'p' });
  expect(() => store.writeDraft(project.id, { commandId: 'big', code: 'ş'.repeat(131073), expectedVersion: 0 })).toThrow('Metin boyutu');
  expect(() => store.appendMessage(project.id, { commandId: 'msg', content: 'a'.repeat(32769), role: 'user', sourceIds: [] })).toThrow('Metin boyutu');
  expect(() => store.writeDraft(project.id, { commandId: 'nan', code: '', expectedVersion: NaN })).toThrow('Geçersiz sürüm');
  expect(store.getProject(project.id).draft.version).toBe(0);
});
it('rejects cross-project restore and same commandId reused for a different project', () => {
  const { store } = fixture(); const a = store.createProject({ name: 'a', commandId: 'a' }); const b = store.createProject({ name: 'b', commandId: 'b' });
  expect(() => store.restoreRevision(b.project.id, { commandId: 'cross', revisionId: a.revisions[0].id, expectedDraftVersion: 0 })).toThrow('Revizyon bulunamadı');
  store.writeDraft(a.project.id, { commandId: 'write', code: 'a', expectedVersion: 0 });
  expect(() => store.writeDraft(b.project.id, { commandId: 'write', code: 'a', expectedVersion: 0 })).toThrow('Komut başka içerikle');
});

it('serializes two actual process writers so exactly one version-zero write wins', async () => {
  const { execFile } = await import('node:child_process'); const { promisify } = await import('node:util');
  const execute = promisify(execFile); const { store, dataDir } = fixture(); const { project } = store.createProject({ name: 'process race', commandId: 'p' });
  const run = (id: string) => execute(process.execPath, ['--input-type=module', '--eval', `
    import { createStore } from ${JSON.stringify(new URL('./store.ts', import.meta.url).href)};
    const store = createStore({dataDir:${JSON.stringify(dataDir)}});
    try { store.writeDraft(${JSON.stringify(project.id)}, {commandId:${JSON.stringify(id)},code:${JSON.stringify(id)},expectedVersion:0}); console.log('saved'); }
    catch (error) { console.log(error.code); } finally { store.close(); }
  `]);
  const results = await Promise.all([run('writer_a'), run('writer_b')]);
  expect(results.map(result => result.stdout.trim()).sort()).toEqual(['VERSION_CONFLICT', 'saved']);
  expect(store.getProject(project.id).draft.version).toBe(1);
});

it('rejects relative backup destinations before creating any directory', async () => {
  const { store } = fixture();
  const root = mkdtempSync(join(tmpdir(), 'elmali-relative-')); cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  await expect(store.backupTo(relative(process.cwd(), join(root, 'backup')))).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
});
it('v2 duration migration preserves revisions and creates recoverable pre-migration backup', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readdirSync } = await import('node:fs');
  const { sql: initial } = await import('./migrations/001.ts');
  const { sql: knowledge } = await import('./migrations/002.ts');
  const { restoreBackup } = await import('./store.ts');
  const dir = mkdtempSync(join(tmpdir(), 'elmali-migrate-duration-')); cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(join(dir, 'elmali.sqlite'));
  db.exec(initial); db.exec(knowledge); db.exec('PRAGMA user_version=2');
  db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(1, '2026-10-11'); db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(2, '2026-10-11');
  db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?)').run('p', 'before', '2026-10-11', '2026-10-11', 'fast', 0, null, '');
  db.prepare('INSERT INTO drafts VALUES (?,?,?,?,?)').run('p', 'old', 0, 'hash', '2026-10-11');
  db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?,?,?)').run('r', 'p', null, 'old', 'hash', 'manual', '2026-10-11'); db.close();
  const migrated = createStore({ dataDir: dir }); cleanups.push(() => migrated.close());
  expect(migrated.getProject('p').revisions[0]).toMatchObject({ code: 'old', durationSeconds: 60 });
  const backup = readdirSync(dir).find(name => name.startsWith('pre-migration-v2-'))!;
  const restoredDir = join(tmpdir(), `${basename(dir)}-restored`); cleanups.push(() => rmSync(restoredDir, { recursive: true, force: true }));
  const restored = await restoreBackup({ backupPath: join(dir, backup), dataDir: restoredDir }); cleanups.push(() => restored.close());
  expect(restored.getProject('p').revisions[0]).toMatchObject({ code: 'old', durationSeconds: 60 });
  const backupDir = join(tmpdir(), `${basename(dir)}-current-backup`); cleanups.push(() => rmSync(backupDir, { recursive: true, force: true }));
  const currentBackup = await migrated.backupTo(backupDir);
  const currentDir = join(tmpdir(), `${basename(dir)}-current-restored`); cleanups.push(() => rmSync(currentDir, { recursive: true, force: true }));
  const current = await restoreBackup({ backupPath: currentBackup, dataDir: currentDir }); cleanups.push(() => current.close());
  expect(current.getProject('p').revisions).toEqual(migrated.getProject('p').revisions);
});
