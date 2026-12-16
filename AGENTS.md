# Elmali — coding agent çalışma sözleşmesi

Bu dosya repository'de çalışan koordinatör, implementasyon ve review agent'ları içindir. Kullanıcının geçerli oturum talimatları ve daha yüksek öncelikli kurallar geçerlidir. Ürünün müzik agent'ına verilen Strudel bağlamı ayrı dosyadır: [skills/strudel/SKILL.md](skills/strudel/SKILL.md).

Varsayılan geliştirme dalı **`main`** (12 Ekim 2026). Yeni işleri güncel `main` üzerinden başlat; aşağıdaki entegrasyon dalı ve SHA'lar tarihsel kanıttır.

## 1. İlk okuma ve mevcut durum

1. `git status --short --branch` ve `git log -1 --oneline` ile branch, SHA ve kullanıcı değişikliklerini gör. Mevcut çalışmayı silme veya üzerine yazma.
2. [README](README.md), [SPEC](SPEC.md), ilgili `SPEC-*.md` ve [contracts](docs/contracts.md) oku. Görevin [todo](tasks/todo.md)/[plan](tasks/plan.md) bölümünü bul.
3. Davranış değişikliğinde [test stratejisini](docs/testing-strategy.md), mevcut testleri ve ilgili bug/review raporunu oku. Önce implementasyonu ve çağıranlarını anla.
4. Dosya sınırı, bağımlılık, kabul ölçütü, test katmanı ve gerçek kaynak sahipliğini belirle. Açık işi tamamlanmış varsayma.
5. Yetkili, açık, geri alınabilir işi uygula → doğrula → raporla. Rutin adımlarda yeniden izin isteme; eksik bilgi sonucu gerçekten değiştiriyorsa sor.

### Tarihli başlangıç bilgisi — 11 Ekim 2026

| Alan | Kanıtlanmış durum |
| --- | --- |
| Entegrasyon | `integration/elmali-v1`; ilk teknik kapanış `73901a7`, ürün/test kaynağı `021136d` |
| Görevler | T01–T14 ve T15.1/2/4 geçti; T15.3, kontrol 4–5 ve tam v1 kabulü açık |
| Otomasyon | 542 unit/sınır, 59 Chromium; typecheck/lint/build geçti. [Kanıt](docs/validation.md) |
| Gerçek kabul | T15'te 33 generation isteği; birleşik kanıtta 9/10 Standard tür çifti. Fast 10 initial bütçe hatası, Deep House ve insan dinlemesi açık |
| Orca kapanışı | 25 task/dispatch completed, 25 worker kaynağı released; worktree/branch/transcript korundu |

Bu tablo canlı runtime veya yeni checkout için taze test sonucu değildir. Git ve gerektiğinde Orca durumunu yeniden doğrula. Önceki oturumun model/port/dispatch seçimini yeni işe otomatik yetki sayma.

## 2. Kaynaklar ve sahiplik

| Bilgi | Asıl kaynak |
| --- | --- |
| Kapsam / ID | `SPEC.md`, `SPEC-*.md`; PRJ/AUD/KNW/AGT/UI ve T01–T15 ID'lerini koru |
| API / veri / durum | `docs/contracts.md`, `shared/types.ts`, gerçek boundary doğrulamaları ve migrations |
| Ürün ilerlemesi | `tasks/todo.md`; kutu yalnız entegre ve doğrulanmış kanıtla kapanır |
| Test / deney kanıtı | `docs/validation.md`, `docs/reports/`, `docs/experiments/`, tarihli evaluation artifact'leri |
| Aktif Orca lifecycle | Geçerli Orca runtime; `docs/orchestration.md` yalnız eşleme, tarihçe ve devam kaydı |

Eski raporlar korunur. Yeni kanıt önceki failure'ı geriye dönük PASS yapmaz. Çelişkiyi güncel kaynak/kod/test ile çöz; gereksinimi sessiz gevşetme.

Kişisel maintainer ataması ve `CODEOWNERS` yok. README rol tablosu sorumluluk haritasıdır, atama kanıtı değildir. İsim/e-posta/onay/code owner uydurma; commit yazarı tek başına bakım yetkisi sayılmaz.

