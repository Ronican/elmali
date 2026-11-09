import { afterEach, expect, it } from 'vitest';
import { runsFixture, candidate } from '../tests/runs-fixture.ts';
import { createResearch } from './research.ts';
import { createKnowledge } from './knowledge.ts';
import { createStore } from './store.ts';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of cleanups.splice(0).reverse()) await close(); });
it('missing Standard local knowledge uses bounded public service and actual researcher then review threads', async () => {
  let calls = 0;
  const researchService = createResearch({ get: async url => {
    calls++;
    if (url.searchParams.get('action') === 'opensearch') return { status: 200, headers: { 'content-type': 'application/json' },
      body: JSON.stringify(['unknown style', ['Unknown style'], [], ['https://en.wikipedia.org/wiki/Unknown_style']]) };
    return { status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: { pages: { '1': { extract: 'Synthetic fixture source excerpt, no musical quality claim.' } } } }) };
  } });
  const f = await runsFixture(undefined, { researchService }); cleanups.push(() => f.close());
  const response = await f.start({ mode: 'standard', message: 'unknown style' }); const id = response.json().runId;
  expect(calls).toBe(2);
  expect(f.provider.prompts[0]).toContain('source researcher');
  const researchId = f.service.state.get(id).providerIds.childThreadIds![0];
  const opened = f.product.knowledge.snapshot().sources.filter(source => source.id.startsWith('research-'));
  expect(opened).toHaveLength(1); expect(opened[0].status).toBe('sourced');
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ summary: 'Only one opened source; local recipe missing.', sourceIds: opened.map(source => source.id) }) }, researchId);
  await new Promise(resolve => setImmediate(resolve));
  expect(f.provider.turns[1].threadId).toBe('thread');
  f.provider.emit({ type: 'finished', status: 'completed', text: JSON.stringify({ ...JSON.parse(candidate), sourceIds: opened.map(source => source.id) }) });
  await new Promise(resolve => setImmediate(resolve));
  const reviewId = f.service.state.get(id).providerIds.childThreadIds![1];
  const reviewInput = JSON.parse(f.provider.prompts.at(-1)!);
  expect(reviewInput.musicalReview).toMatchObject({ version: 'elmali-music-review-v1', scope: 'code-and-plan-only; no listening or aesthetic score' });
  expect(reviewInput.musicalReview.rubric.join(' ')).toContain('concrete code/request violations');
  f.provider.emit({ type: 'finished', status: 'completed', text: '{"summary":"Constraints checked; listening remains pending.","issues":[]}' }, reviewId);
  await new Promise(resolve => setImmediate(resolve));
  expect(f.service.state.get(id).status).toBe('completed');
  expect(f.service.state.get(id).providerIds.childThreadIds).toHaveLength(2);
  expect(f.provider.starts).toBe(3);
  const composition = JSON.parse(f.provider.prompts[1]).composition;
  expect(composition.research).toMatchObject({ searches: 1, opens: 1 });
  expect(f.store.getProject(f.projectId).draft.version).toBe(0);
});
it('Fast never calls research and offline Standard keeps missing evidence explicit', async () => {
  let calls = 0; const researchService = createResearch({ get: async () => { calls++; throw new Error('fixture offline'); } });
  const f = await runsFixture(undefined, { researchService }); cleanups.push(() => f.close());
  const first = await f.start({ message: 'unknown style' }); expect(calls).toBe(0);
  await f.service.cancel(first.json().runId, { commandId: 'cancel-fast' });
  await f.start({ commandId: 'standard', message: 'unknown style', mode: 'standard' });
  expect(calls).toBe(2);
  expect(JSON.parse(f.provider.prompts.at(-1)!).composition.gaps.join()).toContain('unavailable');
  expect(f.provider.threadCount).toBe(2);
});
it('production preparation charges at most2 searches and4 opens and persists only actual public provenance', async () => {
  let calls = 0;
  const researchService = createResearch({ get: async url => {
    calls++;
    if (url.searchParams.get('action') === 'opensearch') return { status: 503, headers: {}, body: 'fixture unavailable' };
    if (url.pathname.includes('/search/title')) return { status: 200, headers: {}, body: JSON.stringify({ pages: Array.from({ length: 4 }, (_, index) => ({ title: `Unknown style ${index}`, key: `Unknown_style_${index}` })) }) };
    return { status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: { pages: { '1': { extract: 'Synthetic opened fixture evidence.' } } } }) };
  } });
  const f = await runsFixture(undefined, { researchService }); cleanups.push(() => f.close());
  const start = await f.start({ mode: 'standard', message: 'unknown style' });
  const run = f.service.state.get(start.json().runId);
  expect(calls).toBe(6); expect(run.composition!.research).toMatchObject({ searches: 2, opens: 4 });
  expect(f.product.knowledge.snapshot().sources.filter(source => source.id.startsWith('research-'))).toHaveLength(4);
  expect(run.providerIds.childThreadIds).toHaveLength(1);
  await f.service.cancel(run.id, { commandId: 'cancel-source-budget' });
  expect(f.store.getProject(f.projectId).proposals).toHaveLength(0);
});

