import { afterEach, expect, test, vi } from 'vitest';
import { mkdtemp, readFile, rm, writeFile, realpath } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.ts';
import { FixtureProvider } from './runs-fixture.ts';
// @ts-expect-error Standalone Node harness has no declaration file.
import { runEvaluation, createHttpDriver, createProductDriver, createFixtureBrowserDriver, summarize, summaryExitCode, readUiChecks, readUiHealth, readUiDuration, validateFixture } from '../scripts/music-evaluate.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixtures/music-requests.json', import.meta.url), 'utf8'));
const port = Number(process.env.ELMALI_TEST_PORT ?? 4318);
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { try { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); } finally { vi.unstubAllEnvs(); } });

test('browser production driver requires both exclusive grants and fixture preflight requires a provider', async () => {
  try {
    for (const [codex, audio] of [['0', '0'], ['1', '0'], ['0', '1']]) {
      vi.stubEnv('ELMALI_CODEX_EVAL', codex);
      vi.stubEnv('ELMALI_AUDIO_EVAL', audio);
      await expect(createProductDriver({})).rejects.toThrow('EXCLUSIVE_CODEX_AUDIO_GATE_REQUIRED');
    }
    await expect(createFixtureBrowserDriver({})).rejects.toThrow('FIXTURE_PROVIDER_REQUIRED');
  } finally { vi.unstubAllEnvs(); }
});

async function setup(behavior: 'success' | 'failed' | 'pending' = 'success') {
  const directory = await mkdtemp(join(tmpdir(), 'elmali-t15-fixture-'));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const provider = new FixtureProvider();
  const startTurn = provider.startTurn.bind(provider);
  provider.startTurn = async (input) => {
    const ids = await startTurn(input);
    const number = provider.starts;
    if (behavior !== 'pending') setTimeout(() => {
      const text = JSON.stringify({ code: `setcps(128/60/4); note("${number === 1 ? 'c2' : 'e2'}").s("sine").gain(0.2)`,
        explanation: behavior === 'failed' ? 'partial fixture output' : 'Explicit fixture response; not musical evaluation.', sourceIds: [], samples: [] });
      if (behavior === 'failed') for (const chunk of text.match(/.{1,7}/gs)!) {
        provider.emit({ type: 'delta', itemId: 'fixture-item', text: chunk }, ids.threadId, ids.turnId);
      }
      provider.emit(behavior === 'failed'
        ? { type: 'finished', status: 'failed', text, reason: 'RATE_LIMITED' }
        : { type: 'finished', status: 'completed', text }, ids.threadId, ids.turnId);
    }, 5);
    return ids;
  };
  const app = await createApp({ port, dataDir: join(directory, 'data'), provider });
  await app.listen({ host: '127.0.0.1', port });
  cleanups.push(() => app.close());
  const driver = await createHttpDriver({ origin: `http://127.0.0.1:${port}`, databasePath: join(directory, 'data/elmali.sqlite'), kind: 'fixture' });
  const options = { fixture: { ...fixture, cases: fixture.cases.slice(0, 1) }, directory, driver, modes: ['fast'], pollMs: 5, wallMs: 5000, requestMs: 1000 };
  return { options, driver, provider, directory };
}

test('completed phases resume without another generation and edit uses the accepted initial snapshot', async () => {
  const { options, provider } = await setup();
  const first = await runEvaluation(options);
  expect(Object.values(first.records).map((record: unknown) => (record as { status: string }).status)).toEqual(['completed', 'completed']);
  await runEvaluation(options);
  expect(provider.starts).toBe(2);
  expect(provider.turns.map(({ threadId, turnId }) => ({ threadId, turnId }))).toEqual([
    { threadId: 'thread', turnId: 'turn' }, { threadId: 'thread-2', turnId: 'turn-2' },
  ]);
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
  expect(failed.artifacts.events.filter((event: { type: string }) => event.type === 'message.delta')
    .map((event: { data: { delta: string } }) => event.data.delta).join('')).toBe('partial fixture output');
  expect(provider.starts).toBe(1);
  const summary = summarize(state, options.fixture, ['fast', 'standard']);
  expect(summary.generation.failed).toBe(1);
  expect(summary.remaining).toEqual(['detroit-techno:fast:edit', 'detroit-techno:standard:initial', 'detroit-techno:standard:edit']);
  await runEvaluation({ ...options, modes: ['fast', 'standard'] });
  expect(provider.starts).toBe(1);
  const resumed = await runEvaluation({ ...options, modes: ['fast', 'standard'], resumeAfterStop: true });
  expect(provider.starts).toBe(2);
  expect(resumed.records['detroit-techno:fast:initial'].runId).toBe(failed.runId);
  expect(resumed.stopHistory).toMatchObject([{ reason: 'RATE_LIMITED' }]);
});