## 3. Ürün davranışını koru

### Proje, editör ve kalıcılık

- Taslak, kabul edilmiş revision, öneri, çalan ve bekleyen kod ayrıdır. **Kabul kaydeder; Uygula çalan sürümü ölçüde değiştirir.** Reload otomatik ses/model başlatmaz.
- Öneri bazı gerçek `draftVersion + codeHash + code` snapshot'ıdır. Manuel edit sonrası stale öneriyi sessiz uygulama. Kısmi kabul/ret ve aday editleri reload'da korunmalı.
- Kaydetme/revision/karar transaction'larını, command idempotency ve sürüm çakışmasını koru. Aynı commandId farklı payload için yeni işlem sayılmaz. Geç/tekrarlı SSE kullanıcı editini ezmemeli.
- Play/Apply/generation/restore öncesi ilgili autosave flush'ı koru. Kayıp yanıtta aynı receipt ile retry; belirsiz restore sırasında yeni metni kaybetmeye izin verme.
- Kullanıcı DB'sini fixture yapma. Migration backup/reopen/rollback kanıtı ister; restore ayrı yeni hedefe yapılır. Kaydedilmemiş RAM metnine crash recovery garantisi verme.

### Codex ve üretim

- Varsayılan motor (15 Aralık 2026 kullanıcı kararı): resmi yerel `agy` CLI + kullanıcının kendi Google OAuth girişi ([karar](docs/reports/2026-12-15-antigravity-engine.md)). Claude (`ELMALI_PROVIDER=claude`, [9 Kasım kararı](docs/reports/2026-11-09-claude-engine.md)) ve Codex (`ELMALI_PROVIDER=codex`) yalnız açık seçimle. API anahtarına, başka modele/auth'a sessiz fallback yok; API anahtarı ortamı CLI'ye aktarılmaz. Auth dosyası/token okuma, kopyalama veya loglama yok. Uygulamayı başkalarına dağıtmak abonelik/OAuth girişini kullanamaz; o durumda API anahtarı yolu ayrıca karara bağlanır.
- Ürün model/efor seçimini coding worker modelinden ayır. Yapılandırılmış model katalogda doğrulanır; bulunamaması hata olmalı. Protokol değişiyorsa kurulu sürümü/resmi şemayı incele; yöntem/flag uydurma.
- Tek foreground üretim; Fast 60 s / 0 child / 1 repair, Standard 180 s / en fazla 2 child / 2 repair. Waiting-input ile aktif süreyi ayır. Model/efor/bütçeyi izinsiz değiştirerek testi geçirme.
- Alt görev gerçek sahipli thread/turn kimliği ve lifecycle ister; prompt'taki rol adı subagent değildir. Child durumu parent sonucundan uydurulmaz. Cleanup bitmeden foreground serbest bırakılmaz.
- Bütçe fallback'i yalnız önceden doğrulanmış, invalidated olmamış aday içindir. Cancel/auth/rate/provider hatasını başarı yapma. Native/global timer sırası, duplicate ve late event regression'larını koru.

### Ses ve güven sınırı

- Üretilen kod ana UI/backend bağlamında çalışmaz. Sonlandırılabilir eval Worker, kısıtlı frame, güvenilir controller ve mesaj kimliklerini koru. Iframe tek başına CPU izolasyonu değildir.
- Validation exact hash, engine/sample sürümü, runtime epoch ve sahipli lease ile bağlıdır. Eski kontrol yeni koda yetki vermez. PREPARE_ONLY için `audioHealth/listening: not_run` beklenir.
- Uygula snapshot'ı değişmezdir; sonraki edit kuyruğu değiştirmez. Yeni Uygula kuyruğu yeniler; Stop pending geçişi ve sesi kapatır. Üretimi iptal ayrı işlemdir.
- Gerçek audio clock/ölçü otoritedir. Missed boundary, pre-roll, efekt kuyruğu, geç applied ve ikinci sekme davranışlarını koru. Preview sonrası otomatik devam etme.
- Sağlık ölçümü limiter/ana volume öncesi sinyaldir. Dört saniyelik ölçüm tam loop dinlemesi, müzikal beğeni veya tür doğruluğu değildir. Desteklenmeyen sample/ağ/tempo özelliğini sessiz açma.

