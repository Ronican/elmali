import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createStore } from './store.ts';
import { loadProductContext } from './product-context.ts';

it('loads reviewed packaged catalog and exact T09 evidence idempotently without deleting learned records', () => {
  const dir = mkdtempSync(join(tmpdir(), 'elmali-product-context-'));
  const store = createStore({ dataDir: dir });
  try {
    const first = loadProductContext(store);
    expect(first.knowledge.snapshot().cards.length).toBeGreaterThan(10);
    expect(first.knowledge.snapshot().recipes.filter(recipe => recipe.status === 'runtime_verified')).toHaveLength(5);
    const before = first.knowledge.snapshot();
    first.knowledge.markSource(before.sources[0].id, 'rejected', 'withdrawn by owner');
    loadProductContext(store);
    expect(first.knowledge.snapshot().sources.find(source => source.id === before.sources[0].id)?.status).toBe('rejected');
    expect(first.knowledge.snapshot().cards).toHaveLength(before.cards.length);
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
