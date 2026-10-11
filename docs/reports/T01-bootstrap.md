# T01.1–T01.3 bootstrap kanıtı

Tarih: 2026-10-11. Sonuç: bootstrap ve ortak tip temeli başarılı; ürün/Codex/audio gereksinimleri tamamlandı iddiası yok.

## Dispatch ve sahiplik

- Task: `task_9b5b4582f5f9`; dispatch: `ctx_7702c25d372c`.
- Worker: `orca_session_id:172c3a0e-3b04-40f2-b61a-8a75fb785f8c`.
- Koordinatör: `term_36b35743-00a8-4b48-a83d-4f3d9ee4939e`.
- Dal: `Ronican/elmali-t01-bootstrap`.
- Başlangıç `git rev-parse HEAD`: **`0e2a8f596a5517d64ce2a6b69754370fab07443d`**, istenen SHA ile birebir eşleşti; `git status --short` boştu.

AGENTS.md, SPEC.md, contracts/testing-strategy, tasks/plan ve T01 bölümü okundu. Yalnız dispatch dosyalarında çalışıldı. Native subagent/OMX/worker ağı başlatılmadı. Koordinatörün iki inbox güncellemesi uygulandı ve delivery'ler ACK edildi: Project `settingsVersion`, tam validation-result korelasyonu ve test-port izolasyonu. SPEC/plan/contracts/todo/migration veya başka rapor değiştirilmedi. Mevcut `.gitignore` birebir korundu; scaffold sırasında geçici değişiklik diff incelemesinde yakalanıp geri düzeltildi.

## Sonuç ve kararlar

React/TypeScript/Vite boş Türkçe ekran; Fastify `GET /api/health`; aynı süreçte Vite middleware dev ve derlenmiş statik production shell. Canonical origin **http://127.0.0.1:4310**. Index yalnız `127.0.0.1` bind eder. Host exact authority, varsa Origin exact origin ile doğrulanır; opaque/null, yabancı kaynak ve farklı port reddedilir. T01 cookie/oturum yetkisi veya proje mutasyonu oluşturmaz; session/CSRF T04 entegrasyonuna aittir.

Dev ikinci HTTP sunucusu/bağımsız backend child'ı başlatmaz. Vite HMR Fastify HTTP sunucusunu kullanır; `preClose` Vite'ı kapatır. Index SIGINT/SIGTERM için Fastify close kullanır. Production start Vite dev server olmadan `dist/client` sunar; eksik build başlangıçta hata verir. UI hot reload vardır; backend değişikliği komutun yeniden başlatılmasını gerektirir. Port başka değerle açılabilir; Host/Origin aynı seçilen porta bağlıdır.

Shared tipler: Project/Draft/immutable Revision/Message, gerçek taslak InputSnapshot, Run/Proposal, Validation/check durumları, discriminated SSE event zarfı, API error/karar komutları, provider status/ID ve epoch/request/hash korelasyonlu audio mesajları. Bunlar uygulama sınırı tipleridir; provider wire API'si, runtime schema validation veya genel provider framework'ü değildir. Source/Recipe/Preference implementasyonu eklenmedi. Koordinatör sonrası ortak dosyaların tek yazarıdır.

Doğrudan sürümler exact ve lockfile geçişli ağacı kilitliyor:

| Alan | Kilitli sürümler / uyum kanıtı |
|---|---|
| Runtime/UI | Node 22.23.1 / npm 10.9.8; React ve React DOM 19.3.0; Fastify 5.12.5 |
| Vite | Vite 8.3.4 / React plugin 6.1.2; npm engine/peer aralıkları kurulu Node/Vite'ı kabul etti |
| Server plugin | static 10.1.6 / middie 9.3.5; Fastify 5 ile gerçek boot/inject/listen geçti |
| Test/lint/types | Vitest 5.0.3 / Playwright 1.64.0 / ESLint 10.12.0 / typescript-eslint 8.71.1 / TypeScript 5.9.3 |
| Editör temeli | CodeMirror state 6.7.6 / view 6.43.14 / commands 6.11.1 / lang-javascript 6.2.5 / merge 6.12.2 |

Registry'deki TypeScript 7.0.2, typescript-eslint `<6.1.0` peer sınırına uymadığı için seçilmedi. `npm ls --depth=0` eksik/invalid peer göstermedi; `npm ls @codemirror/state @codemirror/view --depth=3` tek state/view sürümüne dedupe gösterdi. Editör implementasyonu veya Strudel paket seçimi yapılmadı.

