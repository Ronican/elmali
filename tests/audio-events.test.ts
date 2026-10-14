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
