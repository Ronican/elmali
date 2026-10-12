import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { assertId, assertText, StoreError } from './store.ts';
import type { createStore } from './store.ts';

export type KnowledgeStatus = 'candidate' | 'sourced' | 'runtime_verified' | 'stale' | 'rejected';
export interface KnowledgeSource {
  id: string; title: string; url: string; publisher: string; author: string;
  origin: 'artist' | 'label' | 'institution' | 'manufacturer' | 'editorial' | 'official-docs';
  publishedAt: string | null; accessedAt: string; license: string; evidence: string;
  status: Exclude<KnowledgeStatus, 'runtime_verified'>; reason?: string;
}
interface KnowledgeItem {
  id: string; title: string; family: 'techno' | 'house'; genreId: string;
  aliases: { tr: string[]; en: string[] }; tags: string[]; sourceIds: string[];
  reviewedAt: string; status: KnowledgeStatus; reason?: string;
  origin: string; license: string; bpm?: { min: number; max: number; descriptive: true };
}
export interface GenreCard extends KnowledgeItem {
  attributes: { rhythm: string; groove: string; bass: string; timbre: string; harmony: string; arrangement: string };
  distinctions: { genreId: string; detail: string }[];
  coverage: { knowledge: 'sourced'; recipe: 'pending'; listening: 'pending' };
}
export interface Recipe extends KnowledgeItem {
  code: string; purpose: string; engineVersion: string; sampleManifestVersion: string; seed?: number;
  validation: { runtime: 'passed' | 'pending' | 'failed'; evidence: string; checkedAt: string | null };
  listening: 'pending' | 'listening_reviewed';
}
export interface KnowledgeCorpus { version: string; sources: KnowledgeSource[]; cards: GenreCard[]; recipes: Recipe[] }
export interface RetrievalQuery {
  query: string; family?: 'techno' | 'house'; genreId?: string; tags?: string[]; bpm?: number;
  engineVersion?: string; sampleManifestVersion?: string; cardLimit?: number; recipeLimit?: number;
}
export interface RetrievalResult {
  cards: GenreCard[]; recipes: Recipe[]; sources: KnowledgeSource[]; sourceIds: string[]; corpusVersion: string | null;
}
const invalid = () => new StoreError(400, 'VALIDATION_FAILED', 'Bilgi veya sorgu metadata geçersiz.');
function object(value: unknown): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
}
function text(value: unknown, bytes = 512): asserts value is string {
  assertText(value, bytes); if (!value.trim() || value.includes('\0')) throw invalid();
}
function strings(value: unknown, max: number, bytes = 128): asserts value is string[] {
  if (!Array.isArray(value) || value.length > max) throw invalid();
  value.forEach(item => text(item, bytes));
}
function date(value: unknown) {
  text(value, 32);
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z)?$/.test(value) || !Number.isFinite(Date.parse(value))) throw invalid();
}
export function normalizeKnowledgeText(value: string) {
  return value.replaceAll('ı', 'i').replaceAll('İ', 'I').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}
