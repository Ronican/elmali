import { createClock } from '@strudel/core';
import {
  getAudioContext, initAudio, registerSynthSounds, registerSound,
  superdough, getSuperdoughAudioController,
} from '@strudel/webaudio';
import { validatePattern, type PreparedPattern } from './events.ts';
import type { ValidationIdentity } from './bridge.ts';

type Command = ValidationIdentity & { requestId: string; type: 'prepare' | 'play' | 'stop' | 'scheduleApply'; code?: string; sample?: ArrayBuffer; durationSeconds?: number };
let port: MessagePort;
let epoch = 0;
let prepareSerial = 0;
type Prepared = { identity: ValidationIdentity; pattern: PreparedPattern };
let prepared: Prepared | null = null;
let active: Prepared | null = null;
let clock: { start(): void; stop(): void } | null = null;
let job: { worker: Worker; cancel(): void } | null = null;
let meterTimer: ReturnType<typeof setInterval> | null = null;
let analyser: AnalyserNode | null = null;
let originTime = 0;
let queued: { data: Command; prepared: Prepared; targetCycle: number; targetTime: number } | null = null;
const evidence: { cycle: number; time: number; bpm: number; sound: string }[] = [];

function reply(data: Command, type: string, extra: Record<string, unknown> = {}) {
  const { requestId, runtimeEpoch, codeHash, engineVersion, sampleManifestVersion } = data;
  port.postMessage({ requestId, runtimeEpoch, codeHash, engineVersion, sampleManifestVersion, type, ...extra });
}

async function stop(data: Command) {
  epoch = data.runtimeEpoch;
  prepareSerial++;
  job?.cancel();
  clock?.stop();
  clock = null;
  queued = null;
  active = null;
  prepared = null;
  if (meterTimer) clearInterval(meterTimer);
  meterTimer = null;
  analyser = null;
  const context: AudioContext = getAudioContext();
  if (context.state !== 'closed') await context.close();
  reply(data, 'transportState', { state: 'stopped' });
}

async function prepare(data: Command) {
  const ticket = ++prepareSerial;
  job?.cancel();
  const workerURL = URL.createObjectURL(new Blob([ELMALI_EVAL_SOURCE], { type: 'text/javascript' }));
  const worker = new Worker(workerURL);
  URL.revokeObjectURL(workerURL);
  const pattern = await new Promise<PreparedPattern>((resolve, reject) => {
    let complete = false;
    const finish = (result: unknown, error?: string) => {
      if (complete) return;
      complete = true;
      clearTimeout(timeout);
      worker.terminate();
      job = null;
      if (error) reject(new Error(error));
      else {
        try { resolve(validatePattern(result)); } catch (cause) { reject(cause); }
      }
    };
    const timeout = setTimeout(() => finish(null, 'EVALUATION_TIMEOUT'), 1500);
    job = { worker, cancel: () => finish(null, 'CANCELLED') };
    let ready = false;
    worker.onmessage = ({ data: result }) => {
      if (!ready && result?.ready === true && Object.keys(result).length === 1) {
        ready = true;
        worker.postMessage({ code: data.code, durationSeconds: data.durationSeconds });
      } else if (ready) {
        const errors = ['EVENT_LIMIT', 'UNSUPPORTED_TEMPO', 'UNSUPPORTED_DURATION', 'AMBIGUOUS_TEMPO', 'DYNAMIC_TEMPO_UNSUPPORTED', 'NOT_A_PATTERN', 'EVALUATION_FAILED'];
        if (result && Object.keys(result).length === 1 && typeof result.error === 'string' && errors.includes(result.error)) finish(null, result.error);
        else finish(result);
      }
      else finish(null, 'INVALID_EVAL_MESSAGE');
    };
    worker.onerror = () => finish(null, 'EVALUATION_FAILED');
  });
  if (data.runtimeEpoch !== epoch || ticket !== prepareSerial) throw new Error('STALE_EPOCH');
  if (pattern.events.some((event) => event.value.s === 'elmali_kick') && !(data.sample instanceof ArrayBuffer)) throw new Error('MISSING_SAMPLE');
  if (data.sample) {
    const ctx: AudioContext = getAudioContext();
    const buffer = await ctx.decodeAudioData(data.sample);
    registerSound('elmali_kick', (time: number, _value: unknown, onended: () => void) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.onended = onended;
      source.start(time);
      return { node: source, stop: (at: number) => source.stop(at) };
    }, { type: 'sample', license: 'CC0-1.0' });
  }
  if (data.runtimeEpoch !== epoch || ticket !== prepareSerial) throw new Error('STALE_EPOCH');
  prepared = { identity: data, pattern };
  reply(data, 'validationResult', { bpm: pattern.bpm, loopCycles: pattern.loopCycles, durationSeconds: pattern.loopCycles * 240 / pattern.bpm });
}

