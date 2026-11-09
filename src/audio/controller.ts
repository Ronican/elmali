import { AudioBridge, copyIdentity, type AudioReply, type ValidationIdentity, type TransportState } from './bridge.ts';
import { ENGINE_VERSION, SAMPLE_MANIFEST_VERSION } from './events.ts';
import manifest from '../../public/audio/manifest.json';
import type { ValidationChecks } from '../../shared/types.ts';
import type { AudioHealth } from './analysis.ts';
export type { AudioHealth } from './analysis.ts';

export type AudioSnapshot = { code: string; codeHash?: string; engineVersion?: string; sampleManifestVersion?: string; durationSeconds?: number };
export type AudioValidation = ValidationIdentity & {
  bpm: number; loopCycles: number; durationSeconds: number;
  checks: ValidationChecks;
};
export type AudioEvidence = { peak: number; outputPeak: number; audioTime: number; evidence: { cycle: number; time: number; bpm: number; sound: string }[] };
export type BoundaryUpdate = { transitionBars?: 4; targetCycle: number; targetTime: number; priorCommitted?: { codeHash: string; targetCycle: number; targetTime: number }; requestedAt?: number };
function boundaryUpdate(data: Record<string, unknown>): BoundaryUpdate {
  const value: BoundaryUpdate = { targetCycle: Number(data.targetCycle), targetTime: Number(data.targetTime) };
  if (data.transitionBars === 4) value.transitionBars = 4;
  const prior = data.priorCommitted as BoundaryUpdate['priorCommitted'];
  if (prior && typeof prior.codeHash === 'string' && Number.isFinite(prior.targetCycle) && Number.isFinite(prior.targetTime) && typeof data.requestedAt === 'number' && Number.isFinite(data.requestedAt)) {
    value.priorCommitted = { ...prior };
    value.requestedAt = data.requestedAt;
  }
  return value;
}

async function hash(bytes: BufferSource) {
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(result)].map((value) => value.toString(16).padStart(2, '0')).join('');
}

