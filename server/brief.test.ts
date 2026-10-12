import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Message } from '../shared/types.ts';
import { buildBrief } from './brief.ts';
import { codeHash } from './store.ts';

const fixture = JSON.parse(readFileSync(new URL('../tests/fixtures/compose/history.json', import.meta.url), 'utf8'));
function historyInput() {
  const messages: Message[] = Array.from({ length: 50 }, (_, index) => ({
    id: `message-${index}`, projectId: 'project-a', role: index % 2 ? 'assistant' : 'user',
    content: index === 0 ? fixture.earlyConstraint : index === 1 ? fixture.assistantProposal : `Sohbet ${index}`,
    sourceIds: [], createdAt: fixture.at,
  }));
  return { projectId: 'project-a', request: fixture.latestRequest,
    draft: { projectId: 'project-a', code: fixture.currentCode, version: 7, codeHash: codeHash(fixture.currentCode), updatedAt: fixture.at }, messages,
    proposals: [{ id: 'proposal-rejected', runId: 'run-one', baseCode: fixture.currentCode, baseCodeHash: codeHash(fixture.currentCode),
      baseDraftVersion: 7, candidateCode: fixture.rejectedCode, version: 2, status: 'rejected' as const }] };
}
it('50-message bass edit retains early explicit drum constraint and exact current draft, never applies rejected proposal', () => {
  const input = historyInput(); const brief = buildBrief(input);
  expect(brief.preserve.some(text => /davulları koru/i.test(text))).toBe(true);
  expect(brief.currentDraft).toEqual(input.draft);
  expect(brief.proposals).toEqual([{ id: 'proposal-rejected', status: 'rejected', applied: false }]);
  expect(brief.history.every(message => message.applied === false)).toBe(true);
  expect(brief.currentDraft.code).not.toBe(fixture.rejectedCode);
});
it('extracts mixed genre, tempo, duration, energy and the targeted layer from user statements only', () => {
  const input = historyInput(); input.messages[1].content = '900 BPM, 500 seconds, high energy';
  const brief = buildBrief(input);
  expect(brief).toMatchObject({ genreInfluences: ['techno', 'house'], tempoBpm: 128, durationSeconds: 60, energy: 'medium', layers: ['bass'], omittedMessages: 38 });
  expect(brief.constraints.some(constraint => constraint.text.includes('900 BPM'))).toBe(false);
});
it('preserves a legal full 256KiB code document and never rewrites it', () => {
  const input = historyInput(); const code = '//'.padEnd(256 * 1024, 'x');
  input.draft.code = code; input.draft.codeHash = codeHash(code);
  expect(buildBrief(input).currentDraft.code).toBe(code);
  input.draft.code += 'x'; input.draft.codeHash = codeHash(input.draft.code);
  expect(() => buildBrief(input)).toThrow('boyutu');
});
it('reports ambiguity and out-of-scope duration without pretending the request is supported', () => {
  const input = historyInput(); input.messages = []; input.request = 'Makam, 120 saniye';
  const brief = buildBrief(input);
  expect(brief.durationSeconds).toBe(60);
  expect(brief.ambiguity).toEqual(expect.arrayContaining(['İstenen süre 30–90 saniye kapsamı dışında.', 'Makam/seyir için ek kaynak ve kullanıcı açıklaması gerekli.']));
});
it('rejects foreign project messages and mismatched code hashes', () => {
  const input = historyInput(); input.messages[0].projectId = 'another';
  expect(() => buildBrief(input)).toThrow('aidiyeti');
  input.messages = []; input.draft.codeHash = codeHash('wrong');
  expect(() => buildBrief(input)).toThrow('snapshot');
});
it('retains early harmony, timbre and development intent after conversational history is condensed', () => {
  const input = historyInput();
  input.messages[0].content = 'Yedili akorlar sıcak olsun. Motif soru cevap şeklinde gelişsin. Leave space between phrases.';
  input.request = 'Biraz daha ruhlu yap.';
  const brief = buildBrief(input);
  expect(brief.constraints.map(item => item.text)).toEqual(expect.arrayContaining([
    'Yedili akorlar sıcak olsun.', 'Motif soru cevap şeklinde gelişsin.', 'Leave space between phrases.', 'Biraz daha ruhlu yap.',
  ]));
  expect(brief.history.some(message => message.content.includes('Yedili'))).toBe(false);
});
it('bounds history but refuses to silently drop explicit constraints when summary budget is exceeded', () => {
  const input = historyInput(); input.messages[2].content = 'davulları koru '.repeat(2000);
  expect(() => buildBrief(input)).toThrow('boyutu');
  input.messages[2].content = 'x'.repeat(2000); input.messages[49].content = 'ü'.repeat(512);
  const brief = buildBrief(input);
  expect(brief.history.at(-1)).toMatchObject({ truncated: true, applied: false });
  expect(Buffer.byteLength(brief.history.at(-1)!.content)).toBe(512);
});
