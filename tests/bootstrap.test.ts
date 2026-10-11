import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';

const port = Number(process.env.ELMALI_TEST_PORT ?? 4310);
const host = `127.0.0.1:${port}`;
const origin = `http://${host}`;

describe('T01 localhost shell', () => {
  const cleanups: (() => Promise<unknown>)[] = [];
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  it('returns a minimal health response', async () => {
    const app = await createApp({ port });
    cleanups.push(() => app.close());
    const response = await app.inject({ url: '/api/health', headers: { host } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ok: true });
  });

  it('serves only the static UI root and preserves missing API/asset responses', async () => {
    const root = await mkdtemp(join(tmpdir(), 'elmali-bootstrap-'));
    cleanups.push(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, 'index.html'), '<h1>Elmali fixture</h1>');
    await writeFile(join(root, 'shell.js'), 'console.log("fixture");');
    const app = await createApp({ uiRoot: root, port });
    cleanups.push(() => app.close());
    const headers = { host };
    expect((await app.inject({ url: '/', headers })).body).toContain('Elmali fixture');
    expect((await app.inject({ url: '/shell.js', headers })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/missing', headers })).statusCode).toBe(404);
    expect((await app.inject({ url: '/missing.js', headers })).statusCode).toBe(404);
    expect((await app.inject({ url: '/../package.json', headers })).statusCode).toBe(404);
  });

  it.each([
    { host: `evil.example:${port}` },
    { host, origin: 'https://evil.example' },
    { host, origin: 'null' },
    { host, origin: 'http://127.0.0.1:1' },
  ])('denies an unauthorized Host or Origin: %j', async (headers) => {
    const app = await createApp({ port });
    cleanups.push(() => app.close());
    const response = await app.inject({ url: '/api/health', headers });
    expect(response.statusCode).toBe(403);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('closes the loopback listener so the port can be reused', async () => {
    const app = await createApp({ port });
    cleanups.push(() => app.close());
    await app.listen({ host: '127.0.0.1', port });
    expect((await fetch(`${origin}/api/health`)).status).toBe(200);
    await app.close();
    const next = await createApp({ port });
    cleanups.push(() => next.close());
    await expect(next.listen({ host: '127.0.0.1', port })).resolves.toBe(origin);
  });
});