function schedule(data: Command) {
  if (!active || !prepared || prepared.identity.codeHash !== data.codeHash) throw new Error('NOT_PREPARED');
  const ctx: AudioContext = getAudioContext();
  const secondsPerCycle = 240 / active.pattern.bpm;
  // Keep pending notes before the old bar boundary; never use a wall-clock timer as the music clock.
  const targetCycle = Math.floor((ctx.currentTime + 0.25 - originTime) / secondsPerCycle) + 1;
  queued = { data, prepared, targetCycle, targetTime: originTime + targetCycle * secondsPerCycle };
  reply(data, 'transportState', { state: 'queued', targetCycle: queued.targetCycle, targetTime: queued.targetTime });
}

async function play(data: Command) {
  if (!prepared || prepared.identity.codeHash !== data.codeHash) throw new Error('NOT_PREPARED');
  if (clock) throw new Error('ALREADY_PLAYING');
  const ctx: AudioContext = getAudioContext();
  await ctx.resume();
  if (ctx.state !== 'running') throw new Error('AUDIO_UNAVAILABLE');
  await initAudio({ disableWorklets: true, maxPolyphony: 32 });
  registerSynthSounds();
  active = prepared;
  originTime = ctx.currentTime + 0.2;
  evidence.length = 0;
  const output = getSuperdoughAudioController().output.destinationGain as GainNode;
  analyser = ctx.createAnalyser();
  output.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  meterTimer = setInterval(() => {
    if (!analyser) return;
    analyser.getFloatTimeDomainData(samples);
    const peak = Math.max(...samples.map(Math.abs));
    port.postMessage({ type: 'meter', runtimeEpoch: epoch, peak, audioTime: ctx.currentTime, evidence: evidence.slice(-64) });
  }, 100);
  clock = createClock(() => ctx.currentTime, (phase: number, duration: number) => {
    if (!active) return;
    if (queued && phase + duration >= queued.targetTime) {
      if (ctx.currentTime >= queued.targetTime - 0.02) {
        const secondsPerCycle = 240 / active.pattern.bpm;
        queued.targetCycle++;
        queued.targetTime += secondsPerCycle;
        port.postMessage({ type: 'missedBoundary', runtimeEpoch: epoch, targetCycle: queued.targetCycle, targetTime: queued.targetTime });
      } else {
        const old = active;
        emit(old.pattern, phase, queued.targetTime, originTime);
        active = queued.prepared;
        const boundary = queued.targetTime;
        originTime = boundary - queued.targetCycle * 240 / active!.pattern.bpm;
        reply({ ...queued.data, requestId: `${queued.data.requestId}:applied` }, 'applied', { targetCycle: queued.targetCycle, targetTime: boundary });
        queued = null;
        emit(active!.pattern, boundary, phase + duration, originTime);
        return;
      }
    }
    emit(active.pattern, phase, phase + duration, originTime);
  }, 0.05);
  clock!.start();
  reply(data, 'transportState', { state: 'playing' });
}

function emit(pattern: PreparedPattern, begin: number, end: number, anchor: number) {
  const ctx: AudioContext = getAudioContext();
  const secondsPerCycle = 240 / pattern.bpm;
  const first = Math.max(0, Math.floor((begin - anchor) / (secondsPerCycle * pattern.loopCycles)));
  const last = Math.max(0, Math.floor((end - anchor) / (secondsPerCycle * pattern.loopCycles)));
  for (let loop = first; loop <= last; loop++) {
    for (const event of pattern.events) {
      const cycle = event.begin + loop * pattern.loopCycles;
      const time = anchor + cycle * secondsPerCycle;
      if (time < begin || time >= end || time < ctx.currentTime + 0.01) continue;
      evidence.push({ cycle, time, bpm: pattern.bpm, sound: event.value.s });
      if (evidence.length > 128) evidence.shift();
      void superdough({ ...event.value }, time, (event.end - event.begin) * secondsPerCycle, pattern.bpm / 240, cycle).catch(() => reply(active!.identity as Command, 'runtimeError'));
    }
  }
}

window.addEventListener('message', (event: MessageEvent) => {
  if (port || event.source !== parent || event.data?.type !== 'elmali-audio-connect' || !Number.isSafeInteger(event.data.runtimeEpoch) || event.ports.length !== 1) return;
  epoch = event.data.runtimeEpoch;
  port = event.ports[0];
  port.onmessage = async ({ data }: MessageEvent<Command>) => {
    if (data.type === 'stop') { await stop(data); return; }
    if (data.runtimeEpoch !== epoch) return;
    try {
      if (data.type === 'prepare') await prepare(data);
      else if (data.type === 'play') await play(data);
      else if (data.type === 'scheduleApply') schedule(data);
    } catch (cause: unknown) {
      reply(data, 'runtimeError', { error: cause instanceof Error ? cause.message : 'AUDIO_UNAVAILABLE' });
    }
  };
  port.postMessage({ type: 'ready' });
});
