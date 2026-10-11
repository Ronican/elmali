import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createStore, codeHash } from './store.ts';
import { createRunState } from './run-state.ts';
import { createValidationService } from './validations.ts';
import type { ValidationRequest } from '../shared/types.ts';

it('rejects forged epoch/hash on an owner-assigned runtime on real SQLite', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-validation-'));
  const store = createStore({ dataDir });
  const service = createValidationService({ store, engineVersion: 'engine', sampleManifestVersion: 'samples' });
  try {
    const { project } = store.createProject({ commandId: 'project', name: 'validation' });
    const run = createRunState(store).start(project.id, { commandId: 'run', message: 'techno', mode: 'fast', expectedDraftVersion: 0 });
    const runtime = service.register('owner', { commandId: 'register', runtimeEpoch: 1, engineVersion: 'engine', sampleManifestVersion: 'samples' });
    const pending = service.request({ projectId: project.id, runId: run.id, runtimeId: runtime.runtimeId, code: 's("bd")', durationSeconds: 60 });
    const assignment = store.events(project.id, 0).find(e => e.type === 'validation.requested')?.data as ValidationRequest | undefined;
    const input = { commandId: 'forged', assignedRuntimeId: runtime.runtimeId, runtimeEpoch: 9,
      codeHash: codeHash('wrong code'), engineVersion: 'engine', sampleManifestVersion: 'samples',
      checks: { syntax: { status: 'passed' as const }, runtime: { status: 'passed' as const }, sample: { status: 'passed' as const }, audioHealth: { status: 'not_run' as const } } };
    expect(() => service.submit('owner', assignment?.validationId ?? 'assignment', input)).toThrow();
    expect(assignment?.runtimeEpoch).toBe(1);
    service.close(); await pending;
  } finally { service.close(); store.close(); rmSync(dataDir, { recursive: true, force: true }); }
});

import { afterEach, vi } from 'vitest';
import { registration, result, validationFixture, versions } from '../tests/validations-fixture.ts';
afterEach(() => vi.useRealTimers());

it('accepts one exact prepare result and replays durable receipt without another event', async () => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    expect(assignment).toMatchObject({ assignedRuntimeId: runtime.runtimeId, runtimeEpoch: 1, code: 's("bd")', codeHash: codeHash('s("bd")'), ...versions, durationSeconds: 60 });
    const command = result(assignment);
    const saved = f.service.submit('owner', assignment.validationId, command);
    expect(await promise).toEqual(saved);
    const count = f.store.events(f.projectId, 0).length;
    expect(f.service.submit('owner', assignment.validationId, command)).toEqual(saved);
    expect(f.store.events(f.projectId, 0)).toHaveLength(count);
    expect(() => f.service.submit('owner', assignment.validationId, { ...command, checks: { ...command.checks, syntax: { status: 'failed' } } })).toThrow('Komut başka içerikle');
    expect(() => f.service.submit('owner', assignment.validationId, { ...command, commandId: 'new-result' })).toThrow('VALIDATION_NOT_PENDING');
    expect(() => f.service.submit('intruder', assignment.validationId, command)).toThrow();
    f.service.close(); f.store.close();
    const reopened = createStore({ dataDir: f.dataDir });
    const restarted = createValidationService({ store: reopened, ...versions });
    try {
      expect(restarted.submit('owner', assignment.validationId, command)).toEqual(saved);
      expect(reopened.events(f.projectId, 0).filter(e => e.type.startsWith('validation.'))).toHaveLength(2);
      expect(() => restarted.register('owner', registration)).toThrow('RUNTIME_EXPIRED_OR_UNKNOWN');
      expect(() => restarted.submit('owner', assignment.validationId, { ...command, commandId: 'after-restart' })).toThrow('VALIDATION_NOT_PENDING');
      const fresh = restarted.register('owner', { ...registration, commandId: 'fresh-register' });
      expect(fresh.runtimeId).not.toBe(runtime.runtimeId);
    } finally { restarted.close(); reopened.close(); }
  } finally { f.service.close(); rmSync(f.dataDir, { recursive: true, force: true }); }
});

it.each([
  { runtimeEpoch: 2 }, { codeHash: codeHash('forged') }, { assignedRuntimeId: 'unknown' },
  { engineVersion: 'wrong' }, { sampleManifestVersion: 'wrong' },
])('rejects forged assigned identity %j without completing the real job', async patch => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    expect(() => f.service.submit('owner', assignment.validationId, { ...result(assignment), ...patch })).toThrow();
    expect(f.store.events(f.projectId, 0).filter(e => e.type === 'validation.updated')).toHaveLength(0);
    const valid = f.service.submit('owner', assignment.validationId, result(assignment));
    expect(await promise).toEqual(valid);
  } finally { f.close(); }
});

