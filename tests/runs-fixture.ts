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

export const host = '127.0.0.1:4311'; export const origin = `http://${host}`;
export const candidate = readFileSync(new URL('./fixtures/provider-output-valid.json', import.meta.url), 'utf8');
type FixtureEvent = CodexEvent extends infer E ? E extends CodexEvent ? Omit<E, 'threadId' | 'turnId'> : never : never;
export class FixtureProvider implements RunProvider {
  listeners = new Set<(event: CodexEvent) => void>();
  starts = 0; connections = 0; cancelled: string[] = []; answers: unknown[] = []; prompts: string[] = [];
  startGate?: Promise<void>; cancelGate?: Promise<void>;
  connectError?: Error; startError?: Error;
  async connect() { this.connections++; if (this.connectError) throw this.connectError; return { status: { connected: true, authMethod: 'chatgpt' as const, features: [] }, models: [] }; }
  async startThread() { return 'thread'; }
  async startTurn(options: Parameters<RunProvider['startTurn']>[0]) {
    this.starts++; this.prompts.push(options.input); await this.startGate;
    if (this.startError) throw this.startError;
    return { threadId: 'thread', turnId: 'turn' };
  }
  subscribe(listener: (event: CodexEvent) => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  emit(event: FixtureEvent) {
    for (const listener of this.listeners) listener({ threadId: 'thread', turnId: 'turn', ...event } as CodexEvent);
  }
  answerInput(_thread: string, _request: string, response: unknown) { this.answers.push(response); }
  async cancel(thread: string) { this.cancelled.push(thread); await this.cancelGate; }
  async close() {}
}
export async function runsFixture(inputTimeoutMs?: number) {
  const dataDir = mkdtempSync(join(tmpdir(), 'elmali-run-http-'));
  const store = createStore({ dataDir }); const provider = new FixtureProvider();
  const service = createRunService({ store, provider, inputTimeoutMs });
  const app = Fastify(); registerLocalSession(app, { origin }); registerProjectRoutes(app, { store });
  registerRunRoutes(app, { service }); registerProposalRoutes(app, { store }); registerEventRoutes(app, { store });
  const bootstrap = await app.inject({ url: '/api/session', headers: { host } });
  const headers = { host, origin, cookie: String(bootstrap.headers['set-cookie']).split(';')[0], 'x-csrf-token': bootstrap.json().csrfToken };
  const { project } = store.createProject({ commandId: 'project', name: 'runs' });
  const start = async (extra = {}) => {
    const response = await app.inject({ method: 'POST', url: `/api/projects/${project.id}/runs`, headers,
      payload: { commandId: 'start', message: 'techno', mode: 'fast', expectedDraftVersion: 0, ...extra } });
    await new Promise(resolve => setImmediate(resolve)); return response;
  };
  return { app, store, provider, service, headers, projectId: project.id, start, dataDir,
    async close() { await app.close(); await service.close(); store.close(); rmSync(dataDir, { recursive: true, force: true }); } };
}
