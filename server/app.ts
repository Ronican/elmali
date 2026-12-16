import { registerSampleRoutes } from './samples.ts';
import Fastify from 'fastify';
import staticFiles from '@fastify/static';
import { access } from 'node:fs/promises';
import { lstatSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createStore } from './store.ts';
import { registerLocalSession } from './local-session.ts';
import { registerProjectRoutes } from './projects.ts';
import type { ApiError, HealthResponse } from '../shared/types.ts';
import { createCodexProvider } from './codex.ts';
import { createClaudeProvider } from './claude.ts';
import { createAgyProvider } from './agy.ts';
import { createRunService, registerRunRoutes, type RunProvider } from './runs.ts';
import { registerProposalRoutes } from './proposals.ts';
import { registerEventRoutes } from './events.ts';
import { loadProductContext } from './product-context.ts';
import { createValidationService, registerValidationRoutes } from './validations.ts';
import type { createResearch } from './research.ts';

export interface AppOptions {
  dev?: boolean;
  uiRoot?: string;
  port?: number;
  dataDir?: string;
  provider?: RunProvider;
  researchService?: Pick<ReturnType<typeof createResearch>, 'run'>;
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
      const { getSessionOwner } = registerLocalSession(app, { origin });
      registerProjectRoutes(app, { store });
      registerSampleRoutes(app, { store });
      const workspaceDir = join(dirname(store.path), 'codex-workspace');
      mkdirSync(workspaceDir, { recursive: true, mode: 0o700 });
      if (lstatSync(workspaceDir).isSymbolicLink() || !lstatSync(workspaceDir).isDirectory()) throw new Error('Invalid Codex workspace');
      // Music engine: the user's own Antigravity (Google OAuth) CLI by default. Claude and Codex remain available via ELMALI_PROVIDER.
      const providerName = process.env.ELMALI_PROVIDER || 'agy';
      const provider = options.provider ?? (
        providerName === 'agy'
          ? createAgyProvider({ workspaceDir, model: process.env.ELMALI_AGY_MODEL || undefined, fastModel: process.env.ELMALI_AGY_FAST_MODEL || undefined, effort: process.env.ELMALI_AGY_EFFORT || undefined })
          : providerName === 'claude'
            ? createClaudeProvider({ workspaceDir, model: process.env.ELMALI_CLAUDE_MODEL || undefined, fastModel: process.env.ELMALI_CLAUDE_FAST_MODEL || undefined, effort: process.env.ELMALI_CLAUDE_EFFORT || undefined })
            : providerName === 'codex'
              ? createCodexProvider({ workspaceDir })
              : (() => { throw new Error(`Unsupported ELMALI_PROVIDER: ${providerName}`); })()
      );
      const product = loadProductContext(store);
      const validation = createValidationService({ store, engineVersion: product.engineVersion, sampleManifestVersion: product.sampleManifest.version });
      const service = createRunService({ store, provider, product, validation, researchService: options.researchService });
      app.addHook('preClose', async () => { await service.close(); validation.close(); });
      registerValidationRoutes(app, { service: validation, getSessionOwner });
      registerRunRoutes(app, { service, validation, getSessionOwner }); registerProposalRoutes(app, { store }); registerEventRoutes(app, { store });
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