it('forbids another owner for lookup, renewal and assignment result', async () => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    expect(() => f.service.getOwnedRuntime('intruder', runtime.runtimeId)).toThrow('başka oturuma');
    expect(() => f.service.renew('intruder', runtime.runtimeId, { commandId: 'renew', runtimeEpoch: 1 })).toThrow('başka oturuma');
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    expect(() => f.service.submit('intruder', assignment.validationId, result(assignment))).toThrow('başka oturuma');
    expect(await promiseAfterClose(f.service, promise)).toMatchObject({ checks: { runtime: { status: 'unavailable', message: 'BACKEND_CLOSED' } } });
  } finally { f.close(); }
});
function promiseAfterClose(service: ReturnType<typeof createValidationService>, promise: ReturnType<typeof service.request>) { service.close(); return promise; }

it('returns and persists not_run immediately without an assigned browser', async () => {
  const f = validationFixture();
  try {
    const validation = await f.request();
    expect(validation).toMatchObject({ checks: { syntax: { status: 'not_run', message: 'NO_RUNTIME' }, runtime: { status: 'not_run' }, sample: { status: 'not_run' }, audioHealth: { status: 'not_run' } } });
    expect(validation.assignedRuntimeId).toBeUndefined();
    expect(f.store.events(f.projectId, 0).filter(e => e.type.startsWith('validation.')).map(e => e.type)).toEqual(['validation.updated']);
  } finally { f.close(); }
});

it.each(['queued', 'running', 'waiting_input'] as const)('cannot accept a result after a %s run becomes terminal', async initial => {
  const f = validationFixture();
  try {
    f.state.save({ ...f.run, status: initial });
    const runtime = f.service.register('owner', registration);
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    f.state.save({ ...f.run, status: 'cancelled' });
    expect(() => f.service.submit('owner', assignment.validationId, result(assignment))).toThrow('VALIDATION_NOT_PENDING');
    expect(await promise).toMatchObject({ checks: { runtime: { status: 'stale' } } });
    expect(f.store.events(f.projectId, 0).filter(e => e.type === 'validation.updated')).toHaveLength(1);
    expect((await f.request({ runtimeId: runtime.runtimeId })).checks.runtime).toEqual({ status: 'stale', message: 'RUN_TERMINAL' });
  } finally { f.close(); }
});

it('aborts pending and pre-aborted work without accepting a later passed reply', async () => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration); const controller = new AbortController();
    const promise = f.request({ runtimeId: runtime.runtimeId, signal: controller.signal }); const assignment = f.assignment();
    controller.abort();
    expect((await promise).checks.runtime).toEqual({ status: 'stale', message: 'REQUEST_ABORTED' });
    expect(() => f.service.submit('owner', assignment.validationId, result(assignment))).toThrow('VALIDATION_NOT_PENDING');
    expect((await f.request({ runtimeId: runtime.runtimeId, signal: controller.signal })).checks.runtime.status).toBe('stale');
  } finally { f.close(); }
});

it('monotonic epoch change invalidates old jobs and cannot be undone by a registration/renewal retry', async () => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    expect(f.service.register('owner', registration)).toEqual(runtime);
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    const renewed = f.service.renew('owner', runtime.runtimeId, { commandId: 'renew', runtimeEpoch: 2 });
    expect((await promise).checks.runtime).toEqual({ status: 'stale', message: 'RUNTIME_EPOCH_CHANGED' });
    expect(() => f.service.submit('owner', assignment.validationId, result(assignment))).toThrow('VALIDATION_NOT_PENDING');
    expect(() => f.service.register('owner', registration)).toThrow('RUNTIME_EPOCH_CHANGED');
    expect(() => f.service.renew('owner', runtime.runtimeId, { commandId: 'old-renew', runtimeEpoch: 1 })).toThrow('RUNTIME_EPOCH_CHANGED');
    expect(f.service.getOwnedRuntime('owner', runtime.runtimeId)).toEqual(renewed);
    const next = f.request({ runtimeId: runtime.runtimeId });
    expect(f.assignment().runtimeEpoch).toBe(2);
    f.service.submit('owner', f.assignment().validationId, result(f.assignment(), 'next-result')); await next;
  } finally { f.close(); }
});

