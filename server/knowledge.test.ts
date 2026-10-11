import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createKnowledge } from './knowledge.ts';
import type { RuntimeEvidence, ProvenRecipe } from './knowledge.ts';
import type { KnowledgeCorpus } from './retrieval.ts';
import { codeHash, createStore } from './store.ts';

const paths: string[] = []; const stores: ReturnType<typeof createStore>[] = [];
afterEach(() => { stores.splice(0).reverse().forEach(store => store.close()); paths.splice(0).forEach(path => rmSync(path, { recursive: true, force: true })); });
const corpus = JSON.parse(readFileSync(new URL('../tests/fixtures/knowledge/corpus.json', import.meta.url), 'utf8')) as KnowledgeCorpus;
function open() {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-t12-')); paths.push(dataDir);
  const store = createStore({ dataDir }); stores.push(store); return { store, knowledge: createKnowledge(store), dataDir };
}
it('new candidate cannot declare itself sourced/trusted or runtime verified through model metadata', () => {
  const { knowledge } = open(); const imported = knowledge.upsert(structuredClone(corpus));
  expect(imported.sources[0].status).toBe('candidate');
  expect(imported.cards[0].status).toBe('candidate');
  expect(imported.recipes[0].status).toBe('candidate');
  expect(knowledge.retrieval.search({ query: 'acid house', engineVersion: 'fixture-engine', sampleManifestVersion: 'fixture-samples' }).sourceIds).toEqual([]);
});
const evidence: RuntimeEvidence = { validationId: 'fixture-validation', assignedRuntimeId: 'fixture-runtime', runtimeEpoch: 1,
  codeHash: codeHash(corpus.recipes[0].code), engineVersion: 'fixture-engine', sampleManifestVersion: 'fixture-samples',
  checkedAt: '2026-10-11T00:00:00Z', checks: { syntax: 'passed', runtime: 'passed', sample: 'passed' } };
