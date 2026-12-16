import { encodeWav } from './wav.ts';
import { automateCrossfade } from './crossfade.ts';
import { createClock } from '@strudel/core';
import {
  getAudioContext, setAudioContext, setSuperdoughAudioController, initAudio, registerSynthSounds, registerSound,
  superdough, getSuperdoughAudioController, getSound,
} from '@strudel/webaudio';
import { validatePattern, SAMPLE_NAMES, SYNTH_NAMES, type PreparedPattern } from './events.ts';
import type { ValidationIdentity } from './bridge.ts';
import { assessSignal, type SignalWindow } from './analysis.ts';

type Command = ValidationIdentity & { requestId: string; type: 'prepare' | 'play' | 'preview' | 'volume' | 'stop' | 'scheduleApply' | 'render'; code?: string; samples?: Record<string, ArrayBuffer>; durationSeconds?: number; volume?: number; transitionBars?: number };
let port: MessagePort;
let epoch = 0;
let prepareSerial = 0;
type Prepared = { identity: ValidationIdentity; pattern: PreparedPattern };
let prepared: Prepared | null = null;
let sampleBytes: Record<string, ArrayBuffer> = {};
let active: Prepared | null = null;
let clock: { start(): void; stop(): void; getPhase(): number } | null = null;
let audioContext: AudioContext | null = null;
let job: { worker: Worker; cancel(): void } | null = null;
let meterTimer: ReturnType<typeof setInterval> | null = null;
let analyser: AnalyserNode | null = null;
let volumeGain: GainNode | null = null;
let outputAnalyser: AnalyserNode | null = null;
let healthIdentity: ValidationIdentity | null = null;
let healthWindow: SignalWindow | null = null;
let healthStart = 0;
let originTime = 0;
type Queued = { data: Command; prepared: Prepared; targetCycle: number; targetTime: number };
let queued: Queued | null = null;
let audibleApply: Queued | null = null;
let activeCommand: Command | null = null;
type Fade = { old: Prepared; owner: Command; anchor: number; incoming: Command; start: number; end: number };
let fade: Fade | null = null;
const sourceGains = new Map<Command, Set<GainNode>>();
function fadeSource(owner: Command, node: GainNode, now: number) {
  if (fade && (owner === fade.owner || owner === fade.incoming)) automateCrossfade(node.gain, now, fade.start, fade.end, owner === fade.incoming);
}
const OWNER = Symbol('trusted-schedule-owner');
const cancelled = new Set<Command>();
const handles: { owner: Command; time: number; stop(at: number): void }[] = [];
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
  audibleApply = null;
  activeCommand = null;
  handles.length = 0;
  fade = null;
  sourceGains.clear();
  cancelled.clear();
  active = null;
  prepared = null;
  if (meterTimer) clearInterval(meterTimer);
  meterTimer = null;
  analyser = null;
  volumeGain = null;
  outputAnalyser = null;
  healthIdentity = null;
  healthWindow = null;
  const context = audioContext;
  audioContext = null;
  if (context && context.state !== 'closed') await context.close();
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
  for (const name of new Set(pattern.events.map(event => event.value.s).filter(name => SAMPLE_NAMES.includes(name)))) {
    const bytes = data.samples?.[name];
    if (!(bytes instanceof ArrayBuffer)) throw new Error('MISSING_SAMPLE');
    const ctx: AudioContext = audioContext = getAudioContext();
    const buffer = await ctx.decodeAudioData(bytes.slice(0));
    if (data.runtimeEpoch !== epoch || ticket !== prepareSerial) throw new Error('STALE_EPOCH');
    registerSound(name, (time: number, value: { speed?: number }, onended: () => void) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = value.speed ?? 1;
      source.onended = onended;
      source.start(time);
      return { node: source, stop: (at: number) => source.stop(at) };
    }, { type: 'sample', license: 'CC0-1.0' });
    if (clock) wrapSound(name, ctx);
  }
  if (data.runtimeEpoch !== epoch || ticket !== prepareSerial) throw new Error('STALE_EPOCH');
  sampleBytes = data.samples ?? {};
  prepared = { identity: data, pattern };
  reply(data, 'validationResult', { bpm: pattern.bpm, loopCycles: pattern.loopCycles, durationSeconds: pattern.loopCycles * 240 / pattern.bpm });
}

