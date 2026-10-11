import type { GenerationMode } from '../shared/types.ts';
import type { KnowledgeSource } from './retrieval.ts';
import { validateCorpus } from './retrieval.ts';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';
import { boundedText } from './brief.ts';
import { assertText } from './store.ts';

export interface ResearchResponse { status: number; headers: Record<string, string | undefined>; body: string }
export type ResearchGet = (url: URL, signal: AbortSignal) => Promise<ResearchResponse>;
export interface ResearchInput { mode: GenerationMode; enabled?: boolean; query?: string; sources?: KnowledgeSource[]; signal?: AbortSignal }
export interface ResearchResult { sources: KnowledgeSource[]; discoveries: KnowledgeSource[]; searches: number; opens: number; gaps: string[] }
const MAX_SOURCE_BYTES = 1024 * 1024;
export function publicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 ||
      a === 192 && (b === 168 || b === 0 || b === 2) || a === 100 && b >= 64 && b <= 127 ||
      a === 198 && (b === 18 || b === 19 || b === 51 && c === 100) || a === 203 && b === 0 && c === 113);
  }
  // Restrict IPv6 to global unicast; reject transition/documentation/protocol-assignment space.
  if (isIP(address) === 6) return /^[23][0-9a-f]{3}:/i.test(address) && !/^200[12]:/i.test(address);
  return false;
}
export function publicUrl(value: string | URL): URL {
  const url = new URL(value); const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443' || url.hash ||
    !host.includes('.') && !isIP(host) || /(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid)$/.test(host) ||
    isIP(host) && !publicAddress(host)) throw new Error('Public HTTPS source URL required.');
  return url;
}
function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const aborted = () => reject(new Error('Research aborted or timed out.'));
    if (signal.aborted) { aborted(); return; }
    signal.addEventListener('abort', aborted, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', aborted));
  });
}
export function createPublicGet(options: { resolve?: typeof lookup; userAgent?: string } = {}): ResearchGet {
  const resolve = options.resolve ?? lookup;
  const userAgent = options.userAgent ?? 'ElmaliResearchBot/0.1 (personal-local-music-studio; bounded anonymous read-only)';
  assertText(userAgent, 256); if (/[\r\n]/.test(userAgent)) throw new Error('Invalid research User-Agent.');
  return async (input, signal) => {
    const url = publicUrl(input); const host = url.hostname.replace(/^\[|\]$/g, '');
    const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await abortable(resolve(host, { all: true, verbatim: true }), signal);
    if (!addresses.length || addresses.some(record => !publicAddress(record.address))) throw new Error('Non-public DNS address rejected.');
    signal.throwIfAborted(); const selected = addresses[0];
    return new Promise((resolve, reject) => {
      // Pin the checked DNS answer while preserving original Host and TLS certificate verification.
      const req = request(url, { method: 'GET', agent: false, family: selected.family,
        lookup: (_hostname, _options, callback) => callback(null, selected.address, selected.family), signal,
        headers: { 'User-Agent': userAgent, Accept: 'application/json,text/html,text/plain', 'Accept-Encoding': 'identity' } }, response => {
        response.on('error', reject); response.on('aborted', () => reject(new Error('Source response interrupted.')));
        const headers = Object.fromEntries(Object.entries(response.headers).map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : value]));
        if (headers['content-encoding'] && headers['content-encoding'] !== 'identity' || Number(headers['content-length'] ?? 0) > MAX_SOURCE_BYTES) {
          response.destroy(new Error('Source exceeds byte/encoding boundary.')); return;
        }
        let size = 0; const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => { size += chunk.length; if (size > MAX_SOURCE_BYTES) response.destroy(new Error('Source exceeds 1MiB boundary.')); else chunks.push(chunk); });
        response.on('end', () => resolve({ status: response.statusCode ?? 0, headers, body: Buffer.concat(chunks).toString('utf8') }));
      });
      req.on('error', reject); req.end();
    });
  };
}
function excerpt(body: string, type: string | undefined) {
  if (type?.includes('json')) {
    const data = JSON.parse(body);
    const pages = data.query?.pages;
    if (pages && typeof pages === 'object') {
      const page = Object.values(pages)[0] as { extract?: string } | undefined;
      if (typeof page?.extract === 'string' && page.extract.trim()) return boundedText(page.extract.trim(), 512);
    }
    throw new Error('Missing documented plain-text source extract.');
  }
  if (!type?.includes('text/html') && !type?.includes('text/plain')) throw new Error('Unsupported public source content type.');
  // shortcut: article/main extraction is a text heuristic, upgrade when required sources need structured page evidence.
  const content = body.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ?? body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? body;
  const text = content.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|amp|lt|gt|quot);/g, entity => ({ '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' })[entity]!)
    .replace(/\s+/g, ' ').trim();
  if (!text) throw new Error('Empty public source excerpt.'); return boundedText(text, 512);
}
export function createResearch(options: { get?: ResearchGet; now?: () => string; timeoutMs?: number; userAgent?: string } = {}) {
  const get = options.get ?? createPublicGet({ userAgent: options.userAgent });
  const now = options.now ?? (() => new Date().toISOString()); const timeoutMs = options.timeoutMs ?? 8000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000) throw new Error('Invalid bounded research timeout.');
  return { async run(input: ResearchInput): Promise<ResearchResult> {
    const result: ResearchResult = { sources: [], discoveries: [], searches: 0, opens: 0, gaps: [] };
    if (!['fast', 'standard'].includes(input.mode)) throw new Error('Invalid research mode.');
    if (input.sources && (!Array.isArray(input.sources) || input.sources.length > 32)) throw new Error('Source inventory budget exceeded.');
    if (input.mode === 'fast' || !input.enabled) { result.gaps.push('Network research disabled; trusted local context only.'); return result; }
    const signal = AbortSignal.any([...(input.signal ? [input.signal] : []), AbortSignal.timeout(timeoutMs * 6)]);
    const read = async (url: URL) => {
      publicUrl(url); signal.throwIfAborted();
      const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
      const response = await abortable(get(url, requestSignal), requestSignal);
      assertText(response.body, MAX_SOURCE_BYTES); return response;
    };
    if (input.query) {
      assertText(input.query, 256); if (!input.query.trim() || input.query.includes('\0')) throw new Error('Invalid research query.');
      for (const endpoint of ['https://en.wikipedia.org/w/api.php', 'https://en.wikipedia.org/w/rest.php/v1/search/title']) {
        if (signal.aborted) break;
        result.searches++;
        try {
          const url = new URL(endpoint); const actionApi = url.pathname === '/w/api.php';
          url.search = new URLSearchParams(actionApi ? { action: 'opensearch', search: input.query, limit: '4', namespace: '0', format: 'json' } : { q: input.query, limit: '4' }).toString();
          const response = await read(url); if (response.status !== 200) throw new Error(`Discovery HTTP ${response.status}`);
          const data = JSON.parse(response.body);
          let hits: { title: string; url: string }[];
          if (actionApi) {
            if (!Array.isArray(data) || !Array.isArray(data[1]) || !Array.isArray(data[3])) throw new Error('Invalid OpenSearch shape.');
            hits = data[1].slice(0, 4).map((title: unknown, index: number) => { assertText(title, 128); return { title, url: data[3][index] }; });
          } else {
            if (!Array.isArray(data.pages)) throw new Error('Invalid REST discovery shape.');
            hits = data.pages.slice(0, 4).map((page: { title: string; key: string }) => { assertText(page.key, 128); return { title: page.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.key)}` }; });
          }
          const queryWords = input.query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
          hits = hits.filter(hit => {
            if (typeof hit.title !== 'string') return false;
            const words: string[] = hit.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
            return queryWords.every(word => words.includes(word));
          });
          const discovered: KnowledgeSource[] = [];
          for (const hit of hits) {
            assertText(hit.title, 128); assertText(hit.url, 2048); const sourceUrl = publicUrl(hit.url);
            if (sourceUrl.hostname !== 'en.wikipedia.org' || !sourceUrl.pathname.startsWith('/wiki/')) throw new Error('Invalid Wikimedia discovery target.');
            if (discovered.some(source => source.url === hit.url)) continue;
            discovered.push({ id: `research-${createHash('sha256').update(hit.url).digest('hex').slice(0, 24)}`, title: hit.title, url: hit.url,
              publisher: 'Wikipedia', author: 'Wikipedia contributors', origin: 'editorial', publishedAt: null, accessedAt: now(),
              license: 'CC BY-SA 4.0; Wikipedia attribution/terms apply', evidence: 'Discovery only; source not yet opened or checked.', status: 'candidate' });
          }
          result.discoveries = discovered;
          if (!hits.length) result.gaps.push('No relevant public discovery result; missing information remains explicit.');
          break;
        } catch (error) { result.gaps.push(`Discovery unavailable: ${(error as Error).message}; documented alternative attempted within two-search budget.`); }
      }
    }
    const sources = [...input.sources ?? [], ...result.discoveries]; const seen = new Set<string>();
    for (const source of sources) {
      if (seen.has(source.url)) continue; seen.add(source.url);
      if (result.opens >= 4) { result.gaps.push('Source-open budget exhausted (4); remaining sources not opened.'); break; }
      if (signal.aborted) break;
      try {
        validateCorpus({ version: 'research-source', sources: [source], cards: [], recipes: [] });
        assertText(source.url, 2048); let url = publicUrl(source.url);
        if (source.status === 'stale' || source.status === 'rejected') { result.gaps.push(`Source ${source.id} excluded: ${source.reason ?? source.status}`); continue; }
        if (url.hostname === 'en.wikipedia.org' && url.pathname.startsWith('/wiki/')) {
          const title = decodeURIComponent(url.pathname.slice('/wiki/'.length));
          url = new URL('https://en.wikipedia.org/w/api.php');
          url.search = new URLSearchParams({ action: 'query', prop: 'extracts', titles: title, exintro: '1', explaintext: '1', exchars: '500', format: 'json' }).toString();
        }
        let response: ResearchResponse;
        while (true) {
          if (result.opens >= 4) throw new Error('Source-open budget exhausted during redirect.');
          result.opens++; response = await read(url);
          if (![301, 302, 303, 307, 308].includes(response.status)) break;
          if (!response.headers.location) throw new Error('Invalid source redirect.');
          url = publicUrl(new URL(response.headers.location, url));
        }
        if (response.status !== 200) throw new Error(`Source HTTP ${response.status}`);
        const evidence = excerpt(response.body, response.headers['content-type']);
        result.sources.push({ ...source, accessedAt: now(), evidence, status: 'sourced',
          url: url.hostname === 'en.wikipedia.org' && url.pathname === '/w/api.php' ? source.url : url.href });
      } catch (error) { result.gaps.push(`Source ${source.id} unavailable: ${(error as Error).message}`); }
    }
    if (signal.aborted) result.gaps.push('Research cancelled or deadline exceeded; trusted local context preserved.');
    if (!result.sources.length) result.gaps.push('No opened source evidence; missing information remains explicit.');
    else result.gaps.push('Opened excerpts establish provenance only; factual synthesis/contradictions need review, not runtime evidence.');
    return result;
  } };
}

export interface ResearchClaim { subject: string; value: string; sourceIds: string[] }
export function crossCheckClaims(claims: ResearchClaim[], sources: KnowledgeSource[]) {
  if (!Array.isArray(claims) || claims.length > 24) throw new Error('Claim review budget exceeded.');
  for (const claim of claims) {
    assertText(claim.subject, 128); assertText(claim.value, 256);
    if (!claim.subject.trim() || !claim.value.trim() || !Array.isArray(claim.sourceIds) || claim.sourceIds.length > 6) throw new Error('Invalid research claim.');
  }
  return claims.map(claim => {
    const conflicting = claims.some(other => other.subject.toLowerCase() === claim.subject.toLowerCase() && other.value !== claim.value);
    const supported = claim.sourceIds.length > 0 && claim.sourceIds.every(id => sources.some(source => source.id === id && source.status === 'sourced' && source.evidence.includes(claim.value)));
    return { ...claim, status: conflicting ? 'stale' as const : supported ? 'sourced' as const : 'candidate' as const,
      reason: conflicting ? 'Conflicting values for the same claimed subject; retain sources and review context.' :
        supported ? 'Literal excerpt support only; no runtime or listening evidence.' : 'Uncertain editorial synthesis or missing opened source support; not trusted.' };
  });
}
