import Fastify from 'fastify';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../server/store.ts';
import { registerEventRoutes } from '../server/events.ts';
import { createRunState } from '../server/run-state.ts';
import { registerLocalSession } from '../server/local-session.ts';
import { createValidationService, registerValidationRoutes } from '../server/validations.ts';
import type { ValidationRequest, ValidationResultCommand } from '../shared/types.ts';
export const port = Number(process.env.ELMALI_TEST_PORT ?? 4316);
export const host = `127.0.0.1:${port}`;
export const origin = `http://${host}`;
export const versions = { engineVersion: 'engine', sampleManifestVersion: 'samples' };
export const registration = { commandId: 'register', runtimeEpoch: 1, ...versions };
export const passed = { syntax: { status: 'passed' as const }, runtime: { status: 'passed' as const }, sample: { status: 'passed' as const }, audioHealth: { status: 'not_run' as const } };
export function result(assignment: ValidationRequest, commandId = 'result'): ValidationResultCommand {
  return { commandId, assignedRuntimeId: assignment.assignedRuntimeId, runtimeEpoch: assignment.runtimeEpoch, codeHash: assignment.codeHash,
    engineVersion: assignment.engineVersion, sampleManifestVersion: assignment.sampleManifestVersion, checks: structuredClone(passed) };
}
export function validationFixture() {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-validation-'));
  const store = createStore({ dataDir }); const service = createValidationService({ store, ...versions });
  const state = createRunState(store);
  const { project } = store.createProject({ commandId: 'project', name: 'validation' });
  const run = state.start(project.id, { commandId: 'run', message: 'techno', mode: 'fast', expectedDraftVersion: 0 });
  const request = (extra = {}) => service.request({ projectId: project.id, runId: run.id, code: 's("bd")', durationSeconds: 60, ...extra });
  const assignment = () => store.events(project.id, 0).filter(e => e.type === 'validation.requested').at(-1)!.data as ValidationRequest;
  return { dataDir, store, service, state, projectId: project.id, run, request, assignment,
    close() { service.close(); store.close(); rmSync(dataDir, { recursive: true, force: true }); } };
}
export async function validationHttpFixture() {
  const fixture = validationFixture(); const app = Fastify();
  const session = registerLocalSession(app, { origin });
  registerValidationRoutes(app, { service: fixture.service, getSessionOwner: session.getSessionOwner });
  registerEventRoutes(app, { store: fixture.store });
  const login = async () => {
    const bootstrap = await app.inject({ url: '/api/session', headers: { host } });
    return { host, origin, cookie: String(bootstrap.headers['set-cookie']).split(';')[0], 'x-csrf-token': bootstrap.json().csrfToken as string };
  };
  const headers = await login();
  return { ...fixture, app, headers, login, async close() { await app.close(); fixture.close(); } };
}