// Small bilingual intent vocabulary; aliases still decide specific genres, never trust.
const musicalTerms: [RegExp, string[]][] = [
  [/^(akor|chord|armoni|harmony)/, ['chord', 'harmony', 'akor', 'armoni']],
  [/^(sicak|warm)/, ['warm', 'sicak']], [/^(ruhlu|soulful)/, ['soulful', 'ruhlu']],
  [/^(senkop|syncopat)/, ['syncopation', 'senkop']], [/^(davul|drum)/, ['drum', 'drums', 'davul']],
  [/^(bas|basi|baslar|bass)$/, ['bass', 'bas']], [/^(melodi|melodic|melody)/, ['melody', 'melodi']],
  [/^(nota|notes?)$/, ['note', 'nota']], [/^(dizi|scale)/, ['scale', 'dizi']],
  [/^(tini|timbre)/, ['timbre', 'tini']], [/^(duzenleme|aranjman|arrangement)/, ['arrangement', 'duzenleme']],
  [/^(gerilim|tension)/, ['tension', 'gerilim']], [/^(bosluk|space)/, ['space', 'bosluk']],
  [/^(varyasyon|variation)/, ['variation', 'varyasyon']], [/^(yedili|seventh)/, ['seventh', 'yedili']],
];
function status(value: Record<string, unknown>, recipe = false) {
  if (!['candidate', 'sourced', 'stale', 'rejected', ...(recipe ? ['runtime_verified'] : [])].includes(value.status as string)) throw invalid();
  if (value.status === 'stale' || value.status === 'rejected') text(value.reason);
}
export function validateCorpus(value: unknown): asserts value is KnowledgeCorpus {
  object(value); text(value.version, 128);
  for (const key of ['sources', 'cards', 'recipes']) if (!Array.isArray(value[key]) || value[key].length > 1000) throw invalid();
  const corpus = value as unknown as KnowledgeCorpus;
  const sourceIds = new Set<string>(); const itemIds = new Set<string>();
  for (const source of corpus.sources) {
    object(source); assertId(source.id); status(source);
    if (sourceIds.has(source.id)) throw invalid(); sourceIds.add(source.id);
    for (const key of ['title', 'publisher', 'author', 'license', 'evidence']) text(source[key], 512);
    text(source.url, 2048);
    let url: URL; try { url = new URL(source.url); } catch { throw invalid(); }
    if (url.protocol !== 'https:' || url.username || url.password) throw invalid();
    if (!['artist', 'label', 'institution', 'manufacturer', 'editorial', 'official-docs'].includes(source.origin)) throw invalid();
    date(source.accessedAt); if (source.publishedAt !== null) date(source.publishedAt);
    assertText(JSON.stringify(source), 4096);
  }
  for (const [kind, items] of [['card', corpus.cards], ['recipe', corpus.recipes]] as const) {
    for (const item of items) {
      object(item); assertId(item.id); assertId(item.genreId); status(item, kind === 'recipe');
      if (itemIds.has(item.id)) throw invalid(); itemIds.add(item.id);
      if (!['techno', 'house'].includes(item.family)) throw invalid();
      text(item.title, 128); text(item.origin); text(item.license); date(item.reviewedAt);
      object(item.aliases); strings(item.aliases.tr, 16); strings(item.aliases.en, 16);
      if (!item.aliases.tr.length || !item.aliases.en.length || [...item.aliases.tr, ...item.aliases.en].some(alias => !normalizeKnowledgeText(alias))) throw invalid();
      strings(item.tags, 16); strings(item.sourceIds, 6);
      if (!item.sourceIds.length || item.sourceIds.some(id => !sourceIds.has(id))) throw invalid();
      if (item.bpm !== undefined) {
        object(item.bpm);
        if (!Number.isFinite(item.bpm.min) || !Number.isFinite(item.bpm.max) || item.bpm.min <= 0 || item.bpm.min > item.bpm.max || item.bpm.max > 400 || item.bpm.descriptive !== true) throw invalid();
      }
      if (kind === 'card') {
        const card = item as GenreCard; object(card.attributes);
        for (const key of ['rhythm', 'groove', 'bass', 'timbre', 'harmony', 'arrangement'] as const) text(card.attributes[key], 512);
        if (!Array.isArray(card.distinctions) || !card.distinctions.length || card.distinctions.length > 6) throw invalid();
        for (const distinction of card.distinctions) { object(distinction); assertId(distinction.genreId); text(distinction.detail); }
        object(card.coverage);
        if (card.coverage.knowledge !== 'sourced' || card.coverage.recipe !== 'pending' || card.coverage.listening !== 'pending') throw invalid();
        assertText(JSON.stringify(card), 8192);
      } else {
        const recipe = item as Recipe;
        text(recipe.code, 8192); text(recipe.purpose); text(recipe.engineVersion, 128); text(recipe.sampleManifestVersion, 128);
        object(recipe.validation);
        if (!['passed', 'pending', 'failed'].includes(recipe.validation.runtime) || !['pending', 'listening_reviewed'].includes(recipe.listening)) throw invalid();
        text(recipe.validation.evidence); if (recipe.validation.checkedAt !== null) date(recipe.validation.checkedAt);
        if (recipe.status === 'runtime_verified' && (recipe.validation.runtime !== 'passed' || recipe.validation.checkedAt === null)) throw invalid();
        if (recipe.seed !== undefined && !Number.isSafeInteger(recipe.seed)) throw invalid();
        assertText(JSON.stringify(recipe), 16384);
      }
    }
  }
}
export function loadCatalog(root: string, recipes: Recipe[] = []): KnowledgeCorpus {
  const sources = JSON.parse(readFileSync(join(root, 'sources.json'), 'utf8')) as { version: string; sources: KnowledgeSource[] };
  const cards = ['techno', 'house'].flatMap(family => JSON.parse(readFileSync(join(root, 'genres', `${family}.json`), 'utf8')) as GenreCard[]);
  const corpus = { version: sources.version, sources: sources.sources, cards, recipes };
  validateCorpus(corpus); return corpus;
}
export function createRetrieval(store: ReturnType<typeof createStore>) {
  function ingest(corpus: KnowledgeCorpus) {
    validateCorpus(corpus);
    store.transaction(db => {
      for (const source of corpus.sources) {
        db.prepare('INSERT INTO knowledge_sources VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,data=excluded.data')
          .run(source.id, source.status, JSON.stringify(source));
      }
      for (const [kind, items] of [['card', corpus.cards], ['recipe', corpus.recipes]] as const) {
        for (const item of items) {
          db.prepare('INSERT INTO knowledge_items VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,family=excluded.family,genreId=excluded.genreId,status=excluded.status,corpusVersion=excluded.corpusVersion,data=excluded.data')
            .run(item.id, kind, item.family, item.genreId, item.status, corpus.version, JSON.stringify(item));
          db.prepare('DELETE FROM knowledge_item_sources WHERE itemId=?').run(item.id);
          for (const sourceId of new Set(item.sourceIds)) db.prepare('INSERT INTO knowledge_item_sources VALUES (?,?)').run(item.id, sourceId);
          db.prepare('DELETE FROM knowledge_aliases WHERE itemId=?').run(item.id);
          const aliases = [...new Set([item.title, ...item.aliases.tr, ...item.aliases.en].map(normalizeKnowledgeText))];
          for (const alias of aliases) db.prepare('INSERT INTO knowledge_aliases VALUES (?,?)').run(item.id, alias);
          db.prepare('DELETE FROM knowledge_fts WHERE itemId=?').run(item.id);
          const content = 'attributes' in item ? [...Object.values(item.attributes), ...item.distinctions.map(d => d.detail)].join(' ') : item.purpose;
          db.prepare('INSERT INTO knowledge_fts VALUES (?,?,?,?)').run(item.id, normalizeKnowledgeText(item.title), aliases.join(' '), normalizeKnowledgeText(`${content} ${item.tags.join(' ')}`));
        }
      }
      db.prepare('INSERT INTO knowledge_corpus VALUES (1,?) ON CONFLICT(singleton) DO UPDATE SET version=excluded.version').run(corpus.version);
    });
  }
  function search(request: RetrievalQuery): RetrievalResult {
    object(request); text(request.query, 512);
    const query = normalizeKnowledgeText(request.query); const tokens = query.split(' ');
    if (!query || tokens.length > 32) throw invalid();
    if (request.family !== undefined && !['techno', 'house'].includes(request.family)) throw invalid();
    if (request.genreId !== undefined) assertId(request.genreId);
    if (request.tags !== undefined) strings(request.tags, 16);
    if (request.bpm !== undefined && (!Number.isFinite(request.bpm) || request.bpm <= 0 || request.bpm > 400)) throw invalid();
    for (const key of ['engineVersion', 'sampleManifestVersion'] as const) if (request[key] !== undefined) text(request[key], 128);
    for (const key of ['cardLimit', 'recipeLimit'] as const) if (request[key] !== undefined && (!Number.isSafeInteger(request[key]) || request[key] < 0)) throw invalid();
    return store.transaction(db => {
      const corpusVersion = db.prepare('SELECT version FROM knowledge_corpus').get()?.version as string ?? null;
      // Only generated quoted tokens reach MATCH; source text stays inert data.
      const expanded = musicalTerms.filter(([pattern]) => tokens.some(token => pattern.test(token))).flatMap(([, terms]) => terms);
      const match = [...new Set([...tokens, ...expanded])].map(token => `"${token}"`).join(' OR ');
      const filters = ['k.corpusVersion=?']; const params: SQLInputValue[] = [corpusVersion];
      if (request.family) { filters.push('k.family=?'); params.push(request.family); }
      if (request.genreId) { filters.push('k.genreId=?'); params.push(request.genreId); }
      for (const tag of request.tags ?? []) { filters.push("EXISTS(SELECT 1 FROM json_each(k.data,'$.tags') WHERE value=?)"); params.push(tag); }
      if (request.bpm !== undefined) { filters.push("json_extract(k.data,'$.bpm.min')<=? AND json_extract(k.data,'$.bpm.max')>=?"); params.push(request.bpm, request.bpm); }
      function items(kind: 'card' | 'recipe', limit: number) {
        if (!limit) return [];
        const trusted = kind === 'card' ? "k.status='sourced'" : "k.status='runtime_verified' AND json_extract(k.data,'$.validation.runtime')='passed' AND json_extract(k.data,'$.engineVersion')=? AND json_extract(k.data,'$.sampleManifestVersion')=?";
        if (kind === 'recipe' && (!request.engineVersion || !request.sampleManifestVersion)) return [];
        return db.prepare(`SELECT k.data FROM knowledge_fts JOIN knowledge_items k ON k.id=knowledge_fts.itemId
          WHERE knowledge_fts MATCH ? AND k.kind=? AND ${trusted} AND ${filters.join(' AND ')}
          AND EXISTS(SELECT 1 FROM knowledge_item_sources WHERE itemId=k.id)
          AND NOT EXISTS(SELECT 1 FROM knowledge_item_sources ref LEFT JOIN knowledge_sources s ON s.id=ref.sourceId WHERE ref.itemId=k.id AND (s.id IS NULL OR s.status!='sourced'))
          ORDER BY COALESCE((SELECT MAX(length(alias)) FROM knowledge_aliases WHERE itemId=k.id AND instr(?, ' ' || alias || ' ')>0),0) DESC,
          bm25(knowledge_fts,0,4,3,1),k.id LIMIT ?`)
          .all(match, kind, ...(kind === 'recipe' ? [request.engineVersion!, request.sampleManifestVersion!] : []), ...params, ` ${query} `, limit)
          .map(row => JSON.parse(row.data as string));
      }
      const cards = items('card', Math.min(request.cardLimit ?? 6, 6)) as GenreCard[];
      const recipes = items('recipe', Math.min(request.recipeLimit ?? 3, 3)) as Recipe[];
      const sourceIds = [...new Set([...cards, ...recipes].flatMap(item => item.sourceIds))];
      return { cards, recipes, sourceIds, sources: corpusSources(db, sourceIds), corpusVersion };
    });
  }
  return { ingest, search };
}
function corpusSources(db: DatabaseSync, ids: string[]): KnowledgeSource[] {
  return ids.map(id => JSON.parse(db.prepare('SELECT data FROM knowledge_sources WHERE id=?').get(id)!.data as string) as KnowledgeSource);
}
