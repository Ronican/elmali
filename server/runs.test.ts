import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createStore, StoreError } from './store.ts';
import { createRunState } from './run-state.ts';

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
