import { createRetrieval, validateCorpus } from './retrieval.ts';
import type { GenreCard, KnowledgeCorpus, KnowledgeSource, Recipe } from './retrieval.ts';
import { assertId, assertText, assertVersion, codeHash, StoreError } from './store.ts';
import type { Store } from './store.ts';

export interface BrowserRuntimeEvidence {
  kind: 'browser-assignment';
  validationId: string; assignedRuntimeId: string; runtimeEpoch: number; codeHash: string;
  engineVersion: string; sampleManifestVersion: string; checkedAt: string;
  checks: { syntax: 'passed'; runtime: 'passed'; sample: 'passed' };
}
export interface CuratedExperimentEvidence {
  kind: 'curated-experiment'; recipeId: string; artifactPath: string; artifactHash: string;
  runtimeEpoch: number; codeHash: string; engineVersion: string; sampleManifestVersion: string; checkedAt: string;
  checks: { syntax: 'passed'; runtime: 'passed'; sample: 'passed'; audioHealth: 'passed' }; method: string;
}
export type RuntimeEvidence = BrowserRuntimeEvidence | CuratedExperimentEvidence;
export type ProvenRecipe = Recipe & { runtimeEvidence?: RuntimeEvidence };
export interface ReviewedRecipeArtifact { recipeId: string; artifactPath: string; artifactHash: string; artifactText: string }
const invalid = (message: string) => new StoreError(400, 'VALIDATION_FAILED', message);
function identity(value: object) {
  const copy = { ...value } as Record<string, unknown>;
  for (const key of ['status', 'reason', 'validation', 'runtimeEvidence', 'listening']) delete copy[key];
  return JSON.stringify(copy, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
function untrustedRecipe(recipe: Recipe): ProvenRecipe {
  const copy = structuredClone(recipe) as ProvenRecipe;
  delete copy.runtimeEvidence;
  return { ...copy, status: 'candidate', validation: { runtime: 'pending', evidence: 'Trusted runtime validation required.', checkedAt: null }, listening: 'pending' };
}

export function createKnowledge(store: Store) {
  const retrieval = createRetrieval(store);
  function snapshot(): KnowledgeCorpus {
    return store.transaction(db => ({ version: db.prepare('SELECT version FROM knowledge_corpus').get()?.version as string ?? 'empty',
      sources: db.prepare('SELECT data FROM knowledge_sources ORDER BY id').all().map(row => JSON.parse(row.data as string) as KnowledgeSource),
      cards: db.prepare("SELECT data FROM knowledge_items WHERE kind='card' ORDER BY id").all().map(row => JSON.parse(row.data as string) as GenreCard),
      recipes: db.prepare("SELECT data FROM knowledge_items WHERE kind='recipe' ORDER BY id").all().map(row => JSON.parse(row.data as string) as ProvenRecipe) }));
  }
  function save(corpus: KnowledgeCorpus) { retrieval.ingest(corpus); return structuredClone(corpus); }
  function verified(id: string, evidence: RuntimeEvidence) {
    assertText(evidence.checkedAt, 32); assertVersion(evidence.runtimeEpoch);
    if (!/^\d{4}-\d{2}-\d{2}(?:T.*Z)?$/.test(evidence.checkedAt) || !Number.isFinite(Date.parse(evidence.checkedAt)) ||
      evidence.checks?.syntax !== 'passed' || evidence.checks.runtime !== 'passed' || evidence.checks.sample !== 'passed') throw invalid('Passed trusted runtime checks required.');
    return store.transaction(() => {
      const corpus = snapshot(); const recipe = corpus.recipes.find(recipe => recipe.id === id) as ProvenRecipe | undefined;
      const states = evidence.kind === 'curated-experiment' ? ['candidate', 'sourced', 'runtime_verified', 'stale'] : ['sourced', 'runtime_verified', 'stale'];
      if (!recipe || !states.includes(recipe.status) || recipe.sourceIds.some(id => corpus.sources.find(source => source.id === id)?.status !== 'sourced') ||
        evidence.codeHash !== codeHash(recipe.code) || evidence.engineVersion !== recipe.engineVersion || evidence.sampleManifestVersion !== recipe.sampleManifestVersion) throw invalid('Runtime evidence does not match recipe content, provenance or versions.');
      recipe.status = 'runtime_verified'; delete recipe.reason; recipe.runtimeEvidence = structuredClone(evidence);
      recipe.validation = { runtime: 'passed', evidence: evidence.kind === 'curated-experiment' ?
        `Reviewed artifact ${evidence.artifactPath} sha256:${evidence.artifactHash}` : `Trusted validation ${evidence.validationId}`, checkedAt: evidence.checkedAt };
      return save(corpus);
    });
  }
  function upsert(corpus: KnowledgeCorpus, curated = false) {
    validateCorpus(corpus);
    return store.transaction(() => {
      const old = snapshot(); const result: KnowledgeCorpus = { ...old, version: corpus.version };
      for (const source of corpus.sources) {
        const previous = result.sources.find(item => item.id === source.id);
        const next: KnowledgeSource = previous && identity(previous) === identity(source) ? previous :
          { ...source, status: previous ? previous.status === 'rejected' ? 'rejected' : 'stale' : curated && source.status === 'sourced' ? 'sourced' : 'candidate',
            ...(previous ? { reason: previous.reason ?? 'Source content changed; provenance review required.' } : {}) };
        result.sources = [...result.sources.filter(item => item.id !== source.id), next];
      }
      for (const kind of ['cards', 'recipes'] as const) {
        const existing = new Map<string, GenreCard | Recipe>(result[kind].map(item => [item.id, item]));
        for (const item of corpus[kind]) {
          const previous = existing.get(item.id);
          const next = previous && identity(previous) === identity(item) ? previous : kind === 'recipes' ? untrustedRecipe(item as Recipe) :
            { ...item, status: curated && item.status === 'sourced' ? 'sourced' as const : 'candidate' as const };
          if (previous && identity(previous) !== identity(item)) { next.status = 'stale'; next.reason = 'Content or version changed; revalidation required.'; }
          existing.set(item.id, next);
        }
        if (kind === 'cards') result.cards = [...existing.values()] as GenreCard[];
        else result.recipes = [...existing.values()] as Recipe[];
      }
      for (const item of [...result.cards, ...result.recipes]) {
        const unavailable = item.sourceIds.map(id => result.sources.find(source => source.id === id)).find(source => !source || source.status === 'stale' || source.status === 'rejected');
        if (unavailable && item.status !== 'rejected') { item.status = 'stale'; item.reason = `Source ${unavailable.id}: ${unavailable.reason}`; }
      }
      return save(result);
    });
  }
  // Owner-only APIs: model metadata never invokes trust promotion or supplies runtime authority.
  return { retrieval, snapshot, upsert: (corpus: KnowledgeCorpus) => upsert(corpus),
    importReviewedRecipeEvidence(input: ReviewedRecipeArtifact) {
      // Owner supplies the hash from reviewed packaged bytes; this is not a client proof endpoint.
      assertId(input.recipeId); assertText(input.artifactPath, 256); assertText(input.artifactText, 256 * 1024);
      if (input.artifactPath !== `knowledge/strudel/evidence/${input.recipeId}.json` || !/^[a-f0-9]{64}$/.test(input.artifactHash) || codeHash(input.artifactText) !== input.artifactHash) throw invalid('Reviewed artifact path/hash mismatch.');
      const data = JSON.parse(input.artifactText);
      if (!data || typeof data !== 'object' || Array.isArray(data) || data.id !== input.recipeId || data.listening !== 'pending' ||
        ['syntax', 'runtime', 'sample', 'audioHealth'].some(key => data.checks?.[key]?.status !== 'passed')) throw invalid('Reviewed artifact identity/checks invalid.');
      assertText(data.method, 512); if (!data.method.trim()) throw invalid('Reviewed experiment method required.');
      const health = data.health;
      if (!health || health.type !== 'health' || health.check?.status !== 'passed' || health.reason !== null ||
        ['codeHash', 'engineVersion', 'sampleManifestVersion', 'runtimeEpoch'].some(key => health[key] !== data[key]) ||
        !Number.isFinite(health.peak) || health.peak <= 0 || health.peak >= 1 || !Number.isFinite(health.rms) || health.rms <= 0 ||
        health.clippedSamples !== 0 || !Number.isSafeInteger(health.sampleCount) || health.sampleCount <= 0 ||
        !Number.isFinite(health.windowStart) || health.windowStart < 0 || !Number.isFinite(health.windowEnd) || health.windowEnd <= health.windowStart ||
        !Number.isFinite(health.measuredSeconds) || health.measuredSeconds <= 0) throw invalid('Reviewed measured health evidence does not match experiment.');
      if (!Number.isFinite(data.bpm) || data.bpm <= 0 || data.bpm > 400 || !Number.isSafeInteger(data.loopCycles) || data.loopCycles <= 0 ||
        !Number.isFinite(data.durationSeconds) || data.durationSeconds < 30 || data.durationSeconds > 90 ||
        Math.abs(data.durationSeconds - data.loopCycles * 4 * 60 / data.bpm) > 0.01 ||
        !Array.isArray(data.scheduled) || !data.scheduled.length || data.scheduled.length > 4096) throw invalid('Reviewed scheduler/duration evidence missing.');
      for (const event of data.scheduled) {
        if (!event || !Number.isFinite(event.cycle) || event.cycle < 0 || !Number.isFinite(event.time) || event.time < 0 || event.bpm !== data.bpm) throw invalid('Reviewed scheduler evidence invalid.');
        assertText(event.sound, 128); if (!event.sound.trim()) throw invalid('Reviewed scheduler sound missing.');
      }
      return verified(input.recipeId, { kind: 'curated-experiment', recipeId: input.recipeId, artifactPath: input.artifactPath, artifactHash: input.artifactHash,
        codeHash: data.codeHash, engineVersion: data.engineVersion, sampleManifestVersion: data.sampleManifestVersion,
        runtimeEpoch: data.runtimeEpoch, checkedAt: data.checkedAt, method: data.method,
        checks: { syntax: 'passed', runtime: 'passed', sample: 'passed', audioHealth: 'passed' } });
    },
    importCurated: (corpus: KnowledgeCorpus, recipes: Recipe[] = []) => upsert({ ...corpus, recipes: [...corpus.recipes, ...recipes] }, true),
    promoteSource(id: string, openedSource?: KnowledgeSource) {
      assertId(id);
      return store.transaction(() => {
        const corpus = snapshot(); const source = corpus.sources.find(source => source.id === id);
        if (!source || !['candidate', 'sourced'].includes(source.status)) throw invalid('Conflicting/withdrawn source requires a fresh reviewed record.');
        if (openedSource) {
          validateCorpus({ version: corpus.version, sources: [openedSource], cards: [], recipes: [] });
          if (source.status !== 'candidate' || source.evidence !== 'Discovery only; source not yet opened or checked.' ||
              openedSource.id !== id || openedSource.url !== source.url || openedSource.status !== 'sourced') throw invalid('Opened source must match an unreviewed discovery candidate.');
          Object.assign(source, structuredClone(openedSource));
        }
        validateCorpus(corpus); source.status = 'sourced'; delete source.reason; return save(corpus);
      });
    },
    promoteItem(id: string) {
      assertId(id);
      return store.transaction(() => {
        const corpus = snapshot(); const item = [...corpus.cards, ...corpus.recipes].find(item => item.id === id);
        if (!item || !['candidate', 'sourced'].includes(item.status) || item.sourceIds.some(id => corpus.sources.find(source => source.id === id)?.status !== 'sourced')) throw invalid('Reviewed provenance required before promotion.');
        item.status = 'sourced'; delete item.reason; return save(corpus);
      });
    },
    verifyRecipe(id: string, evidence: BrowserRuntimeEvidence) {
      if (evidence.kind !== 'browser-assignment') throw invalid('Actual browser assignment proof required.');
      assertId(id); assertId(evidence.validationId); assertId(evidence.assignedRuntimeId); assertVersion(evidence.runtimeEpoch);
      return verified(id, evidence);
    },
    markSource(id: string, status: 'stale' | 'rejected', reason: string) {
      assertId(id); assertText(reason, 512);
      if (!reason.trim() || !['stale', 'rejected'].includes(status)) throw invalid('Source quarantine reason required.');
      return store.transaction(() => {
        const corpus = snapshot(); const source = corpus.sources.find(source => source.id === id);
        if (!source) throw invalid('Source not found.'); source.status = status; source.reason = reason;
        for (const item of [...corpus.cards, ...corpus.recipes]) if (item.sourceIds.includes(id) && item.status !== 'rejected') { item.status = 'stale'; item.reason = `Source ${id}: ${reason}`; }
        return save(corpus);
      });
    },
    invalidateVersions(versions: { engineVersion: string; sampleManifestVersion: string }) {
      assertText(versions.engineVersion, 128); assertText(versions.sampleManifestVersion, 128);
      return store.transaction(() => {
        const corpus = snapshot();
        for (const recipe of corpus.recipes) if (recipe.status === 'runtime_verified' && (recipe.engineVersion !== versions.engineVersion || recipe.sampleManifestVersion !== versions.sampleManifestVersion)) {
          recipe.status = 'stale'; recipe.reason = 'Engine/sample version changed; runtime revalidation required.';
        }
        return save(corpus);
      });
    },
  };
}
