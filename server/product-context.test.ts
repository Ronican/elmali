import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { codeHash, createStore } from './store.ts';
import { loadProductContext } from './product-context.ts';
import { buildCompositionContext } from './compose.ts';

it('loads reviewed packaged catalog and exact T09 evidence idempotently without deleting learned records', () => {
  const dir = mkdtempSync(join(tmpdir(), 'elmali-product-context-'));
  const store = createStore({ dataDir: dir });
  try {
    const first = loadProductContext(store);
    expect(first.knowledge.snapshot().cards.length).toBeGreaterThan(10);
    expect(first.knowledge.snapshot().recipes.filter(recipe => recipe.status === 'runtime_verified')).toHaveLength(28);
    const before = first.knowledge.snapshot();
    first.knowledge.markSource(before.sources[0].id, 'rejected', 'withdrawn by owner');
    loadProductContext(store);
    expect(first.knowledge.snapshot().sources.find(source => source.id === before.sources[0].id)?.status).toBe('rejected');
    expect(first.knowledge.snapshot().cards).toHaveLength(before.cards.length);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
it.each([
  ['Kapalı açık hi-hat trampet shaker konga bongo tom perküsyon', 'percussion'],
  ['Closed open hi-hat clap snare shaker percussion', 'percussion'],
  ['Sıcak yedili akorlar', 'chord'],
  ['Warm seventh chords', 'chord'],
  ['Hipnotik tekno motif', 'motif'],
  ['Tech house senkoplu bas', 'bass'],
  ['Dub techno chord echo', 'chord'],
  ['Progressive house gelişen otuz ölçü', 'development'],
])('retrieves a relevant genuinely checked role for %s', (query, tag) => {
  const dir = mkdtempSync(join(tmpdir(), 'elmali-musical-retrieval-')); const store = createStore({ dataDir: dir });
  try {
    const product = loadProductContext(store);
    const result = product.knowledge.retrieval.search({ query, engineVersion: product.engineVersion, sampleManifestVersion: product.sampleManifest.version });
    expect(result.recipes.length).toBeGreaterThan(0);
    expect(result.recipes[0].tags).toContain(tag);
    expect(result.recipes.every(recipe => recipe.status === 'runtime_verified' && recipe.validation.runtime === 'passed')).toBe(true);
    expect(product.knowledge.retrieval.search({ query, engineVersion: 'changed-engine', sampleManifestVersion: product.sampleManifest.version }).recipes).toEqual([]);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
it('delivers sourced musical foundations and runtime limits through the actual packaged composition input', () => {
  const dir = mkdtempSync(join(tmpdir(), 'elmali-musical-context-')); const store = createStore({ dataDir: dir });
  try {
    const product = loadProductContext(store);
    const compose = (request: string) => buildCompositionContext({ briefInput: { projectId: 'music-project', request,
      draft: { projectId: 'music-project', code: '', codeHash: codeHash(''), version: 0, updatedAt: '2026-10-12' }, messages: [], proposals: [] },
      retrieval: product.knowledge.retrieval, engineVersion: product.engineVersion, sampleManifest: product.sampleManifest, skill: product.skill });
    const soulful = compose('Ruhlu soulful house: yedili akorlar, motif, senkop ve soru cevap.');
    expect(soulful.skill?.text).toContain('Voice leading');
    expect(soulful.skill?.text).toContain('Witek');
    expect(soulful.inventory.sourceIds).toContain('ableton-sevenths');
    expect(soulful.inventory.sourceIds).toContain('witek-groove');
    expect(soulful.context).not.toContain('Instrument name, musical role');
    const unsupported = compose('Strudel MIDI OSC sample network ve Csound özellikleri');
    expect(unsupported.skill?.text).toContain('Outside runtime: no devices');
    expect(unsupported.skill?.text).toContain('Xenharmonic');
    expect(unsupported.skill?.text).toContain('Mondo');
    expect(unsupported.validation).toContain('not_run');
    product.knowledge.markSource('ableton-sevenths', 'rejected', 'test owner withdrawal');
    expect(compose('Yedili akorlar').skill?.text).not.toContain('Voice leading');
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
it('packaged artifact tampering fails closed and learned records survive repeated startup imports', async () => {
  const { cpSync, writeFileSync, mkdirSync } = await import('node:fs');
  const { productRoot } = await import('./product-context.ts');
  const dir = mkdtempSync(join(tmpdir(), 'elmali-package-pins-')); const store = createStore({ dataDir: join(dir, 'db') });
  try {
    const first = loadProductContext(store); const source = { ...first.knowledge.snapshot().sources[0], id: 'learned-source-fixture' };
    first.knowledge.upsert({ version: 'learned-fixture', sources: [source], cards: [], recipes: [] });
    loadProductContext(store);
    expect(first.knowledge.snapshot().sources.find(item => item.id === source.id)).toMatchObject({ status: 'candidate', title: source.title });
    const pack = join(dir, 'package'); mkdirSync(pack);
    for (const path of ['knowledge','skills/strudel','public/audio','package.json']) cpSync(join(productRoot(), path), join(pack, path), { recursive: true });
    writeFileSync(join(pack, 'skills/strudel/SKILL.md'), 'unreviewed replacement');
    expect(() => loadProductContext(store, pack)).toThrow('hash mismatch');
    expect(first.knowledge.snapshot().sources.find(item => item.id === source.id)?.status).toBe('candidate');
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

it('revalidates packaged stale recipes with new reviewed evidence while preserving withdrawn-source quarantine', () => {
  const dir = mkdtempSync(join(tmpdir(), 'elmali-pack-upgrade-'));
  const store = createStore({ dataDir: dir });
  try {
    const first = loadProductContext(store);
    first.knowledge.invalidateVersions({ engineVersion: 'other-engine', sampleManifestVersion: 'old-pack' });
    expect(first.knowledge.snapshot().recipes.every(recipe => recipe.status === 'stale')).toBe(true);
    const recovered = loadProductContext(store);
    expect(recovered.knowledge.snapshot().recipes.filter(recipe => recipe.status === 'runtime_verified')).toHaveLength(28);
    const sourceId = recovered.knowledge.snapshot().recipes[0].sourceIds[0];
    recovered.knowledge.markSource(sourceId, 'rejected', 'withdrawn');
    const quarantined = loadProductContext(store).knowledge.snapshot().recipes.filter(recipe => recipe.sourceIds.includes(sourceId));
    expect(quarantined.length).toBeGreaterThan(0);
    expect(quarantined.every(recipe => recipe.status === 'stale')).toBe(true);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
it('retrieves bounded development guidance, grounded examples and a plan without resurrecting old preferences', () => {
  const dir = mkdtempSync(join(tmpdir(), 'elmali-development-')); const store = createStore({ dataDir: dir });
  try {
    const product = loadProductContext(store);
    const compose = () => buildCompositionContext({ briefInput: { projectId: 'music', request: 'Bası koru, tekrarları azalt; soru cevap ve boşluk ekle.',
      draft: { projectId: 'music', code: 's("elmali_kick")', codeHash: codeHash('s("elmali_kick")'), version: 0, updatedAt: '2026-10-17' }, messages: [], proposals: [] },
      retrieval: product.knowledge.retrieval, engineVersion: product.engineVersion, sampleManifest: product.sampleManifest, skill: product.skill });
    const result = compose();
    expect(result.development.cards.length).toBeGreaterThan(0);
    expect(result.development.cards.length).toBeLessThanOrEqual(3);
    expect(result.development.cards.every(card => card.role !== 'bass')).toBe(true);
    expect(result.musicPlan).toMatchObject({ intent: 'develop', phraseBars: 8, listening: 'not_run' });
    expect(result.inventory.recipes.length).toBeLessThanOrEqual(3);
    for (const card of result.development.cards) expect(result.inventory.recipes.map(recipe => recipe.id)).toContain(card.exampleRecipeId);
    product.knowledge.markSource('gold-expectation', 'rejected', 'test withdrawal');
    expect(compose().development.cards.some(card => card.sourceIds.includes('gold-expectation'))).toBe(false);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

it.each([
  ['128 bpm dark techno olsun ve arkadan yavaşça yükselen bir piano olsun, drop gelsin', 'elmali-techno-drop-form'],
  ['122 bpm deep house, build up sonrası drop', 'elmali-deep-house-drop-form'],
])('drop request gets the arrangement reference and a verified full-form example: %s', (request, recipeId) => {
  const dir = mkdtempSync(join(tmpdir(), 'elmali-arrangement-context-'));
  const store = createStore({ dataDir: dir });
  try {
    const product = loadProductContext(store);
    const context = buildCompositionContext({ briefInput: { projectId: 'music', request, draft: { projectId: 'music', code: '', codeHash: codeHash(''), version: 0, updatedAt: '2026-11-30' }, messages: [], proposals: [] },
      retrieval: product.knowledge.retrieval, engineVersion: product.engineVersion, sampleManifest: product.sampleManifest, skill: product.skill });

    expect(context.skill!.text).toContain('# Arrangement, build-up and drop');
    expect(context.inventory.recipes.map(recipe => recipe.id)).toContain(recipeId);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
