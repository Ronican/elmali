import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFile, writeFile, rename, mkdir, mkdtemp, realpath, lstat, open, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

export const hashCode = code => createHash('sha256').update(code, 'utf8').digest('hex');

export function readArtifacts(databasePath, projectId, runId) {
  const db = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const events = db.prepare('SELECT * FROM events WHERE projectId = ? AND runId = ? ORDER BY seq').all(projectId, runId)
      .map(row => ({ ...row, data: JSON.parse(row.data) }));
    return { events, schemaVersion: db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get().version };
  } finally { db.close(); }
}

// Local disposable session only; never reads user auth files or an existing browser profile.
export async function createHttpDriver({ origin, databasePath, kind, request, inspect, close }) {
  const port = kind === 'fixture' ? Number(process.env.ELMALI_TEST_PORT ?? 4318) : 4318;
  if ((origin !== 'http://127.0.0.1:4318' && origin !== `http://127.0.0.1:${port}`) || !['fixture', 'product'].includes(kind)) throw new Error('ISOLATED_DRIVER_REQUIRED');
  if (kind === 'product' && (process.env.ELMALI_CODEX_EVAL !== '1' || process.env.ELMALI_AUDIO_EVAL !== '1')) throw new Error('EXCLUSIVE_CODEX_AUDIO_GATE_REQUIRED');
  let cookie;
  const send = request ?? (async (path, options) => {
    const response = await fetch(origin + path, { ...options, headers: { ...options.headers, ...(cookie ? { cookie } : {}) } })
      .catch(() => { throw Object.assign(new Error('CONNECTION_FAILED'), { code: 'CONNECTION_FAILED' }); });
    if (path === '/api/session') cookie = response.headers.get('set-cookie')?.split(';')[0];
    return { ok: response.ok, status: response.status, body: await response.json() };
  });
  const bootstrap = await send('/api/session', { headers: { origin }, signal: AbortSignal.timeout(5000) });
  if (!bootstrap.ok) throw new Error('AUTH_REQUIRED');
  const csrf = bootstrap.body.csrfToken;
  return {
    kind, databasePath,
    prepare: async () => ({}),
    async call(path, body, signal, method = body ? 'POST' : 'GET') {
      const response = await send(path, { method, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(5000)]) : AbortSignal.timeout(5000),
        headers: { origin, 'content-type': 'application/json', 'x-csrf-token': csrf }, ...(body ? { body: JSON.stringify(body) } : {}) });
      if (!response.ok) throw Object.assign(new Error(response.body.error?.code ?? 'HTTP_ERROR'), { code: response.body.error?.code ?? 'HTTP_ERROR', httpStatus: response.status });
      return response.body;
    },
    artifacts: (projectId, runId) => readArtifacts(databasePath, projectId, runId),
    receipt(commandId) {
      const db = new DatabaseSync(databasePath, { readOnly: true });
      try { const row = db.prepare('SELECT result FROM commands WHERE id = ?').get(commandId); return row ? JSON.parse(row.result) : null; }
      finally { db.close(); }
    },
    inspect: inspect ?? (async () => ({ source: 'fixture', checks: Object.fromEntries(['syntax', 'runtime', 'sample', 'audioHealth'].map(key => [key, { status: 'not_run' }])), health: null })),
    close: close ?? (async () => {}),
  };
}

const terminal = new Set(['completed', 'failed', 'cancelled', 'interrupted']);
const notRun = () => Object.fromEntries(['syntax', 'runtime', 'sample', 'audioHealth'].map(key => [key, { status: 'not_run' }]));
const keyFor = (item, mode, phase) => `${item.id}:${mode}:${phase}`;

const jobsFor = (fixture, modes) => modes.flatMap(mode => fixture.cases.flatMap(item => ['initial', 'edit'].map(phase => ({ item, mode, phase, key: keyFor(item, mode, phase) }))));
const blockers = new Set(['AUTH_REQUIRED', 'RATE_LIMITED', 'PROVIDER_UNAVAILABLE', 'CONNECTION_FAILED', 'EVALUATION_WALL_LIMIT', 'USER_STOP', 'CLEANUP_UNCONFIRMED', 'UI_RUNTIME_BRIDGE_UNAVAILABLE']);
const reasonFor = error => /^[A-Z][A-Z_]+$/.test(error.code ?? error.message) ? (error.code ?? error.message) : 'HARNESS_ERROR';