it('renews a 45s lease without extending it on command retry, and never revives expiry', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-11T12:00:00Z'));
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    expect(Date.parse(runtime.expiresAt) - Date.now()).toBe(45000);
    vi.advanceTimersByTime(15000);
    const renewed = f.service.renew('owner', runtime.runtimeId, { commandId: 'renew', runtimeEpoch: 1 });
    expect(Date.parse(renewed.expiresAt) - Date.now()).toBe(45000);
    vi.advanceTimersByTime(15000);
    expect(f.service.renew('owner', runtime.runtimeId, { commandId: 'renew', runtimeEpoch: 1 })).toEqual(renewed);
    expect(f.service.getOwnedRuntime('owner', runtime.runtimeId).expiresAt).toBe(renewed.expiresAt);
    vi.advanceTimersByTime(30000);
    expect(() => f.service.getOwnedRuntime('owner', runtime.runtimeId)).toThrow('RUNTIME_EXPIRED_OR_UNKNOWN');
    expect(() => f.service.register('owner', registration)).toThrow('RUNTIME_EXPIRED_OR_UNKNOWN');
    expect(() => f.service.renew('owner', runtime.runtimeId, { commandId: 'renew', runtimeEpoch: 1 })).toThrow('RUNTIME_EXPIRED_OR_UNKNOWN');
  } finally { f.close(); }
});

it.each([undefined, 40, 0])('bounds missing response by 5 seconds or caller timeout %s', async timeoutMs => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-11T12:00:00Z'));
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    const promise = f.request({ runtimeId: runtime.runtimeId, timeoutMs });
    await vi.advanceTimersByTimeAsync(timeoutMs ?? 5000);
    expect((await promise).checks.runtime).toEqual({ status: 'unavailable', message: 'RESULT_TIMEOUT' });
  } finally { f.close(); }
});

it('expiry during an assignment resolves unavailable; renewed lease remains valid', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-11T12:00:00Z'));
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration); vi.advanceTimersByTime(44000);
    f.state.save({ ...f.run, deadline: new Date(Date.now() + 30000).toISOString() });
    const expired = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    await vi.advanceTimersByTimeAsync(1000);
    expect((await expired).checks.runtime).toEqual({ status: 'unavailable', message: 'RUNTIME_EXPIRED' });
    expect(() => f.service.submit('owner', assignment.validationId, result(assignment))).toThrow();
    const fresh = f.service.register('owner', { ...registration, commandId: 'fresh' }); vi.advanceTimersByTime(44000);
    f.state.save({ ...f.run, deadline: new Date(Date.now() + 30000).toISOString() });
    const pending = f.request({ runtimeId: fresh.runtimeId });
    f.service.renew('owner', fresh.runtimeId, { commandId: 'renew', runtimeEpoch: 1 });
    await vi.advanceTimersByTimeAsync(2000);
    f.service.submit('owner', f.assignment().validationId, result(f.assignment(), 'fresh-result'));
    expect((await pending).checks.runtime.status).toBe('passed');
  } finally { f.close(); }
});

it('close resolves pending exactly once; restart cannot adopt outstanding assignments', async () => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    f.service.close(); f.service.close();
    expect((await promise).checks.runtime).toEqual({ status: 'unavailable', message: 'BACKEND_CLOSED' });
    expect(f.store.events(f.projectId, 0).filter(e => e.type === 'validation.updated')).toHaveLength(1);
    const fresh = createValidationService({ store: f.store, ...versions });
    try {
      expect(() => fresh.submit('owner', assignment.validationId, result(assignment))).toThrow('VALIDATION_NOT_PENDING');
      expect(() => fresh.register('owner', registration)).toThrow('RUNTIME_EXPIRED_OR_UNKNOWN');
    } finally { fresh.close(); }
  } finally { f.close(); }
});

it.each([
  { runtimeEpoch: NaN }, { runtimeEpoch: -1 }, { runtimeEpoch: Number.MAX_SAFE_INTEGER + 1 }, { engineVersion: 'wrong' },
  { sampleManifestVersion: 'wrong' }, { commandId: '' }, { extra: true },
])('rejects invalid runtime schema %j', patch => {
  const f = validationFixture();
  try { expect(() => f.service.register('owner', { ...registration, ...patch })).toThrow(); }
  finally { f.close(); }
});

it.each([
  { durationSeconds: NaN }, { durationSeconds: Infinity }, { durationSeconds: 29 }, { durationSeconds: 91 },
  { timeoutMs: NaN }, { timeoutMs: -1 }, { code: '' }, { code: 'x'.repeat(256 * 1024 + 1) }, { runId: 'missing' }, { projectId: 'wrong' },
])('rejects invalid internal request %j', patch => {
  const f = validationFixture();
  try { expect(() => f.request(patch)).toThrow(); } finally { f.close(); }
});

