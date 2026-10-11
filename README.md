# Elmali

Tek kullanıcılı, yerel AI müzik stüdyosu. T01 temeli boş React ekranı ve Fastify health endpoint'i içerir. Proje kaydı, Codex, editör ve ses sonraki dilimlerdir.

## Kurulum ve çalıştırma

Node **22.23.1** ve npm kullanılır. Doğrudan bağımlılıklar kesin sürümlerle, geçişli bağımlılıklar `package-lock.json` ile kilitlidir.

```sh
npm ci
npm run dev
```

Tarayıcıda **http://127.0.0.1:4310** aç. Canonical origin budur; `localhost` Host'u kabul edilmez. Dev, Fastify ve Vite middleware'ini aynı Node sürecinde çalıştırır; ikinci HTTP portu veya bağımsız server child'ı açmaz. UI hot reload kullanır; backend dosyası değişince komutu yeniden başlat. Ctrl+C sunucuyu, Vite watcher'larını ve HMR bağlantısını kapatır.

Production kullanım:

```sh
npm run build
npm run start
```

Build, UI'ı `dist/client/`, backend'i `dist/server/` içine yazar. Start derlenmiş Node backend'i çalıştırır, statik UI'ı sunar; Vite dev server gerektirmez. Komutları repository kökünden çalıştır. Eksik UI build'i başlangıçta hata verir. Sunucu yalnız `127.0.0.1` dinler; varsayılan port 4310, gerekirse `PORT=4315 npm run start`. Port değişince canonical origin aynı portu kullanır. SIGINT/SIGTERM temiz kapanış başlatır.

`GET /api/health` → `{ "ok": true }`. Host ve varsa Origin canonical origin ile uyuşmalıdır; `Origin: null` ve farklı port/kaynak reddedilir. T01 oturum cookie'si üretmez ve proje mutasyon API'si sunmaz. Oturum/CSRF T04 kapsamındadır.

## Doğrulama

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run check:lifecycle
npm run check:sqlite
```

Hedef seçimi: `npm test -- tests/bootstrap.test.ts` ve `npm run test:e2e -- tests/bootstrap.spec.ts`. Vitest unit/integration `*.test.ts` dosyalarını; Playwright `tests/*.spec.ts` browser senaryolarını çalıştırır. Boş suite başarı olarak kabul edilmez. Browser ve lifecycle kontrolünden önce build gerekir. E2E kendi 4310 sunucusunu başlatır; mevcut dev/start sunucusunu önce kapat. Playwright her test için ayrı browser context kullanır. Screenshot/başarısızlık trace'i `test-results/` altındadır.

Paralel worktree'lerde `ELMALI_TEST_PORT=4311 npm test` veya `ELMALI_TEST_PORT=4314 npm run test:e2e` ile koordinatörün ayırdığı portu seç. Vitest listener/Host/Origin ve Playwright baseURL/webServer aynı değişkeni kullanır; Playwright test sunucusuna `PORT` aktarır. Varsayılan 4310'dur. `check:lifecycle` daima 4310 kullanır ve diğer 4310 kontrolleriyle seri yürütülür. T01 kalıcı DB kullanmaz; persistence eklendiğinde E2E başlatıcısı ayrıca kendi geçici veri dizinini oluşturup teardown'da temizlemelidir.

`check:lifecycle`, macOS/Linux üzerinde gerçek npm dev/start süreçlerini başlatır; health/UI yanıtını, SIGINT/SIGTERM sonrası process group'un tamamen kapanmasını ve 4310 portunun tekrar kullanılmasını doğrular. Ayrı geçici veri dizini temizlenir. SQLite kontrolü yalnız bellekte TEMP FTS5 probe'u oluşturur; uygulama schema'sı veya kullanıcı DB'si oluşturmaz. Node'un SQLite API'si bu sürümde experimental; sürücü kararı ve migration/transaction/backup kanıtı T04'e aittir.

## Sonraki modüller için sınırlar

`shared/types.ts`, [teknik sözleşmenin](docs/contracts.md) tarayıcı/server ve UI/audio mesaj biçimlerini taşır; runtime schema doğrulaması değildir. Provider wire protokolü `server/codex.ts` adapter'ına aittir. CodeMirror 6 state/view/commands/JavaScript/merge paketleri kilitlenmiştir; Strudel paket seçimi G02 sahibi tarafından doğrulanır.

macOS kullanıcı veri dizini T04 için **`~/Library/Application Support/Elmali/`** olarak ayrılmıştır; testler ayrı geçici dizin kullanır. T01 bu dizini oluşturmaz veya kullanıcı verisi okumaz. Kalıcı schema, sample'lar, backup ve `ELMALI_DATA_DIR` uygulaması state worker'ına aittir.

T01 kanıtı: [bootstrap raporu](docs/reports/T01-bootstrap.md). Ürün ilerlemesinin kaynağı [iş listesi](tasks/todo.md); bootstrap testleri tamamlanmış müzik ürünü kanıtı değildir.
