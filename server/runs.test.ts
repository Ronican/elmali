import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createStore, StoreError } from './store.ts';
import { createRunState } from './run-state.ts';
import { parseCandidate } from './runs.ts';

const cleanups: (() => unknown | Promise<unknown>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
function fixture() {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-runs-'));
  cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
  const store = createStore({ dataDir }); cleanups.push(() => store.close());
  const snapshot = store.createProject({ commandId: 'project', name: 'test' });
  const state = createRunState(store);
  return { dataDir, store, state, projectId: snapshot.project.id };
}
it('rejects a second global foreground run without changing current draft', () => {
  const { store, state, projectId } = fixture();
  const draft = store.writeDraft(projectId, { commandId: 'draft', code: 's("bd")', expectedVersion: 0 });
  state.start(projectId, { commandId: 'first', message: 'techno', mode: 'standard', expectedDraftVersion: draft.version });
  const other = store.createProject({ commandId: 'other', name: 'other' });
  expect(() => state.start(other.project.id, { commandId: 'second', message: 'house', mode: 'fast', expectedDraftVersion: 0 }))
    .toThrowError(expect.objectContaining({ code: 'RUN_ACTIVE' }) as StoreError);
  expect(store.getProject(projectId).draft).toEqual(draft);
  expect(store.getProject(other.project.id).runs).toHaveLength(0);
});
it.each(['queued','running','waiting_input'] as const)('restart interrupts %s without restarting provider and preserves chat', status => {
  const { store, state, projectId } = fixture();
  const run = state.start(projectId, { commandId: 'run', message: 'persist me', mode: 'fast', expectedDraftVersion: 0 });
  state.save({ ...run, status, inputRequest: { requestId: 'q', kind: 'permission', prompt: 'tool?' } });
  state.recover();
  expect(state.get(run.id)).toMatchObject({ status: 'interrupted', foregroundHeld: false });
  expect(state.get(run.id).inputRequest).toBeUndefined();
  expect(store.getProject(projectId).messages[0].content).toBe('persist me');
  expect(state.start(projectId, { commandId: 'new', message: 'new request', mode: 'fast', expectedDraftVersion: 0 }).status).toBe('queued');
});
it('candidate metadata accepts only selected resources without claiming audio validity', () => {
  const output = { code: 's("elmali_kick")', explanation: 'kick', sourceIds: [], samples: ['elmali_kick'] };
  expect(parseCandidate(JSON.stringify(output), ['elmali_kick'])).toEqual(output);
  expect(() => parseCandidate(JSON.stringify(output))).toThrowError(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
  expect(() => parseCandidate(JSON.stringify({ ...output, sourceIds: ['invented'] }), ['elmali_kick'])).toThrowError(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
});
