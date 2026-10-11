import { createAudioController, type AudioSnapshot, type AudioValidation } from './audio/controller';
import { ENGINE_VERSION, SAMPLE_MANIFEST_VERSION } from './audio/events';
import type { AudioHealth, BoundaryUpdate } from './audio/controller';
import type { TransportState, ValidationChecks } from '../shared/types';
import type { ValidationIdentity } from './audio/bridge';
import { failureChecks } from './validation';

export type Selection = AudioSnapshot & { label: string };
export interface TransportView {
  status: TransportState; busy: boolean; error: string | null; validation: AudioValidation | null;
  active: ValidationIdentity | null; queued: ValidationIdentity | null; activeLabel: string; queuedLabel: string;
  bpm: number | null; boundary: BoundaryUpdate | null; health: AudioHealth | null; volume: number;
  failure: { codeHash: string; checks: ValidationChecks } | null;
}
export function validFor(value: AudioValidation | null, snapshot: AudioSnapshot, epoch: number) {
  if (!value) return false;
  const seconds = snapshot.durationSeconds ?? 60;
  const cycles = Math.min(Math.floor(90 * value.bpm / 240), Math.max(Math.ceil(30 * value.bpm / 240), Math.round(seconds * value.bpm / 240)));
  return Number.isFinite(seconds) && seconds >= 30 && seconds <= 90 && value.loopCycles === cycles && Math.abs(value.durationSeconds - cycles * 240 / value.bpm) < 0.000001 && value.codeHash === snapshot.codeHash && value.engineVersion === (snapshot.engineVersion ?? ENGINE_VERSION) && value.sampleManifestVersion === (snapshot.sampleManifestVersion ?? SAMPLE_MANIFEST_VERSION) && value.runtimeEpoch === epoch && ['syntax', 'runtime', 'sample'].every(key => value.checks[key as 'syntax' | 'runtime' | 'sample'].status === 'passed');
}
export function createTransport(factory: typeof createAudioController = createAudioController) {
  let controller: ReturnType<typeof createAudioController> | null = null;
  let state: TransportView = { status: 'stopped', busy: false, error: null, validation: null, active: null, queued: null, activeLabel: '—', queuedLabel: '—', bpm: null, boundary: null, health: null, volume: 0.5, failure: null };
  const listeners = new Set<() => void>();
  const selections = new Map<string, { label: string; bpm: number }>();
  let ticket = 0;
  const publish = (patch: Partial<TransportView>) => { state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
  function sync() {
    if (!controller) return;
    const active = controller.active; const queued = controller.queued;
    publish({ status: controller.state, validation: controller.validation, active, queued, activeLabel: active ? selections.get(active.codeHash)?.label ?? active.codeHash.slice(0, 8) : '—', queuedLabel: queued ? selections.get(queued.codeHash)?.label ?? queued.codeHash.slice(0, 8) : '—', bpm: active ? selections.get(active.codeHash)?.bpm ?? null : null, health: controller.health });
  }
  function runtime() {
    controller ??= factory({ onState: (status, error) => { publish({ status, ...(error ? { error } : {}) }); sync(); }, onApplied: () => sync(), onQueued: boundary => { publish({ boundary }); sync(); }, onMissedBoundary: boundary => publish({ boundary, error: 'Ölçü sınırı kaçırıldı; sonraki güvenli ölçü bekleniyor.' }), onHealth: health => { publish({ health }); sync(); } });
    return controller;
  }
  async function capture(selection: Selection) {
    const snapshot = { ...selection, engineVersion: selection.engineVersion ?? ENGINE_VERSION, sampleManifestVersion: selection.sampleManifestVersion ?? SAMPLE_MANIFEST_VERSION };
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(snapshot.code));
    const codeHash = [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, '0')).join('');
    if (snapshot.codeHash && snapshot.codeHash !== codeHash) throw new Error('STALE_VALIDATION');
    return Object.freeze({ ...snapshot, codeHash });
  }
  async function prepared(snapshot: Selection) {
    const audio = runtime();
    try {
      const value = validFor(audio.validation, snapshot, audio.runtimeEpoch) ? audio.validation! : await audio.prepare(snapshot);
      if (!validFor(value, snapshot, audio.runtimeEpoch)) throw new Error('STALE_VALIDATION');
      selections.set(value.codeHash, { label: snapshot.label, bpm: value.bpm }); publish({ failure: null }); sync();
      return audio;
    } catch (error) { publish({ failure: { codeHash: snapshot.codeHash!, checks: failureChecks(error instanceof Error ? error.message : 'AUDIO_UNAVAILABLE') } }); throw error; }
  }
  async function action(work: (current: number) => Promise<void>) {
    if (state.busy) throw new Error('Ses hazırlığı sürüyor.');
    const current = ++ticket; publish({ busy: true, error: null });
    try { await work(current); if (current === ticket) sync(); }
    catch (error) { if (current === ticket) { sync(); publish({ error: error instanceof Error ? error.message : 'AUDIO_UNAVAILABLE' }); } throw error; }
    finally { if (current === ticket) publish({ busy: false }); }
  }
  return {
    getState: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    get controller() { return controller; },
    ensureRuntime: runtime,
    check: (select: () => Promise<Selection>) => action(async current => { const snapshot = await capture(await select()); if (current !== ticket) return; await prepared(snapshot); }),
    play: (event: Event, select: () => Promise<Selection>) => action(async current => {
      const gesture = event;
      const snapshot = await capture(await select()); if (current !== ticket) return;
      const audio = await prepared(snapshot); if (current !== ticket) return;
      await audio.play(gesture);
    }),
    apply: (select: () => Promise<Selection>) => action(async current => { const snapshot = await capture(await select()); if (current !== ticket) return; const audio = await prepared(snapshot); if (current !== ticket) return; await audio.scheduleApply(); }),
    preview: (event: Event, select: () => Promise<Selection>) => action(async current => {
      const gesture = event;
      const snapshot = await capture(await select()); if (current !== ticket) return;
      const audio = runtime(); await audio.preview(snapshot, gesture);
      const value = audio.validation;
      if (value) selections.set(value.codeHash, { label: snapshot.label, bpm: value.bpm });
    }),
    async invalidatePreview() { if (!controller) return; await controller.invalidatePreview(); sync(); },
    async stop() { ++ticket; publish({ busy: false }); await controller?.stop(); sync(); publish({ error: null, boundary: null, health: null }); },
    async exitPreview() { ++ticket; publish({ busy: false }); await controller?.exitPreview(); sync(); },
    async setVolume(volume: number) { try { await runtime().setVolume(volume); publish({ volume }); } catch (error) { publish({ error: error instanceof Error ? error.message : 'AUDIO_UNAVAILABLE' }); throw error; } },
    async dispose() { ++ticket; await controller?.dispose(); controller = null; },
  };
}
export type StudioTransport = ReturnType<typeof createTransport>;
