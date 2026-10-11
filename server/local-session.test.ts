import Fastify from 'fastify';
import { expect, it } from 'vitest';
import { registerLocalSession } from './local-session.ts';
const origin = 'http://127.0.0.1:4313';
const host = '127.0.0.1:4313';
it('protects the API with an application session before reading project data', async () => {
  const app = Fastify(); registerLocalSession(app, { origin }); app.get('/api/projects', async () => ['private']);
  try {
    const result = await app.inject({ url: '/api/projects', headers: { host } });
    expect(result.statusCode).toBe(401);
    expect(result.json()).toMatchObject({ error: { code: 'AUTH_REQUIRED' } });
  } finally { await app.close(); }
});

it.each([
  { host: 'evil.example:4313' }, { host, origin: 'null' }, { host, origin: 'https://evil.example' },
  { host, origin: 'http://127.0.0.1:4312' }, { host, 'sec-fetch-site': 'cross-site' }, { host, 'sec-fetch-site': 'same-site' },
])('bootstrap denies hostile boundary %j without granting a cookie or CORS', async headers => {
  const app = Fastify(); registerLocalSession(app, { origin });
  try {
    const result = await app.inject({ url: '/api/session', headers });
    expect(result.statusCode).toBe(403); expect(result.headers['set-cookie']).toBeUndefined(); expect(result.headers['access-control-allow-origin']).toBeUndefined();
  } finally { await app.close(); }
});
it('binds CSRF to the HttpOnly Strict session, reuses bootstrap, and permits same-origin reads', async () => {
  const app = Fastify(); registerLocalSession(app, { origin }); app.get('/api/projects', async () => []); app.post('/api/projects', async () => ({ saved: true }));
  try {
    const bootstrap = await app.inject({ url: '/api/session', headers: { host, 'sec-fetch-site': 'same-origin' } });
    const setCookie = String(bootstrap.headers['set-cookie']); const cookie = setCookie.split(';')[0]; const token = bootstrap.json().csrfToken;
    expect(setCookie).toContain('HttpOnly'); expect(setCookie).toContain('SameSite=Strict'); expect(bootstrap.headers['cache-control']).toBe('no-store');
    expect((await app.inject({ url: '/api/session', headers: { host, cookie } })).json().csrfToken).toBe(token);
    expect((await app.inject({ url: '/api/projects', headers: { host, cookie } })).statusCode).toBe(200);
    for (const badToken of [undefined, 'wrong', 'ş'.repeat(token.length)]) {
      const result = await app.inject({ method: 'POST', url: '/api/projects', headers: { host, cookie, ...(badToken ? { 'x-csrf-token': badToken } : {}) } });
      expect(result.statusCode).toBe(403);
    }
    const headers = { host, origin, cookie, 'x-csrf-token': token };
    expect((await app.inject({ method: 'POST', url: '/api/projects', headers })).statusCode).toBe(200);
    const second = await app.inject({ url: '/api/session', headers: { host } });
    expect((await app.inject({ method: 'POST', url: '/api/projects', headers: { ...headers, 'x-csrf-token': second.json().csrfToken } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/projects', headers: { ...headers, cookie: `${cookie}; ${cookie}` } })).statusCode).toBe(401);
  } finally { await app.close(); }
});