export function summarize(state, fixture, modes = state.modes) {
  const records = Object.values(state.records);
  const statuses = ['not_run', 'waiting_audio', 'passed', 'failed', 'stale', 'unavailable'];
  const technical = Object.fromEntries(Object.keys(notRun()).map(check => [check, Object.fromEntries(statuses.map(status => [status, 0]))]));
  const requestConstraints = Object.fromEntries(['tempo', 'duration', 'preserveLayers'].map(check => [check, Object.fromEntries(statuses.map(status => [status, 0]))]));
  for (const record of records) for (const check of Object.keys(technical)) {
    let status = record.validation?.checks?.[check]?.status ?? 'not_run';
    if (status === 'passed' && (state.kind !== 'product' || record.validation?.source !== 'chromium_ui')) status = 'not_run';
    technical[check][statuses.includes(status) ? status : 'unavailable']++;
  }
  for (const record of records) for (const check of Object.keys(requestConstraints)) {
    let status = record.validation?.requestChecks?.[check]?.status ?? 'not_run';
    if (status === 'passed' && (state.kind !== 'product' || record.validation?.source !== 'chromium_ui')) status = 'not_run';
    requestConstraints[check][statuses.includes(status) ? status : 'unavailable']++;
  }
  return {
    kind: state.kind, requestedPhases: jobsFor(fixture, modes).length,
    generation: Object.fromEntries(['completed', 'failed', 'cancelled', 'interrupted', 'blocked'].map(status => [status, records.filter(record => record.status === status).length])),
    technical, requestConstraints, stop: state.stop ?? null,
    remaining: jobsFor(fixture, modes).filter(job => !terminal.has(state.records[job.key]?.status)).map(job => job.key),
    latency: { targetsGuaranteed: false, targetsSeconds: { fast: [30, 60], standard: [60, 180] },
      observations: records.filter(record => record.timing).map(record => ({ caseId: record.caseId, mode: record.mode, phase: record.phase, status: record.status, ...record.timing })) },
    genreCoverage: fixture.cases.map(item => ({ genre: item.genre, family: item.family, musicalJudgment: 'pending',
      requests: records.filter(record => record.caseId === item.id).map(record => ({ mode: record.mode, phase: record.phase, status: record.status })) })),
    listening: 'pending_human_listening', qualityClaim: null,
  };
}

export function summaryExitCode(summary) {
  const required = [...Object.keys(notRun()).map(key => summary.technical[key]),
    ...['tempo', 'duration'].map(key => summary.requestConstraints[key])];
  return summary.kind !== 'product' || !summary.requestedPhases || summary.stop || summary.generation.completed !== summary.requestedPhases ||
    summary.remaining.length || summary.generation.failed || summary.generation.cancelled || summary.generation.interrupted ||
    required.some(check => check?.passed !== summary.requestedPhases) ||
    [...Object.values(summary.technical), ...Object.values(summary.requestConstraints)].some(check => check.failed || check.stale || check.unavailable) ? 1 : 0;
}

function timing(record) {
  const totalMs = Date.now() - record.startedAt;
  let waitingMs = 0; let since;
  for (const event of record.artifacts?.events ?? []) {
    const at = Date.parse(event.at);
    const status = event.type === 'input.requested' ? 'waiting_input' : event.type === 'run.finished' ? event.data.status : event.type === 'task.updated' ? event.data.status : null;
    if (status && status !== 'waiting_input' && since !== undefined) { waitingMs += at - since; since = undefined; }
    if (status === 'waiting_input' && since === undefined) since = at;
  }
  if (since !== undefined) waitingMs += Date.now() - since;
  const metrics = record.run?.metrics;
  const measured = metrics && [metrics.wallMs, metrics.waitingMs, metrics.activeMs].every(value => Number.isFinite(value) && value >= 0);
  return { totalMs, waitingMs: measured ? metrics.waitingMs : waitingMs, activeMs: measured ? metrics.activeMs : Math.max(0, totalMs - waitingMs),
    providerMetrics: measured ? metrics : null, providerMetricsStatus: measured ? 'measured' : 'not_measured',
    basis: measured ? 'runner total includes HTTP/browser readiness; server Run.metrics separates waiting/active' : 'runner wall elapsed; observed waiting intervals from persisted server events' };
}

