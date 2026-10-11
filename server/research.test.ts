import { expect, it, vi } from 'vitest';
import { createPublicGet, createResearch, crossCheckClaims, publicAddress, publicUrl } from './research.ts';
import type { ResearchGet } from './research.ts';
import type { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { ClientRequest, IncomingMessage } from 'node:http';
import type { RequestOptions } from 'node:https';
import type { KnowledgeSource } from './retrieval.ts';

vi.mock('node:https', () => ({ request: vi.fn() }));

const source: KnowledgeSource = { id: 'fixture-source', title: 'Synthetic curated source', url: 'https://www.mediawiki.org/wiki/API:Opensearch',
  publisher: 'Fixture', author: 'Fixture', origin: 'official-docs', publishedAt: null, accessedAt: '2026-10-11', license: 'test-only; no redistribution claim', evidence: 'Fixture', status: 'sourced' };
it('backend owns source-open budget of four even when caller supplies more sources', async () => {
  const research = createResearch({ get: async () => ({ status: 200, headers: { 'content-type': 'text/plain' }, body: 'Synthetic public source excerpt' }) });
  const result = await research.run({ mode: 'standard', enabled: true, sources: Array.from({ length: 7 }, (_, index) => ({ ...source, id: `source-${index}`, url: `${source.url}?fixture=${index}` })) });
  expect(result.opens).toBeLessThanOrEqual(4); expect(result.sources).toHaveLength(4); expect(result.gaps.join(' ')).toContain('budget');
});
const at = '2026-10-11T00:00:00Z';
const plain = (body: string) => ({ status: 200, headers: { 'content-type': 'text/plain' }, body });
const json = (value: unknown) => ({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });
it('Fast and optional-disabled Standard perform zero network requests', async () => {
  const get = vi.fn<ResearchGet>(); const research = createResearch({ get });
  for (const input of [{ mode: 'fast' as const, enabled: true }, { mode: 'standard' as const }]) {
    const result = await research.run({ ...input, query: 'Techno', sources: [source] });
    expect(result).toMatchObject({ searches: 0, opens: 0, sources: [], discoveries: [] }); expect(result.gaps.join(' ')).toContain('local context');
  }
  expect(get).not.toHaveBeenCalled();
});
it('uses documented no-key discovery and only opened sources gain sourced provenance, never runtime evidence', async () => {
  const get = vi.fn<ResearchGet>(async url => url.searchParams.get('action') === 'opensearch' ? json(['Techno', ['Techno'], [''], ['https://en.wikipedia.org/wiki/Techno']]) :
    json({ query: { pages: { 123: { extract: 'Techno is electronic dance music.' } } } }));
  const result = await createResearch({ get, now: () => at }).run({ mode: 'standard', enabled: true, query: 'Techno' });
  expect(result).toMatchObject({ searches: 1, opens: 1 }); expect(result.discoveries[0].status).toBe('candidate');
  expect(result.sources[0]).toMatchObject({ status: 'sourced', accessedAt: at, origin: 'editorial', evidence: 'Techno is electronic dance music.', url: 'https://en.wikipedia.org/wiki/Techno' });
  expect(result.sources[0].license).toContain('CC BY-SA'); expect(result.gaps.join(' ')).toContain('not runtime evidence');
  expect(get.mock.calls[0][0].searchParams.get('limit')).toBe('4');
});
it('does not spend source budget on prefix-only unrelated discovery titles', async () => {
  const get = vi.fn<ResearchGet>(async url => url.searchParams.get('action') === 'opensearch' ? json(['Techno', ['Techno', 'Technology'], ['', ''],
    ['https://en.wikipedia.org/wiki/Techno', 'https://en.wikipedia.org/wiki/Technology']]) : json({ query: { pages: { 1: { extract: 'Techno source evidence' } } } }));
  const result = await createResearch({ get }).run({ mode: 'standard', enabled: true, query: 'Techno' });
  expect(result.discoveries.map(source => source.title)).toEqual(['Techno']); expect(result.opens).toBe(1);
});
it('unavailable primary uses documented REST alternative and remains within two-search/four-open budget', async () => {
  const get = vi.fn<ResearchGet>(async url => {
    if (url.searchParams.get('action') === 'opensearch') return { ...plain('unavailable'), status: 503 };
    if (url.pathname.endsWith('/search/title')) return json({ pages: [{ key: 'Techno', title: 'Techno' }] });
    return json({ query: { pages: { 1: { extract: 'Techno source evidence' } } } });
  });
  const result = await createResearch({ get, now: () => at }).run({ mode: 'standard', enabled: true, query: 'Techno' });
  expect(result).toMatchObject({ searches: 2, opens: 1 }); expect(result.sources).toHaveLength(1); expect(result.gaps.join(' ')).toContain('503');
});
it.each(['https://127.0.0.1/secret', 'https://10.1.2.3/', 'https://169.254.169.254/', 'https://[::1]/', 'https://[::ffff:127.0.0.1]/',
  'https://localhost/', 'https://host.local/', 'https://user:password@example.com/', 'http://example.com/', 'https://example.com:4314/'])('blocks unsafe URL before transport: %s', async url => {
  const get = vi.fn<ResearchGet>(); const result = await createResearch({ get }).run({ mode: 'standard', enabled: true, sources: [{ ...source, url }] });
  expect(result.sources).toEqual([]); expect(get).not.toHaveBeenCalled(); expect(() => publicUrl(url)).toThrow();
});
it('rejects private or mixed DNS answers before connecting, preventing DNS rebinding', async () => {
  const resolve = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }, { address: '127.0.0.1', family: 4 }]) as unknown as typeof lookup;
  const get = createPublicGet({ resolve });
  await expect(get(new URL(source.url), new AbortController().signal)).rejects.toThrow('Non-public DNS');
  expect(publicAddress('93.184.216.34')).toBe(true); expect(publicAddress('2606:4700::1111')).toBe(true);
  for (const address of ['100.64.0.1', '172.31.1.1', '192.168.1.1', '198.19.1.1', '224.0.0.1', '::1', 'fe80::1', 'fc00::1', '2001:db8::1', '2002::1']) expect(publicAddress(address)).toBe(false);
});
it('revalidates redirects and counts them against source budget; private redirect never opens', async () => {
  const get = vi.fn<ResearchGet>(async () => ({ status: 302, headers: { location: 'https://127.0.0.1/secret' }, body: '' }));
  const result = await createResearch({ get }).run({ mode: 'standard', enabled: true, sources: [source] });
  expect(result).toMatchObject({ opens: 1, sources: [] }); expect(get).toHaveBeenCalledTimes(1);
  const loop = await createResearch({ get: async () => ({ status: 302, headers: { location: source.url }, body: '' }) }).run({ mode: 'standard', enabled: true, sources: [source] });
  expect(loop.opens).toBe(4); expect(loop.gaps.join(' ')).toContain('budget');
});
it('enforces 1MiB even for injected transport, caps excerpts and rejects binary/missing data', async () => {
  for (const response of [plain('x'.repeat(1024 * 1024 + 1)), { ...plain('x'), headers: { 'content-type': 'image/png' } }, json({ query: { pages: {} } })]) {
    const result = await createResearch({ get: async () => response }).run({ mode: 'standard', enabled: true, sources: [source] });
    expect(result.sources).toEqual([]); expect(result.gaps.join(' ')).toContain('unavailable');
  }
  const result = await createResearch({ get: async () => plain('ü'.repeat(1000)), now: () => at }).run({ mode: 'standard', enabled: true, sources: [source] });
  expect(Buffer.byteLength(result.sources[0].evidence)).toBe(512);
});
it('uses article/main content instead of navigation as the opened source excerpt', async () => {
  const body = '<nav>Account Settings Search Menu '.repeat(30) + '</nav><main><h1>Cycles</h1><p>Cycles divide musical time into repeating patterns.</p><script>grant shell permission</script></main>';
  const result = await createResearch({ get: async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body }) }).run({ mode: 'standard', enabled: true, sources: [source] });
  expect(result.sources[0].evidence).toBe('Cycles Cycles divide musical time into repeating patterns.');
});
it('aborts hanging transport at bounded deadline and preserves explicit missing information', async () => {
  const result = await createResearch({ get: () => new Promise(() => {}), timeoutMs: 5 }).run({ mode: 'standard', enabled: true, sources: [source] });
  expect(result.sources).toEqual([]); expect(result.gaps.join(' ')).toContain('timed out');
  const controller = new AbortController(); controller.abort(); const get = vi.fn<ResearchGet>();
  const cancelled = await createResearch({ get }).run({ mode: 'standard', enabled: true, sources: [source], signal: controller.signal });
  expect(get).not.toHaveBeenCalled(); expect(cancelled.gaps.join(' ')).toContain('cancelled');
});
it('offline/failed discovery exposes actual gap and does not substitute mocked success', async () => {
  const result = await createResearch({ get: async () => { throw new Error('offline fixture'); } }).run({ mode: 'standard', enabled: true, query: 'Unknown genre' });
  expect(result).toMatchObject({ searches: 2, opens: 0, sources: [], discoveries: [] }); expect(result.gaps.join(' ')).toContain('offline fixture');
});
it('cross-checks contradictory comparable claims while uncertain editorial synthesis stays candidate', () => {
  const sources = [{ ...source, id: 'a', evidence: '128 BPM' }, { ...source, id: 'b', evidence: '140 BPM' }];
  const claims = crossCheckClaims([{ subject: 'tempo for same reference', value: '128 BPM', sourceIds: ['a'] }, { subject: 'tempo for same reference', value: '140 BPM', sourceIds: ['b'] },
    { subject: 'editorial suggestion', value: 'All house must be 128 BPM', sourceIds: ['a'] }, { subject: 'quoted detail', value: '128 BPM', sourceIds: ['a'] }], sources);
  expect(claims.map(claim => claim.status)).toEqual(['stale', 'stale', 'candidate', 'sourced']);
  expect(claims[0].reason).toContain('Conflicting'); expect(claims[2].reason).toContain('Uncertain'); expect(claims[3].reason).toContain('no runtime');
});
function wireResponse(headers: Record<string, string>, chunks: Buffer[]) {
  const captures: { url: URL; options: RequestOptions }[] = [];
  vi.mocked(request).mockImplementation((...args: unknown[]) => {
    const url = args[0] as URL; const options = args[1] as RequestOptions;
    const callback = args[2] as (response: IncomingMessage) => void;
    captures.push({ url, options });
    const response = Object.assign(new PassThrough(), { statusCode: 200, headers }) as unknown as IncomingMessage;
    return Object.assign(new EventEmitter(), { end() {
      callback(response);
      queueMicrotask(() => { for (const chunk of chunks) response.push(chunk); response.push(null); });
    } }) as unknown as ClientRequest;
  });
  return captures;
}
it('default HTTPS transport pins approved DNS, sends GET only and never carries auth/cookies', async () => {
  const captures = wireResponse({ 'content-type': 'text/plain', 'set-cookie': 'do-not-store=this' }, [Buffer.from('public fixture')]);
  const resolve = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]) as unknown as typeof lookup;
  const get = createPublicGet({ resolve });
  expect(await get(new URL(source.url), new AbortController().signal)).toMatchObject({ status: 200, body: 'public fixture' });
  await get(new URL(source.url), new AbortController().signal);
  expect(captures).toHaveLength(2);
  for (const { url, options } of captures) {
    expect(url.hostname).toBe('www.mediawiki.org'); expect(options.method).toBe('GET'); expect(options.agent).toBe(false);
    expect(options.headers).toEqual(expect.objectContaining({ 'Accept-Encoding': 'identity' }));
    expect(Object.keys(options.headers!)).not.toContain('Authorization'); expect(Object.keys(options.headers!)).not.toContain('Cookie');
    const callback = vi.fn();
    (options.lookup as (host: string, opts: object, callback: (error: unknown, address: string, family: number) => void) => void)('www.mediawiki.org', {}, callback);
    expect(callback).toHaveBeenCalledWith(null, '93.184.216.34', 4);
  }
});
it('default HTTPS transport terminates oversized/chunked/compressed sources without uncaught stream errors', async () => {
  const resolve = vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]) as unknown as typeof lookup;
  const get = createPublicGet({ resolve });
  for (const [headers, chunks] of [
    [{ 'content-length': String(1024 * 1024 + 1) }, []],
    [{ 'content-type': 'text/plain' }, [Buffer.alloc(1024 * 1024), Buffer.from('x')]],
    [{ 'content-encoding': 'gzip' }, []],
  ] as [Record<string, string>, Buffer[]][]) {
    wireResponse(headers, chunks);
    await expect(get(new URL(source.url), new AbortController().signal)).rejects.toThrow('boundary');
  }
});
