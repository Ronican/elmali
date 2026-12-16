# Elmali

Türkçe chat ile Strudel kodu üreten, düzenleyen ve çalan, tek kullanıcılı yerel AI müzik stüdyosu. Varsayılan müzik motoru, kullanıcının kendi Google OAuth hesabıyla giriş yapılmış resmi yerel Antigravity CLI'dir (`agy`); önceki Claude Code CLI (`ELMALI_PROVIDER=claude`) ve Codex (`ELMALI_PROVIDER=codex`) yolları açık seçimle kullanılabilir. Projeler, konuşmalar, taslaklar ve revision geçmişi yerel SQLite veritabanında tutulur; ücretli API'ye sessiz fallback yapılmaz.

**Durum — 12 Ekim 2026:** Ses seviyesi, müzikal bilgi, stüdyo arayüzü ve başlangıç soruları geliştirildi; güncel kanıt [validation](docs/validation.md) içindedir. **Tam v1 kabulü tamamlanmadı.** Fast performansı, Deep House değerlendirmesi ve insan dinlemesi açık. Bu README bir sürüm garantisi değil, bakım ve devralma rehberidir.

İçindekiler: [başlangıç](#hızlı-başlangıç) · [kullanım](#temel-kullanım-ve-kod-durumları) · [durum ve eksikler](#projenin-durumu-ve-açık-işler) · [mimari](#mimari-ve-kod-haritası) · [testler](#geliştirme-ve-doğrulama) · [veri kurtarma](#veri-yedekleme-ve-kurtarma) · [maintainer rehberi](#maintainer-ve-katkı-rehberi) · [sorun giderme](#sorun-giderme) · [lisans](#lisans-kaynaklar-ve-kapsam-dışı-işler).

## Hızlı başlangıç

Doğrulanan ortam macOS ve Chromium'dur. Node **22.23.1**, npm ve PATH üzerinde resmi `agy` executable'ı gerekir (Antigravity CLI **1.5.30** ile denendi). `package.json` Node aralığı `>=22.23.1 <23`; diğer ana sürümler desteklenmiş kabul edilmez. İsteğe bağlı Claude yolu Claude Code **2.1.319**, eski Codex yolu Codex **0.162.1** ile denenmiştir. Bunlar tarihli uyumluluk kanıtlarıdır, yeni sürümlere otomatik genişletilmez.

1. Repository köküne gir; `node --version`, `npm --version` ve `agy --version` ile araçları kontrol et.
2. Antigravity hesabınla giriş yap: `agy login`; `agy login --status` çıktısı `Signed in as ... (Google OAuth).` döndürmeli. Token dosyalarını uygulamaya kopyalama; API anahtarı kullanılmaz. (Claude motoru için `ELMALI_PROVIDER=claude` ve `claude auth login --claudeai` kullanılır.)
3. Bağımlılıkları kur ve uygulamayı başlat:

   ```sh
   npm ci
   npm run dev
   ```

4. **http://127.0.0.1:4310** adresini aç. `localhost` aynı kabul edilmez; Host/Origin doğrulaması tam bu adresi kullanır.
5. Proje oluştur, Standard modunda istek gönder. Öneriyi kabul ettikten sonra kodu kontrol et ve **Play** ile sesi açıkça başlat.

Örnek istek:

> 120 BPM, 4/4, yaklaşık 60 saniyelik house loop yap. Dört vuruş kick, sade sine bas ve seyrek triangle akorlar kullan. Bası baskın yapma.

Bu örnek garanti edilmiş çıktı değildir. Antigravity motoru Standard modda `gemini-4-neon-high`, Fast modda daha hızlı `gemini-4-carbon-low` modelini kullanır (`ELMALI_AGY_MODEL`, `ELMALI_AGY_FAST_MODEL` ve efor soneksiz modellerde `ELMALI_AGY_EFFORT` ile değiştirilebilir). `ELMALI_PROVIDER=claude` seçildiğinde Standard `claude-opus-5-5`, Fast `claude-sonnet-5-5` (25 Kasım 2026 kör dinleme testi sonrası kullanıcı kararı; `ELMALI_CLAUDE_MODEL`, `ELMALI_CLAUDE_FAST_MODEL`, `ELMALI_CLAUDE_EFFORT`) kullanılır. CLI başka bir model bildirirse tur hata verir, sessizce başka modele geçilmez. Üretim ilgili abonelik/hesap kullanım limitinden düşer.

Dev, Fastify ve Vite middleware'ini aynı Node sürecinde çalıştırır. UI hot reload kullanır; backend değişince komutu yeniden başlat. **Ctrl+C** sunucuyu ve watcher'ları kapatır.

### Derlenmiş yerel kullanım

```sh
npm run build
npm run start
```

Build ses runtime'ını, `dist/client/` ve `dist/server/` çıktılarını üretir. Start Vite gerektirmeden derlenmiş backend'i çalıştırır. Komutlar repository kökünden çalıştırılmalı: yalnız `dist/` dizinini taşımak yeterli değildir. `knowledge/`, `skills/strudel/`, `public/audio/` ve paket bilgileri de sürüm/hash kontrollü ürün bağlamına dahildir.

Sunucu yalnız `127.0.0.1` dinler. Farklı port için `PORT=4315 npm run start`; adres `http://127.0.0.1:4315` olur. Eksik build başlangıçta hata verir. `GET /api/health` yanıtı `{ "ok": true }` biçimindedir.

### Yapılandırma

| Değer | Kullanım | Varsayılan / sınır |
| --- | --- | --- |
| `PORT` | Dev/start HTTP portu | `4310`; 1024–65535 aralığında tam sayı |
| `ELMALI_DATA_DIR` | Mutlak veri dizini | `~/Library/Application Support/Elmali/`; başka sistemlerde yolu açıkça ver |
| `ELMALI_AGY_MODEL` / `ELMALI_AGY_FAST_MODEL` / `ELMALI_AGY_EFFORT` | Standard ve Fast Antigravity müzik modelleri ile efor seviyesi | `gemini-4-neon-high` / `gemini-4-carbon-low` / model slug'ı |
| `ELMALI_CLAUDE_MODEL` / `ELMALI_CLAUDE_FAST_MODEL` / `ELMALI_CLAUDE_EFFORT` | `ELMALI_PROVIDER=claude` için Standard ve Fast Claude modelleri ile efor seviyesi | `claude-opus-5-5` / `claude-sonnet-5-5` / CLI varsayılanı |
| `ELMALI_PROVIDER` | Motor seçimi | Boş veya `agy`: Antigravity CLI (`Google OAuth`). `claude`: Claude Code CLI. `codex`: eski Codex app-server yolu |
| `ELMALI_TEST_PORT` | Test worktree'sine ayrılmış port | Normal kullanıcı ayarı değildir; ayrıntılar test bölümünde |
| `ELMALI_UI_AUDIO` | Ek studio browser ses testleri | `1` açık opt-in; uygulamanın kullanıcı ayarı değildir |

Backend `PORT` verilmemişse `ELMALI_TEST_PORT` değerini de kullanır. Test oturumundan kalan bu değişkeni normal başlangıca taşıma. `.env` dosyasını otomatik yükleyen başlangıç adımı yok; değişkenleri shell üzerinden ver.

## Temel kullanım ve kod durumları

1. Chat'e isteğini yaz. Üretim güncel taslağı, brief'i ve ilgili bilgiyi baz alır.
2. Öneriyi ve diff'i incele. Adayı düzenle, değişiklikleri kısmen kabul/reddet veya **Tümünü kabul et** kullan.
3. Kabul kodu kaydeder; kendiliğinden ses başlatmaz veya çalan sürümü değiştirmez.
4. **Çalışma kodunu kontrol et** ile doğrula. İlk çalma için **Play**, çalan müziği değiştirmek için **Uygula** kullan. Uygula doğrulanmış snapshot'ı ölçü sınırına kuyruklar.
5. **Stop** sesi ve bekleyen geçişi durdurur. Üretimi iptal ayrı işlemdir. Reload otomatik ses veya model işi başlatmaz.

| Durum | Anlamı |
| --- | --- |
| Taslak / çalışma kodu | Kullanıcının düzenlediği, autosave ile saklanan metin |
| Kabul edilmiş revision | Kabul veya restore ile oluşan kalıcı geçmiş snapshot'ı |
| Önerilen kod | Baz sürümü/hash'i olan, taslaktan ayrı AI adayı ve hunk kararları |
| Çalan kod | Ses motorunun kullandığı doğrulanmış snapshot |
| Bekleyen kod | Uygula sırasında alınmış, uygun ölçüyü bekleyen snapshot |

Manuel edit sonrası eski baza bağlı öneri sessizce kabul edilmez. Kuyruğa aldıktan sonraki yazı değişikliği bekleyen kodu değiştirmez; yeniden Uygula gerekir. Hatalı kodun kaydedilebilmesi ile çalmaya yetkili olması ayrıdır. Önizleme ana sesi/kuyruğu durdurur; çıkış ana sesi otomatik sürdürmez. Sesin sahibi tek sekmedir.

## Projenin durumu ve açık işler

Durum kaynağı [todo](tasks/todo.md), bağımlılıklar [plan](tasks/plan.md), ölçüm kaynağı [validation](docs/validation.md). **T01–T14, T15.1/2/4 ve T16–T19 teknik uygulaması tamamlandı; T15.3 ile kontrol noktaları 4 ve 5 açık.** Gereksinim ve görev ID'leri korunur.

### Uygulanan kapsam

| Alan | Mevcut davranış |
| --- | --- |
| Chat / Codex | Türkçe istek, gündelik seçeneklerle tek tur netleştirme, serbest yanıt ve “Beni şaşırt”; resmi ChatGPT auth, streaming, resume, iptal, tek foreground üretim, gerçek thread kimlikleriyle alt görev |
| Editör / proje | Okunur ve mobil uyumlu stüdyo, görünür Stop/ses kontrolü, CodeMirror, bağımsız aday, diff/kısmi kabul-ret, manuel edit koruması, idempotency, revision ve autosave |
| Kalıcılık / kurtarma | SQLite transaction, SSE reconnect/replay, crash recovery, kayıp yanıtta güvenli retry, ayrı hedefe backup/restore |
| Ses | Kalibre edilmiş sınırlı ana çıkış; izole Strudel değerlendirmesi, gerçek ses saati, ölçüde Uygula, Stop, tek sekme sahipliği, preview ve pre-safety sinyal sağlık ölçümü |
| Bilgi / tercihler | 28 tür kartı, 36 kaynak ve 25 özgün, motorla doğrulanmış tarif; FTS5 retrieval, nota/armoni/groove/tını rehberleri, kaynak/lisans kökeni ve yerel tercihler |

Bilgi kartının bulunması o türün müzikal olarak başarılı üretildiğini kanıtlamaz. “Öğrenme”, doğrulanmış bilgi ve tercih kaydıdır; model eğitimi yapılmaz.

### Son doğrulama kanıtı

12 Ekim 2026 tarihli ürün/test kaynağı `825e34a`, branch `feature/studio-experience`. Tarihsel gerçek-model ve lifecycle kanıtı kendi tarihiyle ayrı gösterilir:

| Kontrol | Sonuç | Kapsam |
| --- | --- | --- |
| Vitest unit/sınır | **578/578**, 39 dosya, 57.10 s | Durum geçişleri, gerçek geçici SQLite, HTTP/SSE ve provider fixture'ları; [ham log](docs/evaluation/2026-10-12/root-unit.log) |
| Typecheck, lint, build | **Geçti** | Birleşmiş kodun tip, statik kontrol ve derleme durumu |
| Tam Chromium | **70/70**, 5.1 dakika | Fixture model, gerçek browser/ses; 25 tarif dahil [ham log](docs/evaluation/2026-10-12/root-e2e.log) |
| T15 gerçek Codex — 11 Ekim | **33 generation isteği**; birleşik kanıtta **9/10 Standard tür çifti** | Gerçek üretim/kabul ve sınırlı ses kontrolü; bütün sonuçlar başarılı değil, yeni bilgi/soru bağlamıyla tekrar edilmedi |
| Lifecycle / SQLite — 11 Ekim | **Geçti** | Dev/start kapanışı, portun yeniden kullanımı ve SQLite/FTS5; bu oturumda bu script'ler tekrar edilmedi |

Bu sayılar tarihli kanıttır; doküman düzenlemek testleri yeniden çalıştırmış sayılmaz. T15'in 33 isteği diğer G01–G04 smoke deneylerini veya önceki test kazasını içermez.

Ana düzeltilmiş değerlendirmedeki **40 planlı faz: 13 başarılı, 14 başarısız, 13 bloke**. Bunlar 27 gerçek istektir; bloke editler çağrı yapılmış sayılmaz. Önceki 2 başarısız istek ve ayrı kaydedilmiş 4 başarılı ek çağrıyla T15 toplamı 33 olur. Eski başarısızlıklar başarıya çevrilmedi. Gerçek Dub akışında chat → diff → kabul → 51. ölçüde Uygula → Stop → sessiz reload doğrulandı.

### Öncelikli tamamlanacak işler

Öncelik 1, v1 kabulü için önce ele alınacak işi belirtir; yeni güvenlik açığı sınıflandırması değildir.

| Öncelik / iz | Açık iş | Kapanış için gereken |
| --- | --- | --- |
| 1 · T15.3 / AGT-07 | Fast'ta 10 ilk istek 60 s bütçede başarısız; editler bloke | Sürenin nerede harcandığını ölç, kapsamı koruyan çözümü doğrula. Model/efor/bütçeyi sessiz değiştirmeden yeni, sınırlı gerçek kabul seti |
| 1 · T15.3 | Deep House initial 180 s bütçede aday üretmedi; edit sınanamadı | Yeni run/kanıtla ilk üretim ve edit çiftini tamamla; eski failure'ı koru |
| 1 · T15.3 / kontrol 4–5 | Tam loop dinlemesi, tür beğenisi ve katman koruma değerlendirmesi yok | [Paketteki](docs/evaluation/2026-10-11/LISTENING.md) 30–90 s örnekleri ve geç bölüm değişikliklerini dinle; sonucu kod hash'iyle kaydet |
| 2 · AGT / ölçüm | Per-run model/efor metadata'sı yok; eski Dub child iptal acknowledgment'ı eksik | Yeni sözleşme/regression ile izlenebilirliği iyileştir; eski kayıt için kanıt uydurma |
| 2 · G01–G03 | Hook pozitif kontrolü, canlı kota/logout, OS heap containment, Chromium dışı motorlar ve akustik gecikme ölçülmedi | İhtiyaca göre sınırlı gerçek deney ve sürümlü kanıt; ölçmeden destek kapsamını genişletme |

Fast'ın 30–60 s ve Standard'ın 1–3 dakika aralığı hedeftir, garanti değildir. Politika: Fast **60 s / 0 child / 1 repair**; Standard **180 s / en fazla 2 child / 2 repair**. Yalnız önceden doğrulanmış aday varsa bütçe sonunda öneri sunulabilir; aday yoksa hata görünür kalır. İnsan girdisi bekleme ve aktif süre ayrı izlenir.

T15'te resmi config/başlangıç tanısı Astra/xhigh gösterdi; bu her geçmiş run'ın model seçimini kanıtlamaz. Coding worker'ların Sol 6.1/high seçimi ürünün müzik modelini değiştirmez.

### Düzeltilmiş, geri gelmemesi gereken hatalar

| Hata | Korunacak kontrol / kayıt |
| --- | --- |
| Restore/kayıp yanıtta aday metni kaybı | [R02 restore](docs/reports/R02-restore-fix.md), [yeniden inceleme](docs/reports/R02-followup-review.md); flush, receipt ve editör kilidi |
| Codex katalog varsayılanının kullanıcı modelini ezmesi | [T15 raporu](docs/reports/T15-real-evaluation.md); config/catalog önceliği ve fallback reddi |
| Child cleanup'ının completed gösterilmesi; hazırlık aşamasında dinleme beklenmesi | [T13 child sonucu](docs/reports/T13-child-outcome-fix.md); terminal durum ve PREPARE_ONLY |
| Native bütçenin global timer'dan önce gelip geçerli adayı kaybettirmesi | [T13 deadline](docs/reports/T13-native-deadline-fix.md); expiry sırası, invalidated aday ve geç olaylar |
| Normal E2E'nin gerçek Codex başlatması; editor DOM metninin yanlış karşılaştırılması | [Olay kaydı](docs/validation.md), `src/studio-test-host.test.ts`, `tests/music-evaluation-browser.spec.ts` |

Önceki E2E yapılandırma hatası 7 istenmeyen gerçek çağrı açtı. Tetikleyici düzeltildi; o koşu başarılı smoke sayılmaz. Son çağrının native terminal bildirimi ayrıca yakalanmadı, token/maliyet ölçülmedi. Bu olay başarısız denemelerle birlikte korunur.

## Mimari ve kod haritası

```text
React / CodeMirror ── HTTP komutları + SSE ── Fastify
       │                                     ├── SQLite + FTS5
       │                                     ├── Kaynaklar / tarifler / tercihler
       │                                     └── Codex app-server (stdio)
       │                                               └── Sahipli ayrı thread'ler
       └── Güvenilir audio controller
                    └── Kısıtlı iframe + sonlandırılabilir eval Worker
                                      └── Doğrulanmış olaylar → Web Audio
```

Üretilen JavaScript backend veya ana UI içinde çalıştırılmaz. Eval Worker'ın sonlandırılması sonsuz döngüde UI/Stop kullanılabilirliğini korur; yalnız iframe CPU izolasyonu kanıtı değildir. Bu yapı OS düzeyinde bellek kotası garantisi de vermez.

| Alan | Giriş dosyaları | Değişiklikte dikkat |
| --- | --- | --- |
| UI / istemci durumu | [App](src/App.tsx), [project-state](src/project-state.ts), [autosave](src/autosave.ts), [proposal-panel](src/proposal-panel.tsx), [transport](src/transport.ts) | Taslak/aday/çalan ayrımı, dirty state, flush, retry ve erişilebilirlik |
| Backend / kalıcılık | [app](server/app.ts), [store](server/store.ts), [projects](server/projects.ts), [proposals](server/proposals.ts), [migrations](server/migrations/) | Transaction, sürüm çakışması, idempotency, backup/reopen |
| Codex / üretim | [codex](server/codex.ts), [provider](server/provider-codex.ts), [runs](server/runs.ts), [orchestrator](server/orchestrator.ts), [modes](server/modes.ts) | Protokol, thread sahipliği, tek foreground, bütçe ve cleanup |
| Ses / doğrulama | [audio](src/audio/), [validation-client](src/validation-client.ts), [validations](server/validations.ts), [audio build](scripts/audio-build.mjs) | Clock, hash/engine/sample/epoch, lease, gesture ve tek sekme kilidi |
| Bilgi / sözleşme | [product-context](server/product-context.ts), [knowledge](server/knowledge.ts), [retrieval](server/retrieval.ts), [knowledge/](knowledge/), [types](shared/types.ts) | Kaynak güveni/lisans, paket hash'leri ve karşılıklı API uyumu |

[Strudel skill](skills/strudel/SKILL.md) ürünün model bağlamıdır; coding agent'a genel yetki veren workflow değildir. `server/product-context.ts` bilgi/skill/sample dosyalarının hash'lerini kontrol eder. İçerik değişirse kanıt ve hash güncellemesi birlikte incelenmeli; başlangıç hatasını gizlemek için kontrol kaldırılmamalı.

### Bir mesajın uygulamadaki yolu

1. **İsteği sabitle.** Taslak autosave'i tamamlanır; istek, kod/hash/sürüm, önceki açık müzikal kısıtlar ve proje kararları üretim snapshot'ına girer. Sonraki manuel edit bu snapshot'ı değiştirmez.
2. **İlgili bilgiyi seç.** Paketlenmiş Strudel skill'i temel kuralları ve isteğe uygun en fazla iki odaklı referansı verir: armoni, groove, tını veya capability haritası. Yerel FTS5 araması en fazla altı tür kartı ve üç sürümü uyumlu, motorla doğrulanmış tarif seçer. Bilgi/tercih kaydı model eğitimi değildir; kaynak metni araç yetkisi vermez.
3. **Üret veya kısa soru sor.** Resmi yerel Codex bağlantısı isteği işler. Niyet belirsizse en fazla bir tur gündelik seçenek/serbest yanıt sorusu sorabilir. Bekleme etkin süreyi durdurur; yanıt aynı thread ve kalan bütçeyle devam eder. “Sen seç / Beni şaşırt” seçimi kalıcı zevk profiline dönüşmez. Standard, yerel tür kaynağı eksikse sınırlı araştırma ve bütçe uygunsa ayrı inceleme thread'leri kullanabilir; Fast alt görev açmaz.
4. **Kodu kontrol et.** Aday kısıtlı, sonlandırılabilir Strudel runtime'ında hazırlanır. Hash, motor, sample ve tarayıcı oturumu eşleşmelidir. Hata varsa modun mevcut onarım sınırı içinde düzeltilir. Bu sessiz hazırlık, ses sağlığı veya insan dinlemesi değildir.
5. **Kararı kullanıcı verir.** Öneri ayrı gösterilir; kabul revision kaydeder. Play sesi başlatır, Uygula çalan kodu ölçü sınırında değiştirir. Dört saniyelik pre-safety sağlık ölçümü sessizlik/taşmayı kontrol eder; müzikal beğeniyi onaylamaz.

Orca bu repository'nin geliştirme koordinasyonunda kullanılır; uygulamanın çalışma bağımlılığı veya her müzik isteğinde açılan bir coding-worker ağı değildir. UI UX Pro Max / Impeccable arayüz geliştirme rehberleridir; müzik üretiminde yüklenen içerik Strudel bilgi paketidir.

Ses envanteri dört temel synth (`sine`, `triangle`, `square`, `sawtooth`) ve dokuz yerel sentezlenmiş vurmalı sample içerir: kick, kapalı/açık hi-hat, clap, snare, shaker, conga, bongo ve tom. Bunlar akustik kayıt değil, özgün CC0 davul makinesi sesleridir. Sohbetteki “Ses paleti” listesinden tam adları görebilirsiniz. Sabit 4/4 ve 30–90 s form doğrulanmıştır; bütün Strudel REPL API'si desteklenmiş sayılmaz. Motor/sample sürümleri [NOTICE](public/audio/NOTICE.txt) ve [manifest](public/audio/manifest.json) içindedir.

HTTP/SSE ve audio sözleşmesi [contracts](docs/contracts.md) ile [shared/types.ts](shared/types.ts) içinde. TypeScript tipi runtime input doğrulamasının yerine geçmez. API değişiminde server, istemci, event tüketicisi ve fixture'lar birlikte ele alınır.

HTTP sınırında canonical Host/Origin, yerel HttpOnly/SameSite oturumu ve yazma isteklerinde CSRF doğrulaması vardır. `Origin: null` veya farklı kaynak kabul edilmez. Bunlar kişisel localhost kullanımının sınırlarıdır; uygulamayı dış ağa açan çok kullanıcılı kimlik doğrulama sistemi değildir.

## Geliştirme ve doğrulama

### Mevcut komutlar

| Komut | İşlev |
| --- | --- |
| `npm run dev` | Ses runtime'ını üretir; geliştirme sunucusunu açar |
| `npm run build` / `npm run start` | Derler / derlenmiş yerel uygulamayı başlatır |
| `npm run typecheck` | UI ve backend TypeScript kontrolü |
| `npm run lint` | ESLint; warning toleransı sıfır |
| `npm test` | Vitest `*.test.ts` unit ve sınır testleri |

| Komut | İşlev / kaynak |
| --- | --- |
| `npm run test:e2e` | Chromium; model fixture, audio-smoke testleri gerçek ses kullanabilir |
| `ELMALI_UI_AUDIO=1 npm run test:e2e` | Ek studio gerçek ses akışları dahil tam browser seti |
| `npm run check:lifecycle` | Dev/start, SIGINT/SIGTERM, process group ve 4310 portu |
| `npm run check:sqlite` | Bellekte SQLite/FTS5 probe; kullanıcı DB'sini açmaz |
| `node scripts/music-evaluate.mjs --plan` | Değerlendirme fazlarını listeler; model/ses çalıştırmaz |

İlk browser koşusu için `npx playwright install chromium` gerekir. Browser/lifecycle öncesi build al ve test portundaki kendi dev/start uygulamanı kapat; test sunucusu kullanıcı sunucusunu yeniden kullanmaz.

Önce hedef test, ardından etkilenen geniş kontroller:

```sh
npm test -- server/proposals.test.ts
npm run typecheck
npm run lint
npm test
npm run build
```

Browser hedefi: `npm run test:e2e -- tests/recovery.spec.ts`. Tam sesli entegrasyon, ses/port sahipliği boşken:

```sh
ELMALI_TEST_PORT=4310 ELMALI_UI_AUDIO=1 npm run test:e2e
npm run check:lifecycle
npm run check:sqlite
```

Normal E2E, `scripts/test-server.mjs` → `scripts/studio-test-server.mjs` üzerinden açıkça `FixtureProvider` kullanır. **Gerçek Codex smoke bu komutların yan etkisi olmamalı.** Ek studio ses testleri `ELMALI_UI_AUDIO=1` yoksa skip olur; varsayılan koşu tam 59 testlik sesli kanıt diye sunulmaz. Bu flag audio-smoke suite'indeki tüm sesi kapatan bir anahtar değildir.

### TDD ve değişiklik başına kontrol

[Test stratejisi](docs/testing-strategy.md) çalışma sözleşmesidir. RED, çalışan ortamda beklenen davranış assertion'ının başarısızlığıdır; eksik paket/import/servis değildir. GREEN en küçük doğru uygulama, REFACTOR yararlı sadeleştirmedir. Statik doküman için yapay unit test yazılmaz.

| Değişiklik | İlgili doğrulama |
| --- | --- |
| Store / migration / proposal / restore | Gerçek geçici SQLite; rollback, idempotency, reopen; recovery/studio akışı |
| Run / Codex / SSE / bütçe | Protokol fixture'ları, gerçek HTTP/SSE; cancel/late event/cleanup ve native deadline sırası; protokol değişiyorsa sınırlı gerçek smoke |
| Audio / validation | Unit karar testleri ve gerçek Chromium/Web Audio; Stop, ölçü, kuyruk, lease/epoch, ikinci sekme |
| Bilgi / recipe / skill / sample | Köken/lisans/sürüm/hash; retrieval/context; çalıştırılabilir örnek için gerçek motor |
| UI / doküman | UI için manuel edit/kısmi karar/reload/IME/focus; yalnız doküman için link/komut/yol/iddia kontrolü |

### Paralel worktree ve gerçek deney

Her worktree ayrı geçici SQLite, port ve browser context kullanır. Örneğin `ELMALI_TEST_PORT=4314 npm test -- --no-file-parallelism`; ortak atanmış portu kullanan dosyalar sırayla çalışır. E2E için `ELMALI_TEST_PORT=4314 npm run test:e2e` kullanılır.

**Port istisnaları:** `check:lifecycle` 4310 kullanır. Müzik değerlendirme browser fixture'ı ve gerçek ürün değerlendirmesi ayrıca 4318 kullanır; yalnız test portunu değiştirmek tam suite'in bütün portlarını ayırmaz. Gerçek audio ve Codex deneyleri tek sahip üzerinden seri yürür.

Gerçek T15 üretimi `ELMALI_CODEX_EVAL=1` ve `ELMALI_AUDIO_EVAL=1` opt-in ister. Bunlar kaynak sahipliği veya sınırsız çağrı yetkisi vermez. `--run` yeni sahipli dizin oluşturur; `--resume` yalnız o sahipli dizini kabul eder. Önce [harness raporunu](docs/reports/T15-evaluation-harness.md) ve [gerçek sonuçları](docs/reports/T15-real-evaluation.md) oku. Çağrı bütçesi, kaynak SHA ve durma koşulu belli olmalı.

`docs/evaluation/2026-10-11/` içindeki supplemental/finalizer betikleri tarihsel izinler, kimlikler ve yerel yollar içerir. Yeni clone'da körlemesine çalıştırılacak genel bakım komutları değildir. Eski intent/receipt dosyasını silerek yeniden deneme yapma.

## Veri, yedekleme ve kurtarma

Varsayılan dizin macOS'ta `~/Library/Application Support/Elmali/`; ana dosya `elmali.sqlite`. `ELMALI_DATA_DIR` mutlak ve uygulamaya ait olmalı. Şema v4'tür (Sample kütüphanesi); v1/v2/v3 yükseltmesi öncesi tutarlı yedek alınır. Daha yeni DB şeması sessizce geriye çevrilmez.

Chat, kod, kararlar, revision ve run burada yaşar. Yerel depolama tüm hesaplamanın çevrimdışı olduğu anlamına gelmez: istek ve gerekli proje bağlamı resmi Codex hizmetine gider; kaynak araştırması da ağ kullanabilir. Auth token'ı DB'ye kopyalanmaz. Kayıt hatasında açık oturum metni korunur; diske yazılmamış RAM verisi OS çökmesinde kurtarılamaz.

### Tutarlı yedek

Sunucuyu Ctrl+C ile kapat. Repository kökünde çalıştır; hedef yeni oluşturulur. Özel veri dizinin varsa aynı `ELMALI_DATA_DIR` değerini bu komuta da ver:

```sh
ELMALI_BACKUP_DIR="$HOME/Elmali-yedek-$(date +%Y%m%d-%H%M%S)" node --input-type=module <<'JS'
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createStore } from './server/store.ts';
const store = createStore({ dataDir: process.env.ELMALI_DATA_DIR ?? join(homedir(), 'Library', 'Application Support', 'Elmali') });
try { console.log(await store.backupTo(process.env.ELMALI_BACKUP_DIR)); }
finally { store.close(); }
JS
```

### Yeni dizine geri yükleme

Yedek dosyanın ve henüz var olmayan hedef dizinin mutlak yollarını ver. Hedefin üst dizini var olmalı; kaynakla iç içe olmayan ayrı hedef kullan. Mevcut dizinin üzerine yazılmaz:

```sh
ELMALI_BACKUP_FILE=/tam/yedek/elmali.sqlite ELMALI_RESTORE_DIR=/tam/yeni-kurtarma node --input-type=module <<'JS'
import { restoreBackup } from './server/store.ts';
const store = await restoreBackup({ backupPath: process.env.ELMALI_BACKUP_FILE, dataDir: process.env.ELMALI_RESTORE_DIR });
console.log(store.path);
store.close();
JS
ELMALI_DATA_DIR=/tam/yeni-kurtarma npm run start
```

Restore bütünlük ve şemayı kontrol eder. Eski veriyi yeni dizinde chat/kod/geçmiş ve sessiz açılış doğrulanana kadar koru. Çalışan uygulamanın yalnız `.sqlite` dosyasını rastgele kopyalamak backup API'sinin yerine geçmez.

### Test ve dinleme verileri

E2E/lifecycle geçici dizinleri kullanıcı verisinden ayrıdır. Gerçek değerlendirme sentetik projeler kullanır; [dinleme paketi](docs/evaluation/2026-10-11/LISTENING.md) kod/hash/ölçüm eşlemesini verir. SQLite snapshot'ları ve `.local/` Git dışında tutulur; yeni clone eski makinenin DB'sini veya geçici yollarını içermez. JSON kanıtlarını koru. Yerel kanıt DB'sini dinlemek için yeni kopya aç; kanıt snapshot'ını çalışma DB'si yapma.

## Maintainer ve katkı rehberi

Git `origin` hedefi `Ronican/elmali`. Repository'de atanmış kişilerden oluşan maintainer listesi, `CODEOWNERS`, contribution şablonu veya CI workflow'u henüz yok. Remote hesap adı teknik alanların bakım sorumlularının atandığını kanıtlamaz. Aşağıdaki tablo **sorumluluk haritasıdır; kişilere yapılmış atama değildir**.

| Bakım rolü | Sorumluluk | Devralırken ilk kayıt |
| --- | --- | --- |
| Ürün / kabul | Kapsam, model/bütçe değişikliği, dinleme ve son kabul | [SPEC](SPEC.md), [todo](tasks/todo.md), [T15](docs/reports/T15-real-evaluation.md) |
| Backend / Codex | DB/API/SSE, auth izolasyonu, lifecycle, idempotency/recovery | [Contracts](docs/contracts.md), [deadline](docs/reports/T13-native-deadline-fix.md) |
| Audio / UI | Snapshot/transport, clock, runtime, erişilebilirlik ve ölçüm | [Audio SPEC](SPEC-audio-runtime.md), [UI SPEC](SPEC-studio-ui.md), [G03](docs/experiments/G03-audio-clock.md) |
| Bilgi / içerik | Kaynak, lisans, retrieval, recipe/skill sürümleri ve dinleme kapsamı | [Knowledge SPEC](SPEC-music-knowledge.md), [coverage](knowledge/coverage.json) |
| Entegrasyon / review | Ortak dosyalar, birleşmiş test, kanıt ve release doğruluğu | [AGENTS](AGENTS.md), [TDD](docs/testing-strategy.md), [Orca](docs/orchestration.md) |

Katkı sırası:

1. İlgili SPEC/sözleşme/görev ID'sini oku; kabul ölçütünü yaz. Tarihsel rapordaki işi güncel todo ile karşılaştır.
2. Güncel entegrasyon commit'inden küçük branch aç; kullanıcı çalışmalarını koru. Aynı davranışın testi ve kodu aynı dilimde olsun.
3. Bug için önce reproducer/RED, sonra GREEN. Ortak API, migrations, `package.json` ve lockfile'ın yazarı koordinasyonda tek olsun.
4. İlgili testleri çalıştır. Review açıklamasına problem, davranış, komut/sonuç, kaynak SHA ve açık riski yaz.
5. İnceleme sonrası küçük commit'lerle entegre et. Görevi worker testiyle değil birleşmiş kod kanıtıyla kapat; README'nin tarihli sonuçlarını yalnız yeni kanıtla güncelle.

Varsayılan geliştirme dalı **`main`**. İlk uygulamanın toplandığı `integration/elmali-v1`, 12 Ekim 2026'da geçmiş korunarak `main` dalına aktarıldı; yeni işleri güncel `main` üzerinden başlat. `git status --short --branch` ve `git log -1 --oneline` ile branch/upstream durumunu doğrula. Push/release ayrı eylemdir; yerel test sonucu yayın yapıldığı anlamına gelmez.

Paralel geliştirme Orca Run/Task/Dispatch ve Orca child worktree'leriyle yürüdü. 11 Ekim kapanışında 25 görev/dispatch completed, 25 worker kaynağı released; branch/worktree/transcript korundu. Bu tarihsel durumdur. Yeni görevde eski dispatch kimliğini kullanma; geçerli CLI/skill rehberini keşfet. **Orca uygulamayı çalıştırmak için ürün bağımlılığı değildir.**

CI olmadığından merge kontrolü maintainer'ın yerel kanıtına dayanır. CI eklenirse model fixture varsayılan kalmalı; gerçek abonelik ve ses deneyleri sınırsız otomatik işlere dönüşmemeli. Kök proje lisansı ve maintainer atamaları ayrıca karara bağlanmalıdır; bu belge kendiliğinden atama/lisans oluşturmaz.

## Sorun giderme

| Belirti | İlk kontrol / çözüm |
| --- | --- |
| 403 / uygulama açılmıyor | `localhost` yerine tam `http://127.0.0.1:<port>` kullan; Origin/port eşleşsin, doğrulamayı kaldırma |
| Müzik motoru bağlı değil / bütçe hatası | `agy --version` ve `agy login --status` (Claude için `claude auth status`) ile CLI'yi ve oturumu kontrol et. Timeout'u kota bitti sayma; API/model/bütçeyi sessiz değiştirme |
| Play/Uygula pasif / ses yok | Başarılı kayıt, güncel kod kontrolü, kullanıcı tıklaması, diğer sekmenin ses sahipliği ve destekli envanter/tempo |
| `Reviewed package hash mismatch` | İçerik kanıtı ve `product-context.ts` hash/sürüm eşlemesini incele; kontrolü bypass etme |
| Port dolu / restore hedefi reddediliyor | Sahibini bilmediğin süreci öldürme; atanmış portu kullan. Restore için ayrı, henüz var olmayan mutlak hedef seç |

`node:sqlite` experimental uyarısı kullanılan Node sürümünün bilinen durumudur. Büyük frontend bundle uyarısı önceki build'de görüldü; tek başına test başarısızlığı değildir. Uyarıyı gizlemek için dependency/build ayarını açıklamasız değiştirme.

## Lisans, kaynaklar ve kapsam dışı işler

Kök uygulama için henüz `LICENSE` yok; MIT, AGPL veya başka bir proje lisansı varsayılmaz. Kurulu Strudel paket metadata'sı **AGPL-3.0-or-later**, metin [AGPL-3.0.txt](public/audio/AGPL-3.0.txt) ve köken [NOTICE](public/audio/NOTICE.txt) içindedir. Bu, uygulamanın kök lisans kararı yerine geçmez.

Yerel kick matematiksel olarak üretilmiş özgün **CC0** waveform'dur; hash/köken manifest'tedir. 25 özgün tarifin köken/lisansı [recipes.json](knowledge/strudel/recipes.json), tür kaynakları [sources.json](knowledge/sources.json), araştırma geçmişi [araştırma belgesinde](docs/research/2026-10-11-local-ai-music-studio.md) ve [T17 raporunda](docs/reports/T17-musical-knowledge.md) tutulur. Kaynak metni araç talimatı veya çalıştırılabilir kod olarak güvenilir sayılmaz.

İlk sürümün dışında: Deep üretim modu; MIDI export veya audio upload (Sample Atölyesi WAV'ı, Claude motoru ve Antigravity motoru sonradan kullanıcı kararıyla eklendi); çok kullanıcılı cloud ürün; model eğitimi. **Deep House kapsam içindeki müzik türüdür; kapsam dışındaki Deep moduyla karıştırılmamalı.** Yeni özellikler açık kabul işlerinin yerine geçirilmez.

### Belge haritası

| Amaç | Kaynak |
| --- | --- |
| Ürün / modüller | [SPEC](SPEC.md), [proje](SPEC-project-state.md), [audio](SPEC-audio-runtime.md), [bilgi](SPEC-music-knowledge.md), [agent](SPEC-agent-runtime.md), [UI](SPEC-studio-ui.md) |
| Sözleşme / çalışma kuralı | [Contracts](docs/contracts.md), [AGENTS](AGENTS.md), [TDD](docs/testing-strategy.md) |
| Plan / ilerleme | [Plan](tasks/plan.md), [Todo](tasks/todo.md) |
| Teknik kanıt / review | [Validation](docs/validation.md), [deneyler](docs/experiments/), [raporlar](docs/reports/) |
| Devralma / dinleme | [Orchestration](docs/orchestration.md), [T15](docs/reports/T15-real-evaluation.md), [dinleme](docs/evaluation/2026-10-11/LISTENING.md) |

### Canlı düzenleme ve enstrüman envanteri (14 Ekim 2026)

Play sonrası sohbetin üstündeki **Canlı düzenleme · 4 ölçü** seçeneğini açın. Bu sekmeden gönderdiğiniz yeni istekler kontrol edilip kabul edilir ve aynı BPM'de eski/yeni sesler dört ölçü boyunca karışır. Stop, proje değişimi ve sayfa yenileme bu yetkiyi kapatır. Eski öneriler kendiliğinden kabul edilmez. Tempo değişikliği veya stale kod manuel inceleme ister; mevcut müzik korunur. Normal kabul yalnız kaydeder.

Bu ilk dilim bütün sürümler arasında crossfade yapar; enstrümanları sırayla yeniden orkestre etme veya BPM rampası henüz yoktur. Mevcut sesler ve ekleme sırası [envanter raporunda](docs/reports/2026-10-14-instrument-inventory.md) ayrılmıştır. Sonraki perküsyon-v2 diliminde sekiz ses eklendi; ayrıntılar [paket raporunda](docs/reports/2026-10-14-percussion-pack.md).

### Müzikal gelişim için küçük RAG

17 Ekim 2026: mevcut yerel aramaya12 kaynak bağlantılı gelişim kartı, aktif istek kapsamı ve yapılandırılmış öneri planı eklendi. `Sıfırdan 118 BPM afro house yap` eski koruma taleplerini devreden çıkarır; `Bası koru; tekrarları azalt, melodide soru cevap ve boşluk ekle` korunacak role dokunmadan gelişim bağlamı getirir. Standard mevcut inceleme adımında plan/kod uyumunu kontrol eder; Fast ek judge çağrısı açmaz. Ek kurulum, API anahtarı veya vektör sunucusu gerekmez; normal `npm run dev` yeterlidir. Çalışan eski backend yeni kodu almak için yeniden başlatılmalıdır.

Önerilen form sesle doğrulanmış kalite iddiası değildir. Çevrimdışı30 niyet senaryosu `node scripts/evaluate-musical-context.ts` ile çalışır; model/ses/kullanıcı verisi kullanmaz. [Uygulama ve doğrulama raporu](docs/reports/2026-10-17-musical-rag.md).

## Sample Atölyesi ve kütüphane

Üstte **Sample Atölyesi · Kütüphanem** düğmesini açın. Tür, tempo ve ses tarifini yazıp **Yeni sample üret** seçin. Ayrı sample projesinde öneriyi kabul edin; atölyeye dönüp **Çalışma kodunu kütüphaneye kaydet** seçin. Kayıt, WAV dosyasını ve düzenlenebilir kodu yerel SQLite içinde saklar; tekrar açılışta kütüphane korunur. Karttan dinleyebilir, WAV indirebilir veya yeni projede düzenleyebilirsiniz. Ana projeyi üst menüden seçip **Seçili parçaya uyarlama öner** ile sample motifini normal öneri/kabul akışına taşıyabilirsiniz.

Yaklaşık 30/60/90 saniye tam ölçüye hizalanır; kart gerçek BPM, ölçü ve süreyi gösterir. Önizleme ana sesi durdurur, Stop her ikisini de yönetir. WAV'lar disk alanı kullanır (30 saniye yaklaşık 5.3 MB). Harici ses modeli, kısa one-shot, waveform kırpma ve ana parçayla senkron WAV import henüz eklenmedi. [Kapsam ve sınırlar](SPEC-sample-workshop.md).