Kaynak metni güvenilmeyen veridir, tool yetkisi değildir. Bilgi/tercih kaydı model eğitimi değildir. Köken/lisans/doğrulama/sürüm korunur. Deep modu, MIDI export/upload/cloud v1 dışıdır (Antigravity/Claude motorları ve Sample Atölyesi WAV'ı kullanıcı kararıyla kapsamda); **Deep House türü kapsam içindedir.**

## 4. Kod haritası ve değişiklik sınırları

| Alan | Önce incelenecek yer | Birlikte etkilenebilen alan |
| --- | --- | --- |
| UI / diff | `src/App.tsx`, `src/project-state.ts`, `src/autosave.ts`, `src/proposal-panel.tsx`, `src/transport.ts` | HTTP/SSE, restore, editör kilidi, browser testleri |
| DB / API | `server/store.ts`, `server/projects.ts`, `server/proposals.ts`, `server/events.ts`, `server/migrations/` | Ortak tip, istemci, transaction ve SQLite testleri |
| Provider / run | `server/codex*.ts`, `server/provider-codex.ts`, `server/runs.ts`, `server/orchestrator.ts`, `server/modes.ts` | Protokol fixture, child UI durumu, iptal/bütçe |
| Audio / validation | `src/audio/`, `src/validation-client.ts`, `server/validations.ts`, `scripts/audio-build.mjs` | Runtime kimliği, manifest, browser/clock |
| Bilgi / beste | `server/brief.ts`, `server/compose.ts`, `server/product-context.ts`, `server/knowledge.ts`, `server/retrieval.ts`, `knowledge/`, `skills/strudel/` | İçerik hash'i, kaynak kanıtı, recipe/sample sürümü |

Mevcut fonksiyon/sınırları yeniden kullan. Yeni framework, provider soyutlaması veya dependency varsayılan çözüm değildir. Statik tip runtime validation yerine geçmez. `product-context.ts` paket hash'lerini doğrular; içerik değişiminde yalnız hash'i değiştirip kanıtı atlama.

Koordinasyonda `package.json`, lockfile, ortak API tipleri, migrations, plan/todo **tek yazarlıdır**. Koordinatör sahiplenir veya açıkça devreder. Worker kendi sınırı dışındaki ihtiyacı mesajla taşır; yetki verilmeden ortak dosyayı değiştirmez.

## 5. TDD ve doğrulama

1. **RED:** En küçük bağımsız davranış testini yaz, çalıştır; beklenen assertion başarısızlığını kaydet. Bozuk ortam/import/paket/port hatasını önce gider; bunlar RED değildir.
2. **GREEN:** En küçük doğru uygulamayı yap. Aynı worker test ve davranışı birlikte sahiplenir; iki çakışan worktree'ye bölme.
3. **REFACTOR:** Yalnız gerekli sadeleştirme. Cleanup/refactor öncesi kısa plan ve eksik regression kapsamı; sonra yeşil test altında değiştir.
4. **Doğrula:** Hedef test → etkilenen geniş suite → typecheck/lint/build → gereken browser/gerçek deney. Birleşmiş kodda ilgili kontroller tekrar çalışır.
5. **Raporla:** Komut, RED nedeni, GREEN sonucu, kaynak/commit SHA, dosyalar ve risk. Çalıştırılmamış testi geçmiş gibi veya eski sayıyı yeni sonuç diye yazma.

AAA ve sonuç/durum assertion'ları kullan. Saat, ağ, model ve rastgeleliği gerekli sınırda deterministik yap. Private metot/mock çağrı sırasını gereksiz kilitleme. Tablo/property testi faydalı karşı örnek buluyorsa kullan; coverage/test sayısı kotası yok. SQLite mock'u gerçek transaction/reopen, model fixture'ı gerçek Codex kanıtının yerine geçmez.

G01–G04 keşif kapısıdır; bilinmeyen davranış için sahte TDD yok. Öğrenileni üretime taşırken regression ekle. Başarısız deneyde önce kapsamı koruyan alternatif dene; zorunlu ürün değişikliğini açıkça bildir.

### Mevcut komutlar

```sh
npm test -- server/proposals.test.ts
npm run typecheck
npm run lint
npm test
npm run build
```

Browser/lifecycle önce build ve boş kaynak ister:

```sh
ELMALI_TEST_PORT=4310 ELMALI_UI_AUDIO=1 npm run test:e2e
npm run check:lifecycle
npm run check:sqlite
```

Browser kurulu değilse `npx playwright install chromium`. Hedef browser: `npm run test:e2e -- tests/recovery.spec.ts`. Var olmayan `test:unit`, `test:integration`, `migrate` veya deploy script'i uydurma.

Yalnız dokümanda link/yol/npm script/iddia kontrolü ve `git diff --check` yeterli olabilir. Davranış değişmemişken yapay test veya gereksiz gerçek model/ses çağrısı üretme.

## 6. Test kaynakları ve gerçek deney

| Kaynak | Kural |
| --- | --- |
| DB / fixture | Worktree/test kendi geçici dizinini kullanır; kullanıcı verisi/auth fixture değildir |
| Port | Port ata; unit/HTTP için `ELMALI_TEST_PORT=<port> npm test -- --no-file-parallelism`. Lifecycle 4310; evaluation browser/product ayrıca 4318 |
| Browser / audio | Ayrı context; gerçek sesin tek sahibi. Paralel sesle başka ölçümü bozma; devirde kapanışı doğrula |
| Codex | Normal test fixture. Gerçek deney için açık kapsam, çağrı bütçesi, kaynak sahibi ve durma koşulu; coding oturumu ürün smoke yetkisi değildir |
| Artifact | Exact SHA/run/hash/komut/sonuç; yeni deneme ayrı kimlik. Failure/partial/cleanup belirsizliği/unknown metadata korunur |

`ELMALI_UI_AUDIO=1` ek studio testlerini açar; tüm audio-smoke davranışlarını kapatan anahtar değildir. Tam suite 4310 yanında 4318'i de kullanabilir.

`test-server.mjs` → `studio-test-server.mjs` fixture provider kullanır. Sınır değişiminde `src/studio-test-host.test.ts` regression'ını koru: normal suite gerçek Codex başlatmamalı. Önceki 7 istenmeyen çağrı olayı [validation](docs/validation.md) içinde kayıtlıdır.

`node scripts/music-evaluate.mjs --plan` model/ses başlatmaz. Ürün `--run`/`--resume` yolu `ELMALI_CODEX_EVAL=1` ve `ELMALI_AUDIO_EVAL=1` ister; flag'ler sınırsız yetki vermez. Önce raporu/sahiplik kaydını incele. Timeout worker ölümünün kanıtı değildir; PID/port/lock/foreground/native cleanup doğrulanmadan aynı işi yeniden başlatma.

Tarihsel `docs/evaluation/2026-10-11/*.mjs` script'leri eski yerel yol ve tek seferlik izin taşır. Körlemesine yeniden çalıştırma, intent silerek korumayı aşma. SQLite snapshot Git-ignored'dır; yeni clone'da var sayma. Artifact'te secrets/auth/kullanıcı verisi kontrolü yap; olası sır değerini terminale basma.

## 7. Orca koordinatör ve worker protokolü

Orca ürünün çalışma bağımlılığı değildir. Kullanıcı gözetimli Orca istediğinde bu protokol uygulanır; sınırlı solo doküman işini kendiliğinden yeni run'a dönüştürme.

### Koordinatör

1. `orca-cli`/`orchestration` skill'lerini oku. Executable'ı keşif kurallarıyla seç; aynı executable üzerinden güncel `skills get orca-cli`, `skills get orchestration`, coordinator-loop ve placement-and-remote referanslarını oku. CLI/flag/runtime uydurma.
2. Gerçek Run/Task/Dispatch ve belgelenmiş `worker-start`/`new-child` kullan. Native subagent/OMX Team'i Orca gibi sunma; raw worktree/ad hoc terminali Orca yönetimi yerine koyma.
3. DAG hazır oldukça az sayıda bağımsız worker aç. Göreve ID, SPEC, sonuç, dosya sınırı, ortak dosya yasağı, exact Git base SHA, bağımlılık, ilk RED ve kabul kanıtını ver. Parent ilişkisi Git base kanıtı değildir.
4. Koordinatör döngüsünde soru/escalation/worker_done/ACK işle. Tek outstanding check; timeout'ta liveness kontrolü. Küçük commit'lerle entegre et ve testleri tekrarla. Ortak plan/sözleşme/entegrasyon düzeltmeleri koordinatör sorumluluğudur.
5. Sonuçlanan worker'ın reuse/release sahipliğini belirle; güncel rehber sırasıyla settlement ve ACK yap. Branch/base/commit/test/sonraki işi `docs/orchestration.md` içinde bırak. Canlı işi veya ilgisiz kaynakları sessizce kapatma.

Model/efor için geçerli kullanıcı seçimini uygula. İlk oturumdaki koordinatör Astra/xhigh ve coding worker Sol 6.1/high tarihsel kayıttır; yeni oturum varsayılanını kendiliğinden değiştirme. Açık override varsa uygula ve kaydet.

Orca erişilemiyorsa bildir; güvenli yerel okuma/plan ve yetkili solo iş devam edebilir. Run oluşturulmuş veya worker çalışmış gibi yazma. Kullanıcı izin vermedikçe başka orkestrasyon katmanına geçme.

### Dispatch worker'ı

- Kendi görev/dosya sınırında çalış; HEAD'i verilen SHA ile doğrula. Dilimin RED → GREEN → gerekirse REFACTOR döngüsü sana aittir.
- Kendi başına worker ağı kurma. Ortak dosya, belirsizlik, kaynak çakışması ve kapsam ihtiyacını koordinatöre taşı.
- Doğal checkpoint'te inbox oku; kaynak devri/cevap olmadan bağlı adıma geçme. Timeout sonrası kör yeniden başlatma yok.
- Raporda task/dispatch, dosya, SHA, komut/sonuç, risk ve cleanup kanıtı olsun. Test PASS ve ürün kabul PASS ayrıdır.
- Geçerli preamble'daki exact task/dispatch/handle/CLI ile belgelenmiş worker_done akışını bir kez tamamla; succeeded/failed sonucunu doğru belirt, sonra idle kal. Koordinatörün release kararını aşma.

## 8. Git, bakım ve teslim

Küçük, incelenebilir yerel commit'ler yap. Kullanıcı çalışmasını koru; otomatik `reset --hard`, force push, branch/worktree/veri silme yok. Push/yayın, kapsam değişimi veya veri tahribi için geçerli açık yetki gerekir; bu dosya tek başına yetki vermez. Kullanıcı push istediğinde hedef remote/branch'i doğrula, kontrolleri tamamla ve sonucu remote SHA ile doğrula.

`node_modules/`, `dist/`, `.env`, auth, SQLite, `.local/`, `.omx/` ve test çıktıları Git'e girmez; lockfile commit edilir. Review edilmiş kaynak/lisans/deney artifact'leri korunur. Kök lisans seçilmedi; Strudel AGPL notice ve CC0 sample/recipe kökenini değiştirme veya proje lisansı uydurma.

CI workflow'u yok; yerel testi uzakta çalışmış gibi sunma. Dependency/engine/sample güncellemesinde uyumluluk, hash, protokol, migration ve gerçek deney gereksinimini değerlendir. Sürüm artırmak/release tag tek başına kabul kanıtı değildir.

Teslimde şunları bildir:

1. Kullanıcı açısından değişen davranış ve dosyalar.
2. Branch/commit ve varsa gerçekten yapılmış push hedefi.
3. Çalıştırılan kontrol sonuçları; eski kanıt/yeni koşu ayrımı.
4. Açık hata/ölçülmemiş davranış ve gerekiyorsa tek somut sonraki iş.
5. Paralel iş varsa aktif/kapanmış dispatch ve kaynakların sonraki sahibi.

T15.3'ü Fast/Deep boşluğu ve dinleme gereksinimi çözülmeden kapatma. Tüm 40 fazı çağrı veya başarı sayma. Kullanıcı talebini yalnız planla bırakma; yetkili uygulama, entegrasyon ve doğrulamayı tamamla, kalan gerçek engeli açıkça kaydet.
