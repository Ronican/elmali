import * as core from '@strudel/core';
import * as mini from '@strudel/mini';
import { evaluate } from '@strudel/transpiler';
import { LOOP_CYCLES, MAX_EVENTS } from './events.ts';

const send = globalThis.postMessage.bind(globalThis);
async function initialize() {
await core.evalScope(core, mini);
let bpm = 120;
Object.assign(globalThis, {
  setcpm: (value: number) => { bpm = value * 4; },
  setcps: (value: number) => { bpm = value * 240; },
});
// CSP and opaque origin are authority boundaries; hiding these prevents nested workers and forged replies.
for (const key of ['postMessage', 'Worker', 'SharedWorker', 'BroadcastChannel']) {
  Object.defineProperty(globalThis, key, { value: undefined, writable: false, configurable: false });
}
globalThis.onmessage = async (message: MessageEvent) => {
  try {
    const { pattern } = await evaluate(message.data.code);
    if (!pattern || typeof pattern.queryArc !== 'function') throw new Error('NOT_A_PATTERN');
    const haps = pattern.queryArc(0, LOOP_CYCLES, { _cps: bpm / 240 });
    if (haps.length > MAX_EVENTS) throw new Error('EVENT_LIMIT');
    const events = haps.filter((hap: { hasOnset: () => boolean }) => hap.hasOnset()).map((hap: { whole: { begin: number; end: number }; value: Record<string, unknown> }) => {
      const value = { ...hap.value };
      if (value.cps !== undefined) {
        const eventBpm = Number(value.cps) * 240;
        if (bpm !== 120 && bpm !== eventBpm) throw new Error('DYNAMIC_TEMPO_UNSUPPORTED');
        bpm = eventBpm;
        delete value.cps;
      }
      return { begin: Number(hap.whole.begin), end: Number(hap.whole.end), value };
    });
    send({ bpm, events });
  } catch {
    send({ error: 'EVALUATION_FAILED' });
  }
};
send({ ready: true });
}
void initialize();
