import { afterEach, expect, test } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.ts';
import { FixtureProvider } from './runs-fixture.ts';
// @ts-expect-error Standalone Node harness has no declaration file.
import { runEvaluation, createHttpDriver, summarize } from '../scripts/music-evaluate.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixtures/music-requests.json', import.meta.url), 'utf8'));
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });

async function setup(behavior: 'success' | 'failed' | 'pending' = 'success') {
  const directory = await mkdtemp(join(tmpdir(), 'elmali-t15-fixture-'));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const provider = new FixtureProvider();
  provider.startTurn = async (input) => {
    provider.starts++; provider.prompts.push(input.input);
    const number = provider.starts;
    if (behavior !== 'pending') setTimeout(() => {
      if (behavior === 'failed') provider.emit({ type: 'delta', itemId: 'fixture-item', text: 'partial fixture output' });
      provider.emit(behavior === 'failed'
        ? { type: 'finished', status: 'failed', text: 'partial fixture output', reason: 'RATE_LIMITED' }
        : { type: 'finished', status: 'completed', text: JSON.stringify({ code: `setcps(128/60/4); note("${number === 1 ? 'c2' : 'e2'}").s("sine").gain(0.2)`, explanation: 'Explicit fixture response; not musical evaluation.', sourceIds: [], samples: [] }) });
    }, 5);
    return { threadId: 'thread', turnId: 'turn' };
  };
  const app = await createApp({ port: 4318, dataDir: join(directory, 'data'), provider });
  await app.listen({ host: '127.0.0.1', port: 4318 });
  cleanups.push(() => app.close());
  const driver = await createHttpDriver({ origin: 'http://127.0.0.1:4318', databasePath: join(directory, 'data/elmali.sqlite'), kind: 'fixture' });
  const options = { fixture: { ...fixture, cases: fixture.cases.slice(0, 1) }, directory, driver, modes: ['fast'], pollMs: 5, wallMs: 5000, requestMs: 1000 };
  return { options, driver, provider, directory };
}

test('completed phases resume without another generation and edit uses the accepted initial snapshot', async () => {
  const { options, provider } = await setup();
  const first = await runEvaluation(options);
  expect(Object.values(first.records).map((record: unknown) => (record as { status: string }).status)).toEqual(['completed', 'completed']);
  await runEvaluation(options);
  expect(provider.starts).toBe(2);
  const initial = first.records['detroit-techno:fast:initial'];
  const edit = first.records['detroit-techno:fast:edit'];
  expect(edit.run.inputSnapshot).toMatchObject({ code: initial.accepted.code, codeHash: initial.accepted.codeHash, draftVersion: initial.accepted.version });
  expect(initial.accepted.code).toBe(initial.proposal.candidateCode);
  expect(edit.accepted.version).toBe(initial.accepted.version + 1);
  expect(edit.artifacts.events.some((event: { type: string }) => event.type === 'run.finished')).toBe(true);
});

test('deadline records a terminal failure and cancels the owned active run before driver cleanup', async () => {
  const { options, provider, driver } = await setup('pending');
  let closed = 0;
  driver.close = async () => { closed++; };
  const state = await runEvaluation({ ...options, requestMs: 80 });
  const initial = state.records['detroit-techno:fast:initial'];
  expect(initial.status).toBe('failed');
  expect(provider.cancelled).toEqual(['thread']);
  expect(initial.cleanup.run.status).toBe('cancelled');
  expect(closed).toBe(1);
  await runEvaluation({ ...options, requestMs: 80 });
  expect(provider.starts).toBe(1);
});

test('rate blocker stops the remaining suite and retains partial output without a success or retry', async () => {
  const { options, provider } = await setup('failed');
  const state = await runEvaluation({ ...options, modes: ['fast', 'standard'] });
  const failed = state.records['detroit-techno:fast:initial'];
  expect(failed.reason).toBe('RATE_LIMITED');
  expect(failed.outputs.at(-1).messages.some((message: { content: string }) => message.content === 'partial fixture output')).toBe(true);
  expect(provider.starts).toBe(1);
  const summary = summarize(state, options.fixture, ['fast', 'standard']);
  expect(summary.generation.failed).toBe(1);
  expect(summary.remaining).toEqual(['detroit-techno:fast:edit', 'detroit-techno:standard:initial', 'detroit-techno:standard:edit']);
});

test('summary separates completion, not_run checks, latency observations and pending listening', async () => {
  const { options } = await setup();
  const state = await runEvaluation(options);
  const summary = summarize(state, options.fixture, ['fast']);
  expect(summary.generation.completed).toBe(2);
  expect(summary.technical.syntax).toMatchObject({ passed: 0, not_run: 2 });
  expect(summary.technical.audioHealth).toMatchObject({ passed: 0, not_run: 2 });
  expect(summary.listening).toBe('pending_human_listening');
  expect(summary.latency.targetsGuaranteed).toBe(false);
  expect(summary.genreCoverage[0]).toMatchObject({ genre: 'Detroit techno', musicalJudgment: 'pending' });
});
