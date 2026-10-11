import { afterEach, expect, it } from 'vitest';
import { runsFixture, candidate } from '../tests/runs-fixture.ts';
import { createResearch } from './research.ts';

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
