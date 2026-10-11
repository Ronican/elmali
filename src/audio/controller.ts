import { AudioBridge, type AudioReply, type ValidationIdentity, type TransportState } from './bridge.ts';
import { ENGINE_VERSION, SAMPLE_MANIFEST_VERSION } from './events.ts';
import manifest from '../../public/audio/manifest.json';

export type AudioSnapshot = { code: string; codeHash?: string; engineVersion?: string; sampleManifestVersion?: string; durationSeconds?: number };
export type AudioValidation = ValidationIdentity & {
  bpm: number; loopCycles: number; durationSeconds: number;
  checks: { syntax: 'passed' | 'failed'; runtime: 'passed' | 'failed'; sample: 'passed' | 'failed'; audioHealth: 'not_run' };
};
export type AudioEvidence = { peak: number; audioTime: number; evidence: { cycle: number; time: number; bpm: number; sound: string }[] };

async function hash(bytes: BufferSource) {
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(result)].map((value) => value.toString(16).padStart(2, '0')).join('');
}

export function createAudioController(options: {
  onState?: (state: TransportState, error?: string) => void;
  onEvidence?: (evidence: AudioEvidence) => void;
  onApplied?: (value: { codeHash: string; targetCycle: number; targetTime: number }) => void;
  onQueued?: (value: { targetCycle: number; targetTime: number }) => void;
  onMissedBoundary?: (value: { targetCycle: number; targetTime: number }) => void;
} = {}) {
  let frame: HTMLIFrameElement;
  let port: MessagePort;
  let bridge: AudioBridge;
  let validation: AudioValidation | null = null;
  let disposed = false;
  let releaseLock: (() => void) | null = null;
  let serial = 0;
  let prepareSerial = 0;
  let stopping: Promise<void> | null = null;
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
    if (data.type === 'meter') {
      if (typeof data.peak === 'number' && Number.isFinite(data.peak) && typeof data.audioTime === 'number' && Array.isArray(data.evidence) && data.evidence.length <= 64) options.onEvidence?.(data as unknown as AudioEvidence);
      return;
    }
    if (data.type === 'missedBoundary') {
      if (typeof data.targetCycle === 'number' && typeof data.targetTime === 'number') options.onMissedBoundary?.({ targetCycle: data.targetCycle, targetTime: data.targetTime });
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
      return;
    }
    if (!bridge.receive(port, envelope)) return;
    if (type === 'applied' && typeof data.targetCycle === 'number' && typeof data.targetTime === 'number') {
      bridge.active = assigned.identity;
      bridge.queued = null;
      state('playing');
      options.onApplied?.({ codeHash: String(codeHash), targetCycle: data.targetCycle, targetTime: data.targetTime });
    }
    if (type === 'transportState') {
      options.onState?.(bridge.state);
      if (data.state === 'queued' && typeof data.targetCycle === 'number' && typeof data.targetTime === 'number') options.onQueued?.({ targetCycle: data.targetCycle, targetTime: data.targetTime });
    }
    const wait = waiting.get(requestId);
    if (wait) { clearTimeout(wait.timeout); waiting.delete(requestId); wait.resolve(data); }
  }
  async function command(type: string, identity: ValidationIdentity, replyType: AudioReply['type'], extra: Record<string, unknown> = {}) {
    await ready;
    if (disposed || identity.runtimeEpoch !== bridge.runtimeEpoch) throw new Error('STALE_EPOCH');
    const requestId = `audio-${++serial}`;
    bridge.expect(requestId, identity, replyType);
    if (type === 'scheduleApply') {
      for (const [key, assignment] of bridge.pending) if (assignment.type === 'applied') bridge.pending.delete(key);
      bridge.expect(`${requestId}:applied`, identity, 'applied');
    }
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const timeout = setTimeout(() => {
        bridge.pending.delete(requestId);
        waiting.delete(requestId);
        reject(new Error('AUDIO_TIMEOUT'));
      }, 4000);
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
    validation = null;
    for (const wait of waiting.values()) { clearTimeout(wait.timeout); wait.reject(new Error('CANCELLED')); }
    waiting.clear();
    const identity = { codeHash: '', engineVersion: ENGINE_VERSION, sampleManifestVersion: SAMPLE_MANIFEST_VERSION, runtimeEpoch: bridge.runtimeEpoch };
    try { await command('stop', identity, 'transportState'); }
    finally {
      const epoch = bridge.runtimeEpoch;
      port.close();
      frame.remove();
      // Strudel node pools retain nodes from closed contexts; a fresh realm prevents cross-context reuse.
      if (recreate) ready = mountRuntime(epoch);
      unlock(); state('stopped');
    }
  }
  function stop(recreate = true): Promise<void> {
    if (disposed) return Promise.resolve();
    if (!stopping) stopping = stopRuntime(recreate).finally(() => { stopping = null; });
    return stopping;
  }

  return {
    get state() { return bridge.state; },
    get validation() { return validation; },
    get runtimeEpoch() { return bridge.runtimeEpoch; },
    async prepare(snapshot: AudioSnapshot | string): Promise<AudioValidation> {
      if (disposed) throw new Error('AUDIO_UNAVAILABLE');
      const epoch = bridge.runtimeEpoch;
      const ticket = ++prepareSerial;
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
      state('preparing');
      try {
        const sampleResponse = await fetch(manifest.samples[0].path, { credentials: 'omit', redirect: 'error' });
        if (!sampleResponse.ok) throw new Error('MISSING_SAMPLE');
        const sample = await sampleResponse.arrayBuffer();
        if (sample.byteLength !== manifest.samples[0].bytes || await hash(sample) !== manifest.samples[0].sha256) throw new Error('SAMPLE_INTEGRITY');
        if (ticket !== prepareSerial) throw new Error('CANCELLED');
        const result = await command('prepare', identity, 'validationResult', { code: input.code, sample, durationSeconds });
        if (ticket !== prepareSerial) throw new Error('CANCELLED');
        if (typeof result.bpm !== 'number' || typeof result.loopCycles !== 'number' || typeof result.durationSeconds !== 'number' || result.durationSeconds < 30 || result.durationSeconds > 90) throw new Error('INVALID_TRANSPORT');
        validation = { ...identity, bpm: result.bpm, loopCycles: result.loopCycles, durationSeconds: result.durationSeconds, checks: { syntax: 'passed', runtime: 'passed', sample: 'passed', audioHealth: 'not_run' } };
        state(oldState === 'playing' || oldState === 'queued' ? oldState : 'stopped');
        return validation;
      } catch (cause) {
        if (ticket === prepareSerial && identity.runtimeEpoch === bridge.runtimeEpoch) state(oldState === 'playing' || oldState === 'queued' ? oldState : 'error', cause instanceof Error ? cause.message : 'PREPARE_FAILED');
        throw cause;
      }
    },
    async play(event?: Event) {
      if (!(event instanceof Event) || !event.isTrusted || !['click', 'pointerup', 'keydown'].includes(event.type) || !navigator.userActivation.isActive) throw new Error('USER_GESTURE_REQUIRED');
      const identity = requireValidation();
      if (releaseLock || bridge.state === 'playing' || bridge.state === 'queued') throw new Error('ALREADY_PLAYING');
      if (!navigator.locks) throw new Error('AUDIO_UNAVAILABLE');
      await new Promise<void>((resolve, reject) => {
        void navigator.locks.request('elmali-audio', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
          if (!lock) { reject(new Error('AUDIO_OWNED_BY_ANOTHER_TAB')); return; }
          await new Promise<void>((release) => { releaseLock = release; resolve(); });
        }).catch(reject);
      });
      try { await command('play', identity, 'transportState'); bridge.active = identity; }
      catch (cause) { unlock(); throw cause; }
    },
    async scheduleApply() {
      const identity = requireValidation();
      if (!releaseLock || !bridge.active) throw new Error('NOT_PLAYING');
      await command('scheduleApply', identity, 'transportState');
      bridge.queued = identity;
    },
    stop: () => stop(),
    async dispose() {
      if (disposed) return;
      try { await stop(false); } finally { disposed = true; port.close(); frame.remove(); }
    },
  };
}
