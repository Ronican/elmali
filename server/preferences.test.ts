import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { loadProjectPreferences } from './preferences.ts';
import { codeHash, createStore } from './store.ts';

const paths: string[] = []; const stores: ReturnType<typeof createStore>[] = [];
afterEach(() => { stores.splice(0).reverse().forEach(store => store.close()); paths.splice(0).forEach(path => rmSync(path, { recursive: true, force: true })); });
function setup() {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-t12-preferences-')); paths.push(dataDir);
  const store = createStore({ dataDir }); stores.push(store);
  const a = store.createProject({ name: 'A', commandId: 'create-a' }).project.id;
  const b = store.createProject({ name: 'B', commandId: 'create-b' }).project.id;
  const before = { id: 'proposal-a', runId: 'run-a', baseCode: '', baseDraftVersion: 0, baseCodeHash: codeHash(''), candidateCode: 's("hh*16")', version: 1, status: 'pending' };
  const after = { ...before, candidateCode: '', version: 2, status: 'rejected' };
  const run = { id: 'run-a', projectId: a, inputSnapshot: { message: 'Davulları koru, hi-hat daha az olsun.' } };
  store.transaction(db => {
    db.prepare('INSERT INTO runs VALUES(?,?,?)').run('run-a', a, JSON.stringify(run));
    db.prepare('INSERT INTO proposals VALUES(?,?,?)').run('proposal-a', 'run-a', JSON.stringify(after));
    db.prepare('INSERT INTO decisions VALUES(?,?,?,?,?)').run('decision-a', a, null, 'decision-command', JSON.stringify({ action: 'reject_all', proposalId: 'proposal-a', before, after, acceptedCodeHash: null }));
  });
  return { store, dataDir, a, b, before, after };
}
it('projects actual durable T05 reject records after reload without applying or generalizing them', () => {
  const { store, dataDir, a, b } = setup(); store.close(); stores.splice(stores.indexOf(store), 1);
  const reloaded = createStore({ dataDir }); stores.push(reloaded);
  expect(loadProjectPreferences(reloaded, a).preferences).toEqual([expect.objectContaining({ scope: 'project', projectId: a, action: 'reject_all', intent: 'Davulları koru, hi-hat daha az olsun.', applied: false, revisionId: null, acceptedCodeHash: null })]);
  expect(loadProjectPreferences(reloaded, b).preferences).toEqual([]);
  expect(reloaded.getProject(a).draft.code).toBe('');
});
it('requires actual accepted revision hash before a decision may be described as applied', () => {
  const { store, a, before, after } = setup();
  const accepted = store.commitRevision(a, { commandId: 'accepted-revision', code: 's("bd*4")', expectedVersion: 0, origin: 'proposal' });
  const revisionId = accepted.project.activeRevisionId;
  store.transaction(db => db.prepare('UPDATE decisions SET revisionId=?,data=? WHERE id=?').run(revisionId,
    JSON.stringify({ action: 'accept_all', proposalId: 'proposal-a', before, after: { ...after, status: 'accepted' }, acceptedCodeHash: accepted.draft.codeHash }), 'decision-a'));
  expect(loadProjectPreferences(store, a).decisions[0]).toMatchObject({ applied: true, revisionId, acceptedCodeHash: accepted.draft.codeHash });
  store.transaction(db => db.prepare("UPDATE decisions SET data=json_set(data,'$.acceptedCodeHash','invented') WHERE id='decision-a'").run());
  const result = loadProjectPreferences(store, a); expect(result.preferences).toEqual([]); expect(result.gaps[0]).toContain('not inferred');
});
it('ignores legacy/malformed decision records explicitly and never invents missing user intent', () => {
  const { store, a } = setup();
  store.transaction(db => db.prepare("UPDATE decisions SET data='{}' WHERE id='decision-a'").run());
  const result = loadProjectPreferences(store, a); expect(result.decisions).toEqual([]); expect(result.gaps).toHaveLength(1);
});
it('never joins a foreign project run into preference evidence', () => {
  const { store, a, b } = setup();
  store.transaction(db => db.prepare('UPDATE runs SET projectId=? WHERE id=?').run(b, 'run-a'));
  const result = loadProjectPreferences(store, a); expect(result.preferences).toEqual([]); expect(result.gaps).toHaveLength(1);
});
