import { DatabaseSync } from 'node:sqlite';
import { assertId, assertText, StoreError } from './store.ts';
import { normalizeKnowledgeText, validateCorpus, type KnowledgeSource, type Recipe } from './retrieval.ts';
import { preservedLayers, type MusicalLayer } from './music-intent.ts';
import type { MusicalBrief } from './brief.ts';

export interface DevelopmentCard {
  id: string; title: string; role: MusicalLayer; category: string; aliases: string[];
  action: string; avoid: string; sourceIds: string[]; exampleRecipeId: string;
  origin: string; license: string; reviewedAt: string;
}
export interface DevelopmentPackage { version: string; cards: DevelopmentCard[]; recipes: Recipe[]; sources: KnowledgeSource[] }
export function validateDevelopmentCards(value: unknown): asserts value is { version: string; cards: DevelopmentCard[] } {
  const bad = () => { throw new StoreError(400, 'VALIDATION_FAILED', 'Invalid development package.'); };
  if (!value || typeof value !== 'object') return bad();
  const data = value as { version: string; cards: DevelopmentCard[] };
  assertText(data.version, 128);
  if (!data.version.trim() || !Array.isArray(data.cards) || data.cards.length > 32) return bad();
  const ids = new Set<string>();
  for (const card of data.cards) {
    if (!card || typeof card !== 'object') return bad();
    assertId(card.id); assertId(card.exampleRecipeId);
    if (ids.has(card.id)) return bad(); ids.add(card.id);
    if (!['drums','bass','melody','harmony'].includes(card.role) || !['phrase','space','boundary','rhythm','pitch','harmony'].includes(card.category)) return bad();
    for (const key of ['title','action','avoid','origin','license'] as const) { assertText(card[key], 1024); if (!card[key].trim()) return bad(); }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(card.reviewedAt) || !Number.isFinite(Date.parse(card.reviewedAt))) return bad();
    if (!Array.isArray(card.aliases) || !card.aliases.length || card.aliases.length > 24 || !Array.isArray(card.sourceIds) || !card.sourceIds.length || card.sourceIds.length > 6) return bad();
    card.aliases.forEach(alias => { assertText(alias, 128); if (!normalizeKnowledgeText(alias)) return bad(); });
    card.sourceIds.forEach(assertId);
  }
}
export function retrieveDevelopment(pack: DevelopmentPackage | undefined, brief: MusicalBrief, engineVersion: string, sampleManifestVersion: string) {
  if (!pack) return { version: null, cards: [] as DevelopmentCard[], recipes: [] as Recipe[], sources: [] as KnowledgeSource[] };
  validateDevelopmentCards(pack);
  assertText(JSON.stringify(pack), 1024 * 1024);
  validateCorpus({ version: pack.version, sources: pack.sources, cards: [], recipes: pack.recipes });
  const sources = new Map(pack.sources.filter(source => source.status === 'sourced').map(source => [source.id, source]));
  const recipes = new Map(pack.recipes.filter(recipe => recipe.status === 'runtime_verified' && recipe.validation.runtime === 'passed' && recipe.validation.checkedAt && recipe.engineVersion === engineVersion && recipe.sampleManifestVersion === sampleManifestVersion && recipe.sourceIds.every(id => sources.has(id))).map(recipe => [recipe.id, recipe]));
  const preserved = new Set(brief.preserve.flatMap(preservedLayers));
  const cards = pack.cards.filter(card => !preserved.has(card.role) && card.sourceIds.every(id => sources.has(id)) && recipes.has(card.exampleRecipeId));
  // A tiny request-local FTS index; no user DB migration, external service or permanent writes.
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE VIRTUAL TABLE development_fts USING fts5(id UNINDEXED,title,aliases,body)');
    const insert = db.prepare('INSERT INTO development_fts VALUES (?,?,?,?)');
    for (const card of cards) insert.run(card.id, normalizeKnowledgeText(card.title), card.aliases.map(normalizeKnowledgeText).join(' '), normalizeKnowledgeText(card.action));
    const tokens = normalizeKnowledgeText(brief.request).split(' ').filter(Boolean).slice(0,32);
    if (!tokens.length) return { version: pack.version, cards: [], recipes: [], sources: [] };
    const rows = db.prepare('SELECT id FROM development_fts WHERE development_fts MATCH ? ORDER BY bm25(development_fts,0,3,5,1),id').all([...new Set(tokens)].map(word => `"${word}"`).join(' OR '));
    const ranked = rows.map(row => cards.find(card => card.id === row.id)!);
    const selected: DevelopmentCard[] = [];
    for (const card of ranked) if (selected.length < 3 && !selected.some(item => item.category === card.category)) selected.push(card);
    for (const card of ranked) if (selected.length < 3 && !selected.includes(card)) selected.push(card);
    const examples = [...new Set(selected.map(card => card.exampleRecipeId))].map(id => recipes.get(id)!);
    const ids = new Set([...selected.flatMap(card => card.sourceIds), ...examples.flatMap(recipe => recipe.sourceIds)]);
    return { version: pack.version, cards: selected, recipes: examples, sources: [...ids].map(id => sources.get(id)!) };
  } finally { db.close(); }
}
export function buildMusicPlan(brief: MusicalBrief, cards: DevelopmentCard[]) {
  const evolving = brief.intent.mode !== 'edit' || !brief.currentDraft.code.trim();
  return { version: 'elmali-music-plan-v1', intent: brief.intent.mode, scope: evolving ? 'phrase-development' : 'targeted-edit',
    phraseBars: evolving ? 8 : null, tempoBpm: brief.tempoBpm, durationSeconds: brief.durationSeconds,
    preserved: brief.preserve, replaceLayers: brief.intent.replaceLayers, techniqueIds: cards.map(card => card.id),
    sections: evolving ? [
      { bars: [1,2], role: 'motif' }, { bars: [3,4], role: 'answer' }, { bars: [5,6], role: 'variation' },
      { bars: [7,7], role: 'space' }, { bars: [8,8], role: 'fill-and-return' },
    ] : [],
    constraints: ['User constraints override this suggested form. Targeted edits preserve unrelated layers and form.',
      'Fit and deliberately close the actual whole-bar runtime horizon; do not cut an imagined longer arrangement.',
      'Change one unprotected role at a time; novelty must not raise all gains or change tempo implicitly.',
      'Use a recognizable return and more than one ending when development is requested; avoid identical fills every phrase.'],
    status: 'proposed-not-verified', listening: 'not_run' };
}
