import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ApiError } from '../shared/types.ts';
import { StoreError } from './store.ts';

const cookieName = 'elmali-session';
const lifetime = 12 * 60 * 60 * 1000;
function sessionCookie(request: FastifyRequest) {
  const values = (request.headers.cookie ?? '').split(';').map(part => part.trim()).filter(part => part.startsWith(`${cookieName}=`));
  return values.length === 1 ? values[0].slice(cookieName.length + 1) : undefined;
}
export function registerLocalSession(app: FastifyInstance, { origin }: { origin: string }) {
  const url = new URL(origin);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.origin !== origin) throw new Error('Canonical loopback HTTP origin required');
  type Session = { owner: string; csrfToken: string; expires: number };
  const sessions = new Map<string, Session>();
  const authorized = new WeakMap<FastifyRequest, { key: string; session: Session }>();
  app.addHook('onClose', async () => { sessions.clear(); });
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (request.headers.host !== url.host ||
        (request.headers.origin !== undefined && request.headers.origin !== origin) ||
        (request.headers['sec-fetch-site'] !== undefined && !['same-origin', 'none'].includes(String(request.headers['sec-fetch-site'])))) {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Yerel uygulama kaynağı gerekli.', retryable: false } } satisfies ApiError);
    }
    const path = request.url.split('?')[0];
    if (!path.startsWith('/api/') || path === '/api/health' || (path === '/api/session' && request.method === 'GET')) return;
    const key = sessionCookie(request);
    const session = key ? sessions.get(key) : undefined;
    if (!session || session.expires <= Date.now()) {
      if (key) sessions.delete(key);
      return reply.code(401).send({ error: { code: 'AUTH_REQUIRED', message: 'Yerel oturum gerekli.', retryable: false } } satisfies ApiError);
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      const token = request.headers['x-csrf-token'];
      if (typeof token !== 'string' || Buffer.byteLength(token) !== Buffer.byteLength(session.csrfToken) || !timingSafeEqual(Buffer.from(token), Buffer.from(session.csrfToken))) {
        return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'CSRF doğrulaması gerekli.', retryable: false } } satisfies ApiError);
      }
    }
    authorized.set(request, { key: key!, session });
  });
  app.get('/api/session', async (request, reply) => {
    const now = Date.now();
    for (const [key, value] of sessions) if (value.expires <= now) sessions.delete(key);
    const existing = sessionCookie(request);
    let key = existing && sessions.has(existing) ? existing : undefined;
    if (!key) {
      if (sessions.size >= 1024) sessions.delete(sessions.keys().next().value!);
      key = randomBytes(32).toString('base64url');
      sessions.set(key, { owner: randomUUID(), csrfToken: randomBytes(32).toString('base64url'), expires: now + lifetime });
    }
    reply.header('Set-Cookie', `${cookieName}=${key}; Path=/; HttpOnly; SameSite=Strict`);
    return { csrfToken: sessions.get(key)!.csrfToken };
  });
  return { getSessionOwner(request: FastifyRequest): string {
    const proof = authorized.get(request);
    if (!proof || sessions.get(proof.key) !== proof.session || proof.session.expires <= Date.now()) throw new StoreError(401, 'AUTH_REQUIRED', 'Yerel oturum gerekli.');
    return proof.session.owner;
  } };
}
