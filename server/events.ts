import type { FastifyInstance } from 'fastify';
import { StoreError, type Store } from './store.ts';
import { routeErrors } from './run-state.ts';

export function registerEventRoutes(app: FastifyInstance, { store }: { store: Store }) {
  const connections = new Set<() => void>();
  app.addHook('preClose', async () => { for (const close of connections) close(); });
  app.register(async routes => {
    routeErrors(routes);
    routes.get<{ Params: { id: string }; Querystring: { after?: string } }>('/api/projects/:id/events', async (request, reply) => {
      const value = request.headers['last-event-id'] ?? request.query.after ?? '0';
      if (typeof value !== 'string' || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new StoreError(400, 'VALIDATION_FAILED', 'Olay sıra numarası geçersiz.');
      let after = Number(value);
      const snapshot = store.getProject(request.params.id);
      if (after > snapshot.lastSeq) throw new StoreError(409, 'VERSION_CONFLICT', 'Olay sırası projeden ileride.', { lastSeq: snapshot.lastSeq });
      reply.hijack();
      reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      reply.raw.write(': connected\n\n');
      let closed = false;
      const close = () => { if (closed) return; closed = true; clearInterval(timer); connections.delete(close); reply.raw.end(); };
      const replay = () => {
        try {
          for (const event of store.events(request.params.id, after)) {
            if (!reply.raw.write(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`)) { close(); return; }
            after = event.seq;
          }
        } catch { close(); }
      };
      const timer = setInterval(replay, 25);
      connections.add(close); reply.raw.on('close', close); replay();
    });
  });
}
