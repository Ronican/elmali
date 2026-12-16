import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import manifest from '../public/audio/manifest.json';
import clientManifest from '../src/audio/manifest.ts';
import { SAMPLE_NAMES, SAMPLE_MANIFEST_VERSION } from '../src/audio/events';

test('percussion inventory exactly matches bounded runtime names and manifest version', () => {
  expect(clientManifest).toEqual(manifest);
  expect(manifest.version).toBe(SAMPLE_MANIFEST_VERSION);
  expect(manifest.samples.map(sample => sample.name).sort()).toEqual([...SAMPLE_NAMES].sort());
  expect(new Set(manifest.samples.map(sample => sample.sha256)).size).toBe(9);
});
for (const sample of manifest.samples) test(`${sample.name} is an intact, finite, non-silent PCM source with headroom and a clean end`, () => {
  const bytes = readFileSync(`public${sample.path}`);
  expect(bytes.length).toBe(sample.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(sample.sha256);
  expect(bytes.toString('ascii', 0, 4)).toBe('RIFF');
  expect(bytes.readUInt16LE(20)).toBe(1);
  expect(bytes.readUInt16LE(22)).toBe(1);
  expect(bytes.readUInt32LE(24)).toBe(44100);
  expect(bytes.readUInt16LE(34)).toBe(16);
  expect(bytes.readUInt32LE(40)).toBe(bytes.length - 44);
  const values = Array.from({ length: (bytes.length - 44) / 2 }, (_, i) => bytes.readInt16LE(44 + 2 * i) / 32768);
  const peak = Math.max(...values.map(Math.abs));
  expect(peak).toBeGreaterThan(0.1);
  expect(peak).toBeLessThan(0.6);
  expect(Math.sqrt(values.reduce((sum, v) => sum + v * v, 0) / values.length)).toBeGreaterThan(0.01);
  expect(Math.abs(values[0])).toBeLessThan(0.001);
  // Keep the existing kick byte-identical; its legacy tail ends at about -53 dBFS.
  expect(Math.abs(values.at(-1)!)).toBeLessThan(sample.name === 'elmali_kick' ? 0.003 : 0.001);
  expect(sample.license).toBe('CC0-1.0');
});