const SEMITONES: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

function noteToHz(note: unknown): number {
  let midi = 48;
  if (typeof note === 'number' && Number.isFinite(note)) midi = note;
  else if (typeof note === 'string') {
    const match = /^([a-g])([#b]?)([0-8])$/i.exec(note.trim());
    if (match) {
      const accidental = match[2] === '#' ? 1 : match[2].toLowerCase() === 'b' ? -1 : 0;
      midi = (Number(match[3]) + 1) * 12 + SEMITONES[match[1].toLowerCase()] + accidental;
    }
  }
  return 440 * 2 ** ((midi - 69) / 12);
}

function registerNativeSupersaw(ctx: BaseAudioContext) {
  const spreads = [-1, -0.5, 0, 0.5, 1];
  const pans = [-0.6, -0.3, 0, 0.3, 0.6];
  const clamp = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  // Worklet-free 5-voice native supersaw so both live playback and OfflineAudioContext WAV render work identically.
  registerSound('supersaw', (time: number, value: Record<string, unknown>, onended: () => void) => {
    const hz = noteToHz(value.note);
    const detuneCents = clamp(value.detune, 0, 1, 0.18) * 100;
    const attack = clamp(value.attack, 0.001, 2, 0.005);
    const decay = clamp(value.decay, 0.001, 2, 0.08);
    const sustain = clamp(value.sustain, 0, 1, 0.65);
    const release = clamp(value.release, 0.005, 2, 0.08);
    const dur = Math.max(0.01, typeof value.duration === 'number' && Number.isFinite(value.duration) ? value.duration : 0.25);
    const env = ctx.createGain();
    const scale = 0.3 / Math.sqrt(spreads.length);
    const decayEnd = time + attack + decay;
    const holdEnd = Math.max(time + dur, decayEnd);
    const end = holdEnd + release + 0.01;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(scale, time + attack);
    env.gain.linearRampToValueAtTime(scale * sustain, decayEnd);
    env.gain.setValueAtTime(scale * sustain, holdEnd);
    env.gain.linearRampToValueAtTime(0, end);
    const oscs: OscillatorNode[] = [];
    const panners: StereoPannerNode[] = [];
    for (let i = 0; i < spreads.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, time);
      osc.detune.setValueAtTime(spreads[i] * detuneCents, time);
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pans[i], time);
      osc.connect(panner).connect(env);
      osc.start(time);
      osc.stop(end);
      oscs.push(osc);
      panners.push(panner);
    }
    oscs[0].onended = () => {
      for (const osc of oscs) osc.disconnect();
      for (const panner of panners) panner.disconnect();
      env.disconnect();
      onended();
    };
    return {
      node: env,
      nodes: { source: oscs },
      stop: (at: number) => {
        for (const osc of oscs) {
          try { osc.stop(at); } catch { /* Already stopped. */ }
        }
      },
    };
  }, { type: 'synth', prebake: true });
}

async function render(data: Command) {
  if (!prepared || prepared.identity.codeHash !== data.codeHash || clock) throw new Error('NOT_PREPARED');
  const pattern = prepared.pattern;
  const rate = 44100;
  const seconds = pattern.loopCycles * 240 / pattern.bpm;
  if (audioContext && audioContext.state !== 'closed') await audioContext.close();
  audioContext = null;
  const ctx = new OfflineAudioContext(2, Math.round(seconds * rate), rate);
  setAudioContext(ctx); setSuperdoughAudioController(null);
  await initAudio({ disableWorklets: true, maxPolyphony: 32 });
  registerSynthSounds();
  registerNativeSupersaw(ctx);
  for (const name of new Set(pattern.events.map(event => event.value.s).filter(name => SAMPLE_NAMES.includes(name)))) {
    const buffer = await ctx.decodeAudioData(sampleBytes[name].slice(0));
    registerSound(name, (time: number, value: {speed?: number}, onended: () => void) => {
      const source = ctx.createBufferSource(); source.buffer = buffer; source.playbackRate.value = value.speed ?? 1; source.onended = onended; source.start(time);
      return {node:source,stop:(at:number)=>source.stop(at)};
    }, {type:'sample',license:'CC0-1.0'});
  }
  for (const event of pattern.events) await superdough({...event.value}, event.begin * 240 / pattern.bpm, (event.end-event.begin)*240/pattern.bpm, pattern.bpm/240, event.begin);
  const buffer = await ctx.startRendering();
  if (data.runtimeEpoch !== epoch) throw new Error('STALE_EPOCH');
  const wav = encodeWav([buffer.getChannelData(0),buffer.getChannelData(1)],rate);
  reply(data,'renderResult',{wav});
}

