# R00 — bağımsız plan/TDD incelemesi

Tarih: 11 Ekim 2026. Sonuç: **T01 güvenli tooling/statik bootstrap ilerleyebilir; paralel ürün dalgası mevcut haliyle hazır değildir.** Bulgular plan/sözleşme eksikleridir; çalışan üründe yeniden üretilmiş hata veya güvenlik açığı iddiası değildir.

## Kapsam ve kanıt sınırı

- Task: `task_0486b92114b5`; Dispatch: `ctx_6625fd8b0b39`; worker: `orca_session_id:2a5546ea-0993-4e8f-9563-d984d8118fcf`.
- `git rev-parse HEAD` → `0e2a8f596a5517d64ce2a6b69754370fab07443d`; dispatch base SHA eşleşti. Başlangıç `git status --short` → boş.
- AGENTS.md, altı SPEC belgesi, contracts, plan, todo, testing-strategy, araştırma raporu ve orchestration kaydı okundu. Önceki `9ebdee1` ile plan/todo farkları incelendi.
- Tek yazılan dosya bu rapordur. Product/plan/config değişmedi; worker başlatılmadı. Gerçek Codex/audio kaynakları kullanılmadı; auth dosyaları okunmadı.
- Repository henüz belge aşamasında: package/lock/source/server/tests ve G01–G04 sonuçları yok. Test, lint, typecheck, build veya dinleme başarısı iddia edilmez. Yapay RED/GREEN üretilmedi; upstream sürüm/API/lisans iddiaları yeniden doğrulanmadı.

## Önem sırasıyla bulgular

P1: ilgili ürün dalgasından önce düzelt. P2: ilgili davranış dilimini tamamlamadan önce sözleşme ve regression senaryosunu netleştir. P0 bulgusu yok; uygulanmış ürün incelenmedi. Dosya bağlantılarındaki satırlar incelenen base'e aittir.

### R00-01 — P1: T04'ün yeni HTTP önkoşulu T01 teslimatında yok

