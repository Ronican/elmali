import type { FastifyInstance } from 'fastify';
import type { ApiError, DraftWriteCommand, GenerationMode } from '../shared/types.ts';
import { assertId, StoreError } from './store.ts';
import type { Store } from './store.ts';

function body<T>(input: unknown, fields: string[]): T {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !fields.includes(key))) {
    throw new StoreError(400, 'VALIDATION_FAILED', 'İstek şeması geçersiz.');
  }
  assertId((input as Record<string, unknown>).commandId);
  return input as T;
}
export function registerProjectRoutes(app: FastifyInstance, { store }: { store: Store }) {
  app.register(async routes => {
    routes.setErrorHandler((error, _request, reply) => {
      if (error instanceof StoreError) {
        return reply.code(error.statusCode).send({ error: { code: error.code, message: error.message, retryable: false, ...(error.details ? { details: error.details } : {}) } } satisfies ApiError);
      }
      if (error instanceof Error && 'statusCode' in error && (error.statusCode === 400 || error.statusCode === 413 || error.statusCode === 415)) {
        return reply.code(error.statusCode).send({ error: { code: 'VALIDATION_FAILED', message: 'İstek şeması veya boyutu geçersiz.', retryable: false } } satisfies ApiError);
      }
      routes.log.error(error);
      return reply.code(500).send({ error: { code: 'INTERNAL_ERROR', message: 'Kayıt tamamlanamadı.', retryable: true } } satisfies ApiError);
    });
    routes.get('/api/projects', async () => store.listProjects());
    routes.post('/api/projects', async (request, reply) => {
      const input = body<{ commandId: string; name: string; brief?: string }>(request.body, ['commandId', 'name', 'brief']);
      return reply.code(201).send(store.createProject(input));
    });
    routes.get<{ Params: { id: string } }>('/api/projects/:id', async request => store.getProject(request.params.id));
    routes.patch<{ Params: { id: string } }>('/api/projects/:id', async request => {
      const input = body<{ commandId: string; mode: GenerationMode; expectedSettingsVersion: number }>(request.body, ['commandId', 'mode', 'expectedSettingsVersion']);
      return store.updateSettings(request.params.id, input);
    });
    routes.patch<{ Params: { id: string } }>('/api/projects/:id/draft', { bodyLimit: 2 * 1024 * 1024 }, async request => {
      const input = body<DraftWriteCommand>(request.body, ['commandId', 'code', 'expectedVersion']);
      return store.writeDraft(request.params.id, input);
    });
    routes.post<{ Params: { id: string } }>('/api/projects/:id/restore', async request => {
      const input = body<{ commandId: string; revisionId: string; expectedDraftVersion: number }>(request.body, ['commandId', 'revisionId', 'expectedDraftVersion']);
      return store.restoreRevision(request.params.id, input);
    });
  });
}
