export const ENGINE_VERSION = 'core/mini/transpiler@1.2.6;webaudio/superdough@1.3.0';
export const SAMPLE_MANIFEST_VERSION = 'elmali-cc0-percussion-v2';
export const SAMPLE_NAMES = ['elmali_kick', 'elmali_closed_hat', 'elmali_open_hat', 'elmali_clap', 'elmali_snare', 'elmali_shaker', 'elmali_conga', 'elmali_bongo', 'elmali_tom'];
export const SYNTH_NAMES = ['sine', 'sawtooth', 'triangle', 'square', 'supersaw', 'sbd', 'white', 'pink', 'brown'];
export const MAX_EVENTS = 2048;
export type SoundValue = Record<string, string | number> & { s: string };
export type AudioEvent = { begin: number; end: number; value: SoundValue };
export type PreparedPattern = { bpm: number; loopCycles: number; events: AudioEvent[] };

const ranges: Record<string, [number, number]> = {
  gain: [0, 0.6], pan: [0, 1], speed: [0.25, 4], n: [0, 0], detune: [0, 1],
  attack: [0, 2], decay: [0, 2], sustain: [0, 1], release: [0, 2],
  room: [0, 1], roomsize: [0, 4], delay: [0, 1], delaytime: [0.01, 2], delayfeedback: [0, 0.75],
  cutoff: [20, 20000], resonance: [0, 10],
  lpenv: [-8, 8], lpattack: [0, 2], lpdecay: [0, 2], lpsustain: [0, 1], lprelease: [0, 2],
  hcutoff: [20, 20000], hresonance: [0, 10], bandf: [20, 20000], bandq: [0, 10],
  fmi: [0, 16], fmh: [0.25, 16], fmattack: [0, 2], fmdecay: [0, 2], fmsustain: [0, 1], fmrelease: [0, 2],
  penv: [-48, 48], pattack: [0, 2], pdecay: [0, 2], vib: [0, 20], vibmod: [0, 2],
};
const sounds = [...SYNTH_NAMES, ...SAMPLE_NAMES];

// Every value reaching trusted synthesis is data, never a callback, URL or engine command.
export function validatePattern(input: unknown): PreparedPattern {
  if (!input || typeof input !== 'object') throw new Error('INVALID_EVENT_BATCH');
  const data = input as Record<string, unknown>;
  if (Object.keys(data).sort().join() !== 'bpm,events,loopCycles') throw new Error('INVALID_EVENT_BATCH');
  if (typeof data.bpm !== 'number' || !Number.isFinite(data.bpm) || data.bpm < 40 || data.bpm > 240) throw new Error('UNSUPPORTED_TEMPO');
  if (typeof data.loopCycles !== 'number' || !Number.isSafeInteger(data.loopCycles) || data.loopCycles < 1 || data.loopCycles > 90 || data.loopCycles * 240 / data.bpm < 30 || data.loopCycles * 240 / data.bpm > 90) throw new Error('UNSUPPORTED_DURATION');
  const loopCycles = data.loopCycles;
  if (!Array.isArray(data.events) || data.events.length > MAX_EVENTS) throw new Error('EVENT_LIMIT');
  if (JSON.stringify(data).length > 256 * 1024) throw new Error('MESSAGE_LIMIT');
  const events: AudioEvent[] = data.events.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('INVALID_EVENT');
    const event = item as Record<string, unknown>;
    if (Object.keys(event).sort().join() !== 'begin,end,value') throw new Error('INVALID_EVENT');
    const { begin, end, value } = event;
    if (typeof begin !== 'number' || typeof end !== 'number' || !Number.isFinite(begin) || !Number.isFinite(end) || begin < 0 || begin >= loopCycles || end <= begin || end > loopCycles + 4) throw new Error('INVALID_EVENT_TIME');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('INVALID_SOUND');
    const result: SoundValue = { s: '' };
    for (const [key, entry] of Object.entries(value)) {
      if (key === 's') {
        if (typeof entry !== 'string' || !sounds.includes(entry)) throw new Error('MISSING_SAMPLE');
      } else if (key === 'note') {
        if (!(typeof entry === 'number' && Number.isFinite(entry) && entry >= 0 && entry <= 127) && !(typeof entry === 'string' && /^[a-g][#b]?[0-8]$/i.test(entry))) throw new Error('INVALID_NOTE');
      } else {
        const range = ranges[key];
        if (!range || typeof entry !== 'number' || !Number.isFinite(entry) || entry < range[0] || entry > range[1]) throw new Error('UNSUPPORTED_CONTROL');
      }
      result[key] = entry as string | number;
    }
    if (!result.s) throw new Error('MISSING_SAMPLE');
    return { begin, end, value: result };
  });
  return { bpm: data.bpm, loopCycles, events: events.sort((a, b) => a.begin - b.begin) };
}
