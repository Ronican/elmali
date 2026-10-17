import { expect, test } from 'vitest';
import { createTransport, validFor } from './transport';
import { ENGINE_VERSION, SAMPLE_MANIFEST_VERSION } from './audio/events';
import type { AudioSnapshot, AudioValidation, createAudioController } from './audio/controller';
import type { ValidationChecks } from '../shared/types';

const code = 'setcps(120/60/4)\nnote("c3").s("sine")';
async function identity(): Promise<AudioValidation> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return { codeHash: [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join(''), engineVersion: ENGINE_VERSION, sampleManifestVersion: SAMPLE_MANIFEST_VERSION, runtimeEpoch: 0, bpm: 120, durationSeconds: 60, loopCycles: 30, checks: { syntax: { status: 'passed' }, runtime: { status: 'passed' }, sample: { status: 'passed' }, audioHealth: { status: 'not_run' } } };
}
test('validation requires exact hash, engine, samples, epoch and mandatory checks; not_run health is legitimate', async () => {
  const value = await identity(); const snapshot = { code, ...value };
  expect(validFor(value, snapshot, 0)).toBe(true);
  expect(validFor(value, snapshot, 1)).toBe(false);
  for (const key of ['codeHash', 'engineVersion', 'sampleManifestVersion'] as const) expect(validFor({ ...value, [key]: 'other' }, snapshot, 0)).toBe(false);
  expect(validFor({ ...value, checks: { ...value.checks, runtime: { status: 'stale' } } }, snapshot, 0)).toBe(false);
  expect(validFor(value, { ...snapshot, durationSeconds: 30 }, 0)).toBe(false);
  const rounded = { ...value, bpm: 128, loopCycles: 17, durationSeconds: 17 * 240 / 128 };
  expect(validFor(rounded, { ...snapshot, durationSeconds: 31 }, 0)).toBe(true);
});
test('failed flush prevents controller creation and no preparation or playback occurs', async () => {
  let mounts = 0;
  const transport = createTransport(() => { mounts++; throw new Error('must not mount'); });
  await expect(transport.play(new Event('click'), async () => { throw new Error('save failed'); })).rejects.toThrow('save failed');
  await expect(transport.apply(async () => { throw new Error('save failed'); })).rejects.toThrow('save failed');
  expect(mounts).toBe(0); expect(transport.getState().status).toBe('stopped');
});
test('native event survives awaited flush; selected immutable snapshot is validated before playback', async () => {
  const value = await identity(); let prepared: AudioSnapshot | undefined; let played: Event | undefined;
  let validation: AudioValidation | null = null;
  const factory: typeof createAudioController = () => ({
    state: 'stopped', get validation() { return validation; }, active: null, queued: null, runtimeEpoch: 0, volume: 0.5, health: null,
    prepare: async snapshot => { prepared = snapshot as AudioSnapshot; validation = value; return value; },
    play: async event => { played = event; }, scheduleApply: async () => {}, stop: async () => {}, dispose: async () => {}, setVolume: async () => {}, preview: async () => {}, exitPreview: async () => {}, exportSample: async () => ({wav:new ArrayBuffer(44),bpm:120,bars:16}), invalidatePreview: async () => {},
  });
  const transport = createTransport(factory); const event = new Event('click');
  await transport.play(event, async () => { await Promise.resolve(); return { code, label: 'Taslak v1' }; });
  expect(played).toBe(event);
  expect(prepared?.code).toBe(code); expect(Object.isFrozen(prepared)).toBe(true);
});

test('failed evaluation exposes a failed check for exact selected code while active sound remains unchanged', async () => {
  const value = await identity();
  const factory: typeof createAudioController = () => ({
    state: 'playing', validation: null, active: value, queued: null, runtimeEpoch: 0, volume: 0.5, health: null,
    prepare: async () => { throw new Error('EVALUATION_FAILED'); }, play: async () => {}, scheduleApply: async () => {}, stop: async () => {}, dispose: async () => {}, setVolume: async () => {}, preview: async () => {}, exitPreview: async () => {}, exportSample: async () => ({wav:new ArrayBuffer(44),bpm:120,bars:16}), invalidatePreview: async () => {},
  });
  const transport = createTransport(factory);
  await expect(transport.check(async () => ({ code: 'note(', label: 'Invalid draft' }))).rejects.toThrow('EVALUATION_FAILED');
  const state = transport.getState() as ReturnType<typeof transport.getState> & { failure?: { checks: ValidationChecks } };
  expect(state.failure?.checks.runtime.status).toBe('failed');
  expect(state.failure?.checks.audioHealth.status).toBe('not_run');
  expect(state.status).toBe('playing'); expect(state.active?.codeHash).toBe(value.codeHash);
});

test('same-code duration checks cannot relabel the active snapshot; queued Apply keeps its selected duration', async () => {
  const initial = await identity(); let value = initial;
  let active: AudioValidation | null = null; let queued: AudioValidation | null = null;
  let callbacks: Parameters<typeof createAudioController>[0];
  const factory: typeof createAudioController = options => {
    callbacks = options;
    return {
      get state() { return queued ? 'queued' : active ? 'playing' : 'stopped'; }, get validation() { return value; }, get active() { return active; }, get queued() { return queued; }, runtimeEpoch: 0, volume: 0.5, health: null,
      prepare: async input => { const seconds = typeof input === 'string' ? 60 : input.durationSeconds ?? 60; value = { ...initial, durationSeconds: seconds, loopCycles: seconds / 2 }; return value; },
      play: async () => { active = value; },
      scheduleApply: async () => { queued = value; callbacks?.onQueued?.({ targetCycle: 2, targetTime: 4 }); },
      stop: async () => { active = queued = null; }, dispose: async () => {}, setVolume: async () => {}, preview: async () => {}, exitPreview: async () => {}, exportSample: async () => ({wav:new ArrayBuffer(44),bpm:120,bars:16}), invalidatePreview: async () => {},
    };
  };
  const transport = createTransport(factory);
  await transport.play(new Event('click'), async () => ({ code, codeHash: initial.codeHash, durationSeconds: 60, label: 'Kabul edilmiş 60s' }));
  await transport.check(async () => ({ code, codeHash: initial.codeHash, durationSeconds: 30, label: 'Yeni aday 30s' }));
  expect(transport.getState()).toMatchObject({ activeLabel: 'Kabul edilmiş 60s', durationSeconds: 60 });
  await transport.apply(async () => ({ code, codeHash: initial.codeHash, durationSeconds: 30, label: 'Yeni aday 30s' }));
  await transport.check(async () => ({ code, codeHash: initial.codeHash, durationSeconds: 90, label: 'Sonraki taslak 90s' }));
  expect(transport.getState().queuedLabel).toBe('Yeni aday 30s');
  callbacks?.onMissedBoundary?.({ targetCycle: 3, targetTime: 6 });
  active = queued; queued = null; callbacks?.onApplied?.({ codeHash: initial.codeHash, targetCycle: 3, targetTime: 6 });
  expect(transport.getState()).toMatchObject({ activeLabel: 'Yeni aday 30s', durationSeconds: 30 });
});
