import { ApiFailure, type StudioApi } from './api';
import type { ProjectState } from './project-state';
import type { StudioTransport } from './transport';
import { validFor } from './transport';
import { ENGINE_VERSION, SAMPLE_MANIFEST_VERSION } from './audio/events';
import { activeRun } from './events';
import { failureChecks } from './validation';
import type { AppEvent, ValidationChecks, ValidationResultCommand, ValidationRuntime } from '../shared/types';

type Assignment = AppEvent & { type: 'validation.requested' };
export function createValidationClient(api: StudioApi, studio: ProjectState, transport: StudioTransport) {
  let lease: ValidationRuntime | null = null;
  let registration: Parameters<StudioApi['registerRuntime']>[0] | null = null;
  let renewal: Parameters<StudioApi['renewRuntime']>[1] | null = null;
  let connecting: Promise<string> | null = null;
  let disposed = false;
  let busy = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const completed = new Set<string>();
  const results = new Map<string, { assignment: Assignment; command: ValidationResultCommand }>();
  const current = (assignment: Assignment) => !disposed && !!lease && assignment.data.assignedRuntimeId === lease.runtimeId && assignment.data.runtimeEpoch === transport.controller?.runtimeEpoch && assignment.data.engineVersion === ENGINE_VERSION && assignment.data.sampleManifestVersion === SAMPLE_MANIFEST_VERSION && studio.getState().snapshot?.project.id === assignment.projectId && studio.getState().snapshot?.runs.some(run => run.id === assignment.runId && activeRun(run));
  async function ensure(force = false) {
    if (disposed) throw new Error('VALIDATION_CLIENT_CLOSED');
    if (connecting) return connecting;
    connecting = (async () => {
      const epoch = transport.ensureRuntime().runtimeEpoch;
      if (!force && lease && lease.runtimeEpoch === epoch && Date.parse(lease.expiresAt) > Date.now() + 15_000) return lease.runtimeId;
      try {
        if (!lease) {
          registration ??= { commandId: crypto.randomUUID(), runtimeEpoch: epoch, engineVersion: ENGINE_VERSION, sampleManifestVersion: SAMPLE_MANIFEST_VERSION };
          lease = await api.registerRuntime(registration); registration = null;
        } else {
          renewal ??= { commandId: crypto.randomUUID(), runtimeEpoch: epoch };
          lease = await api.renewRuntime(lease.runtimeId, renewal); renewal = null;
        }
      } catch (error) {
        if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) { lease = null; registration = null; renewal = null; }
        throw error;
      }
      if (lease.engineVersion !== ENGINE_VERSION || lease.sampleManifestVersion !== SAMPLE_MANIFEST_VERSION || lease.runtimeEpoch !== transport.controller?.runtimeEpoch) throw new Error('STALE_VALIDATION');
      if (disposed) throw new Error('VALIDATION_CLIENT_CLOSED');
      timer ??= setInterval(() => { void ensure(true).then(process).catch(() => {}); }, 15_000);
      return lease.runtimeId;
    })().finally(() => { connecting = null; });
    return connecting;
  }
  async function submit(id: string) {
    const result = results.get(id); if (!result) return;
    if (!current(result.assignment)) { results.delete(id); completed.add(id); return; }
    try { await api.validationResult(id, result.command); results.delete(id); completed.add(id); }
    catch (error) {
      if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) { results.delete(id); completed.add(id); }
      else { clearTimeout(retry); retry = setTimeout(() => void process(), 750); }
    }
  }
  async function process() {
    if (disposed || busy || transport.getState().busy) return;
    busy = true;
    try {
      for (const id of results.keys()) await submit(id);
      for (const assignment of studio.getState().validationRequests) {
        const { validationId, ...snapshot } = assignment.data;
        if (completed.has(validationId) || results.has(validationId) || !current(assignment)) continue;
        let checks: ValidationChecks;
        try {
          if (transport.getState().status === 'previewing') throw new Error('PREVIEW_ACTIVE');
          await transport.check(async () => ({ ...snapshot, label: 'Sunucu kod kontrolü' }));
          const value = transport.controller?.validation ?? null;
          if (!validFor(value, snapshot, snapshot.runtimeEpoch)) throw new Error('STALE_VALIDATION');
          checks = { ...value!.checks, audioHealth: { status: 'not_run', message: 'PREPARE_ONLY' } };
        } catch (error) { checks = failureChecks(error instanceof Error ? error.message.slice(0, 100) : 'AUDIO_UNAVAILABLE'); }
        if (!current(assignment)) { completed.add(validationId); continue; }
        results.set(validationId, { assignment, command: { commandId: crypto.randomUUID(), assignedRuntimeId: snapshot.assignedRuntimeId, runtimeEpoch: snapshot.runtimeEpoch, codeHash: snapshot.codeHash, engineVersion: snapshot.engineVersion, sampleManifestVersion: snapshot.sampleManifestVersion, checks } });
        await submit(validationId);
      }
    } finally { busy = false; if (studio.getState().validationRequests.some(item => current(item) && !completed.has(item.data.validationId) && !results.has(item.data.validationId))) queueMicrotask(() => void process()); }
  }
  const unsubscribe = studio.subscribe(() => { void process(); });
  const unsubscribeAudio = transport.subscribe(() => {
    if (lease && lease.runtimeEpoch !== transport.controller?.runtimeEpoch) void ensure().then(process).catch(() => {});
    else void process();
  });
  return { ensure, process, get runtimeId() { return lease?.runtimeId; }, dispose() { disposed = true; clearInterval(timer); clearTimeout(retry); unsubscribe(); unsubscribeAudio(); results.clear(); } };
}