async function writePackage(directory, state, fixture) {
  await save(join(directory, 'summary.json'), summarize(state, fixture));
  await save(join(directory, 'listening-package.json'), { fixtureVersion: fixture.version, inventory: state.inventory,
    provenance: state.provenance,
    listening: 'pending_human_listening', musicalJudgment: 'pending', kind: state.kind,
    requests: Object.entries(state.records).map(([key, record]) => ({ key, request: record.request, genre: record.genre, status: record.status, provenance: record.provenance ?? null,
      code: record.proposal?.candidateCode ?? null, codeHash: record.codeHash ?? null, sourceIds: record.sourceIds ?? [],
      engineVersion: record.engineVersion ?? null, sampleManifestVersion: record.sampleManifestVersion ?? null,
      input: record.input, accepted: record.accepted, outputs: record.outputs, artifacts: record.artifacts, validation: record.validation,
      reason: record.reason, run: record.run, timing: record.timing, attempts: record.attempts, repairChildOutcomes: record.repairChildOutcomes,
      preserve: fixture.cases.find(item => item.id === record.caseId).preserve,
      listeningQuestions: fixture.cases.find(item => item.id === record.caseId).listeningQuestions })) });
}

export function validateFixture(fixture) {
  if (!fixture?.version || !fixture.inventory?.engineVersion || !fixture.inventory?.sampleManifestVersion || !Array.isArray(fixture.cases) || !fixture.cases.length) throw new Error('INVALID_FIXTURE');
  const ids = new Set();
  for (const item of fixture.cases) {
    if (typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id) || ids.has(item.id) || typeof item.genre !== 'string' || !item.genre.trim() || !['techno', 'house'].includes(item.family) || item.meter !== '4/4' ||
      !Number.isFinite(item.bpm) || item.bpm < 40 || item.bpm > 240 || !Number.isFinite(item.durationSeconds) || item.durationSeconds < 30 || item.durationSeconds > 90 ||
      !['initial', 'edit'].every(phase => typeof item[phase] === 'string' && item[phase].trim() && Buffer.byteLength(item[phase]) <= 32 * 1024) ||
      !Array.isArray(item.preserve) || !item.preserve.length) throw new Error('INVALID_FIXTURE');
    ids.add(item.id);
  }
  return fixture;
}

async function save(path, value) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(value, null, 2), { mode: 0o600 });
  await rename(temporary, path);
}

