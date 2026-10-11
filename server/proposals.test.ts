import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import type { Proposal } from '../shared/types.ts';
import { createStore, codeHash } from './store.ts';
import { createRunState } from './run-state.ts';
import { createProposals } from './proposals.ts';

const cleanups: (() => unknown)[] = [];
afterEach(() => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); });
function fixture() {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-proposals-')); cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  let store = createStore({ dataDir }); cleanups.push(() => store.close());
  const { project } = store.createProject({ commandId: 'p', name: 'diff' });
  const draft = store.writeDraft(project.id, { commandId: 'd', code: 'a\nb', expectedVersion: 0 });
  const state = createRunState(store);
  const run = state.start(project.id, { commandId: 'r', message: 'change A+B', mode: 'fast', expectedDraftVersion: 1 });
  state.save({ ...run, status: 'completed', foregroundHeld: false });
  const proposal: Proposal = { id: 'proposal', runId: run.id, baseCode: draft.code, baseCodeHash: draft.codeHash, baseDraftVersion: 1, candidateCode: 'A\nB', version: 0, status: 'pending' };
  store.transaction(db => db.prepare('INSERT INTO proposals VALUES (?,?,?)').run(proposal.id, run.id, JSON.stringify(proposal)));
  return { get store() { return store; }, projectId: project.id,
    get proposals() { return createProposals(store); }, reload() { store.close(); store = createStore({ dataDir }); } };
}
it('partial reject A then accept B then reload keeps rejected A resolved without ret-only revision', () => {
  const f = fixture(); const before = f.store.getProject(f.projectId);
  f.proposals.decide('proposal', { commandId: 'reject-a', action: 'reject', nextCandidateCode: 'a\nB', expectedDraftVersion: 1, expectedProposalVersion: 0 });
  expect(f.store.getProject(f.projectId).draft).toEqual(before.draft);
  expect(f.store.getProject(f.projectId).revisions).toEqual(before.revisions);
  f.proposals.decide('proposal', { commandId: 'accept-b', action: 'accept_all', resolvedCode: 'a\nB', expectedDraftVersion: 1, expectedProposalVersion: 1 });
  f.reload();
  expect(f.store.getProject(f.projectId).draft.code).toBe('a\nB');
  expect(f.proposals.get('proposal').proposal).toMatchObject({ status: 'accepted', candidateCode: 'a\nB' });
});
it('accept A then reload then accept B advances exact base triple atomically', () => {
  const f = fixture();
  f.proposals.decide('proposal', { commandId: 'accept-a', action: 'accept', resolvedCode: 'A\nb', nextCandidateCode: 'A\nB', expectedDraftVersion: 1, expectedProposalVersion: 0 });
  f.reload();
  expect(f.proposals.get('proposal').proposal).toMatchObject({ baseCode: 'A\nb', baseDraftVersion: 2, baseCodeHash: codeHash('A\nb'), version: 1, status: 'pending' });
  f.proposals.decide('proposal', { commandId: 'accept-b', action: 'accept_all', resolvedCode: 'A\nB', expectedDraftVersion: 2, expectedProposalVersion: 1 });
  expect(f.store.getProject(f.projectId).draft).toMatchObject({ code: 'A\nB', version: 3 });
  expect(f.store.getProject(f.projectId).revisions).toHaveLength(3);
});
it('manual edit persists stale status, acceptance conflicts and close preserves manual text', () => {
  const f = fixture();
  f.store.writeDraft(f.projectId, { commandId: 'manual', code: 'manual', expectedVersion: 1 }); f.reload();
  expect(f.proposals.get('proposal').proposal.status).toBe('stale');
  expect(() => f.proposals.decide('proposal', { commandId: 'stale', action: 'accept_all', resolvedCode: 'A\nB', expectedDraftVersion: 2, expectedProposalVersion: 0 })).toThrowError(expect.objectContaining({ code: 'PROPOSAL_STALE' }));
  f.proposals.decide('proposal', { commandId: 'close', action: 'close', expectedDraftVersion: 2, expectedProposalVersion: 0 });
  expect(f.store.getProject(f.projectId).draft.code).toBe('manual'); expect(f.store.getProject(f.projectId).revisions).toHaveLength(1);
});
it('same command retry survives reload, changed payload and expected versions conflict without duplicate revision', () => {
  const f = fixture();
  const input = { commandId: 'accept', action: 'accept_all' as const, resolvedCode: 'broken(', expectedDraftVersion: 1, expectedProposalVersion: 0 };
  const result = f.proposals.decide('proposal', input); f.reload();
  expect(f.proposals.decide('proposal', input)).toEqual(result);
  expect(() => f.proposals.decide('proposal', { ...input, resolvedCode: 'other' })).toThrowError(expect.objectContaining({ code: 'VERSION_CONFLICT' }));
  expect(() => f.proposals.edit('proposal', { commandId: 'old', candidateCode: 'new', expectedProposalVersion: 0 })).toThrowError(expect.objectContaining({ code: 'VERSION_CONFLICT' }));
  expect(f.store.getProject(f.projectId).revisions).toHaveLength(2);
  expect(f.store.getProject(f.projectId).draft.code).toBe('broken('); expect(result.validationStatus).toBe('not_run');
});
it('candidate edit increments only proposal version and ret-all creates no draft or revision', () => {
  const f = fixture(); const before = f.store.getProject(f.projectId);
  const edit = { commandId: 'edit', candidateCode: 'A\nb', expectedProposalVersion: 0 };
  expect(f.proposals.edit('proposal', edit).proposal.version).toBe(1); expect(f.proposals.edit('proposal', edit).proposal.version).toBe(1);
  f.proposals.decide('proposal', { commandId: 'reject', action: 'reject_all', expectedDraftVersion: 1, expectedProposalVersion: 1 }); f.reload();
  expect(f.store.getProject(f.projectId).draft).toEqual(before.draft); expect(f.store.getProject(f.projectId).revisions).toEqual(before.revisions);
  expect(f.proposals.get('proposal').proposal).toMatchObject({ status: 'rejected', candidateCode: 'a\nb', version: 2 });
});
it('transaction failure after revision write rolls back base, draft, history, events and command', () => {
  const f = fixture(); const before = f.store.getProject(f.projectId);
  f.store.transaction(db => db.exec("CREATE TRIGGER fail_decision BEFORE INSERT ON decisions BEGIN SELECT RAISE(ABORT,'fixture'); END"));
  const input = { commandId: 'rollback', action: 'accept_all' as const, resolvedCode: 'A\nB', expectedDraftVersion: 1, expectedProposalVersion: 0 };
  expect(() => f.proposals.decide('proposal', input)).toThrow('fixture');
  expect(f.store.getProject(f.projectId)).toEqual(before);
  f.store.transaction(db => db.exec('DROP TRIGGER fail_decision')); expect(f.proposals.decide('proposal', input).draft.version).toBe(2);
});
it('partial acceptance never emits stale for its own remaining proposal', () => {
  const f = fixture(); const after = f.store.getProject(f.projectId).lastSeq;
  f.proposals.decide('proposal', { commandId: 'accept-a', action: 'accept', resolvedCode: 'A\nb', nextCandidateCode: 'A\nB', expectedDraftVersion: 1, expectedProposalVersion: 0 });
  const updates = f.store.events(f.projectId, after).filter(event => event.type === 'proposal.updated');
  expect(updates.map(event => event.data.status)).toEqual(['pending']);
});
it('duration-only acceptance persists run duration and manual/restore revisions inherit exact accepted duration', () => {
  const f = fixture(); const state = createRunState(f.store); const run = state.get(f.store.getProject(f.projectId).runs[0].id);
  run.durationSeconds = 30; state.save(run);
  const result = f.proposals.decide('proposal', { commandId: 'duration-only', action: 'accept_all', resolvedCode: 'a\nb', expectedDraftVersion: 1, expectedProposalVersion: 0 });
  expect(result.revision?.durationSeconds).toBe(30);
  const manual = f.store.commitRevision(f.projectId, { commandId: 'manual-after-duration', code: 'manual', origin: 'manual', expectedVersion: 2 });
  expect(manual.revisions.at(-1)?.durationSeconds).toBe(30);
  const original = manual.revisions[0];
  const restored = f.store.restoreRevision(f.projectId, { commandId: 'restore-duration', revisionId: original.id, expectedDraftVersion: 3 });
  expect(restored.revisions.at(-1)?.durationSeconds).toBe(60);
  f.reload(); expect(f.store.getProject(f.projectId).revisions.find(revision => revision.id === result.revision?.id)?.durationSeconds).toBe(30);
});
