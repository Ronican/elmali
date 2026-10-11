import Fastify from 'fastify';
import staticFiles from '@fastify/static';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { createStore } from './store.ts';
import { registerLocalSession } from './local-session.ts';
import { registerProjectRoutes } from './projects.ts';
import type { ApiError, HealthResponse } from '../shared/types.ts';

export interface AppOptions {
  dev?: boolean;
  uiRoot?: string;
  port?: number;
  dataDir?: string;
}

export async function createApp(options: AppOptions = {}) {
  const app = Fastify({ bodyLimit: 256 * 1024 });
  const authority = `127.0.0.1:${options.port ?? 4310}`;
  const origin = `http://${authority}`;

  // Register before Vite middleware so dev requests use the same trust boundary.
  if (options.dataDir === undefined) app.addHook('onRequest', async (request, reply) => {
    if (request.headers.host !== authority ||
        (request.headers.origin !== undefined && request.headers.origin !== origin)) {
      return reply.code(403).send({
        error: { code: 'FORBIDDEN', message: 'Yerel uygulama kaynağı gerekli.', retryable: false },
      } satisfies ApiError);
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    app.log.error(error);
    return reply.code(500).send({
      error: { code: 'INTERNAL_ERROR', message: 'Sunucu isteği tamamlayamadı.', retryable: false },
    } satisfies ApiError);
  });

  app.get('/api/health', async (): Promise<HealthResponse> => ({ ok: true }));

  try {
    if (options.dataDir !== undefined) {
      const store = createStore({ dataDir: options.dataDir });
      app.addHook('onClose', async () => { store.close(); });
      registerLocalSession(app, { origin });
      registerProjectRoutes(app, { store });
    }
    if (options.dev) {
      const { createServer } = await import('vite');
      const { default: middie } = await import('@fastify/middie');
      const vite = await createServer({
        server: { middlewareMode: true, hmr: { server: app.server } },
        appType: 'spa',
      });
      app.addHook('preClose', async () => { await vite.close(); });
      await app.register(middie);
      app.use((request, response, next) => {
        if (request.url?.split('?')[0].startsWith('/api/')) return next();
        vite.middlewares(request, response, next);
      });
    } else if (options.uiRoot) {
      await access(join(options.uiRoot, 'index.html'));
      await app.register(staticFiles, { root: options.uiRoot, dotfiles: 'deny' });
    }
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
