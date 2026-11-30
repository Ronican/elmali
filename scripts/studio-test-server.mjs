import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createApp } from '../server/app.ts';
import { FixtureProvider } from '../tests/runs-fixture.ts';

// Explicit test composition; production index never imports this provider.
const provider = new FixtureProvider();
const startTurn = provider.startTurn.bind(provider);
let ticket = 0; let thread = 0; let turn = 0;
let foreground = null;
provider.startThread = async () => `studio-thread-${++thread}`;
const emit = (ids, event) => { for (const listener of provider.listeners) listener({ ...ids, ...event }); };
provider.startTurn = async options => {
  await startTurn(options);
  const ids = { threadId: options.threadId, turnId: `studio-turn-${++turn}` };
  if (options.outputSchema?.properties?.summary) {
    const { composition } = JSON.parse(options.input);
    const output = options.outputSchema.properties.issues ? { summary: 'Test adayı bağımsız incelendi.', issues: [], notes: [] } : { summary: 'Test kaynak özeti.', sourceIds: composition.inventory.sourceIds };
    setTimeout(() => emit(ids, { type: 'finished', status: 'completed', text: JSON.stringify(output) }), 20);
    return ids;
  }
  foreground = ids;
  const current = ++ticket;
  const { snapshot, composition, clarificationAllowed } = JSON.parse(options.input);
  setTimeout(() => {
    if (current !== ticket) return;
    emit(ids, { type: 'delta', text: 'Ritim hazırlanıyor…' });
    if (snapshot.message.includes('bekle')) return;
    if (snapshot.message.includes('birlikte') && clarificationAllowed) {
      emit(ids, { type: 'finished', status: 'completed', text: JSON.stringify({ code: '', explanation: 'Yönünü birlikte seçelim.', samples: [], sourceIds: [],
        clarification: { prompt: 'Nasıl hissettirsin?', questions: [{ id: 'mood', question: 'Rahat mı, hareketli mi olsun?', options: ['Sıcak ve rahat', 'Karanlık ve hareketli', 'Sen seç'] }] } }) });
      return;
    }
    if (snapshot.message.includes('soru')) {
      emit(ids, { type: 'input', request: { requestId: 'tempo-question', kind: 'question', prompt: 'Tempo seçin' }, questions: [{ id: 'tempo', question: 'Hangi tempo?', options: ['120', '128'] }] });
      return;
    }
    if (snapshot.message.includes('izin')) {
      emit(ids, { type: 'input', request: { requestId: 'permission', kind: 'permission', prompt: 'Araç izni gerekiyor' } });
      return;
    }
    emit(ids, { type: 'finished', status: 'completed', text: JSON.stringify({ code: snapshot.message.includes('yalnız süre') ? snapshot.code : 'setcps(128/60/4)\n// drum\n// groove\n// layer\nnote("c3").s("sine").gain(0.25)', explanation: 'Tempo ve melodi önerildi.', samples: [], sourceIds: snapshot.message.includes('kaynak') ? composition.inventory.sourceIds.slice(0, 1) : [] }) });
  }, snapshot.message.includes('gecik') ? 1000 : 80);
  return ids;
};
provider.cancel = async thread => { provider.cancelled.push(thread); ticket++; };
provider.answerInput = (_thread, _request, response) => {
  const ids = foreground;
  provider.answers.push(response);
  setTimeout(() => emit(ids, { type: 'finished', status: 'completed', text: JSON.stringify({ code: 'setcps(120/60/4)\nnote("c3").s("sine")', explanation: 'Yanıtınıza göre hazırlandı.', samples: [], sourceIds: [] }) }), 80);
};
const dataDir = await mkdtemp(join(tmpdir(), 'elmali-studio-e2e-'));
const port = Number(process.env.ELMALI_TEST_PORT ?? process.env.PORT ?? 4315);
let researchCalls = 0;
const researchService = { run: async () => { researchCalls++; return { sources: [], discoveries: [], searches: 0, opens: 0, gaps: ['Explicit test fixture: network research not executed.'] }; } };
const app = await createApp({ port, dataDir, provider, researchService, uiRoot: resolve(process.env.ELMALI_TEST_UI_ROOT ?? 'dist/client') });
const streams = new Set();
app.addHook('onRequest', async (request, reply) => {
  if (request.url.includes('/events?')) { streams.add(reply.raw); reply.raw.once('close', () => streams.delete(reply.raw)); }
});
app.post('/__studio/disconnect', async () => { for (const stream of streams) stream.end(); return { closed: streams.size }; });
app.post('/__studio/complete', async () => {
  emit(foreground, { type: 'finished', status: 'completed', text: JSON.stringify({ code: 'setcps(128/60/4)\nnote("c3").s("sine").gain(0.25)', explanation: 'Yeniden bağlantıdan sonra hazır.', samples: [], sourceIds: [] }) });
  return { starts: provider.starts };
});
app.get('/__studio/stats', async () => ({ starts: provider.starts, cancelled: provider.cancelled.length, answers: provider.answers.length, researchCalls }));
let shutdownPromise;
const shutdown = () => shutdownPromise ??= (async () => { try { await app.close(); } finally { await rm(dataDir, { recursive: true, force: true }); } })();
// Playwright signals the process group; the wrapper can forward the same signal again during cleanup.
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
await app.listen({ host: '127.0.0.1', port });
