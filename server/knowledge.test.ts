import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createKnowledge } from './knowledge.ts';
import type { BrowserRuntimeEvidence, ProvenRecipe } from './knowledge.ts';
import type { KnowledgeCorpus, KnowledgeSource } from './retrieval.ts';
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
const evidence: BrowserRuntimeEvidence = { kind: 'browser-assignment', validationId: 'fixture-validation', assignedRuntimeId: 'fixture-runtime', runtimeEpoch: 1,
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
    expect(() => knowledge.verifyRecipe('fixture-recipe', invalid as BrowserRuntimeEvidence)).toThrow();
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

it.each(['stale', 'rejected', 'sourced', 'divergent-candidate', 'different-url', 'different-id', 'unopened', 'missing-license'] as const)(
  'opened-source promotion rejects %s without changing persisted knowledge', kind => {
    const { knowledge } = open();
    const discovery: KnowledgeSource = { ...corpus.sources[0], status: 'candidate', evidence: 'Discovery only; source not yet opened or checked.' };
    if (kind === 'divergent-candidate') discovery.evidence = 'Existing unreviewed evidence.';
    knowledge.upsert({ version: 'discovery', sources: [discovery], cards: [], recipes: [] });
    if (kind === 'stale' || kind === 'rejected') knowledge.markSource(discovery.id, kind, 'Owner quarantined source.');
    if (kind === 'sourced') knowledge.promoteSource(discovery.id);
    const opened: KnowledgeSource = { ...discovery, status: 'sourced', evidence: 'Newly opened public excerpt.', accessedAt: '2026-10-11T00:00:00Z' };
    if (kind === 'different-url') opened.url = 'https://example.org/another-source';
    if (kind === 'different-id') opened.id = 'another-source';
    if (kind === 'unopened') opened.status = 'candidate';
    if (kind === 'missing-license') opened.license = '';
    const before = knowledge.snapshot();
    expect(() => knowledge.promoteSource(discovery.id, opened)).toThrow();
    expect(knowledge.snapshot()).toEqual(before);
  },
);

it('opened discovery transition rolls back evidence and status on SQLite write failure', () => {
  const { store, knowledge } = open();
  const discovery: KnowledgeSource = { ...corpus.sources[0], status: 'candidate', evidence: 'Discovery only; source not yet opened or checked.' };
  knowledge.upsert({ version: 'discovery', sources: [discovery], cards: [], recipes: [] });
  const before = knowledge.snapshot();
  const opened: KnowledgeSource = { ...discovery, status: 'sourced', evidence: 'Opened fixture excerpt.' };
  store.transaction(db => db.exec("CREATE TRIGGER fail_opened_source BEFORE UPDATE ON knowledge_sources BEGIN SELECT RAISE(ABORT,'opened source write failed'); END"));
  expect(() => knowledge.promoteSource(discovery.id, opened)).toThrow('opened source write failed');
  expect(knowledge.snapshot()).toEqual(before);
  store.transaction(db => db.exec('DROP TRIGGER fail_opened_source'));
  knowledge.promoteSource(discovery.id, opened);
  expect(knowledge.snapshot().sources[0]).toEqual(opened);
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
function experimentArtifact() {
  const identity = { codeHash: codeHash(corpus.recipes[0].code), engineVersion: 'fixture-engine', sampleManifestVersion: 'fixture-samples', runtimeEpoch: 1 };
  const record = { id: 'fixture-recipe', checkedAt: '2026-10-11T00:00:00Z', ...identity, bpm: 120, loopCycles: 30, durationSeconds: 60,
    checks: { syntax: { status: 'passed' }, runtime: { status: 'passed' }, sample: { status: 'passed' }, audioHealth: { status: 'passed' } },
    health: { type: 'health', ...identity, peak: 0.1, rms: 0.02, clippedSamples: 0, sampleCount: 4096, windowStart: 1, windowEnd: 2, measuredSeconds: 1, reason: null, check: { status: 'passed' } },
    scheduled: [{ cycle: 0, time: 1, bpm: 120, sound: 'fixture-kick' }], listening: 'pending', method: 'Synthetic test artifact only; never real audio evidence' };
  const artifactText = JSON.stringify(record);
  return { recipeId: 'fixture-recipe', artifactPath: 'knowledge/strudel/evidence/fixture-recipe.json', artifactHash: codeHash(artifactText), artifactText };
}
it('owner-reviewed curated experiment proof promotes a bound recipe without fabricating production runtime IDs', () => {
  const { knowledge } = open(); knowledge.importCurated(structuredClone(corpus));
  knowledge.importReviewedRecipeEvidence(experimentArtifact());
  const verified = knowledge.snapshot().recipes[0] as ProvenRecipe;
  expect(verified.status).toBe('runtime_verified');
  expect(verified.runtimeEvidence).toMatchObject({ kind: 'curated-experiment', artifactPath: 'knowledge/strudel/evidence/fixture-recipe.json', artifactHash: experimentArtifact().artifactHash });
  expect(verified.runtimeEvidence).not.toHaveProperty('validationId'); expect(verified.runtimeEvidence).not.toHaveProperty('assignedRuntimeId');
  expect(verified.listening).toBe('pending');
});
it('curated proof rejects hash/path/recipe/version/check/health/scheduler mismatch without promoting candidate', () => {
  const { knowledge } = open(); knowledge.importCurated(structuredClone(corpus));
  const valid = experimentArtifact();
  for (const artifact of [{ ...valid, artifactPath: '../secret.json' }, { ...valid, artifactPath: 'knowledge/strudel/evidence/another.json' },
    { ...valid, artifactHash: codeHash('wrong') }]) expect(() => knowledge.importReviewedRecipeEvidence(artifact)).toThrow();
  for (const patch of [
    { id: 'another-recipe' }, { codeHash: codeHash('different code') }, { engineVersion: 'another-engine' }, { sampleManifestVersion: 'other-samples' },
    { checks: { syntax: { status: 'passed' }, runtime: { status: 'not_run' }, sample: { status: 'passed' }, audioHealth: { status: 'passed' } } },
    { health: { ...JSON.parse(valid.artifactText).health, codeHash: codeHash('different health') } },
    { health: { ...JSON.parse(valid.artifactText).health, clippedSamples: 1 } }, { scheduled: [] }, { durationSeconds: 90 }, { listening: 'listening_reviewed' },
  ]) {
    const artifactText = JSON.stringify({ ...JSON.parse(valid.artifactText), ...patch });
    expect(() => knowledge.importReviewedRecipeEvidence({ ...valid, artifactText, artifactHash: codeHash(artifactText) })).toThrow();
    expect(knowledge.snapshot().recipes[0].status).toBe('candidate');
  }
});
it('untrusted upsert cannot promote or smuggle curated proof, and reviewed proof still needs sourced provenance', () => {
  const { knowledge } = open(); const candidate = structuredClone(corpus);
  Object.assign(candidate.recipes[0], { runtimeEvidence: { kind: 'curated-experiment', ...experimentArtifact() } });
  knowledge.upsert(candidate);
  expect(knowledge.snapshot().recipes[0].status).toBe('candidate');
  expect((knowledge.snapshot().recipes[0] as ProvenRecipe).runtimeEvidence).toBeUndefined();
  expect(() => knowledge.importReviewedRecipeEvidence(experimentArtifact())).toThrow('provenance');
  expect(() => knowledge.verifyRecipe('fixture-recipe', { ...evidence, kind: 'curated-experiment' } as unknown as BrowserRuntimeEvidence)).toThrow('browser assignment');
});
it('curated proof survives reload, duplicate upsert and version invalidation without gaining browser authority', () => {
  const { knowledge, store, dataDir } = open(); knowledge.importCurated(structuredClone(corpus)); knowledge.importReviewedRecipeEvidence(experimentArtifact());
  store.close(); stores.splice(stores.indexOf(store), 1); const reloaded = createStore({ dataDir }); stores.push(reloaded);
  const service = createKnowledge(reloaded); service.upsert(structuredClone(corpus));
  const proof = (service.snapshot().recipes[0] as ProvenRecipe).runtimeEvidence;
  expect(proof).toMatchObject({ kind: 'curated-experiment', artifactHash: experimentArtifact().artifactHash });
  expect(proof).not.toHaveProperty('assignedRuntimeId');
  service.invalidateVersions({ engineVersion: 'next-engine', sampleManifestVersion: 'fixture-samples' });
  expect(service.snapshot().recipes[0].status).toBe('stale');
});
