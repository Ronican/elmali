import Fastify from 'fastify';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CodexEvent } from '../server/provider-codex.ts';
import { createStore } from '../server/store.ts';
import { createRunService, registerRunRoutes, type RunProvider } from '../server/runs.ts';
import { registerProposalRoutes } from '../server/proposals.ts';
import { registerEventRoutes } from '../server/events.ts';
import { registerLocalSession } from '../server/local-session.ts';
import { registerProjectRoutes } from '../server/projects.ts';
import { loadProductContext } from '../server/product-context.ts';
import { createValidationService, registerValidationRoutes } from '../server/validations.ts';

export const port = Number(process.env.ELMALI_TEST_PORT ?? 4311); export const host = `127.0.0.1:${port}`; export const origin = `http://${host}`;
export const candidate = readFileSync(new URL('./fixtures/provider-output-valid.json', import.meta.url), 'utf8');
type FixtureEvent = CodexEvent extends infer E ? E extends CodexEvent ? Omit<E, 'threadId' | 'turnId'> : never : never;
export class FixtureProvider implements RunProvider {
  listeners = new Set<(event: CodexEvent) => void>();
  starts = 0; connections = 0; cancelled: string[] = []; answers: unknown[] = []; prompts: string[] = [];
  threadCount = 0; turns: { threadId: string; turnId: string; options: Parameters<RunProvider['startTurn']>[0] }[] = [];
  paused: string[] = []; resumed: string[] = [];
  startGate?: Promise<void>; cancelGate?: Promise<void>;
  connectError?: Error; startError?: Error;
  async connect() { this.connections++; if (this.connectError) throw this.connectError; return { status: { connected: true, authMethod: 'chatgpt' as const, features: [] }, models: [] }; }
  async startThread() { this.threadCount++; return this.threadCount === 1 ? 'thread' : `thread-${this.threadCount}`; }
  async startTurn(options: Parameters<RunProvider['startTurn']>[0]) {
    this.starts++; this.prompts.push(options.input); await this.startGate;
    if (this.startError) throw this.startError;
    const ids = { threadId: options.threadId, turnId: this.starts === 1 ? 'turn' : `turn-${this.starts}` };
    this.turns.push({ ...ids, options }); return ids;
  }
  subscribe(listener: (event: CodexEvent) => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  emit(event: FixtureEvent, threadId = 'thread', turnId = this.turns.filter(turn => turn.threadId === threadId).at(-1)?.turnId ?? 'turn') {
    for (const listener of this.listeners) listener({ threadId, turnId, ...event } as CodexEvent);
  }
  answerInput(_thread: string, _request: string, response: unknown) { this.answers.push(response); }
  async cancel(thread: string) { this.cancelled.push(thread); await this.cancelGate; }
  async close() {}
  pauseDeadline(threadId: string) { this.paused.push(threadId); }
  resumeDeadline(threadId: string) { this.resumed.push(threadId); }
}
export async function runsFixture(inputTimeoutMs?: number, options: Pick<Parameters<typeof createRunService>[0], 'researchService'> = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-run-http-'));
  const store = createStore({ dataDir }); const provider = new FixtureProvider();
  const product = loadProductContext(store);
  const validation = createValidationService({ store, engineVersion: product.engineVersion, sampleManifestVersion: product.sampleManifest.version });
  const service = createRunService({ store, provider, inputTimeoutMs, product, validation, ...options });
  const app = Fastify(); const { getSessionOwner } = registerLocalSession(app, { origin }); registerProjectRoutes(app, { store });
  registerValidationRoutes(app, { service: validation, getSessionOwner });
  registerRunRoutes(app, { service, validation, getSessionOwner }); registerProposalRoutes(app, { store }); registerEventRoutes(app, { store });
  const bootstrap = await app.inject({ url: '/api/session', headers: { host } });
  const headers = { host, origin, cookie: String(bootstrap.headers['set-cookie']).split(';')[0], 'x-csrf-token': bootstrap.json().csrfToken };
  const { project } = store.createProject({ commandId: 'project', name: 'runs' });
  const start = async (extra = {}) => {
    const response = await app.inject({ method: 'POST', url: `/api/projects/${project.id}/runs`, headers,
      payload: { commandId: 'start', message: 'techno', mode: 'fast', expectedDraftVersion: 0, ...extra } });
    await new Promise(resolve => setImmediate(resolve)); return response;
  };
  return { app, store, provider, service, validation, product, headers, projectId: project.id, start, dataDir,
    async close() { await app.close(); await service.close(); store.close(); rmSync(dataDir, { recursive: true, force: true }); } };
}
