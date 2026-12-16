import { validateDevelopmentCards } from './development.ts';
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
  "knowledge/development.json": "fe20749caaf590142a21f20db6be174c2df45980c4aca90052987ac1b86d4358",
  "knowledge/strudel/evidence/elmali-percussion-pocket.json": "cc54f1870efd4cb2b24c782413450bd64dd9099cfac98308081193df41cb4e1b",
  "knowledge/strudel/evidence/elmali-minimal-techno-small-change.json": "31fe8fe21583adae0028aac977f99588bdcd078ca11c8d2c02db26fad5ee6fbf",
  "knowledge/strudel/evidence/elmali-hardgroove-techno-response.json": "43b1eb9d98724fb76e3e0024aeb273832b599539098c582715b9d214f05adfc5",
  "knowledge/strudel/evidence/elmali-acid-techno-contour.json": "55499ed68a6c9b557c588eba9fc047a7b21c644b2dc1dbc3e99a2a242a0edd3a",
  "knowledge/strudel/evidence/elmali-dub-techno-space.json": "df9fcff965e69f869aa5984844df7cc8b2fe28cdab484ebf1428ab60d3393c07",
  "knowledge/strudel/evidence/elmali-ambient-techno-pad.json": "12fd87e979a3d74c26caabddcb8217066cd8f595188907a484510b1f98376e5a",
  "knowledge/strudel/evidence/elmali-raw-deep-techno-pulse.json": "d4d49ac6cd6d688a31717896d8f83b8407565e4a30bbaba944184123b9dfc8c3",
  "knowledge/strudel/evidence/elmali-hypnotic-techno-rotation.json": "6bee99062f2a850159ef88ce2b2bfbc74f4e11ede8e5fa179283533174fb3e8e",
  "knowledge/strudel/evidence/elmali-detroit-techno-motif.json": "49c0363fcc2dfbac4ae5d55b9c802b7b4271d59dea76d4b319151ac89ba4349b",
  "knowledge/strudel/evidence/elmali-progressive-house-form.json": "14078cc05ec8f325b5aae2c4e90c20d97c516f9bd59358a1c17f5f20033d443e",
  "knowledge/strudel/evidence/elmali-microhouse-negative-space.json": "ee325470e787b8672fb4d61cff9b7095efbbec59ed18ede89c7ff539060786bf",
  "knowledge/strudel/evidence/elmali-tech-house-pocket.json": "88af667843f506852a26d6def5ff047e66e337fae5ffd21841f216bb5ea3d224",
  "knowledge/strudel/evidence/elmali-french-house-filter-motion.json": "9f162d8482e33a3cc31f78fc0b314a009695c42ef6fe3e0a79e82edd86a7f623",
  "knowledge/strudel/evidence/elmali-disco-house-octaves.json": "277b1f25cc5b561a31af93b596fad7104ea2065f04b58f254ac52bc4480e174b",
  "knowledge/strudel/evidence/elmali-afro-house-interlock.json": "6e3af55762dbef3a2c6e51ed256e29601cba21e9f4d4e2f1f635b2fbbe466933",
  "knowledge/strudel/evidence/elmali-lofi-house-soft-voicing.json": "805bc42beb42e68b238d4daebb4fba957e4d63e51aad344fa0c65f8d98be0cf6",
  "knowledge/strudel/evidence/elmali-organic-house-answer.json": "5f834af6f22466cbb6dcb4ab22e1cefc645b6b6dd61c262aeb27bda65d129bf1",
  "knowledge/strudel/evidence/elmali-jackin-house-bounce.json": "7d455f34fe67e15c4b3cd704da3ba93a1e4d99511d54d0c53fb94b3bb0dc0e55",
  "knowledge/strudel/evidence/elmali-garage-house-swing.json": "e9d2d9320f58d75be49cf069a3d3d8d45f423b174fb43e63852e4132b370ed5e",
  "knowledge/strudel/evidence/elmali-deep-house-conversation.json": "054156b837822e6d709f196433afaf3a20f834cde2eb138a1bbc45b7c4c8fdd3",
  "knowledge/strudel/evidence/elmali-soulful-house-keys.json": "d9801000cb9773dead8ba1bc3991666419eeb19444b8a600baa296dba5f28ffb",
  "skills/strudel/references/capabilities.md": "f46144b5633f440adb2978d4720c816ba1386a813007c5abe495589535a08ac3",
  "skills/strudel/references/timbre.md": "27afe0153a287fce90cfe89a0495d42bf1b455e9d485a9156cd9de774a341c24",
  "skills/strudel/references/groove.md": "01bafca4a2a0e5d3c7b427a12a5e230a93069dd372ef3fa15362aac077e0bda6",
  "skills/strudel/references/harmony.md": "a79d01e1e5048b7bcbbea7039d5b1548d3516dc304f22d0be9345263501b37d3",
  "knowledge/sources.json": "720b877c7f89f9e340e0ec8f3357ad5c50a036b67857cba814ea782f1f5137b8",
  "knowledge/coverage.json": "86f614d1b42d3c2963868249cc9f688eae7d1259cd0221a6a582417412189e04",
  "knowledge/genres/techno.json": "35fd725acab1b02eaa6592706b9cb6234246f6c591231f6ea0c65fd260f6073a",
  "knowledge/genres/house.json": "10771ff51e9434f6a3bbdefa9fdf929743948a31a6ca2ae4c42a90fd6c9d11de",
  "knowledge/strudel/recipes.json": "92ba3262567a2d6224069532a68a8da4fe606ca4263181fe875917d4d6854035",
  "knowledge/strudel/evidence/elmali-techno-drum.json": "01b8d1d41cd425c9242d07e87d153632ef06b0b375d1fdd7e6d3434e1ce7584c",
  "knowledge/strudel/evidence/elmali-house-bass.json": "1b0c61c2d624133db68d10a39e5c762789c66ba5589feef1f8178f7801a4a93d",
  "knowledge/strudel/evidence/elmali-house-melody.json": "4a74ec21528f903129ed13323ebe50054b872436adf0add6a90865e8373e96bf",
  "knowledge/strudel/evidence/elmali-techno-echo.json": "a782669561160c908cd6f266a0e46972c0e76d85748721fd528c3a8aeaa2d2be",
  "knowledge/strudel/evidence/elmali-techno-arrangement.json": "e39c1c89e93e2374a7744747027d28653d8fb84e8ad584043d34c0c38ede77b7",
  "skills/strudel/SKILL.md": "05ade269bdf632830bd1fa241f730c7cc6eddf0d80e01eaaa2d1fb90b94d06bb",
  "skills/strudel/references/arrangement.md": "5dfe2d20da6d2c585c522240aa6d73ba43aeea1b0692ee3680af0e99a58eb1b3",
  "knowledge/strudel/evidence/elmali-techno-drop-form.json": "4c0fdb45500959cd9deba35b080e67c523765b7c0edb7cd6111e2ce636f97110",
  "knowledge/strudel/evidence/elmali-deep-house-drop-form.json": "5c5b54084da678ca94f56467631a7c2d589a83dbc59a59de7832ab4de92ea1f2",
  "knowledge/strudel/evidence/elmali-acid-double-drop-form.json": "eb13bcefc57848789d17108e624aaf0a839f132722c608864348877d7bf32f6e",
  "knowledge/strudel/evidence/elmali-melodic-gradual-evolution.json": "b56ac5a5d0fec08478858df66ce133c478f2aeaea86a964d62f54f2f80594d02",
  "knowledge/strudel/evidence/elmali-dub-breakdown-rise.json": "8b132f1047ed5422f77161787762ff3bde1c0963d37a79e344c0dd095f3d5edd",
  "public/audio/manifest.json": "3a8e902c59a6b1249271d97e59557fcbd7c35dd62ff6eefc0898b70adb47c59b"
};
export const engineVersion = 'core/mini/transpiler@1.2.6;webaudio/superdough@1.3.0';
const skillReferences = [
  { id: 'harmony', keywords: ['nota', 'note', 'dizi', 'scale', 'akor', 'chord', 'armoni', 'harmony', 'yedili', 'seventh', 'voicing', 'soulful', 'ruhlu'],
    sourceIds: ['ableton-notes', 'ableton-sevenths', 'ableton-voicings'] },
  { id: 'groove', keywords: ['groove', 'senkop', 'syncopation', 'swing', 'ritim', 'rhythm', 'motif', 'soru cevap', 'call response', 'gelişim', 'development', 'gerilim', 'tension', 'boşluk', 'space', 'ruhlu', 'soulful'],
    sourceIds: ['witek-groove', 'witek-groove-correction', 'gold-expectation'] },
  { id: 'timbre', keywords: ['tını', 'timbre', 'sıcak', 'warm', 'enstrüman', 'instrument', 'piyano', 'piano', 'pad', 'pluck', 'synth', 'bas', 'bass', 'filtre', 'filter'],
    sourceIds: ['ableton-synthesis', 'strudel-synths', 'strudel-effects'] },
  { id: 'arrangement', keywords: ['drop', 'build', 'breakdown', 'aranjman', 'arrangement', 'yükselen', 'yükselerek', 'yükselsin', 'yavaşça', 'katman', 'layer', 'intro', 'outro', 'enerji', 'energy', 'patlama', 'patlasın', 'kademeli'],
    sourceIds: ['ableton-dramatic-arc', 'ableton-subtractive', 'ableton-song-form', 'ableton-song-structure', 'beatport-peak', 'strudel-factories'] },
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
  const development = JSON.parse(bytes.get('knowledge/development.json')!);
  validateDevelopmentCards(development);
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
      if (!['candidate','sourced','stale'].includes(recipe.status) || !packagedHashes[path] || recipe.engineVersion !== engineVersion || recipe.sampleManifestVersion !== manifest.version) continue;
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
      const current = knowledge.snapshot();
      const sources = new Map(current.sources.map(source => [source.id, source]));
      return { version: `elmali-strudel-v2:${codeHash(Object.entries(packagedHashes).filter(([path]) => path.startsWith('skills/strudel/')).map(([, hash]) => hash).join(':'))}`,
        development: { ...development, sources: current.sources, recipes: current.recipes },
        text: bytes.get('skills/strudel/SKILL.md')!, references: skillReferences.map(reference => ({
          id: reference.id, keywords: reference.keywords, text: bytes.get(`skills/strudel/references/${reference.id}.md`)!,
          sources: reference.sourceIds.map(id => { const source = sources.get(id); if (!source) throw new Error('Reviewed skill reference source missing.'); return source; }),
        })) };
    } };
}
export type ProductContext = ReturnType<typeof loadProductContext>;
