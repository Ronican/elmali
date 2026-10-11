import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { CheckStatus, Validation, ValidationChecks, ValidationRequest, ValidationResultCommand, ValidationRuntime } from '../shared/types.ts';
import { activeRun, createRunState, requestBody, routeErrors } from './run-state.ts';
import { assertId, assertText, assertVersion, codeHash, StoreError, type Store } from './store.ts';

export interface RegisterRuntimeCommand { commandId: string; runtimeEpoch: number; engineVersion: string; sampleManifestVersion: string }
export interface RenewRuntimeCommand { commandId: string; runtimeEpoch: number }
export interface RequestValidation {
  projectId: string; runId: string; runtimeId?: string; code: string; durationSeconds: number; signal?: AbortSignal; timeoutMs?: number;
}
const leaseMs = 45_000;
const capacity = 1024;
const checkNames = ['syntax', 'runtime', 'sample', 'audioHealth'] as const;
const statuses: CheckStatus[] = ['not_run', 'waiting_audio', 'passed', 'failed', 'stale', 'unavailable'];
function invalid(message: string): never { throw new StoreError(400, 'VALIDATION_FAILED', message); }
function stale(message: string): never { throw new StoreError(409, 'VERSION_CONFLICT', message); }
function checks(status: CheckStatus, message: string): ValidationChecks {
  return { syntax: { status, message }, runtime: { status, message }, sample: { status, message }, audioHealth: { status: 'not_run', message: 'PREPARE_ONLY' } };
}
function parseChecks(value: unknown): ValidationChecks {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== [...checkNames].sort().join(',')) invalid('Kontrol şeması geçersiz.');
  const input = value as ValidationChecks;
  const result = {} as ValidationChecks;
  for (const name of checkNames) {
    const item = input[name];
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(key => !['status', 'message'].includes(key)) || !statuses.includes(item.status)) invalid('Kontrol sonucu geçersiz.');
    if (item.message !== undefined) assertText(item.message, 2048);
    result[name] = { status: item.status, ...(item.message !== undefined ? { message: item.message } : {}) };
  }
  if (result.audioHealth.status !== 'not_run') invalid('Prepare ses sağlığı ölçmez.');
  return result;
}
interface Lease { owner: string; runtime: ValidationRuntime }
interface Pending {
  owner: string; projectId: string; runId: string; validation: Validation; deadline: number;
  signal?: AbortSignal; abort: () => void; timer?: ReturnType<typeof setTimeout>; resolve: (value: Validation) => void; reject: (error: unknown) => void;
}
export function createValidationService({ store, engineVersion, sampleManifestVersion, now = () => Date.now() }: {
  store: Store; engineVersion: string; sampleManifestVersion: string; now?: () => number;
}) {
  for (const version of [engineVersion, sampleManifestVersion]) { assertText(version, 256); if (!version.trim()) invalid('Motor/sample sürümü gerekli.'); }
  const state = createRunState(store);
  const leases = new Map<string, Lease>();
  const pending = new Map<string, Pending>();
  let closed = false;
  function open() { if (closed) throw new StoreError(503, 'AUDIO_UNAVAILABLE', 'BACKEND_CLOSED'); }
  function detach(job: Pending) {
    pending.delete(job.validation.id); clearTimeout(job.timer); job.signal?.removeEventListener('abort', job.abort);
  }
  function release(job: Pending, result: Validation) { detach(job); job.resolve(structuredClone(result)); }
  function finish(job: Pending, status: CheckStatus, reason: string) {
    const result = { ...job.validation, checks: checks(status, reason) };
    try {
      store.transaction(() => store.appendEvent({ type: 'validation.updated', projectId: job.projectId, runId: job.runId, data: result }));
      release(job, result);
    } catch (error) { detach(job); job.reject(error); }
  }
  function prune() {
    for (const [id, lease] of leases) if (Date.parse(lease.runtime.expiresAt) <= now()) leases.delete(id);
    for (const job of pending.values()) {
      const lease = leases.get(job.validation.assignedRuntimeId!);
      if (!lease) finish(job, 'unavailable', 'RUNTIME_EXPIRED');
      else if (lease.runtime.runtimeEpoch !== job.validation.runtimeEpoch) finish(job, 'stale', 'RUNTIME_EPOCH_CHANGED');
    }
  }
  const maintenance = setInterval(prune, 1000); maintenance.unref();
  function getOwnedRuntime(owner: string, runtimeId: string): ValidationRuntime {
    open(); assertId(owner); assertId(runtimeId); prune();
    const lease = leases.get(runtimeId);
    if (!lease) stale('RUNTIME_EXPIRED_OR_UNKNOWN');
    if (lease.owner !== owner) throw new StoreError(403, 'FORBIDDEN', 'Runtime başka oturuma ait.');
    return structuredClone(lease.runtime);
  }
  function register(owner: string, input: RegisterRuntimeCommand): ValidationRuntime {
    open(); assertId(owner);
    input = requestBody(input, ['commandId', 'runtimeEpoch', 'engineVersion', 'sampleManifestVersion']);
    assertVersion(input.runtimeEpoch);
    if (input.engineVersion !== engineVersion || input.sampleManifestVersion !== sampleManifestVersion) invalid('Motor/sample sürümü uyuşmuyor.');
    prune();
    let created = false;
    const runtime = store.command(input.commandId, { operation: 'registerRuntime', owner, ...input }, () => {
      if (leases.size >= capacity) throw new StoreError(429, 'AUDIO_UNAVAILABLE', 'Runtime kapasitesi dolu.');
      created = true;
      return { runtimeId: randomUUID(), runtimeEpoch: input.runtimeEpoch, engineVersion, sampleManifestVersion, expiresAt: new Date(now() + leaseMs).toISOString() };
    });
    if (created) leases.set(runtime.runtimeId, { owner, runtime });
    const current = getOwnedRuntime(owner, runtime.runtimeId);
    if (current.runtimeEpoch !== runtime.runtimeEpoch) stale('RUNTIME_EPOCH_CHANGED');
    return structuredClone(runtime);
  }
  function renew(owner: string, runtimeId: string, input: RenewRuntimeCommand): ValidationRuntime {
    input = requestBody(input, ['commandId', 'runtimeEpoch']); assertVersion(input.runtimeEpoch);
    const current = getOwnedRuntime(owner, runtimeId);
    if (input.runtimeEpoch < current.runtimeEpoch) stale('RUNTIME_EPOCH_CHANGED');
    let changed = false;
    const runtime = store.command(input.commandId, { operation: 'renewRuntime', owner, runtimeId, ...input }, () => {
      changed = true;
      return { ...current, runtimeEpoch: input.runtimeEpoch, expiresAt: new Date(now() + leaseMs).toISOString() };
    });
    if (changed) leases.set(runtimeId, { owner, runtime });
    prune(); return structuredClone(runtime);
  }
  function request(input: RequestValidation): Promise<Validation> {
    open(); assertId(input.projectId); assertId(input.runId); assertText(input.code, 256 * 1024);
    if (!input.code.trim() || !Number.isFinite(input.durationSeconds) || input.durationSeconds < 30 || input.durationSeconds > 90 ||
        (input.timeoutMs !== undefined && (!Number.isFinite(input.timeoutMs) || input.timeoutMs < 0))) invalid('Doğrulama süresi/kodu geçersiz.');
    if (input.runtimeId !== undefined) assertId(input.runtimeId);
    const run = state.get(input.runId);
    if (run.projectId !== input.projectId) invalid('Run/proje uyuşmuyor.');
    prune();
    const lease = input.runtimeId ? leases.get(input.runtimeId) : undefined;
    const validation: Validation = { id: randomUUID(), ...(lease ? { assignedRuntimeId: lease.runtime.runtimeId, runtimeEpoch: lease.runtime.runtimeEpoch } : {}),
      codeHash: codeHash(input.code), engineVersion, sampleManifestVersion, checks: checks('not_run', 'NO_RUNTIME'), createdAt: new Date(now()).toISOString() };
    const deadline = Math.min(now() + 5000, now() + (input.timeoutMs ?? 5000), Date.parse(run.deadline));
    let reason: string | undefined;
    let status: CheckStatus = 'unavailable';
    if (!activeRun(run)) { reason = 'RUN_TERMINAL'; status = 'stale'; }
    else if (input.signal?.aborted) { reason = 'REQUEST_ABORTED'; status = 'stale'; }
    else if (!input.runtimeId) { reason = 'NO_RUNTIME'; status = 'not_run'; }
    else if (!lease) reason = 'RUNTIME_EXPIRED_OR_UNKNOWN';
    else if (deadline <= now()) reason = 'RESULT_TIMEOUT';
    if (reason) {
      const result = { ...validation, checks: checks(status, reason) };
      store.transaction(() => store.appendEvent({ type: 'validation.updated', projectId: input.projectId, runId: input.runId, data: result }));
      return Promise.resolve(result);
    }
    if (pending.size >= capacity) throw new StoreError(429, 'AUDIO_UNAVAILABLE', 'Doğrulama kapasitesi dolu.');
    const assignment: ValidationRequest = { validationId: validation.id, assignedRuntimeId: lease!.runtime.runtimeId, runtimeEpoch: lease!.runtime.runtimeEpoch,
      code: input.code, codeHash: validation.codeHash, engineVersion, sampleManifestVersion, durationSeconds: input.durationSeconds };
    store.transaction(() => store.appendEvent({ type: 'validation.requested', projectId: input.projectId, runId: input.runId, data: assignment }));
    return new Promise((resolve, reject) => {
      const job: Pending = { owner: lease!.owner, projectId: input.projectId, runId: input.runId, validation, deadline, signal: input.signal,
        abort: () => finish(job, 'stale', 'REQUEST_ABORTED'), resolve, reject };
      pending.set(validation.id, job); input.signal?.addEventListener('abort', job.abort, { once: true });
      const tick = () => {
        try {
          const current = leases.get(validation.assignedRuntimeId!);
          if (!current || Date.parse(current.runtime.expiresAt) <= now()) { finish(job, 'unavailable', 'RUNTIME_EXPIRED'); return; }
          if (current.runtime.runtimeEpoch !== validation.runtimeEpoch) { finish(job, 'stale', 'RUNTIME_EPOCH_CHANGED'); return; }
          if (!activeRun(state.get(job.runId))) { finish(job, 'stale', 'RUN_TERMINAL'); return; }
          if (now() >= deadline) { finish(job, 'unavailable', 'RESULT_TIMEOUT'); return; }
          job.timer = setTimeout(tick, Math.min(100, deadline - now()));
        } catch (error) { detach(job); job.reject(error); }
      };
      job.timer = setTimeout(tick, Math.min(100, deadline - now()));
    });
  }
  function submit(owner: string, id: string, input: ValidationResultCommand): Validation {
    assertId(owner); assertId(id);
    input = requestBody(input, ['commandId', 'assignedRuntimeId', 'runtimeEpoch', 'codeHash', 'engineVersion', 'sampleManifestVersion', 'checks']);
    assertId(input.assignedRuntimeId); assertVersion(input.runtimeEpoch);
    if (typeof input.codeHash !== 'string' || !/^[a-f0-9]{64}$/.test(input.codeHash)) invalid('Kod hash geçersiz.');
    assertText(input.engineVersion, 256); assertText(input.sampleManifestVersion, 256);
    const resultChecks = parseChecks(input.checks);
    prune();
    const currentJob = pending.get(id);
    if (currentJob) {
      if (currentJob.signal?.aborted || !activeRun(state.get(currentJob.runId))) finish(currentJob, 'stale', 'RUN_TERMINAL_OR_ABORTED');
      else if (now() >= currentJob.deadline) finish(currentJob, 'unavailable', 'RESULT_TIMEOUT');
    }
    let completed: Pending | undefined;
    const result = store.command(input.commandId, { operation: 'validationResult', owner, id, ...input, checks: resultChecks }, () => {
      open();
      const job = pending.get(id);
      if (!job) stale('VALIDATION_NOT_PENDING');
      if (job.owner !== owner) throw new StoreError(403, 'FORBIDDEN', 'Doğrulama başka oturuma ait.');
      const assigned = leases.get(input.assignedRuntimeId);
      if (!assigned) stale('RUNTIME_EXPIRED_OR_UNKNOWN');
      if (assigned.owner !== owner) throw new StoreError(403, 'FORBIDDEN', 'Runtime başka oturuma ait.');
      const runtime = assigned.runtime;
      const expected = job.validation;
      if (expected.assignedRuntimeId !== runtime.runtimeId || expected.runtimeEpoch !== input.runtimeEpoch || runtime.runtimeEpoch !== input.runtimeEpoch ||
          expected.codeHash !== input.codeHash || expected.engineVersion !== input.engineVersion || expected.sampleManifestVersion !== input.sampleManifestVersion) stale('VALIDATION_IDENTITY_MISMATCH');
      const value = { ...expected, checks: resultChecks };
      store.appendEvent({ type: 'validation.updated', projectId: job.projectId, runId: job.runId, data: value });
      completed = job; return value;
    });
    if (completed) release(completed, result);
    return structuredClone(result);
  }
  function close() {
    if (closed) return; closed = true; clearInterval(maintenance);
    for (const job of pending.values()) finish(job, 'unavailable', 'BACKEND_CLOSED');
    leases.clear();
  }
  return { register, renew, getOwnedRuntime, request, submit, close };
}
export type ValidationService = ReturnType<typeof createValidationService>;
export function registerValidationRoutes(app: FastifyInstance, { service, getSessionOwner }: {
  service: ValidationService; getSessionOwner: (request: FastifyRequest) => string;
}) {
  app.addHook('onClose', async () => { service.close(); });
  app.register(async routes => {
    routeErrors(routes);
    routes.post('/api/runtimes', async (request, reply) => reply.code(201).send(service.register(getSessionOwner(request), request.body as RegisterRuntimeCommand)));
    routes.patch<{ Params: { id: string } }>('/api/runtimes/:id', async request => service.renew(getSessionOwner(request), request.params.id, request.body as RenewRuntimeCommand));
    routes.post<{ Params: { id: string } }>('/api/validations/:id/result', async request => service.submit(getSessionOwner(request), request.params.id, request.body as ValidationResultCommand));
  });
}