export async function runEvaluation({ fixture, directory, driver, modes = ['fast', 'standard'], pollMs = 100, wallMs = 45 * 60_000, requestMs = 240_000, signal, resumeAfterStop = false }) {
  validateFixture(fixture);
  if (!driver || !['fixture', 'product'].includes(driver.kind) || !modes.length || new Set(modes).size !== modes.length || modes.some(mode => !['fast', 'standard'].includes(mode)) ||
    ![pollMs, wallMs, requestMs].every(value => Number.isFinite(value) && value > 0)) throw new Error('INVALID_EVALUATION');
  if (driver.kind === 'product' && (process.env.ELMALI_CODEX_EVAL !== '1' || process.env.ELMALI_AUDIO_EVAL !== '1')) throw new Error('EXCLUSIVE_CODEX_AUDIO_GATE_REQUIRED');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const path = join(directory, 'checkpoint.json');
  const identity = hashCode(JSON.stringify({ fixture, modes, kind: driver.kind, databasePath: driver.databasePath }));
  let state;
  try { state = JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  state ??= { version: 1, identity, kind: driver.kind, fixtureVersion: fixture.version, inventory: fixture.inventory, modes, records: {}, provenance: driver.provenance ?? { adapter: 'explicit fixture' } };
  if (state.identity !== identity) throw new Error('CHECKPOINT_IDENTITY_MISMATCH');
  if (state.stop && resumeAfterStop) {
    state.stopHistory ??= []; state.stopHistory.push({ reason: state.stop, resumedAt: new Date().toISOString() }); delete state.stop;
  }
  const bounded = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(wallMs)]);
  try {
    for (const { item, mode, phase, key } of jobsFor(fixture, modes)) {
      if (state.stop) break;
      if (bounded.aborted) { state.stop = signal?.aborted ? 'USER_STOP' : 'EVALUATION_WALL_LIMIT'; await save(path, state); break; }
      if (terminal.has(state.records[key]?.status) || state.records[key]?.status === 'blocked') continue;
      const initial = state.records[keyFor(item, mode, 'initial')];
      if (phase === 'edit' && initial?.status !== 'completed') {
        state.records[key] = { caseId: item.id, mode, phase, status: 'blocked', reason: 'INITIAL_NOT_ACCEPTED', provenance: structuredClone(driver.provenance ?? null), validation: { checks: notRun() } };
        await save(path, state); continue;
      }
      const record = state.records[key] ??= { caseId: item.id, genre: item.genre, mode, phase, request: item[phase],
        status: 'prepared', commands: { project: randomUUID(), generate: randomUUID(), accept: randomUUID(), cancel: randomUUID() },
        provenance: structuredClone(driver.provenance ?? null), attempts: [], outputs: [], validation: { checks: notRun(), health: null } };
      await save(path, state);
      const requestSignal = AbortSignal.any([bounded, AbortSignal.timeout(requestMs)]);
      try {
        if (!record.projectId) {
          const created = phase === 'initial' ? await driver.call('/api/projects', { commandId: record.commands.project, name: `T15 ${item.id} ${mode}` }, requestSignal)
            : { project: { id: initial.projectId } };
          record.projectId = created.project.id;
          await save(path, state);
        }
        let snapshot = await driver.call(`/api/projects/${record.projectId}`, undefined, requestSignal);
        const receipt = driver.receipt(record.commands.generate);
        record.runId ??= receipt?.runId ?? receipt?.id;
        if (phase === 'edit' && !record.runId && (snapshot.draft.code !== initial.accepted.code || snapshot.draft.codeHash !== initial.accepted.codeHash || snapshot.draft.version !== initial.accepted.version)) throw new Error('PAIR_SNAPSHOT_MISMATCH');
        record.input ??= structuredClone(snapshot.draft);
        record.startedAt ??= Date.now();
        if (!record.runId) {
          const binding = await driver.prepare({ record, item, signal: requestSignal });
          record.runtimeBinding = binding;
          record.attempts.push({ operation: 'generation', commandId: record.commands.generate, at: new Date().toISOString(), provenance: structuredClone(driver.provenance ?? null) });
          await save(path, state);
          const response = await driver.call(`/api/projects/${record.projectId}/runs`, { commandId: record.commands.generate, message: record.request, mode,
            expectedDraftVersion: record.input.version, ...(binding.runtimeId ? { runtimeId: binding.runtimeId } : {}) }, requestSignal);
          record.runId = response.runId; record.status = 'running'; await save(path, state);
        }
        while (true) {
          snapshot = await driver.call(`/api/projects/${record.projectId}`, undefined, requestSignal);
          record.run = snapshot.runs.find(run => run.id === record.runId);
          if (!record.run) throw new Error('RUN_MISSING');
          if (phase === 'edit' && (record.run.inputSnapshot.code !== initial.accepted.code || record.run.inputSnapshot.codeHash !== initial.accepted.codeHash || record.run.inputSnapshot.draftVersion !== initial.accepted.version)) throw new Error('PAIR_SNAPSHOT_MISMATCH');
          const output = { run: record.run, proposals: snapshot.proposals.filter(proposal => proposal.runId === record.runId), messages: snapshot.messages.filter(message => message.runId === record.runId) };
          const prior = record.outputs.at(-1);
          // Keep the latest partial output per status/proposal, with every streamed delta retained in SQLite events.
          if (prior?.run.status === output.run.status && JSON.stringify(prior.proposals) === JSON.stringify(output.proposals)) record.outputs[record.outputs.length - 1] = output;
          else record.outputs.push(output);
          record.artifacts = driver.artifacts(record.projectId, record.runId);
          record.validationResults = record.artifacts.events.filter(event => event.type === 'validation.updated').map(event => event.data);
          record.repairChildOutcomes = record.artifacts.events.filter(event => event.type === 'task.updated').map(event => event.data);
          await save(path, state);
          if (terminal.has(record.run.status)) break;
          await delay(pollMs, undefined, { signal: requestSignal });
        }
        record.timing = timing(record);
        if (record.run.status !== 'completed') {
          record.status = record.run.status; record.reason = record.run.finishReason;
          if (driver.kind === 'product' || blockers.has(record.reason)) state.stop = record.reason ?? 'EVALUATION_RUN_FAILED';
          await save(path, state); continue;
        }
        record.proposal ??= snapshot.proposals.find(proposal => proposal.runId === record.runId);
        if (!record.proposal) throw new Error('PROPOSAL_MISSING');
        record.codeHash = hashCode(record.proposal.candidateCode);
        record.sourceIds = [...new Set(snapshot.messages.filter(message => message.runId === record.runId).flatMap(message => message.sourceIds))];
        record.expectedVersions = fixture.inventory;
        const backendValidation = record.validationResults.at(-1);
        record.engineVersion = backendValidation?.engineVersion ?? null; record.sampleManifestVersion = backendValidation?.sampleManifestVersion ?? null;
        await save(path, state);
        record.accepted ??= driver.receipt(record.commands.accept)?.draft;
        if (!record.accepted) {
          const accepted = await driver.call(`/api/proposals/${record.proposal.id}/decisions`, { commandId: record.commands.accept, action: 'accept_all',
            resolvedCode: record.proposal.candidateCode, expectedDraftVersion: record.input.version, expectedProposalVersion: record.proposal.version }, requestSignal);
          record.accepted = accepted.draft;
          if (record.accepted.code !== record.proposal.candidateCode || record.accepted.codeHash !== record.codeHash) throw new Error('ACCEPTED_SNAPSHOT_MISMATCH');
          await save(path, state);
        }
        record.validation = await driver.inspect({ record, item, signal: requestSignal });
        if (record.validation.source === 'chromium_ui') {
          if (record.validation.codeHash !== record.codeHash || record.validation.engineVersion !== fixture.inventory.engineVersion || record.validation.sampleManifestVersion !== fixture.inventory.sampleManifestVersion) throw new Error('VALIDATION_IDENTITY_MISMATCH');
          record.engineVersion = record.validation.engineVersion; record.sampleManifestVersion = record.validation.sampleManifestVersion;
        }
        record.status = 'completed';
        if (driver.kind === 'product' && (Object.keys(notRun()).some(key => record.validation?.checks?.[key]?.status !== 'passed') ||
          ['tempo', 'duration'].some(key => record.validation?.requestChecks?.[key]?.status !== 'passed'))) state.stop = 'EVALUATION_CHECK_FAILED';
        await save(path, state);
      } catch (error) {
        record.status = 'failed';
        record.reason = requestSignal.aborted ? signal?.aborted ? 'USER_STOP' : bounded.aborted ? 'EVALUATION_WALL_LIMIT' : 'REQUEST_WALL_LIMIT' : reasonFor(error);
        // A lost HTTP response can still have a committed command receipt. Recover only this run, never regenerate.
        const receipt = driver.receipt(record.commands.generate);
        record.runId ??= receipt?.runId ?? receipt?.id;
        if (record.runId) {
          try {
            if (!terminal.has(record.run?.status)) record.cleanup = await driver.call(`/api/runs/${record.runId}/cancel`, { commandId: record.commands.cancel });
            const snapshot = await driver.call(`/api/projects/${record.projectId}`);
            record.run = snapshot.runs.find(run => run.id === record.runId);
            record.outputs.push({ run: record.run, proposals: snapshot.proposals.filter(proposal => proposal.runId === record.runId), messages: snapshot.messages.filter(message => message.runId === record.runId) });
            record.artifacts = driver.artifacts(record.projectId, record.runId);
          } catch (cleanupError) { record.cleanup = { status: 'unconfirmed', reason: reasonFor(cleanupError) }; state.stop = 'CLEANUP_UNCONFIRMED'; }
        }
        if (record.startedAt) record.timing = timing(record);
        if (driver.kind === 'product' || blockers.has(record.reason)) state.stop ??= record.reason;
        await save(path, state);
      }
    }
  } finally {
    try { await driver.close(); }
    catch (error) { state.teardown = { status: 'unconfirmed', reason: reasonFor(error) }; state.stop = 'CLEANUP_UNCONFIRMED'; }
    await save(path, state); await writePackage(directory, state, fixture);
  }
  return state;
}

