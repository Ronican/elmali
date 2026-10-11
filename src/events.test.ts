import { expect, test } from 'vitest';
import { reduceEvent } from './events';
import type { ProjectSnapshot } from './api';
import type { AppEvent, Run } from '../shared/types';

const run: Run = { id: 'run', projectId: 'a', mode: 'fast', status: 'running', inputSnapshot: { code: '', codeHash: '', draftVersion: 0, message: '', brief: '', sourceIds: [] }, deadline: '', providerIds: {} };
const snapshot: ProjectSnapshot = { project: { id: 'a', name: 'a', mode: 'standard', settingsVersion: 0, activeRevisionId: null, brief: '', createdAt: '', updatedAt: '' }, draft: { projectId: 'a', code: 'local', version: 1, codeHash: 'h', updatedAt: '' }, runs: [run], messages: [{ id: 'm', projectId: 'a', runId: 'run', content: '', role: 'assistant', sourceIds: [], createdAt: '' }], proposals: [], revisions: [], tasks: [], validations: [], validationRequests: [], lastSeq: 2 };
function event(type: AppEvent['type'], data: unknown, seq = 3): AppEvent { return { seq, type, projectId: 'a', runId: 'run', at: '', data } as AppEvent; }

test('stream deltas append once and an old project event never alters current project', () => {
  const delta = event('message.delta', { messageId: 'm', delta: 'Ritim' });
  const next = reduceEvent(snapshot, delta);
  expect(next.messages[0].content).toBe('Ritim');
  expect(reduceEvent(next, delta)).toBe(next);
  expect(reduceEvent(next, { ...delta, projectId: 'other', seq: 4 })).toBe(next);
});
test('terminal run ignores late deltas, input and proposals while advancing replay cursor', () => {
  let next = reduceEvent(snapshot, event('run.finished', { ...run, status: 'cancelled' }));
  next = reduceEvent(next, event('message.delta', { messageId: 'm', delta: 'late' }, 4));
  next = reduceEvent(next, event('input.requested', { requestId: 'q', kind: 'question', prompt: 'late' }, 5));
  expect(next.runs[0].status).toBe('cancelled');
  expect(next.runs[0].inputRequest).toBeUndefined();
  expect(next.messages[0].content).toBe('');
  expect(next.lastSeq).toBe(5);
});
test('public parent task resuming from input clears the obsolete question', () => {
  const waiting = reduceEvent(snapshot, event('input.requested', { requestId: 'q', kind: 'question', prompt: 'Tempo?' }));
  const next = reduceEvent(waiting, event('task.updated', { taskId: 'run', name: 'Üretim', status: 'running' }, 4));
  expect(next.runs[0].status).toBe('running'); expect(next.runs[0].inputRequest).toBeUndefined();
});