function schedule(data: Command) {
  if (!active || !prepared || prepared.identity.codeHash !== data.codeHash) throw new Error('NOT_PREPARED');
  const ctx: AudioContext = getAudioContext();
  if (data.transitionBars !== undefined && data.transitionBars !== 4) throw new Error('INVALID_TRANSITION');
  if (fade && ctx.currentTime < fade.end) throw new Error('TRANSITION_ACTIVE');
  if (data.transitionBars === 4 && prepared.pattern.bpm !== active.pattern.bpm) throw new Error('LIVE_TEMPO_CHANGE');
  if (data.transitionBars === 4 && (queued || audibleApply)) throw new Error('TRANSITION_ACTIVE');
  if (audibleApply && ctx.currentTime < audibleApply.targetTime) {
    const replacing = audibleApply;
    cancelled.add(replacing.data);
    for (const handle of handles) if (handle.owner === replacing.data) handle.stop(ctx.currentTime);
    for (let i = evidence.length - 1; i >= 0; i--) if (evidence[i].time >= replacing.targetTime) evidence.splice(i, 1);
    active = prepared;
    activeCommand = data;
    originTime = replacing.targetTime - replacing.targetCycle * 240 / active.pattern.bpm;
    audibleApply = { ...replacing, data, prepared };
    emit(active.pattern, replacing.targetTime, clock!.getPhase(), originTime, 0);
    reply(data, 'transportState', { state: 'queued', targetCycle: replacing.targetCycle, targetTime: replacing.targetTime, supersededRequestId: replacing.data.requestId });
    return;
  }
  const secondsPerCycle = 240 / active.pattern.bpm;
  // Keep pending notes before the old bar boundary; never use a wall-clock timer as the music clock.
  const targetCycle = Math.floor((ctx.currentTime + 0.25 - originTime) / secondsPerCycle) + 1;
  const supersededRequestId = queued?.data.requestId;
  const priorCommitted = audibleApply ? { codeHash: audibleApply.data.codeHash, targetCycle: audibleApply.targetCycle, targetTime: audibleApply.targetTime } : undefined;
  queued = { data, prepared, targetCycle, targetTime: originTime + targetCycle * secondsPerCycle };
  const deferral = priorCommitted ? { priorCommitted, requestedAt: ctx.currentTime } : {};
  if (priorCommitted) port.postMessage({ type: 'missedBoundary', runtimeEpoch: epoch, targetCycle: queued.targetCycle, targetTime: queued.targetTime, ...deferral });
  reply(data, 'transportState', { state: 'queued', targetCycle: queued.targetCycle, targetTime: queued.targetTime, transitionBars: data.transitionBars, supersededRequestId, ...deferral });
}

function wrapSound(name: string, ctx: AudioContext) {
    const sound = getSound(name);
    if (!sound) return;
    registerSound(name, async (time: number, value: Record<symbol, Command>, ended: () => void, cps: number) => {
      const owner = value[OWNER];
      let sourceGain: GainNode | null = null;
      const handle = await sound.onTrigger(time, value, () => {
        if (sourceGain) {
          const nodes = sourceGains.get(owner); nodes?.delete(sourceGain);
          if (!nodes?.size) sourceGains.delete(owner);
          sourceGain.disconnect();
        }
        ended();
      }, cps);
      if (handle?.stop && owner) {
        if (cancelled.has(owner)) handle.stop(ctx.currentTime);
        else handles.push({ owner, time, stop: handle.stop });
      }
      if (handle?.node && owner) {
        const gain = sourceGain = ctx.createGain();
        const nodes = sourceGains.get(owner) ?? new Set<GainNode>();
        sourceGains.set(owner, nodes); nodes.add(gain);
        fadeSource(owner, gain, ctx.currentTime);
        handle.node.connect(gain);
        return { ...handle, node: gain };
      }
      return handle;
    }, { type: SAMPLE_NAMES.includes(name) ? 'sample' : 'synth' });
}

