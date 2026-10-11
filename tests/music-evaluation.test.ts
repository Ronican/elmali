import { afterEach, expect, test } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.ts';
import { FixtureProvider } from './runs-fixture.ts';
// @ts-expect-error Standalone Node harness has no declaration file.
import { runEvaluation, createHttpDriver } from '../scripts/music-evaluate.mjs';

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
    if (behavior !== 'pending') setTimeout(() => provider.emit(behavior === 'failed'
      ? { type: 'finished', status: 'failed', text: 'partial fixture output', reason: 'RATE_LIMITED' }
      : { type: 'finished', status: 'completed', text: JSON.stringify({ code: `setcps(128/60/4); note("${number === 1 ? 'c2' : 'e2'}").s("sine").gain(0.2)`, explanation: 'Explicit fixture response; not musical evaluation.', sourceIds: [], samples: [] }) }), 5);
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
