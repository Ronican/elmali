import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import type { Proposal } from '../shared/types';
import { ApiFailure, createApi, type StudioApi } from '../src/api';
import { createProjectState } from '../src/project-state';
import { createProposals } from '../server/proposals';
import { createRunState } from '../server/run-state';
import { createStore, StoreError } from '../server/store';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
  vi.useRealTimers();
});

async function fixture() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-restore-candidate-'));
  cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  let store = createStore({ dataDir }); cleanups.push(() => store.close());
  const initial = store.createProject({ commandId: 'project', name: 'Restore candidate' });
  const projectId = initial.project.id;
  const draft = store.writeDraft(projectId, { commandId: 'draft', code: 'a\nb', expectedVersion: 0 });
  const runs = createRunState(store);
  const run = runs.start(projectId, { commandId: 'run', message: 'Change A+B', mode: 'fast', expectedDraftVersion: 1 });
  runs.save({ ...run, status: 'completed', foregroundHeld: false });
  const proposal: Proposal = { id: 'proposal', runId: run.id, baseCode: draft.code, baseCodeHash: draft.codeHash, baseDraftVersion: draft.version, candidateCode: 'A\nB', version: 0, status: 'pending' };
  store.transaction(db => db.prepare('INSERT INTO proposals VALUES (?,?,?)').run(proposal.id, run.id, JSON.stringify(proposal)));
  const api: StudioApi = {
    ...createApi(),
    status: async () => ({ status: { connected: true, authMethod: 'chatgpt', features: [] } }),
    knowledge: async () => ({ corpusVersion: null, sources: [], coverage: [], gaps: [] }),
    events: () => () => {},
    list: async () => store.listProjects(),
    get: async id => store.getProject(id),
    write: async (id, command) => store.writeDraft(id, command),
    candidate: async (id, command) => createProposals(store).edit(id, command),
    restore: async (id, command) => {
      try { return store.restoreRevision(id, command); }
      catch (error) {
        if (error instanceof StoreError) throw new ApiFailure(error.statusCode, error.code, error.message);
        throw error;
      }
    },
  };
  const studio = createProjectState(api); cleanups.push(() => studio.dispose());
  await studio.initialize(projectId);
  return { api, studio, projectId, revisionId: initial.revisions[0].id, get store() { return store; },
    reopen() { store.close(); store = createStore({ dataDir }); return store.getProject(projectId); } };
}

test('immediate restore persists the pending candidate before replacing the snapshot and survives SQLite reopen', async () => {
  const f = await fixture(); const before = f.store.getProject(f.projectId);
  f.studio.editCandidate('A\nB // local candidate');
  expect(f.studio.getState().candidateSave?.status).toBe('pending');
  await f.studio.restore(f.revisionId);
  expect(f.store.getProject(f.projectId).proposals[0].candidateCode).toBe('A\nB // local candidate');
  expect(f.studio.getState().candidateSave).toMatchObject({ code: 'A\nB // local candidate', version: 1, status: 'saved' });
  const reopened = f.reopen();
  expect(reopened.proposals[0]).toMatchObject({ candidateCode: 'A\nB // local candidate', version: 1, status: 'stale' });
  expect(reopened.draft).toMatchObject({ code: '', version: 2 });
  expect(reopened.revisions).toHaveLength(before.revisions.length + 1);
  expect(reopened.revisions[0]).toEqual(before.revisions[0]);
});

test('failed SQLite candidate write blocks restore, retains local text and can retry without losing history', async () => {
  const f = await fixture(); const before = f.store.getProject(f.projectId);
  f.store.transaction(db => db.exec("CREATE TRIGGER fail_candidate BEFORE UPDATE ON proposals WHEN json_extract(NEW.data,'$.candidateCode') != json_extract(OLD.data,'$.candidateCode') BEGIN SELECT RAISE(ABORT,'candidate write failed'); END"));
  f.studio.editCandidate('keep local candidate');
  await expect(f.studio.restore(f.revisionId)).rejects.toThrow('candidate write failed');
  expect(f.store.getProject(f.projectId)).toEqual(before);
  expect(f.studio.getState().candidateSave).toMatchObject({ code: 'keep local candidate', status: 'error' });
  expect(f.studio.getState().pendingRestore).toBeNull();
  expect(f.studio.getState().error?.message).toContain('candidate write failed');
  f.store.transaction(db => db.exec('DROP TRIGGER fail_candidate'));
  await f.studio.restore(f.revisionId);
  const reopened = f.reopen();
  expect(reopened.proposals[0].candidateCode).toBe('keep local candidate');
  expect(reopened.revisions).toHaveLength(before.revisions.length + 1);
});

