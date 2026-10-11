import { createAudioController } from '../../../src/audio/controller.ts';

document.body.innerHTML = '<label>Code<textarea aria-label="Code">setcpm(30); s("elmali_kick*4").gain(0.3)</textarea></label><button id="prepare">Prepare</button><button id="play">Play</button><button id="stop">Stop</button><button id="apply">Apply</button><button id="preview">Preview</button><button id="exit">Exit preview</button><label>Main output volume<input aria-label="Main output volume" id="volume" type="range" min="0" max="1" step="0.05" value="0.5"></label><output id="status">stopped</output><output id="result"></output><output id="ticks">0</output>';
const status = document.querySelector('#status')!;
const result = document.querySelector('#result')!;
const controller = createAudioController({
  onState: (value, error) => {
    status.textContent = value;
    if (value === 'stopped' || value === 'playing') { evidence.peak = 0; evidence.audioTime = 0; evidence.evidence = []; }
    if (error) result.textContent = error;
  },
  onEvidence: (value) => {
    Object.assign(evidence, value);
    meters.push({ peak: value.peak, time: value.audioTime });
    if (meters.length > 256) meters.shift();
  },
  onApplied: (value) => { applied.push(value); },
  onQueued: (value) => { queued.push(value); },
  onMissedBoundary: (value) => { missed.push(value); },
});
const evidence = { outputPeak: 0, peak: 0, audioTime: 0, evidence: [] as { cycle: number; time: number; bpm: number; sound: string }[] };
const applied: { codeHash: string; targetCycle: number; targetTime: number }[] = [];
const queued: { targetCycle: number; targetTime: number }[] = [];
const missed: { targetCycle: number; targetTime: number }[] = [];
const meters: { peak: number; time: number }[] = [];
let ticks = 0;
setInterval(() => { document.querySelector('#ticks')!.textContent = String(++ticks); }, 50);
function action(id: string, callback: (event: Event) => Promise<unknown>) {
  document.querySelector(id)!.addEventListener('click', (event) => {
    result.textContent = 'pending';
    void callback(event).then(() => { result.textContent = 'ok'; }).catch((error: Error) => { result.textContent = error.message; });
  });
}
action('#prepare', () => controller.prepare((document.querySelector('textarea') as HTMLTextAreaElement).value));
action('#play', (event) => controller.play(event));
action('#stop', () => controller.stop());
action('#apply', () => controller.scheduleApply());
action('#preview', event => controller.preview((document.querySelector('textarea') as HTMLTextAreaElement).value, event));
action('#exit', () => controller.exitPreview());
document.querySelector('textarea')!.addEventListener('input', () => { void controller.invalidatePreview(); });
document.querySelector('#volume')!.addEventListener('input', event => { void controller.setVolume(Number((event.target as HTMLInputElement).value)); });
Object.assign(window, { audioTest: { controller, evidence, applied, queued, missed, meters } });
if (location.hash === '#autoplay') {
  result.textContent = 'autoplay-pending';
  void controller.prepare('s("elmali_kick*4").gain(0.3)').then(() => controller.play()).then(() => { result.textContent = 'autoplay-started'; console.log('Audio autoplay: started'); }).catch((error: Error) => { result.textContent = error.message; console.log('Audio autoplay: ' + error.message); });
}