export function createAudioController(options: {
  onState?: (state: TransportState, error?: string) => void;
  onEvidence?: (evidence: AudioEvidence) => void;
  onApplied?: (value: { codeHash: string; targetCycle: number; targetTime: number }) => void;
  onQueued?: (value: BoundaryUpdate) => void;
  onMissedBoundary?: (value: BoundaryUpdate) => void;
  onHealth?: (value: AudioHealth) => void;
} = {}) {
  let frame: HTMLIFrameElement;
  let port: MessagePort;
  let bridge: AudioBridge;
  let validation: AudioValidation | null = null;
  let disposed = false;
  let disposing = false;
  let releaseLock: (() => void) | null = null;
  let serial = 0;
  let prepareSerial = 0;
  let stopping: Promise<void> | null = null;
  let queuedRequestId: string | null = null;
  let volume = 0.5;
  let health: AudioHealth | null = null;
  let playSerial = 0;
  let previewPending = 0;
  const waiting = new Map<string, { resolve(data: Record<string, unknown>): void; reject(error: Error): void; timeout: ReturnType<typeof setTimeout> }>();
  function mountRuntime(epoch: number) {
    frame = document.createElement('iframe');
    frame.src = '/audio/runtime.html';
    frame.sandbox.add('allow-scripts');
    frame.allow = 'autoplay';
    frame.title = 'İzole ses motoru';
    frame.hidden = true;
    const channel = new MessageChannel();
    port = channel.port1;
    bridge = new AudioBridge(port);
    bridge.runtimeEpoch = epoch;
    const ready = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('AUDIO_UNAVAILABLE')), 5000);
      frame.onload = () => frame.contentWindow!.postMessage({ type: 'elmali-audio-connect', runtimeEpoch: epoch }, '*', [channel.port2]);
      port.onmessage = ({ data }) => {
        if (port !== channel.port1) return;
        if (data?.type === 'ready') { clearTimeout(timeout); resolve(); }
        else receive(data);
      };
    });
    document.body.append(frame);
    void ready.catch(() => {});
    return ready;
  }
  let ready = mountRuntime(0);

  function state(value: TransportState, error?: string) {
    bridge.state = value;
    options.onState?.(value, error);
  }
  function unlock() { releaseLock?.(); releaseLock = null; }
  function receive(data: Record<string, unknown>) {
    if (!data || data.runtimeEpoch !== bridge.runtimeEpoch) return;
    if (data.type === 'health') {
      if (!bridge.active || Object.entries(bridge.active).some(([key, value]) => data[key] !== value)) return;
      const result = data as unknown as AudioHealth;
      if (![result.peak, result.rms, result.clippedSamples, result.sampleCount, result.windowStart, result.windowEnd, result.measuredSeconds].every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0) || !['waiting_audio', 'passed', 'failed'].includes(result.check?.status)) return;
      if (result.check.status === 'waiting_audio' && health?.check.status !== 'waiting_audio' && health) return;
      health = structuredClone(result);
      if (validation && Object.entries(bridge.active).every(([key, value]) => validation![key as keyof ValidationIdentity] === value)) validation.checks.audioHealth = { ...result.check };
      options.onHealth?.(structuredClone(result));
      return;
    }
    if (data.type === 'meter') {
      if (typeof data.peak === 'number' && Number.isFinite(data.peak) && typeof data.audioTime === 'number' && Array.isArray(data.evidence) && data.evidence.length <= 64) options.onEvidence?.(data as unknown as AudioEvidence);
      return;
    }
    if (data.type === 'missedBoundary') {
      if (typeof data.targetCycle === 'number' && typeof data.targetTime === 'number') options.onMissedBoundary?.(boundaryUpdate(data));
      return;
    }
    if (typeof data.requestId !== 'string') return;
    const assigned = bridge.pending.get(data.requestId);
    if (!assigned) return;
    const { requestId, type, runtimeEpoch, codeHash, engineVersion, sampleManifestVersion } = data;
    const envelope = { requestId, type, runtimeEpoch, codeHash, engineVersion, sampleManifestVersion, ...(data.state === undefined ? {} : { state: data.state }) };
    if (type === 'runtimeError') {
      const identity = assigned.identity;
      if (codeHash !== identity.codeHash || engineVersion !== identity.engineVersion || sampleManifestVersion !== identity.sampleManifestVersion) return;
      bridge.pending.delete(requestId);
      const wait = waiting.get(requestId);
      if (wait) { clearTimeout(wait.timeout); waiting.delete(requestId); wait.reject(new Error(typeof data.error === 'string' ? data.error.slice(0, 100) : 'AUDIO_UNAVAILABLE')); }
      else if (requestId.endsWith(':runtime')) {
        void stop().then(() => state('error', typeof data.error === 'string' ? data.error.slice(0, 100) : 'SYNTHESIS_FAILED'));
      }
      return;
    }
    if (!bridge.receive(port, envelope)) return;
    if (type === 'applied' && typeof data.targetCycle === 'number' && typeof data.targetTime === 'number') {
      bridge.active = assigned.identity;
      for (const key of bridge.pending.keys()) if (key.endsWith(':runtime') && key !== requestId.replace(/:applied$/, ':runtime')) bridge.pending.delete(key);
      health = null;
      if (requestId === `${queuedRequestId}:applied`) { bridge.queued = null; queuedRequestId = null; }
      state(bridge.queued ? 'queued' : 'playing');
      options.onApplied?.({ codeHash: String(codeHash), targetCycle: data.targetCycle, targetTime: data.targetTime });
    }
    if (type === 'transportState') {
      if (data.state === 'queued' && typeof data.targetTime === 'number') {
        queuedRequestId = requestId;
        bridge.queued = assigned.identity;
        if (typeof data.supersededRequestId === 'string') {
          bridge.pending.delete(`${data.supersededRequestId}:applied`);
          bridge.pending.delete(`${data.supersededRequestId}:runtime`);
        }
      }
      options.onState?.(bridge.state);
      if (data.state === 'queued' && typeof data.targetCycle === 'number' && typeof data.targetTime === 'number') options.onQueued?.(boundaryUpdate(data));
    }
    const wait = waiting.get(requestId);
    if (wait) { clearTimeout(wait.timeout); waiting.delete(requestId); wait.resolve(data); }
  }
  async function command(type: string, identity: ValidationIdentity, replyType: AudioReply['type'], extra: Record<string, unknown> = {}) {
    const channel = port;
    await ready;
    if (channel !== port || disposed || (disposing && type !== 'stop') || identity.runtimeEpoch !== bridge.runtimeEpoch) throw new Error('STALE_EPOCH');
    const requestId = `audio-${++serial}`;
    bridge.expect(requestId, identity, replyType);
    if (type === 'play' || type === 'preview' || type === 'scheduleApply') bridge.expect(`${requestId}:runtime`, identity, 'runtimeError');
    if (type === 'scheduleApply') {
      bridge.expect(`${requestId}:applied`, identity, 'applied');
    }
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const timeout = setTimeout(() => {
        bridge.pending.delete(requestId);
        bridge.pending.delete(`${requestId}:applied`);
        bridge.pending.delete(`${requestId}:runtime`);
        waiting.delete(requestId);
        reject(new Error('AUDIO_TIMEOUT'));
        if (type !== 'prepare' && type !== 'stop') void stop().then(() => state('error', 'AUDIO_TIMEOUT'));
      }, type === 'stop' ? 500 : type === 'render' ? 30000 : 4000);
      waiting.set(requestId, { resolve, reject, timeout });
      port.postMessage({ ...identity, requestId, type, ...extra });
    });
  }
  function requireValidation() {
    if (!validation || validation.runtimeEpoch !== bridge.runtimeEpoch) throw new Error('NOT_PREPARED');
    return validation;
  }
  async function stopRuntime(recreate: boolean) {
    prepareSerial++;
    bridge.stop();
    queuedRequestId = null;
    validation = null;
    health = null;
    for (const wait of waiting.values()) { clearTimeout(wait.timeout); wait.reject(new Error('CANCELLED')); }
    waiting.clear();
    const identity = { codeHash: '', engineVersion: ENGINE_VERSION, sampleManifestVersion: SAMPLE_MANIFEST_VERSION, runtimeEpoch: bridge.runtimeEpoch };
    try {
      // Realm removal is the recovery path when mount or the control channel has failed.
      await Promise.race([command('stop', identity, 'transportState').catch(() => {}), new Promise<void>(resolve => setTimeout(resolve, 550))]);
    }
    finally {
      const epoch = bridge.runtimeEpoch;
      port.close();
      frame.remove();
      // Strudel node pools retain nodes from closed contexts; a fresh realm prevents cross-context reuse.
      bridge.pending.clear();
      if (recreate && !disposing) ready = mountRuntime(epoch);
      unlock(); state('stopped');
    }
  }
  function stop(recreate = true): Promise<void> {
    playSerial++;
    if (disposed) return Promise.resolve();
    if (!stopping) stopping = stopRuntime(recreate).finally(() => { stopping = null; });
    return stopping;
  }
  function requireGesture(event?: Event) {
    if (!(event instanceof Event) || !event.isTrusted || !['click', 'pointerup', 'keydown'].includes(event.type) || !navigator.userActivation.isActive) throw new Error('USER_GESTURE_REQUIRED');
  }
  async function startPlayback(preview: boolean, ticket: number) {
    const identity = requireValidation();
    if (releaseLock || bridge.state === 'playing' || bridge.state === 'queued' || bridge.state === 'previewing') throw new Error('ALREADY_PLAYING');
    if (!navigator.locks) throw new Error('AUDIO_UNAVAILABLE');
    let heldLock: (() => void) | null = null;
    await new Promise<void>((resolve, reject) => {
      void navigator.locks.request('elmali-audio', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
        if (!lock) { reject(new Error('AUDIO_OWNED_BY_ANOTHER_TAB')); return; }
        if (ticket !== playSerial || disposed || disposing) { reject(new Error('CANCELLED')); return; }
        await new Promise<void>((release) => { heldLock = release; releaseLock = release; resolve(); });
      }).catch(reject);
    });
    try {
      if (ticket !== playSerial) throw new Error('CANCELLED');
      await command(preview ? 'preview' : 'play', identity, 'transportState', { volume });
      if (ticket !== playSerial) throw new Error('CANCELLED');
      bridge.active = copyIdentity(identity);
      health = null;
      if (validation?.codeHash === identity.codeHash) validation.checks.audioHealth = { status: 'waiting_audio' };
    } catch (cause) {
      if (releaseLock === heldLock) await stop();
      throw cause;
    }
  }

  return {
    get state() { return bridge.state; },
    get validation() { return validation ? structuredClone(validation) : null; },
    get active() { return bridge.active ? { ...bridge.active } : null; },
    get queued() { return bridge.queued ? { ...bridge.queued } : null; },
    get runtimeEpoch() { return bridge.runtimeEpoch; },
    get volume() { return volume; },
    get health() { return health ? structuredClone(health) : null; },
    async setVolume(value: number) {
      if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('INVALID_VOLUME');
      volume = value;
      if (bridge.active && releaseLock) await command('volume', bridge.active, 'transportState', { volume });
    },
    async prepare(snapshot: AudioSnapshot | string): Promise<AudioValidation> {
      if (bridge.state === 'previewing') await stop();
      if (disposed || disposing || stopping) throw new Error('AUDIO_UNAVAILABLE');
      const epoch = bridge.runtimeEpoch;
      const ticket = ++prepareSerial;
      validation = null;
      const input = typeof snapshot === 'string' ? { code: snapshot } : { ...snapshot };
      if (typeof input.code !== 'string') throw new Error('INVALID_CODE');
      const durationSeconds = input.durationSeconds ?? 60;
      if (!Number.isFinite(durationSeconds) || durationSeconds < 30 || durationSeconds > 90) throw new Error('UNSUPPORTED_DURATION');
      if (new TextEncoder().encode(input.code).length > 256 * 1024) throw new Error('CODE_LIMIT');
      const codeHash = await hash(new TextEncoder().encode(input.code));
      if (ticket !== prepareSerial || epoch !== bridge.runtimeEpoch) throw new Error('CANCELLED');
      if ((input.codeHash && input.codeHash !== codeHash) || (input.engineVersion && input.engineVersion !== ENGINE_VERSION) || (input.sampleManifestVersion && input.sampleManifestVersion !== SAMPLE_MANIFEST_VERSION)) throw new Error('STALE_VALIDATION');
      const identity: ValidationIdentity = { codeHash, engineVersion: ENGINE_VERSION, sampleManifestVersion: SAMPLE_MANIFEST_VERSION, runtimeEpoch: epoch };
      const oldState = bridge.state;
      if (oldState !== 'playing' && oldState !== 'queued') state('preparing');
      try {
        const samples = Object.fromEntries(await Promise.all(manifest.samples.map(async item => {
          const response = await fetch(item.path, { credentials: 'omit', redirect: 'error' });
          if (!response.ok) throw new Error('MISSING_SAMPLE');
          const bytes = await response.arrayBuffer();
          if (bytes.byteLength !== item.bytes || await hash(bytes) !== item.sha256) throw new Error('SAMPLE_INTEGRITY');
          return [item.name, bytes];
        })));
        if (ticket !== prepareSerial) throw new Error('CANCELLED');
        const result = await command('prepare', identity, 'validationResult', { code: input.code, samples, durationSeconds });
        if (ticket !== prepareSerial) throw new Error('CANCELLED');
        if (typeof result.bpm !== 'number' || typeof result.loopCycles !== 'number' || typeof result.durationSeconds !== 'number' || result.durationSeconds < 30 || result.durationSeconds > 90) throw new Error('INVALID_TRANSPORT');
        validation = { ...identity, bpm: result.bpm, loopCycles: result.loopCycles, durationSeconds: result.durationSeconds, checks: { syntax: { status: 'passed' }, runtime: { status: 'passed' }, sample: { status: 'passed' }, audioHealth: { status: 'not_run' } } };
        if (bridge.state !== 'playing' && bridge.state !== 'queued') state('stopped');
        return structuredClone(validation);
      } catch (cause) {
        if (ticket === prepareSerial && identity.runtimeEpoch === bridge.runtimeEpoch) state(bridge.state === 'playing' || bridge.state === 'queued' ? bridge.state : 'error', cause instanceof Error ? cause.message : 'PREPARE_FAILED');
        throw cause;
      }
    },
    async exportSample(snapshot: AudioSnapshot): Promise<{wav: ArrayBuffer; bpm: number; bars: number}> {
      await stop();
      try {
        const metadata = await this.prepare(snapshot);
        const result = await command('render', requireValidation(), 'renderResult');
        if (!(result.wav instanceof ArrayBuffer) || result.wav.byteLength > 16 * 1024 * 1024 || result.wav.byteLength < 44) throw new Error('INVALID_WAV');
        return {wav:result.wav,bpm:metadata.bpm,bars:metadata.loopCycles};
      } finally { await stop(); }
    },
    async play(event?: Event) {
      requireGesture(event);
      await startPlayback(false, ++playSerial);
    },
    async preview(snapshot: AudioSnapshot | string, event?: Event) {
      requireGesture(event);
      const input = typeof snapshot === 'string' ? snapshot : { ...snapshot };
      const stopped = stop();
      const ticket = ++playSerial;
      previewPending = ticket;
      try {
        await stopped;
        if (ticket !== playSerial) throw new Error('CANCELLED');
        await this.prepare(input);
        if (ticket !== playSerial) throw new Error('CANCELLED');
        await startPlayback(true, ticket);
      } finally { if (previewPending === ticket) previewPending = 0; }
    },
    async invalidatePreview() {
      if (previewPending || bridge.state === 'previewing') await stop();
    },
    exitPreview: () => stop(),
    async scheduleApply(transitionBars?: 4) {
      const identity = requireValidation();
      if (!releaseLock || !bridge.active) throw new Error('NOT_PLAYING');
      if (bridge.state === 'previewing' || previewPending) throw new Error('PREVIEW_ACTIVE');
      await command('scheduleApply', identity, 'transportState', transitionBars ? { transitionBars } : {});
      if (identity.runtimeEpoch !== bridge.runtimeEpoch) throw new Error('CANCELLED');
      bridge.queued = copyIdentity(identity);
    },
    stop: () => stop(),
    async dispose() {
      if (disposed) return;
      disposing = true;
      try { await stop(false); } finally { disposed = true; port.close(); frame.remove(); }
    },
  };
}
