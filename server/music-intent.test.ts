import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildBrief } from './brief.ts';
import { mentionedLayers } from './music-intent.ts';
import { codeHash } from './store.ts';

const cases = JSON.parse(readFileSync(new URL('../tests/fixtures/compose/intent-evaluation.json', import.meta.url), 'utf8')) as {id:string; history:string[]; request:string; mode:string; preservedRoles:string[]}[];
it.each(cases)('$id resolves $request against historical preservation', item => {
  const code = 's("elmali_kick*4")';
  const brief = buildBrief({ projectId: 'eval', request: item.request, draft: { projectId: 'eval', code, codeHash: codeHash(code), version: 1, updatedAt: '2026-10-17' },
    messages: item.history.map((content, i) => ({ id: `message-${i}`, projectId: 'eval', role: 'user', content, sourceIds: [], createdAt: '2026-10-17' })), proposals: [] });
  expect(brief.intent.mode).toBe(item.mode);
  expect([...new Set(brief.preserve.flatMap(mentionedLayers))].sort()).toEqual([...item.preservedRoles].sort());
  expect(brief.currentDraft.code).toBe(code);
});