test('remaining-only resume captures new record and attempt provenance without relabeling old records', async () => {
  const { options, driver, provider, directory } = await setup('failed');
  driver.provenance = { gitHead: 'old-source', model: null };
  const first = await runEvaluation({ ...options, modes: ['fast', 'standard'] });
  const old = first.records['detroit-techno:fast:initial'];
  expect(old.provenance).toEqual({ gitHead: 'old-source', model: null });
  expect(old.attempts[0].provenance).toEqual(old.provenance);
  delete old.provenance; delete old.attempts[0].provenance;
  await writeFile(join(directory, 'checkpoint.json'), JSON.stringify(first));
  driver.provenance.gitHead = 'new-source';
  const resumed = await runEvaluation({ ...options, modes: ['fast', 'standard'], resumeAfterStop: true });
  expect(provider.starts).toBe(2);
  expect(resumed.provenance.gitHead).toBe('old-source');
  expect(resumed.records['detroit-techno:fast:initial'].provenance).toBeUndefined();
  expect(resumed.records['detroit-techno:fast:initial'].attempts[0].provenance).toBeUndefined();
  expect(resumed.records['detroit-techno:fast:edit'].provenance.gitHead).toBe('new-source');
  const next = resumed.records['detroit-techno:standard:initial'];
  expect(next.provenance.gitHead).toBe('new-source');
  expect(next.attempts[0].provenance.gitHead).toBe('new-source');
  const listening = JSON.parse(await readFile(join(directory, 'listening-package.json'), 'utf8'));
  expect(listening.requests.find((record: { key: string }) => record.key === 'detroit-techno:fast:initial').provenance).toBeNull();
  expect(listening.requests.find((record: { key: string }) => record.key === 'detroit-techno:standard:initial').provenance.gitHead).toBe('new-source');
  driver.provenance.gitHead = 'later-source';
  expect(next.provenance.gitHead).toBe('new-source');
  expect(next.attempts[0].provenance.gitHead).toBe('new-source');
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

function syntheticSummary(kind = 'product', source = 'chromium_ui') {
  const item = fixture.cases[0];
  return summarize({ kind, modes: ['fast'], records: Object.fromEntries(['initial', 'edit'].map(phase => [
    `${item.id}:fast:${phase}`, { caseId: item.id, mode: 'fast', phase, status: 'completed', validation: { source,
      checks: Object.fromEntries(['syntax', 'runtime', 'sample', 'audioHealth'].map(key => [key, { status: 'passed' }])),
      requestChecks: { tempo: { status: 'passed' }, duration: { status: 'passed' }, preserveLayers: { status: 'not_run' } },
    } },
  ])) }, { ...fixture, cases: [item] });
}

const requiredChecks = [
  ['technical', 'syntax'], ['technical', 'runtime'], ['technical', 'sample'], ['technical', 'audioHealth'],
  ['requestConstraints', 'tempo'], ['requestConstraints', 'duration'],
];

// Synthetic product-policy inputs over FixtureProvider; never real browser/audio evidence.
function productPolicy(driver: { kind: string; inspect: (input: { record: { accepted: { codeHash: string } } }) => Promise<unknown> }) {
  vi.stubEnv('ELMALI_CODEX_EVAL', '1'); vi.stubEnv('ELMALI_AUDIO_EVAL', '1');
  driver.kind = 'product';
  driver.inspect = async ({ record }) => ({ source: 'chromium_ui', codeHash: record.accepted.codeHash,
    ...fixture.inventory,
    checks: Object.fromEntries(['syntax', 'runtime', 'sample', 'audioHealth'].map(key => [key, { status: 'passed' }])),
    requestChecks: { tempo: { status: 'passed' }, duration: { status: 'passed' }, preserveLayers: { status: 'not_run' } },
  });
}

test.each(['failed', 'cancelled'] as const)('product policy stops at first %s run, preserves evidence and never retries it', async status => {
  const { options, driver, provider, directory } = await setup('pending');
  productPolicy(driver);
  const start = provider.startTurn.bind(provider);
  provider.startTurn = async input => {
    const ids = await start(input);
    setTimeout(() => provider.emit({ type: 'finished', status, text: '', reason: 'BUDGET_EXCEEDED' }, ids.threadId, ids.turnId), 5);
    return ids;
  };
  let closed = 0; driver.close = async () => { closed++; };
  const state = await runEvaluation({ ...options, fixture, modes: ['fast', 'standard'] });
  expect(provider.starts).toBe(1);
  expect(closed).toBe(1);
  expect(state.stop).toBe('BUDGET_EXCEEDED');
  const failed = state.records['detroit-techno:fast:initial'];
  expect(failed.status).toBe(status);
  expect(failed.attempts).toHaveLength(1);
  expect(failed.artifacts.events.some((event: { type: string }) => event.type === 'run.finished')).toBe(true);
  const persisted = JSON.parse(await readFile(join(directory, 'checkpoint.json'), 'utf8'));
  expect(persisted.records['detroit-techno:fast:initial']).toEqual(failed);
  const summary = JSON.parse(await readFile(join(directory, 'summary.json'), 'utf8'));
  expect(summary.requestedPhases).toBe(40); expect(summary.remaining).toHaveLength(39);
  await runEvaluation({ ...options, fixture, modes: ['fast', 'standard'] });
  expect(provider.starts).toBe(1);
  await runEvaluation({ ...options, fixture, modes: ['fast', 'standard'], resumeAfterStop: true });
  expect(provider.starts).toBe(2);
  const resumed = JSON.parse(await readFile(join(directory, 'checkpoint.json'), 'utf8'));
  expect(resumed.records['detroit-techno:fast:initial']).toEqual(failed);
  expect(resumed.stopHistory).toMatchObject([{ reason: 'BUDGET_EXCEEDED' }]);
});

test.each(requiredChecks.flatMap(([group, key]) => ['failed', 'unavailable', 'not_run', 'waiting_audio', 'stale', 'missing'].map(status => [group, key, status])))(
  'product policy stops at adverse %s.%s=%s with accepted code and checks preserved', async (group, key, status) => {
    const { options, driver, provider, directory } = await setup();
    productPolicy(driver);
    const inspect = driver.inspect;
    driver.inspect = async (input: unknown) => {
      const validation = await inspect(input);
      if (status === 'missing') delete validation[group === 'technical' ? 'checks' : 'requestChecks'][key];
      else validation[group === 'technical' ? 'checks' : 'requestChecks'][key].status = status;
      return validation;
    };
    let closed = 0; driver.close = async () => { closed++; };
    // This matrix tests check policy, not one-second HTTP/SQLite latency. The separate deadline test retains its 80ms bound.
    const state = await runEvaluation({ ...options, requestMs: 4000, fixture, modes: ['fast', 'standard'] });
    expect(provider.starts).toBe(1); expect(closed).toBe(1);
    expect(state.stop).toBe('EVALUATION_CHECK_FAILED');
    const record = state.records['detroit-techno:fast:initial'];
    expect(record.status).toBe('completed'); expect(record.accepted.code).toBe(record.proposal.candidateCode);
    expect(record.validation[group === 'technical' ? 'checks' : 'requestChecks'][key]?.status).toBe(status === 'missing' ? undefined : status);
    const persisted = JSON.parse(await readFile(join(directory, 'checkpoint.json'), 'utf8'));
    expect(persisted.records['detroit-techno:fast:initial']).toEqual(record);
    expect(JSON.parse(await readFile(join(directory, 'summary.json'), 'utf8')).remaining).toHaveLength(39);
    await runEvaluation({ ...options, fixture, modes: ['fast', 'standard'] });
    expect(provider.starts).toBe(1);
  });

test('product inspection error stops with accepted code and closes resources before later generation', async () => {
  const { options, driver, provider } = await setup();
  productPolicy(driver);
  driver.inspect = async () => { throw new Error('HARNESS_ERROR'); };
  let closed = 0; driver.close = async () => { closed++; };
  const state = await runEvaluation(options);
  expect(state.stop).toBe('HARNESS_ERROR'); expect(provider.starts).toBe(1); expect(closed).toBe(1);
  const record = state.records['detroit-techno:fast:initial'];
  expect(record.status).toBe('failed'); expect(record.accepted.code).toBe(record.proposal.candidateCode);
  expect(record.attempts).toHaveLength(1);
});

test('product policy allows pending preservation/listening and completed resume without duplicate calls', async () => {
  const { options, driver, provider } = await setup();
  productPolicy(driver);
  const state = await runEvaluation(options);
  expect(provider.starts).toBe(2); expect(state.stop).toBeUndefined();
  expect(summarize(state, options.fixture).listening).toBe('pending_human_listening');
  await runEvaluation(options);
  expect(provider.starts).toBe(2);
});

test.each(requiredChecks)('completion gate requires every phase of %s.%s to pass', (group, key) => {
  for (const status of ['not_run', 'waiting_audio', 'failed', 'stale', 'unavailable']) {
    const summary = syntheticSummary();
    summary[group][key].passed = 1;
    summary[group][key][status] = 1;
    expect(summaryExitCode(summary), status).toBe(1);
  }
});

test.each(requiredChecks)('completion gate rejects missing %s.%s evidence', (group, key) => {
  const summary = syntheticSummary();
  delete summary[group][key];
  expect(summaryExitCode(summary)).toBe(1);
});

test('completed product summary allows visible pending preservation and human listening', () => {
  const summary = syntheticSummary();
  expect(summary.generation.completed).toBe(2);
  expect(summary.requestConstraints.preserveLayers.not_run).toBe(2);
  expect(summary.listening).toBe('pending_human_listening');
  expect(summary.qualityClaim).toBeNull();
  expect(summaryExitCode(summary)).toBe(0);
  summary.requestConstraints.preserveLayers = { failed: 1, not_run: 1 };
  expect(summaryExitCode(summary)).toBe(1);
});

test('synthetic fixture or non-UI evidence never counts as passed audio or live acceptance', () => {
  for (const summary of [syntheticSummary('fixture'), syntheticSummary('product', 'fixture')]) {
    expect(summary.generation.completed).toBe(2);
    expect(summary.technical.audioHealth).toMatchObject({ passed: 0, not_run: 2 });
    expect(summaryExitCode(summary)).toBe(1);
  }
});

test('completion gate rejects incomplete generation and stopped or empty evaluations', () => {
  const remaining = syntheticSummary(); remaining.remaining.push('unattempted');
  expect(summaryExitCode(remaining)).toBe(1);
  for (const status of ['failed', 'cancelled', 'interrupted', 'blocked']) {
    const summary = syntheticSummary(); summary.generation.completed = 1; summary.generation[status] = 1;
    expect(summaryExitCode(summary), status).toBe(1);
  }
  const stopped = syntheticSummary(); stopped.stop = 'CLEANUP_UNCONFIRMED';
  expect(summaryExitCode(stopped)).toBe(1);
  const empty = syntheticSummary(); empty.requestedPhases = 0; empty.generation.completed = 0;
  expect(summaryExitCode(empty)).toBe(1);
});

test('resume recovers committed generation and decision receipts after interrupted checkpoint bookkeeping', async () => {
  const { options, provider, directory } = await setup();
  const state = await runEvaluation(options);
  const edit = state.records['detroit-techno:fast:edit'];
  edit.status = 'running'; delete edit.runId; delete edit.accepted;
  await writeFile(join(directory, 'checkpoint.json'), JSON.stringify(state));
  const resumed = await runEvaluation(options);
  expect(provider.starts).toBe(2);
  expect(resumed.records['detroit-techno:fast:edit'].reason).toBeUndefined();
  expect(resumed.records['detroit-techno:fast:edit'].status).toBe('completed');
  expect(resumed.records['detroit-techno:fast:edit'].accepted.version).toBe(2);
});

test('fixture identity mismatch and malformed input cannot start more calls', async () => {
  const { options, provider } = await setup();
  await runEvaluation(options);
  await expect(runEvaluation({ ...options, fixture: { ...options.fixture, version: 'different-fixture' } })).rejects.toThrow('CHECKPOINT_IDENTITY_MISMATCH');
  expect(provider.starts).toBe(2);
  expect(() => validateFixture({ ...fixture, cases: [{ ...fixture.cases[0], meter: '7/8' }] })).toThrow('INVALID_FIXTURE');
});

test('lost generation HTTP response still records and cancels exactly the run in its SQLite receipt', async () => {
  const { options, driver, provider } = await setup('pending');
  const call = driver.call;
  driver.call = async (...args: unknown[]) => {
    const response = await call(...args);
    if (String(args[0]).endsWith('/runs')) throw new Error('CONNECTION_FAILED');
    return response;
  };
  const state = await runEvaluation(options);
  const initial = state.records['detroit-techno:fast:initial'];
  expect(initial.status).toBe('failed'); expect(initial.reason).toBe('CONNECTION_FAILED');
  expect(initial.runId).toBe(initial.cleanup.run.id);
  expect(initial.cleanup.run.status).toBe('cancelled');
  expect(provider.cancelled).toEqual(['thread']); expect(provider.starts).toBe(1);
  expect(state.stop).toBe('CONNECTION_FAILED');
});

test('UI response parser retains not_run and requires a complete measured health window', () => {
  const checks = readUiChecks(['Sözdizimi: Geçti', 'Motor: Geçti', 'Sample: Geçti', 'Kaynak ses sağlığı: Çalıştırılmadı']);
  expect(checks.audioHealth.status).toBe('not_run');
  expect(readUiHealth('Gerçek kaynak çıkışı: peak 0.1000 · RMS 0.0500 · clipping 0/100 · 0.50 s. Geçti.')).toBeNull();
  expect(readUiHealth('Gerçek kaynak çıkışı: peak 0.1000 · RMS 0.0500 · clipping 0/358400 · 4.06 s. Geçti.')).toMatchObject({ sampleCount: 358400, measuredSeconds: 4.06, status: 'passed' });
  expect(readUiHealth('syntax passed')).toBeNull();
  expect(readUiDuration('76,00 s', 75, 120)).toMatchObject({ status: 'passed', observedSeconds: 76 });
  expect(readUiDuration('91.00 s', 90, 120).status).toBe('failed');
  expect(readUiDuration(null, 75, 120)).toMatchObject({ status: 'not_run', observedSeconds: null });
});

test('CLI plan stays offline even with gates set and run refuses missing exclusive gates', () => {
  const script = new URL('../scripts/music-evaluate.mjs', import.meta.url).pathname;
  const plan = spawnSync(process.execPath, [script, '--plan'], { encoding: 'utf8', env: { ...process.env, ELMALI_CODEX_EVAL: '1', ELMALI_AUDIO_EVAL: '1' } });
  expect(plan.status).toBe(0);
  expect(JSON.parse(plan.stdout)).toMatchObject({ codeGeneration: 'not_run', audio: 'not_run', listening: 'pending_human_listening' });
  const denied = spawnSync(process.execPath, [script, '--run'], { encoding: 'utf8', env: { ...process.env, ELMALI_CODEX_EVAL: '0', ELMALI_AUDIO_EVAL: '0' } });
  expect(denied.status).toBe(1);
  expect(denied.stderr).toContain('EXCLUSIVE_CODEX_AUDIO_GATE_REQUIRED');
});

test('CLI duplicate resume cannot open product SQLite while an owned evaluation lock exists', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'elmali-t15-lock-')));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'owned-session.json'), JSON.stringify({ version: 1, kind: 'product', port: 4318, dataDir: join(directory, 'data') }));
  const lock = JSON.stringify({ pid: process.pid, directory, port: 4318 });
  await writeFile(join(directory, 'evaluation.lock'), lock);
  const script = new URL('../scripts/music-evaluate.mjs', import.meta.url).pathname;
  const duplicate = spawnSync(process.execPath, [script, '--resume', directory], { encoding: 'utf8', env: { ...process.env, ELMALI_CODEX_EVAL: '1', ELMALI_AUDIO_EVAL: '1' } });
  expect(duplicate.status).toBe(1); expect(duplicate.stderr).toContain('EEXIST');
  expect(await readFile(join(directory, 'evaluation.lock'), 'utf8')).toBe(lock);
  await expect(readFile(join(directory, 'data/elmali.sqlite'))).rejects.toMatchObject({ code: 'ENOENT' });
});
