import type { ValidationCheck } from '../../shared/types.ts';
import type { ValidationIdentity } from './bridge.ts';
import { copyIdentity } from './bridge.ts';

export const HEALTH_WINDOW_SECONDS = 4;
export type SignalWindow = { peak: number; sumSquares: number; clippedSamples: number; sampleCount: number; windowStart: number; windowEnd: number; measuredSeconds: number };
export type AudioHealth = ValidationIdentity & Omit<SignalWindow, 'sumSquares'> & { rms: number; check: ValidationCheck; reason: 'silence' | 'clipping' | null };
export function assessSignal(identity: ValidationIdentity, window: SignalWindow): AudioHealth {
  const rms = window.sampleCount ? Math.sqrt(window.sumSquares / window.sampleCount) : 0;
  const complete = window.sampleCount > 0 && window.measuredSeconds >= HEALTH_WINDOW_SECONDS;
  const reason = !complete ? null : window.clippedSamples > 0 || window.peak >= 0.98 ? 'clipping' : window.peak < 0.0001 && rms < 0.00001 ? 'silence' : null;
  return { ...copyIdentity(identity), peak: window.peak, clippedSamples: window.clippedSamples, sampleCount: window.sampleCount, windowStart: window.windowStart, windowEnd: window.windowEnd, measuredSeconds: window.measuredSeconds, rms, reason, check: { status: !complete ? 'waiting_audio' : reason ? 'failed' : 'passed', message: !complete ? 'MEASUREMENT_PENDING' : reason === 'clipping' ? 'SOURCE_CLIPPING' : reason === 'silence' ? 'SOURCE_SILENCE' : 'MEASURED_OUTPUT' } };
}
