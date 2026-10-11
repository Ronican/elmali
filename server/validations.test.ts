import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createStore, codeHash } from './store.ts';
import { createRunState } from './run-state.ts';
import { createValidationService } from './validations.ts';
import type { ValidationRequest } from '../shared/types.ts';

it('rejects forged epoch/hash on an owner-assigned runtime on real SQLite', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-validation-'));
  const store = createStore({ dataDir });
  const service = createValidationService({ store, engineVersion: 'engine', sampleManifestVersion: 'samples' });
  try {
    const { project } = store.createProject({ commandId: 'project', name: 'validation' });
    const run = createRunState(store).start(project.id, { commandId: 'run', message: 'techno', mode: 'fast', expectedDraftVersion: 0 });
    const runtime = service.register('owner', { commandId: 'register', runtimeEpoch: 1, engineVersion: 'engine', sampleManifestVersion: 'samples' });
    const pending = service.request({ projectId: project.id, runId: run.id, runtimeId: runtime.runtimeId, code: 's("bd")', durationSeconds: 60 });
    const assignment = store.events(project.id, 0).find(e => e.type === 'validation.requested')?.data as ValidationRequest | undefined;
    const input = { commandId: 'forged', assignedRuntimeId: runtime.runtimeId, runtimeEpoch: 9,
      codeHash: codeHash('wrong code'), engineVersion: 'engine', sampleManifestVersion: 'samples',
      checks: { syntax: { status: 'passed' as const }, runtime: { status: 'passed' as const }, sample: { status: 'passed' as const }, audioHealth: { status: 'not_run' as const } } };
    expect(() => service.submit('owner', assignment?.validationId ?? 'assignment', input)).toThrow();
    expect(assignment?.runtimeEpoch).toBe(1);
    service.close(); await pending;
  } finally { service.close(); store.close(); rmSync(dataDir, { recursive: true, force: true }); }
});
