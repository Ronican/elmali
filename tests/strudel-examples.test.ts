import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { KnowledgeCorpus } from '../server/retrieval.ts';
import { ENGINE_VERSION, SAMPLE_MANIFEST_VERSION } from '../src/audio/events.ts';
const corpus = JSON.parse(readFileSync('knowledge/strudel/recipes.json', 'utf8')) as KnowledgeCorpus;
const existingSources = (JSON.parse(readFileSync('knowledge/sources.json', 'utf8')) as Pick<KnowledgeCorpus, 'sources'>).sources;

test('shared source IDs reuse exact canonical provenance instead of replacing trusted records', () => {
  for (const source of corpus.sources) {
    const existing = existingSources.find(value => value.id === source.id);
    if (existing) expect(source).toEqual(existing);
  }
});

test('original recipes separate unverified candidates from pinned hash-bound runtime evidence and listening', () => {
  expect(corpus.recipes).toHaveLength(28);
  expect(new Set(corpus.recipes.map(recipe => recipe.code)).size).toBe(corpus.recipes.length);
  expect(new Set(corpus.recipes.flatMap(recipe => recipe.tags)).size).toBeGreaterThan(5);
  for (const role of ['drum', 'bass', 'melody', 'effects', 'arrangement']) expect(corpus.recipes.some(recipe => recipe.tags.includes(role))).toBe(true);
  for (const recipe of corpus.recipes) {
    expect(recipe.engineVersion).toBe(ENGINE_VERSION);
    expect(recipe.sampleManifestVersion).toBe(SAMPLE_MANIFEST_VERSION);
    expect(recipe.listening).toBe('pending');
    expect(recipe.license).toBe('CC0-1.0');
    expect(recipe.sourceIds.every(id => corpus.sources.some(source => source.id === id))).toBe(true);
    if (recipe.status === 'candidate') {
      expect(recipe.validation.runtime).toBe('pending');
      expect(recipe.validation.checkedAt).toBeNull();
      continue;
    }
    expect(recipe.status).toBe('runtime_verified');
    expect(recipe.validation.runtime).toBe('passed');
    const evidence = JSON.parse(readFileSync(recipe.validation.evidence, 'utf8')) as { id: string; codeHash: string; engineVersion: string; sampleManifestVersion: string; checkedAt: string; bpm: number; health: { check: { status: string } } };
    expect(evidence.id).toBe(recipe.id);
    expect(evidence.codeHash).toBe(createHash('sha256').update(recipe.code).digest('hex'));
    expect(evidence.engineVersion).toBe(recipe.engineVersion);
    expect(evidence.sampleManifestVersion).toBe(recipe.sampleManifestVersion);
    expect(evidence.checkedAt).toBe(recipe.validation.checkedAt);
    expect(evidence.bpm).toBe(120);
    expect(evidence.health.check.status).toBe('passed');
  }
});
