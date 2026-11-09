import * as core from '@strudel/core';
import * as mini from '@strudel/mini';
import { evaluate } from '@strudel/transpiler';
import { MAX_EVENTS } from './events.ts';

const send = globalThis.postMessage.bind(globalThis);
async function initialize() {
await core.evalScope(core, mini);
// Parse runtime strings too: single quotes and computed rhythms bypass the transpiler's double-quote rewrite.
mini.miniAllStrings();
let bpm = 120;
let declaredTempo = false;
Object.assign(globalThis, {
  setcpm: (value: number) => { bpm = value * 4; declaredTempo = true; },
  setcps: (value: number) => { bpm = value * 240; declaredTempo = true; },
});
// CSP and opaque origin are authority boundaries; hiding these prevents nested workers and forged replies.
for (const key of ['postMessage', 'Worker', 'SharedWorker', 'BroadcastChannel']) {
  Object.defineProperty(globalThis, key, { value: undefined, writable: false, configurable: false });
}
globalThis.onmessage = async (message: MessageEvent) => {
  try {
    const { pattern } = await evaluate(message.data.code);
    if (!pattern || typeof pattern.queryArc !== 'function') throw new Error('NOT_A_PATTERN');
    const tempoFromCode = bpm;
    const probe = pattern.queryArc(0, 1, { _cps: bpm / 240 });
    const probeTempo = probe.find((hap: { value: Record<string, unknown> }) => hap.value?.cps !== undefined)?.value.cps;
    if (probeTempo !== undefined) {
      const candidate = Number(probeTempo) * 240;
      if (declaredTempo && candidate !== tempoFromCode) throw new Error('AMBIGUOUS_TEMPO');
      bpm = candidate;
    }
    if (!Number.isFinite(bpm) || bpm < 40 || bpm > 240) throw new Error('UNSUPPORTED_TEMPO');
    const seconds = message.data.durationSeconds;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 30 || seconds > 90) throw new Error('UNSUPPORTED_DURATION');
    const loopCycles = Math.min(Math.floor(90 * bpm / 240), Math.max(Math.ceil(30 * bpm / 240), Math.round(seconds * bpm / 240)));
    const haps = pattern.queryArc(0, loopCycles, { _cps: bpm / 240 });
    if (haps.length > MAX_EVENTS) throw new Error('EVENT_LIMIT');
    const events = haps.filter((hap: { hasOnset: () => boolean }) => hap.hasOnset()).map((hap: { whole: { begin: number; end: number }; value: Record<string, unknown> }) => {
      const value = { ...hap.value };
      if (value.cps !== undefined) {
        const eventBpm = Number(value.cps) * 240;
        if (bpm !== eventBpm) throw new Error('DYNAMIC_TEMPO_UNSUPPORTED');
        delete value.cps;
      }
      return { begin: Number(hap.whole.begin), end: Number(hap.whole.end), value };
    });
    if (declaredTempo && tempoFromCode !== bpm) throw new Error('DYNAMIC_TEMPO_UNSUPPORTED');
    send({ bpm, loopCycles, events });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : '';
    const known = ['EVENT_LIMIT', 'UNSUPPORTED_TEMPO', 'UNSUPPORTED_DURATION', 'AMBIGUOUS_TEMPO', 'DYNAMIC_TEMPO_UNSUPPORTED', 'NOT_A_PATTERN'];
    send({ error: known.includes(reason) ? reason : 'EVALUATION_FAILED' });
  }
};
send({ ready: true });
}
void initialize();