**Referans:** [plan.md:59](../../tasks/plan.md#L59), [plan.md:101](../../tasks/plan.md#L101), [todo.md:13](../../tasks/todo.md#L13), [todo.md:27](../../tasks/todo.md#L27), [todo.md:64](../../tasks/todo.md#L64).

T04 artık T02'yi beklemeyip “T01 HTTP/test ve ortak tip temeli” üzerine paralel başlayacak. Ancak T01.1–3 frontend/tooling/build+start listeliyor; HTTP uygulama factory'si, route registration ve gerçek HTTP test başlangıcı teslimat olarak tanımlanmamış. Backend kabuğu ilk kez T02.1'de, `server/index.ts` sahipliğiyle ortaya çıkıyor. T01 shared tiplerini planın 101. satırı söylüyor; todo'daki bootstrap kabulü bunu da açıkça kapatmıyor. T02/T04 bağımsız koşulabilir veya aynı server girişine dokunmadan entegre edilebilir diye varsayılamaz.

**En küçük düzeltme:** koordinatör T01.3 kapsamına Codex/SQLite davranışı içermeyen HTTP composition/test tabanı ve gereken shared tiplerini açıkça eklesin; bir server giriş yazarı ve module route registration sınırı belirlesin. Alternatif: T04.1 DB keşfi paralel kalırken HTTP gerektiren T04.2–3, T02.1'in entegre tabanını beklesin. Üst/alt ID'ler değişmesin; shared dosya gerekiyorsa devir açık dispatch'te olsun.

**Bitiş kanıtı:** birleşmiş bootstrap'ta loopback start/stop ve localhost HTTP test bağlantısı; T02/T04 ayrı modüllerinin aynı composition üzerinden kaydı. Hesap/model turu bu önkoşul değildir.

**Canlı koordinatör yanıtı:** `msg_f63a9f17231b` finding'i kabul etti. T01 dispatch'inin zaten `server/app.ts`, `server/index.ts`, `shared/types.ts` sahipliği içerdiğini; sonrasında composition/app/index'in yalnız koordinatörde, T02 adapter ve T04 route/store/security'nin ayrı sahiplerde olacağını bildirdi. Bu yanıt scope/ownership açığını gideren güncel otoritedir; base belgelerinin uyum düzeltmesi ve birleşmiş bootstrap doğrulaması henüz bu worktree'de görülmedi. Aynı sınır için yeni soru gerekmiyor.

### R00-02 — P1: İlk AI playback, validation kimliği/invalidation diliminden önce

**Referans:** [SPEC-project-state.md:23](../../SPEC-project-state.md#L23), [SPEC-audio-runtime.md:29](../../SPEC-audio-runtime.md#L29), [contracts.md:23](../contracts.md#L23), [todo.md:90](../../tasks/todo.md#L90), [todo.md:98](../../tasks/todo.md#L98), [todo.md:212](../../tasks/todo.md#L212), [todo.md:285](../../tasks/todo.md#L285).

T06 kabul edilen AI jam'ini çaldırıyor ve hatalı kısmi kabulü koruyup Uygula'yı engellemeyi gerektiriyor. T07 hazır kod hash'ine dayanıyor. Fakat `(codeHash, engineVersion, sampleManifestVersion)` ile validation kaydı, stale/not_run ayrımı ve sürüm değişimi regression'ı açık teslimat olarak T14.1'e, T07/T11 sonrasına konmuş. T03 bilinen pattern/sample/izolasyon deneyidir; genel adayın kontrol sonucu ile playback yetkisini bağlayan sınırın erken sahibi belirtilmemiş. Bu sıralama eski kontrolün yeni metin veya motor/sample sürümü için kullanılmasına açık bir uygulama boşluğu bırakır.

**En küçük düzeltme:** aynı T14.1 ID'sinin zorunlu validation kimliği/invalidation kısmını T03 tabanı ve T06 önkoşulu olarak erkene al; state/audio/backend sahiplerini ayır. T14 gerçek audio-health kalibrasyonunu daha sonra tamamlasın. Syntax/runtime/sample başarısı ile `audio-health=not_run` ilk demo öncesinde doğru gösterilsin; ölçülmeyen sağlık çalmayı yasaklayan yeni bir gereksinime dönüştürülmesin.

**Bitiş kanıtı:** bir karakter aday editi, hatalı kısmi kabul, motor/sample sürümü değişimi, eski runtime sonucu ve browser yokluğu senaryolarında eski passed sonucu Play/Uygula yetkisi vermez. Kaydetme devam eder; çalışan snapshot korunur.

### R00-03 — P1: Tek ses sahibi kuralı ilk kullanılabilir demodan sonra geliyor

**Referans:** [SPEC-audio-runtime.md:17](../../SPEC-audio-runtime.md#L17), [contracts.md:98](../contracts.md#L98), [todo.md:43](../../tasks/todo.md#L43), [todo.md:96](../../tasks/todo.md#L96), [todo.md:108](../../tasks/todo.md#L108).

T03 Play/Stop sunuyor; T06/ikinci kontrol noktası kullanıcıya AI jam playback açıyor. Canonical origin ve exclusive `elmali-audio` sahipliği ise T07.3'e bırakılmış. İki sekmeli T06 demosu böylece AUD-09'u uygulamadan ses çıkarabilir. T07'nin üst sözleşme satırında AUD-09 ayrıca yazılı değil; davranış yalnız alt dilimde görülüyor.

**En küçük düzeltme:** ilk Play yoluna, T03.2'de tek audio owner ve açık eylemle kilit edinme/release ekle; canonical origin bootstrap'ta kararlaştırılsın. T07.3, Apply/Stop/ikinci sekme regression'ını genişletsin. AUD-09 anotasyonu eklenerek izleme kapatılsın.

**Bitiş kanıtı:** iki gerçek browser sekmesinden Play denemesinde yalnız biri çalar; Stop/proje değişimi/dispose kilidi bırakır; sahibi kapatmak diğer sekmede autoplay oluşturmaz. İleride Preview aynı sahipliği kullanır.

### R00-04 — P2: Kısmi kabul sonrası kalan önerinin atomik baz güncellemesi/testi açık değil

**Referans:** [contracts.md:22](../contracts.md#L22), [contracts.md:52](../contracts.md#L52), [contracts.md:86](../contracts.md#L86), [SPEC-project-state.md:21](../../SPEC-project-state.md#L21), [todo.md:89](../../tasks/todo.md#L89), [todo.md:262](../../tasks/todo.md#L262).

Diff algoritması kısmi kabulden sonra kalan farkların yeni bazdan hesaplanmasını söylüyor. Karar endpoint açıklaması candidate/proposal version/karar güncellemesini anlatıyor, fakat Proposal'ın `baseCode/baseDraftVersion/baseCodeHash` alanlarının kendi kısmi kabulünde nasıl atomik ilerlediğini belirtmiyor. Kendi kabulü Draft'ı değiştirince genel stale kuralı kalan geçerli farkı da engelleyebilir. Mevcut A-ret/B-kabul/reload testi iki ardışık kabulü veya ilk kabulden sonra reload'u sınamıyor.

**En küçük düzeltme:** T06.2 transaction'ında yeni draft/revision, kalan aday, baz üçlüsü, proposal version ve karar event'inin birlikte ilerlediğini belirt. Harici manuel edit stale kalmalı; uygulamanın kendi kısmi kabulü kalan adayı yeni baza taşımalı. İlk üretimin özgün bazına ihtiyaç varsa karar geçmişiyle korunmalı.

**Bitiş kanıtı:** A-kabul → reload → B-kabul iki doğru revision üretir; A tekrar pending görünmez; ret-only draft/revision oluşturmaz. Araya manuel edit koyunca B kabulü conflict/stale olur. Aynı commandId farklı payload için 409 ve transaction rollback senaryoları da ilgili state testinde açıkça kalsın.

### R00-05 — P2: Projede seçilen modun kalıcı yazma yolu eksik

**Referans:** [SPEC-project-state.md:9](../../SPEC-project-state.md#L9), [SPEC.md:27](../../SPEC.md#L27), [contracts.md:17](../contracts.md#L17), [contracts.md:38](../contracts.md#L38), [contracts.md:41](../contracts.md#L41), [todo.md:199](../../tasks/todo.md#L199).

Project `mode` saklıyor; PRJ-01 modun kendi projesinde kalmasını istiyor. API listesinde proje oluşturma yalnız name, run oluşturma run-local mode alıyor; proje ayarını değiştiren endpoint veya mod seçiminin ne zaman Project'e yazılacağı belirtilmemiş. T13.2 bütçe/UI mod seçimini kapsıyor ama mod seçiminden sonra üretim yapmadan reload ve proje değiştirme kabulü yok. Böylece tek run'da doğru bütçe testi, proje mod kalıcılığını kanıtlamaz.

**En küçük düzeltme:** koordinatör seçilen modun yazılma zamanını ve idempotent project-setting komutunu açıkça tanımlasın; state sahibi persistence, T13.2 sahibi UI/bütçe entegrasyonunu yapsın. Yeni provider/config framework'ü gerekmez.

**Bitiş kanıtı:** A projesinde Fast seç → üretim başlatmadan reload → Fast korunur; B kendi seçimini korur. Hatalı setting kaydı görünür olur; foreground run politikası seçime bağlı sessiz değişmez.

### R00-06 — P2: G02 güven sınırı, aynı runtime içinden sahte kontrol sonucunu ayrıca sınamıyor

**Referans:** [contracts.md:48](../contracts.md#L48), [contracts.md:94](../contracts.md#L94), [contracts.md:105](../contracts.md#L105), [todo.md:253](../../tasks/todo.md#L253), [todo.md:254](../../tasks/todo.md#L254).

Port/epoch/runtime ID doğrulaması dış veya eski göndericiyi ele alıyor. Ancak G02'nin açık saldırı kabulü ağ/veri erişimi ve sonsuz döngüyle sınırlı; kontrol köprüsü/validation otoritesi ile üretilen JavaScript'in aynı yetki alanında kalıp kalmadığı belirsiz. Doğru runtime kimliği, runtime içindeki üretilen kodun gönderdiği `passed` sonucunun güvenilir olduğunu tek başına kanıtlamaz. Çalışan bir sahtecilik açığı gösterilmedi; bu seçilecek izolasyon mekanizmasının eksik negatif kabul senaryosudur.

**En küçük düzeltme:** G02 deneyine aday kodun kontrol portuna, doğrulama sonucuna veya parent transport olayına erişip sahte `validationResult/applied` üretmeyi denediği test ekle. Güvenilir host/controller kontrolü ile eval yetkisini seçilen mekanizmada ayır; sonuç HTTP'ye gerekiyorsa opaque runtime'ın doğrudan app API erişimi yerine doğrulanmış parent köprüsünü belirt. Validation-result endpoint'inin ortak `commandId` kuralına tabi olduğu veya neden tek-seferlik job sonucu istisnası olduğu da netleştirilsin.

**Bitiş kanıtı:** aday ve eski/dispose edilmiş runtime'ın sahte success/transport sonucu host'ta uygulanmaz; yalnız atanmış işin doğru hash/engine/sample/epoch sonucu kabul edilir. Bu güvence ağ/CPU izolasyon kanıtıyla birlikte kaydedilir.

## ID, bağımlılık, test ve kanıt değerlendirmesi

| Alan | İnceleme sonucu |
|---|---|
| Korunan ID'ler | `9ebdee1` → base karşılaştırmasında 15 üst görev + 47 dilim = 62 ID; removed/added yok. G01–G04 ve E01–E11 korunmuş. Modül tablolarında 41 gereksinim var. Slash anotasyonları açıldığında 39'u parent task'ta açık; AUD-09 T07.3 davranışında, UI-07 klavye/T15 bütün-modül kabulünde mevcut. Gereksinim silinmesi saptanmadı; iki anotasyon tamamlanmalı. |
| Değişen DAG | T04'ün Codex hesabından ayrılması doğru; HTTP önkoşulu R00-01 gerektiriyor. T08 state/recovery'nin T07'den ayrılması doğru; sesli reload T07 entegrasyonunu bekliyor. G04/T13.1'in T02 sonrasına erkene alınması doğru; T13.2–3 halen T11/T12'yi bekliyor. T09.3'ün G01 ihtiyacı slice tablosunda görünür, yalnız T03 üst bağımlılığına bakılarak dispatch edilmemeli. |
| Paketler | Base'te package.json/lockfile ve dependency değişikliği yok. Stack korunmuş; sürümler/SQLite sürücüsü henüz seçilmemiş. T01 paket/config/shared tek yazarlığı iyi; T03 Strudel ve T04 SQLite/sonraki CodeMirror gereksinimlerini coordinator'a değişiklik talebi olarak vermeli. Henüz kurulmamış graph için audit veya uyumluluk onayı yok. |
| Test katmanları | Sonuç odaklı unit, gerçek SQLite transaction/restart, gerçek HTTP/SSE reconnect, kritik browser akışı ve sınırlı gerçek smoke/dinleme ayrımı uygun. Sahte adapter, resmi protokol/sample/audio gerçekliğini kapatmıyor. S altyapı satırlarında yapay RED yok; T01.3 I/B süreç yaşam döngüsü gerekiyorsa çalışan ortamda anlamlı assertion almalı. R00-02/03/04/05/06 erken veya eksik negatif senaryoları tamamlıyor. |
| Güvenlik ve sahiplik | Loopback/Host/Origin/session/CSRF, boyut/path sınırları, parametreli SQL, default-deny izinler, auth redaction ve prompt-injection/data ayrımı yazılı. Etkin güvence değil, uygulanacak kabul koşulları. State/migrations ve gerçek Codex/audio tek sahipte; her yeni dispatch server entry, route/shared/store/test config ve port ihtiyacını kesin dosya listesiyle belirtmeli. R00-01 öncesi T02/T04 HTTP paralelliği hazır sayılmamalı. |

## G01–G04: gerçek kanıt durumu

| Kapı | Mevcut kanıt | Geçiş için gereken |
|---|---|---|
| G01 / T02.4 | Yok. Araştırma yalnız CLI sürüm/help okunduğunu; auth/model turunun denenmediğini söylüyor ([research:28](../research/2026-10-11-local-ai-music-studio.md#L28), [research:228](../research/2026-10-11-local-ai-music-studio.md#L228)). | Kurulu schema/sürüm, resmi abonelik turu, config/plugin/hook/araç engelleme, cancel/resume ve temiz gerçek olay çıktısı; fallback başarısızlığı gizlememeli. |
| G02 / T03.3 | Yok; playback/paket uyumu/izolasyon çalıştırılmamış. | Sample/synth playback, ağ/veri engeli, sonsuz kodda canlı UI/Stop ve sonlandırılabilir eval; R00-06 sahte sonuç saldırısı. Aynı kilitlenebilir iframe olumlu kanıt değildir. |
| G03 / T07.2 | Yok; tempo/scheduler davranışı varsayım. | Gerçek 120→128 eski ölçü sınırı, hazırlık gecikmesi/kaçırılan sınır, Stop/efekt kuyruğu ve tek scheduler. UI timer veya fixture tek başına kapıyı kapatmaz. |
| G04 / T13.1 | Yok; rol isimleri çalışan çocuk görev kanıtı değil. | Seçilen native child veya ayrı app-server thread yolunda en çok iki işin gerçek kimlik/durum/sonuç/toplu iptal kanıtı; başarısız yöntem ve alternatif kararı. |

`docs/experiments/` yeniden üretim raporları ve `docs/validation.md` bağlantı indeksi henüz yok; todo bunu dürüstçe açık bırakıyor. Gates keşif olduğu için yapay TDD beklenmez; öğrenilen üretim davranışı regression alır. Gerçek ölçüm, kullanıcı dinlemesi ve geniş tür kalitesi ayrı tutulmalı.

## İlerleme kararı ve en küçük düzeltme sırası

1. T01.1–2 tooling/statik UI ve dar yerel build/start bootstrap devam edebilir. Hesap çağrısı, kullanıcı verisi veya üretilen kod eval'i bootstrap başarısı sayılmasın.
2. T01.3 HTTP/shared teslimatını ve composition sahibini R00-01'e göre koordinatör düzeltip birleşmiş temeli doğrulasın; ardından T02/T03/T04 kesin dosya sahipliğiyle dağıtılsın.
3. T03/T06 öncesi temel validation ve ilk Play sahipliği öne alınsın; G02 saldırı kabulü genişletilsin. Bu düzeltmeler tamamlanmadan ikinci kontrol noktası güvenli demo olarak kapatılmasın.
4. T06.2 baz transaction/regression ve T13.2 proje mod persistence sözleşmesi ilgili dilimlerden önce netleştirilsin. ID veya ürün kapsamı değiştirmek gerekmez.

## Yapılan kontroller ve teslim

| Komut/kontrol | Gerçek sonuç |
|---|---|
| `git rev-parse HEAD`, başlangıç `git status --short` | Beklenen base eşleşti; temiz worktree. |
| `git log -6 --oneline`, `git ls-tree -r --name-only HEAD` | İki belge commit'i; uygulama/test/lock/deney çıktısı yok. |
| `git diff 9ebdee1 HEAD -- tasks/todo.md tasks/plan.md docs/contracts.md SPEC-project-state.md SPEC-studio-ui.md` | Plan/todo DAG/TDD değişiklikleri görüldü; bu komuttaki SPEC/contracts değişmedi. |
| Inline `python3` regex ile önceki/güncel todo ID kümeleri, slash requirement anotasyonları ve dosya varlığı | 62/62 task/slice ID, removed/added `[]`; 41 requirement, 39 açık parent anotasyonu; package/source/tests/experiment/validation mevcut değil. İlk literal-ID taraması slash kısaltmalarını açmadığından sonuç yerine düzeltilmiş tarama kullanıldı. |
| Inline `python3` yerel Markdown hedef/satır/base/bulgu assertion kontrolü | PASS: 36 yerel bağlantı hedefi mevcut, satır referansları dosya aralığında, altı bulgu ve exact base SHA kayıtlı. |
| Orca inbox checkpoint'leri | Başlangıç/ara checkpoint'ler boş; rapor sonrası `msg_f63a9f17231b` alındı ve yukarıdaki R00-01'e işlendi. HTTP önkoşulu escalation `msg_789fc2f5bda2` ile koordinatöre iletildi. Son teslim öncesi tekrar okunur. |

Rapor yerel `docs: record independent R00 plan and TDD review` commit'iyle teslim edilir; gerçek commit SHA `worker_done` özetinde bildirilir ve `git log -1 --format=%H -- docs/reports/R00-plan-review.md` ile elde edilir. Commit öncesi diff/Markdown yerel bağlantı hedefleri/satır referansları ve tek-dosya sahipliği kontrol edilir; uygulama testleri yoktur ve çalıştırılmamıştır.

Kalan risk: base belgeleri henüz koordinatörün HTTP sahiplik düzeltmesini içermiyor; diğer bulguların plan/uygulama düzeltmesi ve G01–G04, paket uyumu, güvenlik izolasyonu, gerçek ses/müzikal kalite kanıtlanmadı. Bu inceleme bootstrap izni verir, ürün veya teknik kapı başarısı vermez.
