import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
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
  if (origin !== 'http://127.0.0.1:4318' || !['fixture', 'product'].includes(kind)) throw new Error('ISOLATED_DRIVER_REQUIRED');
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
const blockers = new Set(['AUTH_REQUIRED', 'RATE_LIMITED', 'PROVIDER_UNAVAILABLE', 'CONNECTION_FAILED', 'EVALUATION_WALL_LIMIT', 'USER_STOP', 'CLEANUP_UNCONFIRMED']);
const reasonFor = error => /^[A-Z][A-Z_]+$/.test(error.code ?? error.message) ? (error.code ?? error.message) : 'HARNESS_ERROR';

export function summarize(state, fixture, modes = state.modes) {
  const records = Object.values(state.records);
  const statuses = ['not_run', 'waiting_audio', 'passed', 'failed', 'stale', 'unavailable'];
  const technical = Object.fromEntries(Object.keys(notRun()).map(check => [check, Object.fromEntries(statuses.map(status => [status, 0]))]));
  for (const record of records) for (const check of Object.keys(technical)) {
    let status = record.validation?.checks?.[check]?.status ?? 'not_run';
    if (status === 'passed' && (state.kind !== 'product' || record.validation?.source !== 'chromium_ui')) status = 'not_run';
    technical[check][statuses.includes(status) ? status : 'unavailable']++;
  }
  return {
    kind: state.kind, requestedPhases: jobsFor(fixture, modes).length,
    generation: Object.fromEntries(['completed', 'failed', 'cancelled', 'interrupted', 'blocked'].map(status => [status, records.filter(record => record.status === status).length])),
    technical, stop: state.stop ?? null,
    remaining: jobsFor(fixture, modes).filter(job => !terminal.has(state.records[job.key]?.status)).map(job => job.key),
    latency: { targetsGuaranteed: false, targetsSeconds: { fast: [30, 60], standard: [60, 180] },
      observations: records.filter(record => record.timing).map(record => ({ caseId: record.caseId, mode: record.mode, phase: record.phase, status: record.status, ...record.timing })) },
    genreCoverage: fixture.cases.map(item => ({ genre: item.genre, family: item.family, musicalJudgment: 'pending',
      requests: records.filter(record => record.caseId === item.id).map(record => ({ mode: record.mode, phase: record.phase, status: record.status })) })),
    listening: 'pending_human_listening', qualityClaim: null,
  };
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
  return { totalMs, waitingMs, activeMs: Math.max(0, totalMs - waitingMs), basis: 'runner wall elapsed; waiting intervals from persisted server events' };
}

async function writePackage(directory, state, fixture) {
  await save(join(directory, 'summary.json'), summarize(state, fixture));
  await save(join(directory, 'listening-package.json'), { fixtureVersion: fixture.version, inventory: state.inventory,
    listening: 'pending_human_listening', musicalJudgment: 'pending', kind: state.kind,
    requests: Object.entries(state.records).map(([key, record]) => ({ key, request: record.request, genre: record.genre, status: record.status,
      code: record.proposal?.candidateCode ?? null, codeHash: record.codeHash ?? null, sourceIds: record.sourceIds ?? [],
      engineVersion: record.engineVersion ?? null, sampleManifestVersion: record.sampleManifestVersion ?? null,
      input: record.input, accepted: record.accepted, outputs: record.outputs, artifacts: record.artifacts, validation: record.validation,
      preserve: fixture.cases.find(item => item.id === record.caseId).preserve,
      listeningQuestions: fixture.cases.find(item => item.id === record.caseId).listeningQuestions })) });
}

