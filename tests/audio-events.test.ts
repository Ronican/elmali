import { describe, expect, it } from 'vitest';
import { validatePattern, MAX_EVENTS } from '../src/audio/events.ts';

const event = { begin: 0, end: 0.25, value: { s: 'elmali_kick', gain: 0.3 } };
describe('untrusted event data boundary learned in G02', () => {
  it('projects approved sample and synth controls into fresh data', () => {
    const input = { bpm: 120, loopCycles: 32, events: [event, { begin: 0.25, end: 0.5, value: { s: 'sine', note: 'c3', delay: 0.2 } }] };
    expect(validatePattern(input)).toEqual(input);
    expect(validatePattern(input).events[0].value).not.toBe(input.events[0].value);
  });
  it.each<unknown>([
    { ...event, begin: -1 }, { ...event, end: Infinity }, { ...event, begin: 32 },
    { ...event, value: { s: 'https://example.invalid/kick.wav' } },
    { ...event, value: { s: 'elmali_kick', gain: 10 } },
    { ...event, value: { s: 'sine', note: {} } },
    { ...event, value: { s: 'sine', delayfeedback: 1 } },
    { ...event, value: { s: 'sine', onTrigger: 'code' } },
    { ...event, value: { s: 'sine', cps: 0.5 } },
    { ...event, value: { s: 'sine', __proto__: null, constructor: 'code' } },
  ])('rejects unsafe event %j', (input) => {
    expect(() => validatePattern({ bpm: 120, loopCycles: 32, events: [input] })).toThrow();
  });
  it.each([NaN, Infinity, 0, 241])('rejects invalid tempo %s', (bpm) => {
    expect(() => validatePattern({ bpm, loopCycles: 32, events: [event] })).toThrow('UNSUPPORTED_TEMPO');
  });
  it('rejects forged controller authority and oversized event batches', () => {
    expect(() => validatePattern({ type: 'validationResult', bpm: 120, events: [] })).toThrow('INVALID_EVENT_BATCH');
    expect(() => validatePattern({ bpm: 120, loopCycles: 32, events: Array(MAX_EVENTS + 1).fill(event) })).toThrow('EVENT_LIMIT');
  });
  it.each([0, 1.5, 14, 46, 91])('rejects invalid/out-of-duration loop cycle count %s at120BPM', (loopCycles) => {
    expect(() => validatePattern({ bpm: 120, loopCycles, events: [event] })).toThrow('UNSUPPORTED_DURATION');
  });
});

it.each(['elmali_closed_hat', 'elmali_open_hat', 'elmali_clap', 'elmali_snare', 'elmali_shaker', 'elmali_conga', 'elmali_bongo', 'elmali_tom'])('accepts the packaged percussion sound %s without broadening other controls', sound => {
  expect(validatePattern({ bpm: 120, loopCycles: 30, events: [{ begin: 0, end: 0.25, value: { s: sound, gain: 0.25 } }] }).events[0].value.s).toBe(sound);
});

it.each(['supersaw', 'sbd', 'white', 'pink', 'brown'])('accepts worklet-free synth or noise sound %s', sound => {
  expect(validatePattern({ bpm: 120, loopCycles: 30, events: [{ begin: 0, end: 0.25, value: { s: sound, note: 'c3', gain: 0.2 } }] }).events[0].value.s).toBe(sound);
});

it('accepts bounded worklet-free modulation, filter envelope, FM and pumping controls', () => {
  const shaped = {
    begin: 0,
    end: 0.5,
    value: {
      s: 'supersaw',
      note: 'c3',
      detune: 0.25,
      cutoff: 900,
      resonance: 4,
      lpenv: 4,
      lpattack: 0.01,
      lpdecay: 0.2,
      lpsustain: 0.1,
      lprelease: 0.15,
      hcutoff: 80,
      hresonance: 2,
      bandf: 650,
      bandq: 1.5,
      fmi: 2.5,
      fmh: 2,
      fmattack: 0.01,
      fmdecay: 0.2,
      fmsustain: 0.1,
      fmrelease: 0.15,
      penv: 12,
      pattack: 0.01,
      pdecay: 0.08,
      vib: 5,
      vibmod: 0.4,
    },
  };
  expect(validatePattern({ bpm: 120, loopCycles: 30, events: [shaped] }).events[0].value).toEqual(shaped.value);
});

it.each([
  { s: 'pulse', note: 'c3' },
  { s: 'bytebeat', note: 'c3' },
  { s: 'supersaw', detune: 1.5 },
  { s: 'sawtooth', shape: 0.5 },
  { s: 'sawtooth', distort: 0.5 },
  { s: 'sawtooth', crush: 4 },
  { s: 'sawtooth', coarse: 2 },
  { s: 'elmali_kick', stretch: 1.5 },
  { s: 'sawtooth', hcutoff: 10 },
  { s: 'sawtooth', fmi: 20 },
  { s: 'sawtooth', phaserrate: 1.5 },
  { s: 'sawtooth', tremolosync: 4 },
  { s: 'sawtooth', penv: 60 },
])('rejects worklet-dependent or out-of-range sound control %j', (value) => {
  expect(() => validatePattern({ bpm: 120, loopCycles: 30, events: [{ begin: 0, end: 0.5, value }] })).toThrow();
});
