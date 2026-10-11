import { expect, test } from 'vitest';
import { assessSignal, type SignalWindow } from '../src/audio/analysis.ts';
const identity = { codeHash: 'fixture', engineVersion: 'engine', sampleManifestVersion: 'samples', runtimeEpoch: 3 };
const window: SignalWindow = { peak: 0, sumSquares: 0, clippedSamples: 0, sampleCount: 44100 * 8, windowStart: 1, windowEnd: 5, measuredSeconds: 4 };

test('absence of rendered samples and partial windows never pass', () => {
  expect(assessSignal(identity, { ...window, sampleCount: 0 }).check.status).toBe('waiting_audio');
  expect(assessSignal(identity, { ...window, measuredSeconds: 3.9, peak: 0.1, sumSquares: 100 }).check.status).toBe('waiting_audio');
});
test('measured silence, normal signal and clipping use whole window statistics', () => {
  expect(assessSignal(identity, window)).toMatchObject({ ...identity, reason: 'silence', check: { status: 'failed' } });
  const normal = assessSignal(identity, { ...window, peak: 0.2, sumSquares: window.sampleCount * 0.01 });
  expect(normal).toMatchObject({ reason: null, rms: 0.1, check: { status: 'passed' } });
  expect(assessSignal(identity, { ...window, peak: 1.1, clippedSamples: 10 }).reason).toBe('clipping');
});