API kararları resmi [Vite JavaScript API](https://vite.dev/guide/api-javascript.html), [Fastify server lifecycle](https://fastify.dev/docs/latest/Reference/Server/), [Node 22.23.1 SQLite](https://nodejs.org/download/release/v22.23.1/docs/api/sqlite.html), [Playwright webServer](https://playwright.dev/docs/test-webserver) ve [TypeScript relative import rewrite](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-7.html) belgeleriyle kontrol edildi. Plugin uyumu ve hook sırası kurulu `node_modules/@fastify/{static,middie}/README.md` üzerinden ayrıca okundu; Vite/Vitest config biçimi kurulu tipler ve gerçek çalıştırma ile doğrulandı.

Node'un `node:sqlite` API'si bu ortamda import/DatabaseSync için ek dependency gerektirmedi. **SQLite 3.51.3**, `ENABLE_FTS5=1` ve bağlı parametreli gerçek FTS5 MATCH başarılı. Probe yalnız `:memory:` içinde TEMP sanal tablo kullandı; uygulama schema/migration yaratılmadı. Backup export'u mevcut; backup/restore kullanılmadı veya kanıtlanmış sayılmadı. API experimental uyarısı verdi; senkron API'nin bloklama etkisi, kalıcılık/transaction/migration/backup ve Türkçe retrieval T04/T10'a aittir. macOS için ayrılan kullanıcı veri yolu `~/Library/Application Support/Elmali/`; T01 bu dizini oluşturmaz, `ELMALI_DATA_DIR` state implementasyonu henüz yoktur.

## RED → GREEN

Önce paket/config ortamı hazırlandı; çalışan, route'suz Fastify döndüren çağrılabilir `createApp` stub'ı yazıldı. İlk davranış komutu:

```text
npm test -- tests/bootstrap.test.ts
exit 1; 1 file failed; 7 tests failed
health: expected 404 to be 200
static UI: expected Route GET:/ not found to contain Elmali fixture
Host/Origin: expected 404 to be 403 (4 cases)
listener scenario: expected health 404 to be 200
```

Bu import/ortam hatası değildir. Kapanış senaryosu RED'de health assertion'ına kadar geldi; port-reuse assertion'ına o aşamada ulaşmadı. Boş runner veya konfigürasyona yapay RED yazılmadı.

GREEN implementasyonu yalnız health, Host/Origin guard, statik UI ve sahipli lifecycle ekledi:

```text
npm test -- tests/bootstrap.test.ts
exit 0; 1 file passed; 7 tests passed
```

GREEN assertion'ları gerçek health cevabı; izole geçici static root ve asset; missing API/asset/traversal 404; dört yetkisiz Host/Origin 403, cookie/CORS yok; gerçek loopback listener close ve aynı portun yeniden bind edilmesi. Fixture dizinleri teardown'da temizlendi. Production/dev süreç kapanışı ayrıca gerçek npm komutlarını başlatan assertion tabanlı smoke ile doğrulandı; ayrı bir shutdown RED iddiası yok.

## Gerçek komutlar ve sonuçlar

| Komut | Okunan sonuç |
|---|---|
| `npm install` | Exit 0; 229 paket eklendi, audit 230; 0 vulnerability |
| `npm ci` | Exit 0; temiz lockfile kurulumu, 230 paket eklendi, audit 231; 0 vulnerability |
| `npm run typecheck` | Exit 0; browser/test/config ve NodeNext server TypeScript kontrolleri geçti |
| `npm run lint` | Exit 0; ESLint `--max-warnings 0` geçti; type/port/config sonrası tekrar geçti |
| `npm run build` | Exit 0; 16 UI modülü; UI HTML/CSS/JS ve Node backend emit; son build 224 ms UI süresi |
| `npm test -- tests/bootstrap.test.ts` | RED 7 failed → GREEN 7 passed |
| `ELMALI_TEST_PORT=14310 npm test` | Exit 0; gerçek full suite, 1 file / 7 passed; listener ve Host/Origin yeni porta bağlı |
| `npm run test:e2e -- tests/bootstrap.spec.ts` | Exit 0; Chromium 1 passed; production UI/reload/Türkçe heading/health/console kontrolü |
| `ELMALI_TEST_PORT=14310 npm run test:e2e -- tests/bootstrap.spec.ts` | Exit 0; Chromium 1 passed, 911 ms toplam; test-server PORT ve browser baseURL aynı 14310 |
| `npm run check:lifecycle` | Exit 0; gerçek npm dev health/UI, SIGINT sonrası process group yok ve 4310 yeniden bind; npm start için aynı sonuç SIGTERM ile |
| `npm run check:sqlite` | Exit 0; Node v22.23.1, SQLite 3.51.3, FTS5 MATCH passed; experimental uyarısı açık |
| `git diff --check` / staged diff check | Exit 0; whitespace hatası yok |

`npm run dev` ayrıca gerçek terminalden çalıştırıldı: health `{ok:true}`, Vite-injected HTML, yabancı Host 403. `lsof -nP -iTCP:4310 -sTCP:LISTEN` yalnız `TCP 127.0.0.1:4310 (LISTEN)` gösterdi. Ctrl+C sonrası süreç kapandı; npm terminal interruption dönüşü exit 1 idi, normal komut başarı çıkışı diye sunulmadı. Otomatik lifecycle smoke tüm process group'un yok olduğunu ve portun tekrar bind edildiğini ayrıca kanıtladı.

İlk E2E denemesi browser executable eksikliğiyle başarısızdı; ürün RED'i sayılmadı. `npx playwright install chromium` gerçek Chromium/headless shell 156.0.8078.4 ve FFmpeg indirdi, exit 0; sonra senaryo geçti. Chrome DevTools MCP mevcut olmadığı için ayrı Playwright context kullanıldı. Screenshot `test-results/.../shell.png` üretildi ve görsel olarak incelendi. Dev shell ayrıca ayrı Chromium context'te heading + health + 390 px yatay taşma yok + sıfır console/page error assertion'larıyla geçti; `/tmp/elmali-T01-dev.png` görüntüsü incelendi. Bu çıktılar üretilen/ignore edilen yerel artefaktlardır, kaynak commit'inin parçası değildir.

Vitest/Playwright tek `ELMALI_TEST_PORT` değerini kullanır (default 4310); Playwright webServer'e `PORT` aktarır ve mevcut server reuse etmez. `check:lifecycle` açıkça seri 4310 smoke'udur; kendi geçici veri dizinini temizler. T01 E2E hiçbir DB açmaz. Persistence geldiğinde E2E başlatıcısına oluşturulan/temizlenen ayrı veri dizini bağlanmalıdır; test portu tek başına veri izolasyonu değildir.

## Commit'ler ve değişen dosyalar

1. `1cf89ad418e95176f68376f80934bb5ea49bf1c2` — shared studio boundary contracts.
2. `e2751082e38fc66f0aa20944267951c40c8e8511` — loopback studio, gerçek tooling ve lifecycle/browser testleri.
3. README + bu rapor ayrı docs commit'inde; rapor commit SHA'sı `git log -1 --format=%H -- docs/reports/T01-bootstrap.md` ile alınır ve worker_done'da bildirilir.

Koordinatör `msg_4a872d86cfc0` ile ilk iki commit'in integration'a `6eaac33`/`cb8332c` olarak cherry-pick edildiğini; integration üzerinde npm ci/test7/7/typecheck/lint/build/Chromium1/1/FTS5/lifecycle kontrollerinin geçtiğini bildirdi. Bu birleşmiş doğrulama koordinatörün kanıtıdır; burada aynı komutlar tekrar edilmedi.

Dosyalar: `.npmrc`, `package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.server.json`, `eslint.config.js`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles.css`, `server/index.ts`, `server/app.ts`, `shared/types.ts`, `scripts/check-sqlite.mjs`, `scripts/check-lifecycle.mjs`, `tests/bootstrap.test.ts`, `tests/bootstrap.spec.ts`, `README.md`, `docs/reports/T01-bootstrap.md`.

## Kalan sınırlar

Schema/oturum/CSRF, gerçek Codex/audio, G01–G04, editör ve müzik ürün akışı bu dispatch'te implement edilmedi veya test edilmedi. Başka tarayıcı/OS doğrulanmadı; lifecycle smoke POSIX process group kullanır. SQLite backup export'un varlığı tutarlı backup kanıtı değildir. Tarayıcı konsolu temiz; Playwright CLI ortamından NO_COLOR/FORCE_COLOR uyarısı geldi. Sonraki worker'lar dependency/shared/config değişikliklerini koordinatöre istemelidir. Public push veya kullanıcı verisine erişim yapılmadı.
