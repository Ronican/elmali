// Complementary linear source gains avoid a +3 dB boost for correlated parts.
export function crossfadeGain(time: number, start: number, end: number, incoming: boolean) {
  const progress = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return incoming ? progress : 1 - progress;
}
export function automateCrossfade(gain: AudioParam, now: number, start: number, end: number, incoming: boolean) {
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(crossfadeGain(now, start, end, incoming), now);
  if (now < start) gain.setValueAtTime(incoming ? 0 : 1, start);
  if (now < end) gain.linearRampToValueAtTime(incoming ? 1 : 0, end);
}