const uiStatus = { 'Çalıştırılmadı': 'not_run', 'Ses ölçümü bekleniyor': 'waiting_audio', 'Geçti': 'passed', 'Başarısız': 'failed', 'Eski sonuç': 'stale', 'Kullanılamıyor': 'unavailable' };
export function readUiChecks(lines) {
  return Object.fromEntries(['Sözdizimi', 'Motor', 'Sample', 'Kaynak ses sağlığı'].map((label, index) => {
    const line = lines.find(text => text.startsWith(`${label}: `));
    const value = line?.slice(label.length + 2).split(' · ')[0];
    return [Object.keys(notRun())[index], { status: uiStatus[value] ?? 'unavailable', ...(line ? { message: line } : {}) }];
  }));
}

export function readUiHealth(text) {
  const values = text?.match(/Gerçek kaynak çıkışı: peak ([\d.]+) · RMS ([\d.]+) · clipping (\d+)\/(\d+) · ([\d.]+) s\. (Geçti|Başarısız)\./);
  if (!values) return null;
  const [peak, rms, clippedSamples, sampleCount, measuredSeconds] = values.slice(1, 6).map(Number);
  if (![peak, rms, clippedSamples, sampleCount, measuredSeconds].every(Number.isFinite) || sampleCount <= 0 || measuredSeconds < 4 || clippedSamples > sampleCount) return null;
  return { peak, rms, clippedSamples, sampleCount, measuredSeconds, status: uiStatus[values[6]], source: 'actual product DOM; rounded display values' };
}

