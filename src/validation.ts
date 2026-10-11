import type { ValidationChecks } from '../shared/types';

export function failureChecks(message: string): ValidationChecks {
  const notRun = { status: 'not_run' as const };
  if (['MISSING_SAMPLE', 'SAMPLE_INTEGRITY'].includes(message)) return { syntax: notRun, runtime: notRun, sample: { status: 'failed', message }, audioHealth: notRun };
  const unavailable = { status: 'unavailable' as const, message };
  return { syntax: notRun, runtime: ['EVALUATION_FAILED', 'NOT_A_PATTERN', 'EVENT_LIMIT', 'UNSUPPORTED_TEMPO', 'AMBIGUOUS_TEMPO', 'DYNAMIC_TEMPO_UNSUPPORTED', 'UNSUPPORTED_DURATION', 'INVALID_NOTE', 'UNSUPPORTED_CONTROL'].includes(message) ? { status: 'failed', message } : unavailable, sample: notRun, audioHealth: notRun };
}
