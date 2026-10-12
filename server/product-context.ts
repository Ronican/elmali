import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import type { KnowledgeSummary } from '../shared/types.ts';
import { codeHash, StoreError, type Store } from './store.ts';
import { createKnowledge } from './knowledge.ts';
import { loadCatalog, validateCorpus, type KnowledgeCorpus } from './retrieval.ts';
import type { CompositionSkill, SampleInventory } from './compose.ts';

// Reviewed T09/T10/T17 package bytes: changing these requires source/evidence review.
export const packagedHashes: Readonly<Record<string, string>> = {
  "skills/strudel/references/capabilities.md": "f95479aa6f63e1122cd09b743925cfa253a9679ed26d158346ee3536af9bf055",
  "skills/strudel/references/timbre.md": "5b9210bdaff01ba3a5be0ab4106fd0fc9e9b36c29b6ac07ddafb5322e2008f8d",
  "skills/strudel/references/groove.md": "01bafca4a2a0e5d3c7b427a12a5e230a93069dd372ef3fa15362aac077e0bda6",
  "skills/strudel/references/harmony.md": "a79d01e1e5048b7bcbbea7039d5b1548d3516dc304f22d0be9345263501b37d3",
  "knowledge/sources.json": "a4b442e0e6d7a137ace389af3ea8b596879977dd66c1abef950e20c28132424e",
  "knowledge/coverage.json": "623e929662e23e203b9046d61c0b6268ca975998edf91e9ec8a75188544408c0",
  "knowledge/genres/techno.json": "35fd725acab1b02eaa6592706b9cb6234246f6c591231f6ea0c65fd260f6073a",
  "knowledge/genres/house.json": "10771ff51e9434f6a3bbdefa9fdf929743948a31a6ca2ae4c42a90fd6c9d11de",
  "knowledge/strudel/recipes.json": "0004b774b3d622695d5cd3a8cdbc3bd0aa7ab65601ddcb28f74195cfb977c905",
  "knowledge/strudel/evidence/elmali-techno-drum.json": "4ac06027882ec065031c3992a359897907a7374d1da1a94594da12b07e9c4b9c",
  "knowledge/strudel/evidence/elmali-house-bass.json": "f2313b0e9f9ff7fb31257e87a6e07630dc8bf434626df34519469cfcfe233ebe",
  "knowledge/strudel/evidence/elmali-house-melody.json": "a07ac031ec245ba5cf81b8265bb9e1c26eb6a0307e9f85f95f921578f5fc60bd",
  "knowledge/strudel/evidence/elmali-techno-echo.json": "60e88b6567a6455b97abf3f190ade6fdc6594a6f461817855f4a761622e3fd9a",
  "knowledge/strudel/evidence/elmali-techno-arrangement.json": "2ca66e50429eee0144dd8e17f586fe8689ee5b288fd10b0b126980969266e61c",
  "skills/strudel/SKILL.md": "578a15bafe1f2d959dc1f2a4db1620ff1f1305953b6b93fcd79452d1da01d426",
  "public/audio/manifest.json": "e514a6a8dca1a4ceca7c81567747c9c59866c4de1ec22a68f795053c85f1a020"
};
export const engineVersion = 'core/mini/transpiler@1.2.6;webaudio/superdough@1.3.0';
const skillReferences = [
  { id: 'harmony', keywords: ['nota', 'note', 'dizi', 'scale', 'akor', 'chord', 'armoni', 'harmony', 'yedili', 'seventh', 'voicing', 'soulful', 'ruhlu'],
    sourceIds: ['ableton-notes', 'ableton-sevenths', 'ableton-voicings'] },
  { id: 'groove', keywords: ['groove', 'senkop', 'syncopation', 'swing', 'ritim', 'rhythm', 'motif', 'soru cevap', 'call response', 'gelişim', 'development', 'gerilim', 'tension', 'boşluk', 'space', 'ruhlu', 'soulful'],
    sourceIds: ['witek-groove', 'witek-groove-correction', 'gold-expectation'] },
  { id: 'timbre', keywords: ['tını', 'timbre', 'sıcak', 'warm', 'enstrüman', 'instrument', 'piyano', 'piano', 'pad', 'pluck', 'synth', 'bas', 'bass', 'filtre', 'filter'],
    sourceIds: ['ableton-synthesis', 'strudel-synths', 'strudel-effects'] },
  { id: 'capabilities', keywords: ['strudel', 'midi', 'osc', 'mqtt', 'sample', 'sampler', 'tempo', 'scale', 'voicing', 'euclid', 'polymeter', 'random', 'lfo', 'hydra', 'csound', 'swing', 'reverb', 'sidechain', 'distortion', 'noise', 'soundfont', 'export', 'network', 'capability', 'yetenek', 'özellik', 'makam', 'microton', 'mondo'],
    sourceIds: ['strudel-capability-index', 'strudel-factories'] },
];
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
    get skill(): CompositionSkill {
      const sources = new Map(knowledge.snapshot().sources.map(source => [source.id, source]));
      return { version: `elmali-strudel-v2:${codeHash(Object.entries(packagedHashes).filter(([path]) => path.startsWith('skills/strudel/')).map(([, hash]) => hash).join(':'))}`,
        text: bytes.get('skills/strudel/SKILL.md')!, references: skillReferences.map(reference => ({
          id: reference.id, keywords: reference.keywords, text: bytes.get(`skills/strudel/references/${reference.id}.md`)!,
          sources: reference.sourceIds.map(id => { const source = sources.get(id); if (!source) throw new Error('Reviewed skill reference source missing.'); return source; }),
        })) };
    } };
}
export type ProductContext = ReturnType<typeof loadProductContext>;