export function readUiDuration(text, requestedSeconds, bpm) {
  const match = text?.match(/\d+(?:[.,]\d+)?/);
  const observedSeconds = match ? Number(match[0].replace(',', '.')) : null;
  const toleranceSeconds = 240 / bpm;
  return { status: observedSeconds === null ? 'not_run' : observedSeconds >= 30 && observedSeconds <= 90 && Math.abs(observedSeconds - requestedSeconds) <= toleranceSeconds ? 'passed' : 'failed',
    requestedSeconds, observedSeconds, toleranceSeconds,
    reason: observedSeconds === null ? 'Public actual duration label absent; requested Run.durationSeconds is not measured duration.' : 'Actual prepared duration; tolerance of one 4/4 bar for rounding.' };
}

// This branch is never called by normal tests. Both resources require explicit exclusive acceptance grants.
export async function createProductDriver({ directory, fixture }) {
  if (process.env.ELMALI_CODEX_EVAL !== '1' || process.env.ELMALI_AUDIO_EVAL !== '1') throw new Error('EXCLUSIVE_CODEX_AUDIO_GATE_REQUIRED');
  return createBrowserDriver({ directory, fixture, kind: 'product' });
}

// Fixture preflight shares the real browser/HTTP/SQLite bridge, never product acceptance.
export async function createFixtureBrowserDriver({ directory, fixture, provider }) {
  if (!provider) throw new Error('FIXTURE_PROVIDER_REQUIRED');
  return createBrowserDriver({ directory, fixture, provider, kind: 'fixture' });
}