function sourced(knowledge: ReturnType<typeof createKnowledge>) {
  knowledge.upsert(structuredClone(corpus)); knowledge.promoteSource('fixture-source'); knowledge.promoteItem('acid-house'); knowledge.promoteItem('fixture-recipe');
}
it('requires provenance and exact trusted runtime evidence before recipe enters trusted inventory', () => {
  const { knowledge } = open(); knowledge.upsert(structuredClone(corpus));
  expect(() => knowledge.promoteItem('fixture-recipe')).toThrow('provenance');
  expect(() => knowledge.verifyRecipe('fixture-recipe', evidence)).toThrow('provenance');
  knowledge.promoteSource('fixture-source'); knowledge.promoteItem('fixture-recipe');
  expect(knowledge.retrieval.search({ query: 'acid house', engineVersion: evidence.engineVersion, sampleManifestVersion: evidence.sampleManifestVersion }).recipes).toEqual([]);
  for (const invalid of [{ ...evidence, codeHash: codeHash('wrong') }, { ...evidence, engineVersion: 'wrong' },
    { ...evidence, sampleManifestVersion: 'wrong' }, { ...evidence, assignedRuntimeId: '' },
    { ...evidence, checks: { ...evidence.checks, runtime: 'failed' } }]) {
    expect(() => knowledge.verifyRecipe('fixture-recipe', invalid as RuntimeEvidence)).toThrow();
  }
  knowledge.verifyRecipe('fixture-recipe', evidence);
  const result = knowledge.retrieval.search({ query: 'acid house', engineVersion: evidence.engineVersion, sampleManifestVersion: evidence.sampleManifestVersion });
  expect(result.recipes).toHaveLength(1); expect((result.recipes[0] as ProvenRecipe).runtimeEvidence).toEqual(evidence);
  expect(result.recipes[0].listening).toBe('pending');
});
it('version change invalidates old recipe and duplicate reimport cannot restore trust', () => {
  const { knowledge } = open(); sourced(knowledge); knowledge.verifyRecipe('fixture-recipe', evidence);
  knowledge.invalidateVersions({ engineVersion: 'next-engine', sampleManifestVersion: evidence.sampleManifestVersion });
  expect(knowledge.snapshot().recipes[0]).toMatchObject({ status: 'stale', reason: expect.stringContaining('version changed') });
  knowledge.upsert(structuredClone(corpus));
  expect(knowledge.snapshot().recipes[0].status).toBe('stale');
  expect(knowledge.retrieval.search({ query: 'acid house', engineVersion: 'next-engine', sampleManifestVersion: evidence.sampleManifestVersion }).recipes).toEqual([]);
});
it('duplicate upsert preserves candidate/sourced/verified statuses without falsely promoting', () => {
  const { knowledge } = open(); knowledge.upsert(structuredClone(corpus)); knowledge.upsert(structuredClone(corpus));
  expect(knowledge.snapshot().sources[0].status).toBe('candidate');
  sourced(knowledge); knowledge.verifyRecipe('fixture-recipe', evidence); knowledge.upsert(structuredClone(corpus));
  expect(knowledge.snapshot().recipes[0]).toMatchObject({ status: 'runtime_verified', runtimeEvidence: evidence, listening: 'pending' });
  expect(knowledge.snapshot().sources[0].status).toBe('sourced');
});
it.each(['stale', 'rejected'] as const)('conflicting/withdrawn source %s retains reason across reimport and real SQLite reload', status => {
  const { knowledge, store, dataDir } = open(); sourced(knowledge); knowledge.verifyRecipe('fixture-recipe', evidence);
  knowledge.markSource('fixture-source', status, 'Two sources contradict; withdrawn original.'); knowledge.importCurated(structuredClone(corpus));
  store.close(); stores.splice(stores.indexOf(store), 1);
  const reopened = createStore({ dataDir }); stores.push(reopened); const reloaded = createKnowledge(reopened);
  expect(reloaded.snapshot().sources[0]).toMatchObject({ status, reason: 'Two sources contradict; withdrawn original.' });
  expect(reloaded.snapshot().recipes[0]).toMatchObject({ status: 'stale', reason: expect.stringContaining('withdrawn original') });
  expect(reloaded.retrieval.search({ query: 'acid house', engineVersion: evidence.engineVersion, sampleManifestVersion: evidence.sampleManifestVersion }).sourceIds).toEqual([]);
  expect(() => reloaded.promoteSource('fixture-source')).toThrow('fresh reviewed');
});
it('content changes invalidate source and its dependent recipes while retaining reason', () => {
  const { knowledge } = open(); sourced(knowledge); knowledge.verifyRecipe('fixture-recipe', evidence);
  const changed = structuredClone(corpus); changed.sources[0].evidence = 'Contradictory replacement'; knowledge.upsert(changed);
  expect(knowledge.snapshot().sources[0]).toMatchObject({ status: 'stale', reason: expect.stringContaining('content changed') });
  expect(knowledge.snapshot().recipes[0].status).toBe('stale');
});
it('changed duplicate cannot discard withdrawal reason or restore a rejected source', () => {
  const { knowledge } = open(); sourced(knowledge); knowledge.markSource('fixture-source', 'rejected', 'Owner withdrew this source.');
  const changed = structuredClone(corpus); changed.sources[0].evidence = 'A changed candidate claim'; knowledge.upsert(changed);
  expect(knowledge.snapshot().sources[0]).toMatchObject({ status: 'rejected', reason: 'Owner withdrew this source.' });
});
it('rejects missing provenance and rolls back lifecycle changes on real SQLite failure', () => {
  const { store, knowledge } = open(); const broken = structuredClone(corpus); broken.sources[0].license = '';
  expect(() => knowledge.upsert(broken)).toThrow(); expect(knowledge.snapshot().sources).toEqual([]);
  sourced(knowledge);
  store.transaction(db => db.exec("CREATE TRIGGER fixture_failure BEFORE UPDATE ON knowledge_items BEGIN SELECT RAISE(ABORT,'fixture rollback'); END;"));
  expect(() => knowledge.markSource('fixture-source', 'rejected', 'withdrawn')).toThrow('fixture rollback');
  expect(knowledge.snapshot().sources[0].status).toBe('sourced'); expect(knowledge.snapshot().cards[0].status).toBe('sourced');
});
it('imports supplied recipe corpus without trusting self-declared validation metadata', () => {
  const { knowledge } = open(); const curated = structuredClone(corpus); curated.recipes = [];
  const imported = knowledge.importCurated(curated, structuredClone(corpus.recipes));
  expect(imported.cards[0].status).toBe('sourced'); expect(imported.recipes[0].status).toBe('candidate');
});
