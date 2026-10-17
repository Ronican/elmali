// Offline intent evaluation only. No provider, audio, user database or network access.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { buildBrief } from '../server/brief.ts';
import { preservedLayers } from '../server/music-intent.ts';
import { codeHash } from '../server/store.ts';

const option = (name: string) => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
const baselinePath = option('--baseline');
const baseline = baselinePath ? (await import(pathToFileURL(resolve(baselinePath)).href)).buildBrief as typeof buildBrief : undefined;
const cases = JSON.parse(readFileSync(new URL('../tests/fixtures/compose/intent-evaluation.json', import.meta.url), 'utf8')) as { id: string; request: string; history: string[]; mode: string; preservedRoles: string[] }[];
const results = cases.map(item => {
  const code = 's("elmali_kick*4")';
  const input = { projectId: 'eval', request: item.request, draft: { projectId: 'eval', code, codeHash: codeHash(code), version: 1, updatedAt: '2026-10-17' },
    messages: item.history.map((content, i) => ({ id: `message-${i}`, projectId: 'eval', role: 'user' as const, content, sourceIds: [], createdAt: '2026-10-17' })), proposals: [] };
  const roles = (brief: ReturnType<typeof buildBrief>) => [...new Set(brief.preserve.flatMap(preservedLayers))].sort();
  const expected = [...item.preservedRoles].sort();
  const next = buildBrief(input); const previous = baseline?.(input);
  return { id: item.id, request: item.request, mode: next.intent.mode, expectedMode: item.mode, expectedRoles: expected, actualRoles: roles(next),
    modePassed: next.intent.mode === item.mode, preservationPassed: JSON.stringify(roles(next)) === JSON.stringify(expected),
    ...(previous ? { baselineRoles: roles(previous), baselinePreservationPassed: JSON.stringify(roles(previous)) === JSON.stringify(expected) } : {}) };
});
const report = { suite: 'synthetic-intent-v1', baselineSource: option('--baseline-sha') ?? null,
  scope: 'Intent and constraint resolution only; not real model, retrieval accuracy or musical listening acceptance.',
  providerCalls: 0, listening: 'not_run', total: results.length, modePassed: results.filter(item => item.modePassed).length,
  preservationPassed: results.filter(item => item.preservationPassed).length,
  baselinePreservationPassed: baseline ? results.filter(item => item.baselinePreservationPassed).length : null, results };
const text = JSON.stringify(report, null, 2) + '\n';
const output = option('--output'); if (output) writeFileSync(output, text); else process.stdout.write(text);
if (report.modePassed !== report.total || report.preservationPassed !== report.total) process.exitCode = 1;