async function createBrowserDriver({ directory, fixture, provider, kind }) {
  const startupAt = Date.now();
  const versions = await import('../src/audio/events.ts');
  const manifest = JSON.parse(await readFile(new URL('../public/audio/manifest.json', import.meta.url), 'utf8'));
  if (versions.ENGINE_VERSION !== fixture.inventory.engineVersion || manifest.version !== fixture.inventory.sampleManifestVersion ||
    manifest.samples.map(sample => sample.name).sort().join() !== fixture.inventory.samples.slice().sort().join()) throw new Error('INVENTORY_VERSION_MISMATCH');
  const composition = await readFile(new URL('../server/app.ts', import.meta.url), 'utf8');
  if (!composition.includes('registerValidationRoutes')) throw new Error('PRODUCTION_RUNTIME_INTEGRATION_PENDING');
  const { createApp } = await import('../server/app.ts');
  const { chromium, expect } = await import('@playwright/test');
  const origin = 'http://127.0.0.1:4318';
  let app; let browser; let context; let page; let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    try {
      if (page && !page.isClosed()) {
        try { await page.getByRole('button', { name: 'Stop', exact: true }).click({ timeout: 2000 }); }
        finally { await context.close(); }
      }
    } finally { try { await browser?.close(); } finally { await app?.close(); } }
  };
  try {
    app = await createApp({ dev: true, port: 4318, dataDir: join(directory, 'data'), provider });
    await app.listen({ host: '127.0.0.1', port: 4318 });
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 1000 } });
    page = await context.newPage(); page.setDefaultTimeout(5000);
    const driver = await createHttpDriver({ origin, databasePath: join(directory, 'data/elmali.sqlite'), kind, close,
      request: async (path, options) => {
        const response = await context.request.fetch(origin + path, { method: options.method ?? 'GET', headers: options.headers,
          ...(options.body ? { data: options.body } : {}), timeout: 5000 });
        return { ok: response.ok(), status: response.status(), body: await response.json() };
      } });
    driver.provenance = { gitHead: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      node: process.version, chromium: browser.version(), origin, databasePath: driver.databasePath, model: null,
      sessionSetupMs: Date.now() - startupAt,
      modelNote: 'Selected model/effort must come from persisted product run metadata, never inferred from available model list.',
      coldWarm: 'first request cold; later requests reuse owned server/browser/provider', seed: null };
    const openProject = async record => {
      let runtime;
      try {
        const [registration] = await Promise.all([
          page.waitForResponse(response => response.request().method() === 'POST' && response.url() === `${origin}/api/runtimes` && response.ok()),
          page.goto('/'),
        ]);
        runtime = await registration.json();
        const picker = page.getByLabel('Proje seçimi');
        await expect(picker).toBeEnabled();
        if (await picker.inputValue() !== record.projectId) {
          const [renewal] = await Promise.all([
            page.waitForResponse(response => response.request().method() === 'PATCH' && response.url() === `${origin}/api/runtimes/${runtime.runtimeId}` &&
              response.request().postDataJSON()?.runtimeEpoch > runtime.runtimeEpoch && response.ok()),
            picker.selectOption(record.projectId),
          ]);
          runtime = await renewal.json();
        }
        await expect(picker).toHaveValue(record.projectId);
        await expect(picker).toBeEnabled();
      } catch { throw new Error('UI_RUNTIME_BRIDGE_UNAVAILABLE'); }
      await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toHaveText('Kaydedildi');
      if (record.accepted) {
        // Native copy preserves the complete virtualized document.
        const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
        await editor.click(); await page.keyboard.press('ControlOrMeta+a');
        await editor.evaluate(element => element.addEventListener('copy', event => {
          if (event.isTrusted && event.clipboardData) console.debug('elmali-evaluation-copy', event.clipboardData.getData('text/plain'));
        }, { once: true }));
        const copied = page.waitForEvent('console', { predicate: message => message.type() === 'debug' && message.text().startsWith('elmali-evaluation-copy '), timeout: 5000 });
        await page.keyboard.press('ControlOrMeta+c');
        const code = await (await copied).args()[1].jsonValue();
        await page.keyboard.press('ArrowLeft');
        expect(code.replace(/\r\n/g, '\n')).toBe(record.accepted.code.replace(/\r\n/g, '\n'));
      }
      if (Date.parse(runtime.expiresAt) <= Date.now()) throw new Error('UI_RUNTIME_BRIDGE_UNAVAILABLE');
      return runtime;
    };
    driver.prepare = async ({ record, signal }) => {
      signal.throwIfAborted(); const runtime = await openProject(record);
      await page.getByRole('button', { name: record.mode === 'fast' ? 'Fast' : 'Standard', exact: true }).click();
      await expect(page.getByRole('status', { name: 'Mod kayıt durumu', exact: true })).toContainText('kaydedildi');
      if (runtime.engineVersion !== fixture.inventory.engineVersion || runtime.sampleManifestVersion !== fixture.inventory.sampleManifestVersion) throw new Error('RUNTIME_VERSION_MISMATCH');
      signal.throwIfAborted();
      return runtime;
    };
    if (kind === 'product') driver.inspect = async ({ record, item, signal }) => {
      signal.throwIfAborted(); await openProject(record);
      const panel = page.locator('details').filter({ has: page.locator('summary', { hasText: /^Kod ve ses kontrolleri$/ }) }).first();
      await panel.locator('summary').first().click();
      await page.getByRole('button', { name: 'Çalışma kodunu kontrol et', exact: true }).click();
      const lines = () => panel.locator(':scope > ul > li').allTextContents();
      await expect.poll(async () => Object.values(readUiChecks(await lines())).slice(0, 3).every(check => ['passed', 'failed', 'unavailable'].includes(check.status)), { timeout: 10_000 }).toBe(true);
      let checks = readUiChecks(await lines()); let health = null; let transportText = null; let durationText = null;
      record.validation = { source: 'chromium_ui', codeHash: record.accepted.codeHash, engineVersion: versions.ENGINE_VERSION,
        sampleManifestVersion: manifest.version, checks, health };
      try {
        if (['syntax', 'runtime', 'sample'].every(key => checks[key].status === 'passed')) {
          const durationLabel = page.getByLabel('Döngü süresi', { exact: true });
          durationText = await durationLabel.count() ? await durationLabel.textContent() : null;
          signal.throwIfAborted();
          await page.getByRole('button', { name: 'Play', exact: true }).click();
          await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses çalıyor');
          await expect.poll(async () => readUiHealth(await panel.textContent()), { timeout: 10_000 }).not.toBeNull();
          health = readUiHealth(await panel.textContent());
          checks = readUiChecks(await lines());
          transportText = await page.getByRole('status', { name: 'Ses durumu', exact: true }).textContent();
        }
      } catch (error) {
        record.validation.checks = readUiChecks(await lines());
        record.validation.health = readUiHealth(await panel.textContent());
        throw error;
      } finally { await page.getByRole('button', { name: 'Stop', exact: true }).click(); }
      if (checks.audioHealth.status === 'passed' && !health) throw new Error('MEASURED_HEALTH_REQUIRED');
      signal.throwIfAborted();
      const observedBpm = Number(transportText?.match(/BPM (\d+(?:\.\d+)?)/)?.[1]) || null;
      return { source: 'chromium_ui', codeHash: record.accepted.codeHash, engineVersion: versions.ENGINE_VERSION,
        sampleManifestVersion: manifest.version, checks, health, transportText,
        requestChecks: { tempo: { status: observedBpm === null ? 'not_run' : observedBpm === item.bpm ? 'passed' : 'failed', requestedBpm: item.bpm, observedBpm },
          duration: readUiDuration(durationText, item.durationSeconds, item.bpm),
          preserveLayers: { status: 'not_run', reason: 'Requires musical comparison; token inclusion cannot prove preservation.' } } };
    };
    return driver;
  } catch (error) { await close(); throw error; }
}

