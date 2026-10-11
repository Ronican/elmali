import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Draft, DraftWriteCommand } from '../shared/types';
import { createAutosave } from './autosave';

const draft = (code = '', version = 0): Draft => ({ projectId: 'project', code, version, codeHash: code, updatedAt: '' });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('two quick edits persist only the latest document after 400 ms silence', async () => {
  const documents: string[] = [];
  const queue = createAutosave(draft(), async command => {
    documents.push(command.code);
    return draft(command.code, command.expectedVersion + 1);
  });
  queue.edit('kick');
  await vi.advanceTimersByTimeAsync(200);
  queue.edit('kick + bass');
  await vi.advanceTimersByTimeAsync(399);
  expect(documents).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(documents).toEqual(['kick + bass']);
  expect(queue.getState()).toMatchObject({ code: 'kick + bass', version: 1, status: 'saved' });
});

test('flush waits for the in-flight save and persists text typed during it', async () => {
  const first = deferred<Draft>();
  let persisted = draft();
  const queue = createAutosave(draft(), async command => {
    if (command.code === 'first') persisted = await first.promise;
    else persisted = draft(command.code, command.expectedVersion + 1);
    return persisted;
  });
  queue.edit('first');
  await vi.advanceTimersByTimeAsync(400);
  queue.edit('newer');
  let settled = false;
  const flush = queue.flush().then(() => { settled = true; });
  await Promise.resolve();
  expect(settled).toBe(false);
  first.resolve(draft('first', 1));
  await flush;
  expect(persisted).toMatchObject({ code: 'newer', version: 2 });
  expect(queue.getState()).toMatchObject({ code: 'newer', status: 'saved' });
});

test.each(['network', '409'])('%s failure retains local text and rejects flush', async message => {
  const queue = createAutosave(draft(), async () => { throw new Error(message); });
  queue.edit('local work');
  await expect(queue.flush()).rejects.toThrow(message);
  expect(queue.getState()).toMatchObject({ code: 'local work', version: 0, status: 'error' });
});

test('lost response retries the same command before saving newer edits', async () => {
  const receipts = new Map<string, { command: DraftWriteCommand; result: Draft }>();
  let persisted = draft();
  let lost = true;
  const queue = createAutosave(draft(), async command => {
    const receipt = receipts.get(command.commandId);
    if (receipt) {
      expect(command).toEqual(receipt.command);
      return receipt.result;
    }
    persisted = draft(command.code, persisted.version + 1);
    receipts.set(command.commandId, { command, result: persisted });
    if (lost) { lost = false; throw new Error('response lost'); }
    return persisted;
  });
  queue.edit('first');
  await expect(queue.flush()).rejects.toThrow('response lost');
  queue.edit('newer');
  await queue.flush();
  expect(persisted).toMatchObject({ code: 'newer', version: 2 });
  expect(receipts.size).toBe(2);
  expect(queue.getState().status).toBe('saved');
});

test('stale snapshots and remote responses cannot erase a local edit', async () => {
  const queue = createAutosave(draft('base', 2), async command => draft(command.code, 3));
  queue.edit('local');
  expect(queue.acceptSnapshot(draft('remote', 4))).toBe(false);
  expect(queue.getState().code).toBe('local');
  await queue.flush();
  expect(queue.acceptSnapshot(draft('old', 1))).toBe(false);
  expect(queue.getState()).toMatchObject({ code: 'local', version: 3 });
});

test('explicit conflict recovery advances the base without replacing local text', async () => {
  const queue = createAutosave(draft(), async command => draft(command.code, command.expectedVersion + 1));
  queue.edit('local');
  queue.rebase(draft('other tab', 2));
  await queue.flush();
  expect(queue.getState()).toMatchObject({ code: 'local', version: 3, status: 'saved' });
});