it.each([
  { syntax: { status: 'success' } }, { syntax: { status: 'passed', extra: true } }, { runtime: { status: 'passed', message: 'x'.repeat(2049) } },
  { sample: null }, { audioHealth: { status: 'passed' } }, { audioHealth: { status: 'waiting_audio' } }, { extra: { status: 'passed' } },
])('rejects noncanonical checks and fake audio measurement %j', patch => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration); const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    const input = result(assignment);
    expect(() => f.service.submit('owner', assignment.validationId, { ...input, checks: { ...input.checks, ...patch } } as typeof input)).toThrow();
    f.service.close(); void promise;
  } finally { f.close(); }
});

it('close rejects pending work safely when SQLite persistence is unavailable', async () => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration); const promise = f.request({ runtimeId: runtime.runtimeId });
    void promise.catch(() => {});
    f.store.close();
    expect(() => f.service.close()).not.toThrow();
    await expect(promise).rejects.toThrow();
  } finally { f.service.close(); rmSync(f.dataDir, { recursive: true, force: true }); }
});

it.each(['completed', 'failed', 'cancelled', 'interrupted'] as const)('does not assign a browser to terminal %s work', async status => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration); f.state.save({ ...f.run, status });
    expect((await f.request({ runtimeId: runtime.runtimeId })).checks.runtime).toEqual({ status: 'stale', message: 'RUN_TERMINAL' });
    expect(f.store.events(f.projectId, 0).filter(e => e.type === 'validation.requested')).toHaveLength(0);
  } finally { f.close(); }
});

it('uses remaining run deadline and rejects an exact reply at its deadline before timer dispatch', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-11T12:00:00Z'));
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    f.state.save({ ...f.run, deadline: new Date(Date.now() + 20).toISOString() });
    const promise = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    vi.setSystemTime(new Date(Date.now() + 20));
    expect(() => f.service.submit('owner', assignment.validationId, result(assignment))).toThrow('VALIDATION_NOT_PENDING');
    expect((await promise).checks.runtime).toEqual({ status: 'unavailable', message: 'RESULT_TIMEOUT' });
    expect(f.store.events(f.projectId, 0).filter(e => e.type === 'validation.updated')).toHaveLength(1);
  } finally { f.close(); }
});

it('does not recover a pending job from durable events into new service authority', async () => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration); const pending = f.request({ runtimeId: runtime.runtimeId }); const assignment = f.assignment();
    const restarted = createValidationService({ store: f.store, ...versions });
    try {
      expect(() => restarted.submit('owner', assignment.validationId, result(assignment))).toThrow('VALIDATION_NOT_PENDING');
      const fresh = restarted.register('owner', { ...registration, commandId: 'new-runtime' });
      expect(fresh.runtimeId).not.toBe(runtime.runtimeId);
      expect(() => restarted.submit('owner', assignment.validationId, { ...result(assignment), assignedRuntimeId: fresh.runtimeId })).toThrow('VALIDATION_NOT_PENDING');
    } finally { restarted.close(); }
    f.service.close(); await pending;
  } finally { f.close(); }
});

it('bounds runtime registry to 1024 leases and prunes expired entries', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-11T12:00:00Z'));
  const f = validationFixture();
  try {
    for (let index = 0; index < 1024; index++) f.service.register('owner', { ...registration, commandId: `register-${index}` });
    expect(() => f.service.register('owner', { ...registration, commandId: 'overflow' })).toThrow('kapasitesi');
    vi.advanceTimersByTime(45000);
    expect(f.service.register('owner', { ...registration, commandId: 'overflow' }).runtimeId).toMatch(/^[a-f0-9-]{36}$/);
  } finally { f.close(); }
});

it('bounds pending assignments and detaches every waiter on close', async () => {
  const f = validationFixture();
  try {
    const runtime = f.service.register('owner', registration);
    const jobs = Array.from({ length: 1024 }, () => f.request({ runtimeId: runtime.runtimeId }));
    expect(() => f.request({ runtimeId: runtime.runtimeId })).toThrow('kapasitesi');
    f.service.close();
    expect((await Promise.all(jobs)).every(job => job.checks.runtime.status === 'unavailable')).toBe(true);
    expect(f.store.events(f.projectId, 0).filter(e => e.type === 'validation.updated')).toHaveLength(1024);
  } finally { f.close(); }
});