it('a discovery candidate that later opens successfully persists its evidence and sourced status in SQLite', async () => {
  let canOpen = false;
  const researchService = createResearch({ now: () => '2026-10-11T00:00:00Z', get: async url => {
    if (url.searchParams.get('action') === 'opensearch') return { status: 200, headers: { 'content-type': 'application/json' },
      body: JSON.stringify(['unknown style', ['Unknown style'], [], ['https://en.wikipedia.org/wiki/Unknown_style']]) };
    if (!canOpen) return { status: 503, headers: {}, body: 'fixture unavailable' };
    return { status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: { pages: { '1': { extract: 'Newly opened fixture source evidence.' } } } }) };
  } });
  const f = await runsFixture(undefined, { researchService }); cleanups.push(() => f.close());
  const first = (await f.start({ mode: 'standard', message: 'unknown style' })).json().runId;
  const discovered = f.product.knowledge.snapshot().sources.find(source => source.id.startsWith('research-'))!;
  expect(discovered).toMatchObject({ status: 'candidate', evidence: 'Discovery only; source not yet opened or checked.' });
  await f.service.cancel(first, { commandId: 'cancel-first' }); canOpen = true;
  const second = (await f.start({ commandId: 'second', mode: 'standard', message: 'unknown style' })).json().runId;
  const opened = f.service.state.get(second).composition!.research!.sources[0];
  expect(opened).toMatchObject({ id: discovered.id, url: discovered.url, status: 'sourced' });
  expect(opened.evidence).toContain('Newly opened');
  const persisted = f.product.knowledge.snapshot().sources.find(source => source.id === opened.id)!;
  expect(persisted.evidence).toBe(opened.evidence); expect(persisted.status).toBe('sourced');
  const reopened = createStore({ dataDir: f.dataDir });
  try { expect(createKnowledge(reopened).snapshot().sources.find(source => source.id === opened.id)).toEqual(persisted); }
  finally { reopened.close(); }
});

it.each(['stale', 'rejected', 'sourced', 'divergent-candidate', 'different-url'] as const)(
  'successful research open preserves the existing %s source record', async kind => {
    let canOpen = false;
    const researchService = createResearch({ now: () => '2026-10-11T00:00:00Z', get: async url => {
      if (url.searchParams.get('action') === 'opensearch') return { status: 200, headers: { 'content-type': 'application/json' },
        body: JSON.stringify(['unknown style', ['Unknown style'], [], ['https://en.wikipedia.org/wiki/Unknown_style']]) };
      if (!canOpen) return { status: 503, headers: {}, body: 'fixture unavailable' };
      return { status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: { pages: { '1': { extract: 'Newly opened fixture excerpt.' } } } }) };
    } });
    const discovery = (await researchService.run({ mode: 'standard', enabled: true, query: 'unknown style' })).discoveries[0];
    const f = await runsFixture(undefined, { researchService }); cleanups.push(() => f.close());
    const seeded = { ...discovery };
    if (kind === 'divergent-candidate' || kind === 'sourced') seeded.evidence = 'Existing divergent evidence to preserve.';
    if (kind === 'different-url') seeded.url = 'https://en.wikipedia.org/wiki/Another_style';
    f.product.knowledge.upsert({ version: 'existing-research', sources: [seeded], cards: [], recipes: [] });
    if (kind === 'stale' || kind === 'rejected') f.product.knowledge.markSource(seeded.id, kind, 'Owner quarantine.');
    if (kind === 'sourced') f.product.knowledge.promoteSource(seeded.id);
    const before = f.product.knowledge.snapshot(); canOpen = true;
    const id = (await f.start({ mode: 'standard', message: 'unknown style' })).json().runId;
    expect(f.service.state.get(id).composition!.research!.sources[0]).toMatchObject({ id: discovery.id, status: 'sourced' });
    expect(f.service.state.get(id).status).toBe('running');
    expect(f.product.knowledge.snapshot()).toEqual(before);
  },
);