async function play(data: Command) {
  if (!prepared || prepared.identity.codeHash !== data.codeHash) throw new Error('NOT_PREPARED');
  const selected = prepared;
  if (clock) throw new Error('ALREADY_PLAYING');
  const ctx: AudioContext = audioContext = getAudioContext();
  await ctx.resume();
  if (data.runtimeEpoch !== epoch) throw new Error('STALE_EPOCH');
  if (ctx.state !== 'running') throw new Error('AUDIO_UNAVAILABLE');
  await initAudio({ disableWorklets: true, maxPolyphony: 32 });
  if (data.runtimeEpoch !== epoch) throw new Error('STALE_EPOCH');
  registerSynthSounds();
  registerNativeSupersaw(ctx);
  for (const name of [...SYNTH_NAMES, ...SAMPLE_NAMES]) wrapSound(name, ctx);
  active = selected;
  activeCommand = data;
  originTime = ctx.currentTime + 0.2;
  evidence.length = 0;
  const output = getSuperdoughAudioController().output.destinationGain as GainNode;
  const url = URL.createObjectURL(new Blob([ELMALI_HEALTH_SOURCE], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  if (data.runtimeEpoch !== epoch) throw new Error('STALE_EPOCH');
  const meter = new AudioWorkletNode(ctx, 'elmali-signal-meter', { outputChannelCount: [2] });
  const ceiling = ctx.createWaveShaper();
  // Calibrate the quiet renderer after health metering; retain headroom even for an overloaded mix.
  const masterGain = 3;
  const outputCeiling = 0.8;
  ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => outputCeiling * Math.tanh(masterGain * (i / 2048 - 1) / outputCeiling));
  volumeGain = ctx.createGain();
  volumeGain.gain.value = data.volume ?? 0.5;
  output.disconnect();
  output.connect(meter).connect(ceiling).connect(volumeGain).connect(ctx.destination);
  outputAnalyser = ctx.createAnalyser();
  volumeGain.connect(outputAnalyser);
  const outputSamples = new Float32Array(outputAnalyser.fftSize);
  originTime = ctx.currentTime + 0.2;
  healthIdentity = data;
  healthStart = originTime;
  healthWindow = null;
  meter.port.onmessage = ({ data: block }: MessageEvent<SignalWindow>) => {
    if (!healthIdentity || block.windowStart < healthStart) return;
    if (!healthWindow) healthWindow = { ...block };
    else {
      healthWindow.peak = Math.max(healthWindow.peak, block.peak);
      healthWindow.sumSquares += block.sumSquares;
      healthWindow.clippedSamples += block.clippedSamples;
      healthWindow.sampleCount += block.sampleCount;
      healthWindow.measuredSeconds += block.measuredSeconds;
      healthWindow.windowEnd = block.windowEnd;
    }
    const result = assessSignal(healthIdentity, healthWindow);
    port.postMessage({ type: 'health', ...result });
    if (result.check.status !== 'waiting_audio') healthWindow = null;
  };
  analyser = ctx.createAnalyser();
  output.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  meterTimer = setInterval(() => {
    if (!analyser) return;
    if (audibleApply && ctx.currentTime >= (fade?.end ?? audibleApply.targetTime)) {
      healthIdentity = audibleApply.data;
      healthStart = fade?.end ?? audibleApply.targetTime;
      healthWindow = null;
      reply({ ...audibleApply.data, requestId: `${audibleApply.data.requestId}:applied` }, 'applied', { targetCycle: audibleApply.targetCycle, targetTime: audibleApply.targetTime });
      audibleApply = null;
      if (fade) {
        sourceGains.delete(fade.owner);
        fade = null;
      }
      cancelled.clear();
    }
    analyser.getFloatTimeDomainData(samples);
    outputAnalyser!.getFloatTimeDomainData(outputSamples);
    const peak = Math.max(...samples.map(Math.abs));
    const outputPeak = Math.max(...outputSamples.map(Math.abs));
    port.postMessage({ type: 'meter', runtimeEpoch: epoch, peak, outputPeak, audioTime: ctx.currentTime, evidence: evidence.slice(-64) });
  }, 100);
  clock = createClock(() => ctx.currentTime, (phase: number, duration: number) => {
    if (!active) return;
    if (queued && phase + duration >= queued.targetTime) {
      if (ctx.currentTime >= queued.targetTime - 0.02) {
        const secondsPerCycle = 240 / active.pattern.bpm;
        queued.targetCycle++;
        queued.targetTime += secondsPerCycle;
        port.postMessage({ type: 'missedBoundary', runtimeEpoch: epoch, targetCycle: queued.targetCycle, targetTime: queued.targetTime, transitionBars: queued.data.transitionBars });
      } else {
        const old = active;
        emit(old.pattern, phase, queued.targetTime, originTime);
        if (queued.data.transitionBars === 4 && activeCommand) {
          healthIdentity = null; healthWindow = null;
          fade = { old, owner: activeCommand, anchor: originTime, incoming: queued.data, start: queued.targetTime, end: queued.targetTime + 4 * 240 / old.pattern.bpm };
          for (const [owner, nodes] of sourceGains) for (const node of nodes) fadeSource(owner, node, ctx.currentTime);
        }
        active = queued.prepared;
        activeCommand = queued.data;
        const boundary = queued.targetTime;
        originTime = boundary - queued.targetCycle * 240 / active!.pattern.bpm;
        audibleApply = queued;
        queued = null;
        emit(active!.pattern, boundary, phase + duration, originTime);
        if (fade) emit(fade.old.pattern, boundary, Math.min(phase + duration, fade.end), fade.anchor, 0.01, fade.owner);
        return;
      }
    }
    emit(active.pattern, phase, phase + duration, originTime);
    if (fade && phase < fade.end) emit(fade.old.pattern, phase, Math.min(phase + duration, fade.end), fade.anchor, 0.01, fade.owner);
  }, 0.05);
  clock!.start();
  reply(data, 'transportState', { state: data.type === 'preview' ? 'previewing' : 'playing' });
}

function emit(pattern: PreparedPattern, begin: number, end: number, anchor: number, minimumLead = 0.01, owner = activeCommand) {
  const ctx: AudioContext = getAudioContext();
  const secondsPerCycle = 240 / pattern.bpm;
  const first = Math.max(0, Math.floor((begin - anchor) / (secondsPerCycle * pattern.loopCycles)));
  const last = Math.max(0, Math.floor((end - anchor) / (secondsPerCycle * pattern.loopCycles)));
  for (let loop = first; loop <= last; loop++) {
    for (const event of pattern.events) {
      const cycle = event.begin + loop * pattern.loopCycles;
      const time = anchor + cycle * secondsPerCycle;
      if (time < begin || time >= end || time < ctx.currentTime + minimumLead) continue;
      evidence.push({ cycle, time, bpm: pattern.bpm, sound: event.value.s });
      if (evidence.length > 128) evidence.shift();
      for (let i = handles.length - 1; i >= 0; i--) if (handles[i].time <= ctx.currentTime) handles.splice(i, 1);
      void superdough({ ...event.value, [OWNER]: owner }, time, (event.end - event.begin) * secondsPerCycle, pattern.bpm / 240, cycle).catch(() => {
        if (owner && owner === activeCommand) reply({ ...owner, requestId: `${owner.requestId}:runtime` }, 'runtimeError', { error: 'SYNTHESIS_FAILED' });
      });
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
      else if (data.type === 'render') await render(data);
      else if (data.type === 'play' || data.type === 'preview') await play(data);
      else if (data.type === 'scheduleApply') schedule(data);
      else if (data.type === 'volume') {
        if (!volumeGain || typeof data.volume !== 'number' || !Number.isFinite(data.volume) || data.volume < 0 || data.volume > 1) throw new Error('INVALID_VOLUME');
        volumeGain.gain.setTargetAtTime(data.volume, volumeGain.context.currentTime, 0.01);
        reply(data, 'transportState', { state: activeCommand?.type === 'preview' ? 'previewing' : queued || audibleApply ? 'queued' : 'playing' });
      }
    } catch (cause: unknown) {
      reply(data, 'runtimeError', { error: cause instanceof Error ? cause.message : 'AUDIO_UNAVAILABLE' });
    }
  };
  port.postMessage({ type: 'ready' });
});
