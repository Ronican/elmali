import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import type { KnowledgeSummary } from '../shared/types.ts';
import { codeHash, StoreError, type Store } from './store.ts';
import { createKnowledge } from './knowledge.ts';
import { loadCatalog, validateCorpus, type KnowledgeCorpus } from './retrieval.ts';
import type { SampleInventory } from './compose.ts';

// Reviewed T09/T10 package bytes: changing these requires source/evidence review.
export const packagedHashes: Readonly<Record<string, string>> = {
  "knowledge/sources.json": "f0271cf4af24763135b64b51c6ef84e52feba44e04881549b150af4873f14df0",
  "knowledge/coverage.json": "f07a5a79645ef2545796e90d33c0de39d31102dcb229fcbc2388b818f2454968",
  "knowledge/genres/techno.json": "a5547ed619fdd9fadca2d5eda373bcc8a13efe62feb1e310622f33e6f4e1f053",
  "knowledge/genres/house.json": "f013e49e4c6a1cdd6cd6c344f2b89613bc70599c86db23867f03ae250ec02d1a",
  "knowledge/strudel/recipes.json": "260bd2cb3d0a5a9fe50990a7ade41cce7781a263137ec5520cb6843ff66fe861",
  "knowledge/strudel/evidence/elmali-techno-drum.json": "4ac06027882ec065031c3992a359897907a7374d1da1a94594da12b07e9c4b9c",
  "knowledge/strudel/evidence/elmali-house-bass.json": "f2313b0e9f9ff7fb31257e87a6e07630dc8bf434626df34519469cfcfe233ebe",
  "knowledge/strudel/evidence/elmali-house-melody.json": "a07ac031ec245ba5cf81b8265bb9e1c26eb6a0307e9f85f95f921578f5fc60bd",
  "knowledge/strudel/evidence/elmali-techno-echo.json": "60e88b6567a6455b97abf3f190ade6fdc6594a6f461817855f4a761622e3fd9a",
  "knowledge/strudel/evidence/elmali-techno-arrangement.json": "2ca66e50429eee0144dd8e17f586fe8689ee5b288fd10b0b126980969266e61c",
  "skills/strudel/SKILL.md": "28c569c033ae4a0b6a5ffc1112d33b4297652f431078e8d90d170aade87b7f97",
  "public/audio/manifest.json": "e514a6a8dca1a4ceca7c81567747c9c59866c4de1ec22a68f795053c85f1a020"
};
export const engineVersion = 'core/mini/transpiler@1.2.6;webaudio/superdough@1.3.0';
export function productRoot() {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = [resolve(here, '..'), resolve(here, '../../..')].find(root => existsSync(join(root, 'knowledge/sources.json')) && existsSync(join(root, 'package.json')));
  if (!root) throw new Error('Reviewed product context package missing.');
  return root;
}
export function loadProductContext(store: Store, root = productRoot()) {
  const bytes = new Map(Object.entries(packagedHashes).map(([path, hash]) => {
    const text = readFileSync(join(root, path), 'utf8');
    if (codeHash(text) !== hash) throw new StoreError(400, 'VALIDATION_FAILED', 'Reviewed package hash mismatch.');
    return [path, text];
  }));
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  for (const [name, version] of [['core','1.2.6'], ['mini','1.2.6'], ['transpiler','1.2.6'], ['webaudio','1.3.0']]) {
    if (pkg.dependencies[`@strudel/${name}`] !== version) throw new Error('Packaged engine version mismatch.');
  }
  const manifest = JSON.parse(bytes.get('public/audio/manifest.json')!) as SampleInventory & { samples: { name: string; path: string; license: string; sha256: string; bytes: number }[] };
  for (const sample of manifest.samples) {
    if (!/^\/audio\/[a-zA-Z0-9_-]+\.wav$/.test(sample.path)) throw new Error('Invalid packaged sample path.');
    const sampleBytes = readFileSync(join(root, 'public', sample.path.slice(1)));
    if (sampleBytes.byteLength !== sample.bytes || createHash('sha256').update(sampleBytes).digest('hex') !== sample.sha256) throw new Error('Packaged sample hash/size mismatch.');
  }
  const recipes = JSON.parse(bytes.get('knowledge/strudel/recipes.json')!) as KnowledgeCorpus;
  validateCorpus(recipes);
  const catalog = loadCatalog(join(root, 'knowledge'));
  const sourceMap = new Map(catalog.sources.map(source => [source.id, source]));
  for (const source of recipes.sources) {
    const existing = sourceMap.get(source.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(source)) throw new Error('Conflicting reviewed source identity.');
    sourceMap.set(source.id, source);
  }
  const corpus = { ...catalog, version: `${catalog.version}+${recipes.version}`, sources: [...sourceMap.values()], recipes: recipes.recipes };
  const knowledge = createKnowledge(store);
  store.transaction(() => {
    knowledge.importCurated(corpus);
    for (const recipe of knowledge.snapshot().recipes) {
      const path = `knowledge/strudel/evidence/${recipe.id}.json`;
      if (!['candidate','sourced'].includes(recipe.status) || !packagedHashes[path] || recipe.engineVersion !== engineVersion || recipe.sampleManifestVersion !== manifest.version) continue;
      if (recipe.sourceIds.some(id => knowledge.snapshot().sources.find(source => source.id === id)?.status !== 'sourced')) continue;
      knowledge.importReviewedRecipeEvidence({ recipeId: recipe.id, artifactPath: path, artifactHash: packagedHashes[path], artifactText: bytes.get(path)! });
    }
    knowledge.invalidateVersions({ engineVersion, sampleManifestVersion: manifest.version });
  });
  function summary(): KnowledgeSummary {
    const current = knowledge.snapshot();
    const coverage = current.cards.map(card => ({ genreId: card.genreId, title: card.title, family: card.family,
      knowledge: card.status === 'runtime_verified' ? 'sourced' as const : card.status, sourceIds: card.sourceIds,
      verifiedRecipeIds: current.recipes.filter(recipe => recipe.genreId === card.genreId && recipe.status === 'runtime_verified' &&
        recipe.engineVersion === engineVersion && recipe.sampleManifestVersion === manifest.version).map(recipe => recipe.id),
      listeningReviewedRecipeIds: current.recipes.filter(recipe => recipe.genreId === card.genreId && recipe.listening === 'listening_reviewed').map(recipe => recipe.id) }));
    return { corpusVersion: current.version, sources: current.sources.map(({ id, title, url, publisher, license, accessedAt, status }) => ({ id, title, url, publisher, license, accessedAt, status })),
      coverage, gaps: coverage.flatMap(card => [...(card.knowledge !== 'sourced' ? [`${card.genreId}: reviewed knowledge unavailable`] : []),
        ...(!card.verifiedRecipeIds.length ? [`${card.genreId}: version-matched verified recipe missing`] : []),
        ...(!card.listeningReviewedRecipeIds.length ? [`${card.genreId}: listening review missing`] : [])]) };
  }
  return { knowledge, summary, engineVersion, sampleManifest: manifest,
    skill: { version: `elmali-strudel-v1:${packagedHashes['skills/strudel/SKILL.md']}`, text: bytes.get('skills/strudel/SKILL.md')! } };
}
export type ProductContext = ReturnType<typeof loadProductContext>;