async function main() {
  const fixture = validateFixture(JSON.parse(await readFile(new URL('../tests/fixtures/music-requests.json', import.meta.url), 'utf8')));
  const [action, resumeDirectory] = process.argv.slice(2);
  if (!action || action === '--plan') {
    console.log(JSON.stringify({ fixtureVersion: fixture.version, requests: jobsFor(fixture, ['fast', 'standard']).map(job => job.key), inventory: fixture.inventory,
      codeGeneration: 'not_run', audio: 'not_run', listening: 'pending_human_listening' }, null, 2)); return;
  }
  if (!['--run', '--resume'].includes(action) || (action === '--run' && resumeDirectory) || (action === '--resume' && !resumeDirectory)) throw new Error('USAGE: --plan | --run | --resume OWNED_DIRECTORY');
  if (process.env.ELMALI_CODEX_EVAL !== '1' || process.env.ELMALI_AUDIO_EVAL !== '1') throw new Error('EXCLUSIVE_CODEX_AUDIO_GATE_REQUIRED');
  const directory = action === '--run' ? await realpath(await mkdtemp(join(tmpdir(), 'elmali-t15-product-'))) : resolve(resumeDirectory);
  if ((await lstat(directory)).isSymbolicLink() || await realpath(directory) !== directory) throw new Error('OWNED_DIRECTORY_REQUIRED');
  const ownershipPath = join(directory, 'owned-session.json');
  if (action === '--run') await writeFile(ownershipPath, JSON.stringify({ version: 1, kind: 'product', port: 4318, dataDir: join(directory, 'data') }), { flag: 'wx', mode: 0o600 });
  const owned = JSON.parse(await readFile(ownershipPath, 'utf8'));
  if (owned.version !== 1 || owned.kind !== 'product' || owned.port !== 4318 || owned.dataDir !== join(directory, 'data')) throw new Error('OWNED_DIRECTORY_REQUIRED');
  console.log(JSON.stringify({ directory, port: 4318, phase: 'starting', listening: 'pending_human_listening' }));
  // Acquire before opening SQLite: a second resume must not trigger product startup recovery on a live run.
  const lockPath = join(directory, 'evaluation.lock');
  const lock = await open(lockPath, 'wx', 0o600);
  await lock.writeFile(JSON.stringify({ pid: process.pid, directory, port: 4318 }));
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.once('SIGINT', abort); process.once('SIGTERM', abort);
  let driver; let startedEvaluation = false;
  try {
    driver = await createProductDriver({ directory, fixture });
    startedEvaluation = true;
    const state = await runEvaluation({ fixture, directory, driver, signal: controller.signal, wallMs: 2 * 60 * 60_000, resumeAfterStop: action === '--resume' });
    const summary = summarize(state, fixture);
    console.log(JSON.stringify({ directory, ...summary }, null, 2));
    process.exitCode = summaryExitCode(summary);
  } catch (error) {
    await save(join(directory, 'runner-failure.json'), { reason: reasonFor(error), requests: jobsFor(fixture, ['fast', 'standard']).map(job => job.key),
      codeGeneration: startedEvaluation ? 'see_checkpoint' : 'not_run', audio: startedEvaluation ? 'see_checkpoint' : 'not_run' });
    throw error;
  } finally {
    process.removeListener('SIGINT', abort); process.removeListener('SIGTERM', abort);
    try { if (driver) await driver.close(); }
    finally { await lock.close(); await unlink(lockPath); }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(reasonFor(error)); process.exitCode = 1; });
}
