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
  "knowledge/strudel/evidence/elmali-minimal-techno-small-change.json": "77a426a65edde7f6bcb22988227290cbbe93a4839a24e234e1c60b8af1ff2226",
  "knowledge/strudel/evidence/elmali-hardgroove-techno-response.json": "3008a0ea055e41ac237f5dc132df3e5c5465720408036001f9bca5957497f3ec",
  "knowledge/strudel/evidence/elmali-acid-techno-contour.json": "9178046af63997c638b472dfa6ef8bd0a7877ae2c07414d0e5cb4bd266f53059",
  "knowledge/strudel/evidence/elmali-dub-techno-space.json": "50feaa5d9e3710eee0a20f25fb9e7b8f1084342680fa92658b7d7bc20f7ddf82",
  "knowledge/strudel/evidence/elmali-ambient-techno-pad.json": "d5cef6bd5b5074f77c7fe2df0564737a56463e541a4dad56c2b87e7e715df26f",
  "knowledge/strudel/evidence/elmali-raw-deep-techno-pulse.json": "d71a8baf1324de6461672f2befa1f390a93e6fcb58881ff51697f574e86c6580",
  "knowledge/strudel/evidence/elmali-hypnotic-techno-rotation.json": "2ddf433bbb5a12b5c58c588c794c164ea496904470c270669eb2b2aa5b3aa427",
  "knowledge/strudel/evidence/elmali-detroit-techno-motif.json": "1a8b5625363d8822d5e5692cdf34c2ca83c5a98b921692d65794bf2a2feb1309",
  "knowledge/strudel/evidence/elmali-progressive-house-form.json": "cdc742ab2aab0ed5453685f28f99022640784c509350fcd5ac1f38a1b510e748",
  "knowledge/strudel/evidence/elmali-microhouse-negative-space.json": "fb5983413ac171da131747829db0e437348780d5d1ed607783cfe3c70cbd944b",
  "knowledge/strudel/evidence/elmali-tech-house-pocket.json": "75d7dba6c7d897817b7452abde1ad918b099c6cacb3fb14efd8d5064b78d55e4",
  "knowledge/strudel/evidence/elmali-french-house-filter-motion.json": "a71a203d2f30562d1d7dc344907960ca5f4b137e53acfe2007dec6f06bab1ff3",
  "knowledge/strudel/evidence/elmali-disco-house-octaves.json": "e497afa01415cf6e5422e4059ec0cebda426f0711d8b4d126eabce9969ba1eb1",
  "knowledge/strudel/evidence/elmali-afro-house-interlock.json": "ca9d325cc4374125bc19ed5d3048f8340d0f4e7a892bb508a6b93befcaf8aed1",
  "knowledge/strudel/evidence/elmali-lofi-house-soft-voicing.json": "af64d14e8be00a1034bd9e2d6901970f360909f4323f6f8d875b83e72f6b3d3f",
  "knowledge/strudel/evidence/elmali-organic-house-answer.json": "48e8e467a1e2ce32ef7c944fad4385498f94b3e037197d91efb32934e4665547",
  "knowledge/strudel/evidence/elmali-jackin-house-bounce.json": "857077bba7dbf9aa60527ce0ef51c953ad93aad46db0d69652f389c913a60486",
  "knowledge/strudel/evidence/elmali-garage-house-swing.json": "bcbfe01466a0d68e89ad1e352eb8ef4b231428e986d4281bea7525121d653cb4",
  "knowledge/strudel/evidence/elmali-deep-house-conversation.json": "68d8acc95062ba4dd1e02c5ad402a69898cae41fdbf8a533bbfdfc861f8c7af4",
  "knowledge/strudel/evidence/elmali-soulful-house-keys.json": "98728ef035e7c0a462ccdc6960a2ad55a589b870d9fc3d85181e4252371f639b",
  "skills/strudel/references/capabilities.md": "f95479aa6f63e1122cd09b743925cfa253a9679ed26d158346ee3536af9bf055",
  "skills/strudel/references/timbre.md": "5b9210bdaff01ba3a5be0ab4106fd0fc9e9b36c29b6ac07ddafb5322e2008f8d",
  "skills/strudel/references/groove.md": "01bafca4a2a0e5d3c7b427a12a5e230a93069dd372ef3fa15362aac077e0bda6",
  "skills/strudel/references/harmony.md": "a79d01e1e5048b7bcbbea7039d5b1548d3516dc304f22d0be9345263501b37d3",
  "knowledge/sources.json": "a4b442e0e6d7a137ace389af3ea8b596879977dd66c1abef950e20c28132424e",
  "knowledge/coverage.json": "623e929662e23e203b9046d61c0b6268ca975998edf91e9ec8a75188544408c0",
  "knowledge/genres/techno.json": "35fd725acab1b02eaa6592706b9cb6234246f6c591231f6ea0c65fd260f6073a",
  "knowledge/genres/house.json": "10771ff51e9434f6a3bbdefa9fdf929743948a31a6ca2ae4c42a90fd6c9d11de",
  "knowledge/strudel/recipes.json": "69228660ebc16ce93a756330080e752c305cee458918da0285c85e3b96cf460a",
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