export function validateFixture(fixture) {
  if (!fixture?.version || !fixture.inventory?.engineVersion || !fixture.inventory?.sampleManifestVersion || !Array.isArray(fixture.cases) || !fixture.cases.length) throw new Error('INVALID_FIXTURE');
  const ids = new Set();
  for (const item of fixture.cases) {
    if (!/^[a-z0-9-]+$/.test(item.id) || ids.has(item.id) || !['techno', 'house'].includes(item.family) || item.meter !== '4/4' ||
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

export async function runEvaluation({ fixture, directory, driver, modes = ['fast', 'standard'], pollMs = 100, wallMs = 45 * 60_000, requestMs = 240_000, signal }) {
  validateFixture(fixture);
  if (!driver || !['fixture', 'product'].includes(driver.kind) || !modes.length || new Set(modes).size !== modes.length || modes.some(mode => !['fast', 'standard'].includes(mode)) ||
    ![pollMs, wallMs, requestMs].every(value => Number.isFinite(value) && value > 0)) throw new Error('INVALID_EVALUATION');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const path = join(directory, 'checkpoint.json');
  const identity = hashCode(JSON.stringify({ fixture, modes, kind: driver.kind, databasePath: driver.databasePath }));
  let state;
  try { state = JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  state ??= { version: 1, identity, kind: driver.kind, fixtureVersion: fixture.version, inventory: fixture.inventory, modes, records: {} };
  if (state.identity !== identity) throw new Error('CHECKPOINT_IDENTITY_MISMATCH');
  const bounded = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(wallMs)]);
  try {
    for (const { item, mode, phase, key } of jobsFor(fixture, modes)) {
      if (state.stop) break;
      if (bounded.aborted) { state.stop = signal?.aborted ? 'USER_STOP' : 'EVALUATION_WALL_LIMIT'; await save(path, state); break; }
      if (terminal.has(state.records[key]?.status) || state.records[key]?.status === 'blocked') continue;
      const initial = state.records[keyFor(item, mode, 'initial')];
      if (phase === 'edit' && initial?.status !== 'completed') {
        state.records[key] = { caseId: item.id, mode, phase, status: 'blocked', reason: 'INITIAL_NOT_ACCEPTED', validation: { checks: notRun() } };
        await save(path, state); continue;
      }
      const record = state.records[key] ??= { caseId: item.id, genre: item.genre, mode, phase, request: item[phase],
        status: 'prepared', commands: { project: randomUUID(), generate: randomUUID(), accept: randomUUID(), cancel: randomUUID() },
        attempts: [], outputs: [], validation: { checks: notRun(), health: null } };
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
        record.runId ??= driver.receipt(record.commands.generate)?.runId;
        if (phase === 'edit' && !record.runId && (snapshot.draft.code !== initial.accepted.code || snapshot.draft.codeHash !== initial.accepted.codeHash || snapshot.draft.version !== initial.accepted.version)) throw new Error('PAIR_SNAPSHOT_MISMATCH');
        record.input ??= structuredClone(snapshot.draft);
        record.startedAt ??= Date.now();
        if (!record.runId) {
          record.attempts.push({ operation: 'generation', commandId: record.commands.generate, at: new Date().toISOString() });
          await save(path, state);
          const response = await driver.call(`/api/projects/${record.projectId}/runs`, { commandId: record.commands.generate, message: record.request, mode, expectedDraftVersion: record.input.version }, requestSignal);
          record.runId = response.runId; record.status = 'running'; await save(path, state);
        }
        while (true) {
          snapshot = await driver.call(`/api/projects/${record.projectId}`, undefined, requestSignal);
          record.run = snapshot.runs.find(run => run.id === record.runId);
          if (!record.run) throw new Error('RUN_MISSING');
          if (phase === 'edit' && (record.run.inputSnapshot.code !== initial.accepted.code || record.run.inputSnapshot.codeHash !== initial.accepted.codeHash || record.run.inputSnapshot.draftVersion !== initial.accepted.version)) throw new Error('PAIR_SNAPSHOT_MISMATCH');
          const output = { run: record.run, proposals: snapshot.proposals.filter(proposal => proposal.runId === record.runId), messages: snapshot.messages.filter(message => message.runId === record.runId) };
          if (hashCode(JSON.stringify(record.outputs.at(-1) ?? null)) !== hashCode(JSON.stringify(output))) record.outputs.push(output);
          record.artifacts = driver.artifacts(record.projectId, record.runId);
          await save(path, state);
          if (terminal.has(record.run.status)) break;
          await delay(pollMs, undefined, { signal: requestSignal });
        }
        record.timing = timing(record);
        if (record.run.status !== 'completed') {
          record.status = record.run.status; record.reason = record.run.finishReason;
          if (blockers.has(record.reason)) state.stop = record.reason;
          await save(path, state); continue;
        }
        record.proposal = snapshot.proposals.find(proposal => proposal.runId === record.runId);
        if (!record.proposal) throw new Error('PROPOSAL_MISSING');
        record.codeHash = hashCode(record.proposal.candidateCode);
        record.sourceIds = [...new Set(snapshot.messages.filter(message => message.runId === record.runId).flatMap(message => message.sourceIds))];
        record.engineVersion = fixture.inventory.engineVersion; record.sampleManifestVersion = fixture.inventory.sampleManifestVersion;
        await save(path, state);
        if (!record.accepted) {
          const accepted = await driver.call(`/api/proposals/${record.proposal.id}/decisions`, { commandId: record.commands.accept, action: 'accept_all',
            resolvedCode: record.proposal.candidateCode, expectedDraftVersion: record.input.version, expectedProposalVersion: record.proposal.version }, requestSignal);
          record.accepted = accepted.draft;
          if (record.accepted.code !== record.proposal.candidateCode || record.accepted.codeHash !== record.codeHash) throw new Error('ACCEPTED_SNAPSHOT_MISMATCH');
          await save(path, state);
        }
        record.validation = await driver.inspect({ record, item, signal: requestSignal });
        record.status = 'completed'; await save(path, state);
      } catch (error) {
        record.status = 'failed';
        record.reason = requestSignal.aborted ? signal?.aborted ? 'USER_STOP' : bounded.aborted ? 'EVALUATION_WALL_LIMIT' : 'REQUEST_WALL_LIMIT' : reasonFor(error);
        // A lost HTTP response can still have a committed command receipt. Recover only this run, never regenerate.
        record.runId ??= driver.receipt(record.commands.generate)?.runId;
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
        if (blockers.has(record.reason)) state.stop = record.reason;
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