test('restore waits for an in-flight candidate autosave before replacing the snapshot', async () => {
  const f = await fixture(); const before = f.store.getProject(f.projectId);
  const candidate = f.api.candidate;
  let release!: () => void;
  f.api.candidate = async (id, command) => {
    await new Promise<void>(resolve => { release = resolve; });
    return candidate(id, command);
  };
  f.studio.editCandidate('in-flight candidate');
  vi.advanceTimersByTime(400);
  expect(f.studio.getState().candidateSave?.status).toBe('saving');
  const restoring = f.studio.restore(f.revisionId);
  expect(f.store.getProject(f.projectId)).toEqual(before);
  release(); await restoring;
  expect(f.reopen().proposals[0].candidateCode).toBe('in-flight candidate');
  expect(f.studio.getState().candidateSave?.code).toBe('in-flight candidate');
});

test('lost candidate and restore responses recover the same SQLite receipts without duplicate versions or revisions', async () => {
  const f = await fixture();
  const candidate = f.api.candidate; const restore = f.api.restore;
  const candidateCommands: Parameters<StudioApi['candidate']>[1][] = [];
  const restoreCommands: Parameters<StudioApi['restore']>[1][] = [];
  f.api.candidate = async (id, command) => {
    candidateCommands.push(command); const result = await candidate(id, command);
    if (candidateCommands.length === 1) throw new Error('candidate response lost');
    return result;
  };
  f.api.restore = async (id, command) => {
    restoreCommands.push(command); const result = await restore(id, command);
    if (restoreCommands.length === 1) throw new Error('restore response lost');
    return result;
  };
  f.studio.editCandidate('receipt candidate');
  await expect(f.studio.restore(f.revisionId)).rejects.toThrow('candidate response lost');
  expect(restoreCommands).toHaveLength(0);
  expect(f.studio.getState().candidateSave?.code).toBe('receipt candidate');
  await expect(f.studio.restore(f.revisionId)).rejects.toThrow('restore response lost');
  expect(f.studio.getState().pendingRestore).toBe(f.revisionId);
  await f.studio.restore(f.revisionId);
  expect(candidateCommands).toHaveLength(2); expect(candidateCommands[1]).toEqual(candidateCommands[0]);
  expect(restoreCommands).toHaveLength(2); expect(restoreCommands[1]).toEqual(restoreCommands[0]);
  const reopened = f.reopen();
  expect(reopened.proposals[0]).toMatchObject({ candidateCode: 'receipt candidate', version: 1 });
  expect(reopened.draft.version).toBe(2); expect(reopened.revisions).toHaveLength(2);
});

test('optimistic restore conflict preserves the flushed candidate and the other writer draft', async () => {
  const f = await fixture();
  f.store.writeDraft(f.projectId, { commandId: 'other-tab', code: 'other writer', expectedVersion: 1 });
  f.studio.editCandidate('local candidate');
  await expect(f.studio.restore(f.revisionId)).rejects.toMatchObject({ status: 409, code: 'VERSION_CONFLICT' });
  expect(f.studio.getState().pendingRestore).toBeNull();
  expect(f.studio.getState().candidateSave).toMatchObject({ code: 'local candidate', version: 1, status: 'saved' });
  const reopened = f.reopen();
  expect(reopened.draft.code).toBe('other writer'); expect(reopened.revisions).toHaveLength(1);
  expect(reopened.proposals[0].candidateCode).toBe('local candidate');
});

test('lost restore response blocks new candidate edits until the original receipt is recovered', async () => {
  const f = await fixture();
  const restore = f.api.restore;
  const commands: Parameters<StudioApi['restore']>[1][] = [];
  f.api.restore = async (id, command) => {
    commands.push(command); const snapshot = await restore(id, command);
    if (commands.length === 1) throw new Error('restore response lost');
    return snapshot;
  };
  f.studio.editCandidate('saved candidate before restore');
  await expect(f.studio.restore(f.revisionId)).rejects.toThrow('restore response lost');
  expect(f.studio.getState().pendingRestore).toBe(f.revisionId);
  const saved = f.studio.getState().candidateSave;
  expect(saved).toMatchObject({ code: 'saved candidate before restore', status: 'saved', version: 1 });
  f.studio.editCandidate('new candidate while restore receipt is pending');
  expect(f.studio.getState().candidateSave).toEqual(saved);
  await f.studio.restore(f.revisionId);
  expect(commands).toHaveLength(2); expect(commands[1]).toEqual(commands[0]);
  expect(f.studio.getState().pendingRestore).toBeNull();
  const reopened = f.reopen();
  expect(reopened.proposals[0]).toMatchObject({ candidateCode: 'saved candidate before restore', version: 1 });
  expect(reopened.revisions).toHaveLength(2); expect(reopened.draft.version).toBe(2);
  f.studio.editCandidate('candidate edit after restore recovery');
  await f.studio.flushCandidate();
  expect(f.store.getProject(f.projectId).proposals[0]).toMatchObject({ candidateCode: 'candidate edit after restore recovery', version: 2 });
});
