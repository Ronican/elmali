import { expect, test, vi } from 'vitest';
import { ApiFailure, createApi, type ProjectSnapshot } from './api';
import { createProjectState } from './project-state';
import { createTransport } from './transport';
import { createValidationClient } from './validation-client';
import { ENGINE_VERSION, SAMPLE_MANIFEST_VERSION } from './audio/events';
import type { AudioSnapshot, AudioValidation, createAudioController } from './audio/controller';
import type { ValidationResultCommand } from '../shared/types';

async function fixture(assignedRuntimeId = 'owned', runtimeEpoch = 0) {
  const code = 'setcps(120/60/4)\nnote("c3").s("sine")';
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  const codeHash = [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join('');
  const checks = { syntax: { status: 'passed' as const }, runtime: { status: 'passed' as const }, sample: { status: 'passed' as const }, audioHealth: { status: 'not_run' as const } };
  const snapshot: ProjectSnapshot = {
    project: { id: 'p', name: 'p', mode: 'fast', settingsVersion: 0, activeRevisionId: null, brief: '', createdAt: '', updatedAt: '' },
    draft: { projectId: 'p', code, codeHash, version: 0, updatedAt: '' }, messages: [], proposals: [], revisions: [], lastSeq: 3,
    runs: [{ id: 'r', projectId: 'p', status: 'running', mode: 'fast', inputSnapshot: { code, codeHash, draftVersion: 0, message: '', brief: '', sourceIds: [] }, deadline: '', providerIds: {} }],
    tasks: [], validations: [], validationRequests: [{ seq: 3, type: 'validation.requested', projectId: 'p', runId: 'r', at: '', data: { validationId: 'v', assignedRuntimeId, runtimeEpoch, code, codeHash, engineVersion: ENGINE_VERSION, sampleManifestVersion: SAMPLE_MANIFEST_VERSION, durationSeconds: 60 } }],
  };
  let validation: AudioValidation | null = null; let prepares = 0;
  const factory: typeof createAudioController = () => ({
    state: 'stopped', get validation() { return validation; }, active: null, queued: null, runtimeEpoch: 0, volume: 0.5, health: null,
    prepare: async (input: AudioSnapshot | string) => { prepares++; expect(input).toMatchObject({ code, codeHash }); validation = { codeHash, engineVersion: ENGINE_VERSION, sampleManifestVersion: SAMPLE_MANIFEST_VERSION, runtimeEpoch: 0, durationSeconds: 60, loopCycles: 30, bpm: 120, checks }; return validation; },
    play: async () => { throw new Error('must never play'); }, preview: async () => { throw new Error('must never preview'); }, scheduleApply: async () => { throw new Error('must never apply'); }, stop: async () => {}, dispose: async () => {}, setVolume: async () => {}, exitPreview: async () => {}, exportSample: async () => ({wav:new ArrayBuffer(44),bpm:120,bars:16}), invalidatePreview: async () => {},
  });
  const api = { ...createApi(), status: async () => ({ status: { connected: true, authMethod: 'chatgpt' as const, features: [] } }), knowledge: async () => ({ corpusVersion: null, sources: [], coverage: [], gaps: [] }), list: async () => [snapshot.project], get: async () => snapshot, events: () => () => {},
    registerRuntime: async () => ({ runtimeId: 'owned', runtimeEpoch: 0, engineVersion: ENGINE_VERSION, sampleManifestVersion: SAMPLE_MANIFEST_VERSION, expiresAt: new Date(Date.now() + 45_000).toISOString() }) };
  const studio = createProjectState(api); await studio.initialize('p'); const transport = createTransport(factory);
  const client = createValidationClient(api, studio, transport);
  return { api, client, studio, transport, prepares: () => prepares, async dispose() { client.dispose(); studio.dispose(); await transport.dispose(); } };
}

test('assigned validation prepares without playback and network retry reuses one exact result command', async () => {
  vi.useFakeTimers(); const f = await fixture(); const commands: ValidationResultCommand[] = [];
  f.api.validationResult = async (_id, command) => {
    commands.push(command);
    if (commands.length === 1) throw new ApiFailure(0, 'NETWORK_ERROR', 'response lost');
    return { id: 'v', codeHash: command.codeHash, engineVersion: command.engineVersion, sampleManifestVersion: command.sampleManifestVersion, createdAt: '', checks: command.checks };
  };
  try {
    expect(await f.client.ensure()).toBe('owned'); await f.client.process();
    expect(commands).toHaveLength(1); expect(commands[0].checks.audioHealth.status).toBe('not_run');
    await vi.advanceTimersByTimeAsync(750);
    expect(commands).toHaveLength(2); expect(commands[0]).toEqual(commands[1]); expect(f.prepares()).toBe(1);
    expect(f.transport.getState().status).toBe('stopped');
  } finally { await f.dispose(); vi.useRealTimers(); }
});

test('another lease or old epoch snapshot cannot authorize preparation or successful result', async () => {
  for (const [id, epoch] of [['other', 0], ['owned', 1]] as const) {
    const f = await fixture(id, epoch); let results = 0;
    f.api.validationResult = async () => { results++; throw new Error('must not post'); };
    try { await f.client.ensure(); await f.client.process(); expect(results).toBe(0); expect(f.prepares()).toBe(0); }
    finally { await f.dispose(); }
  }
});
