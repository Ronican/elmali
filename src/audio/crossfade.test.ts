import { expect, test } from 'vitest';
import { crossfadeGain } from './crossfade';

test('four-bar fade is continuous, bounded and complementary', () => {
  const start = 10, end = 18;
  expect(crossfadeGain(9, start, end, true)).toBe(0);
  expect(crossfadeGain(19, start, end, true)).toBe(1);
  for (const time of [10, 10.01, 12, 14, 16, 17.99, 18]) {
    const incoming = crossfadeGain(time, start, end, true);
    const outgoing = crossfadeGain(time, start, end, false);
    expect(incoming + outgoing).toBeCloseTo(1);
    expect(incoming).toBeGreaterThanOrEqual(0);
    expect(incoming).toBeLessThanOrEqual(1);
  }
  expect(crossfadeGain(14, start, end, true)).toBe(0.5);
});
