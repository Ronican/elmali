# Teknik sözleşmeler ve deney kapıları

[Ürün sözleşmesi](../SPEC.md). Bu belge implementasyon için önerilen iç API'dir; Codex veya Strudel'in belgelenmiş API'siymiş gibi okunmamalı. Sağlayıcıya özgü eşleme kurulu sürümün şemasından yapılır.

## Ortak kurallar

ID'ler uygulamanın ürettiği opak string'lerdir; provider thread/turn ID'lerinden proje yetkisi türetilmez. Zamanlar UTC ISO; süreler milisaniye. Kod hash'i saklanan UTF-8 metnin SHA-256 değeridir. Metni normalize etmek gerekiyorsa bu işlem hash'ten önce ve kullanıcıya gösterilen metinle aynı biçimde yapılır.

Mutasyonlar `commandId` taşır. Aynı ID ve aynı içerik önceki sonucu döndürür; aynı ID farklı içerik 409'dur. Kalıcı kayıt ve ilgili olay aynı SQLite transaction'ında yazılır. Sunucu snapshot'ı kaynak gerçektir; istemci zaman damgası conflict çözmez.

Başlangıç giriş sınırları: chat 32 KiB, kod 256 KiB, açılan araştırma kaynağı 1 MiB. Daha büyük içerik sessizce kesilip tam işlenmiş sayılmaz. Araç çıktısı modele verilmeden ayrı bağlam bütçesine göre özetlenir. SQL parametreli; sample ve veri yolları izinli kökün dışına çıkamaz.

## Kalıcı veri

| Kayıt | Temel alanlar | Değişmez/atomik kural |
|---|---|---|
| Project | id, name, createdAt, updatedAt, mode, settingsVersion, activeRevisionId, brief | Proje ID'si provider ID'sinden bağımsız; ayar yazısı ayrı optimistic version kullanır. |
| Draft | projectId, code, version, codeHash, updatedAt | Proje başına bir tane; beklenen version ile yazılır. |
| Revision | id, projectId, parentId, code, codeHash, origin, durationSeconds?, createdAt | Değişmez; geri dönüş yeni revision/draft oluşturur. Kabul run süresini kaydeder; manuel edit aktif revision süresini, geri yükleme seçilen revision süresini korur. Eski kaydın varsayılanı60s. |
| Message | id, projectId, runId?, role, content, sourceIds, createdAt | Kabul/ret olayları model anlatısından ayrı saklanır. |
| Run | id, projectId, mode, inputSnapshot, status, finishReason?, providerIds, deadline, durationSeconds?, metrics?, usage? | Bir aktif foreground run; terminal iş yeniden açılmaz. Eski kayıtlarda olmayan metrik ölçülmüş sayılmaz. |
| Proposal | id, runId, baseCode, baseDraftVersion, baseCodeHash, candidateCode, version, status | Aday editi version artırır ve kontrolleri eskir. |
| Validation | id, codeHash, engineVersion, sampleManifestVersion, checks, createdAt | Sonuç yalnız aynı içerik/sürümler için kullanılabilir. |
| Source/Recipe/Preference | türüne özgü metadata, provenance, validation, project scope | Kaynak bilgisi, kod güveni ve kişisel tercih ayrıdır. |
| Event | seq, projectId?, runId?, type, payload, createdAt | Artan seq ile replay; secret veya gizli muhakeme saklanmaz. |

Kodun asıl kaydı SQLite'tır. Büyük sample'lar disk; içerik manifest'i veritabanı/kaynak paketinde. İlk sürüm otomatik geçmiş silmez. Yedek açık DB dosyasını rastgele kopyalayarak değil kullanılan SQLite sürücüsünün tutarlı yöntemiyle alınır; geri yükleme ayrı veri dizininde test edilir. Schema sürümü ve migration sonucu kayıtlıdır.

## HTTP sınırı

Backend yalnız loopback üzerinde dinler; Host ve Origin allowlist'i vardır. Same-origin uygulama oturumu HttpOnly/SameSite=Strict cookie ile, mutasyonlar ayrıca CSRF doğrulamasıyla korunur. İlk bootstrap cross-site/opaque-origin isteğine oturum yetkisi vermez. `Origin: null`, beklenmeyen Host ve CORS erişimi proje API'sinde reddedilir. Giriş cookie'si tek başına farklı portları güvenlik sınırı yapmaz.

Audio runtime uygulamadan ayrı opaque origin/sandbox içinde çalışır, app API'sine CSP/ağ izni yoktur; sample asset yüzeyi salt-okunur ve oturum bilgisi gerektirmez. Asset yanıtlama, rastgele dosya okuma proxy'si değildir. G02 bunun gerçekten çalıştığını doğrular.

| İşlem | İstek özeti | Sonuç / özel durum |
|---|---|---|
| `GET /api/status` | — | CLI bağlantısı, auth yöntemi durumu, erişilebilir özellikler; token/hesap sırrı yok. |
| `GET /api/knowledge` | — | KnowledgeSummary: corpusVersion, kaynakların başlık/URL/yayıncı/lisans/erişim tarihi/durumu, tür bazında kaynak ve sürüm uyumlu doğrulanmış recipe ID'leri, ayrı dinleme kanıtı ID'leri, açık kapsam eksikleri. |
| `GET/POST /api/projects` | POST: name, commandId | Liste veya yeni proje snapshot'ı. |
| `GET /api/projects/:id` | — | Atomik ProjectSnapshot: project/draft/revisions/messages/proposals/runs/lastSeq, taskId başına son task.updated zarfı, validationId başına son Validation ve aktif run'da sonuçlanmamış validation.requested zarfları. |
| `PATCH /api/projects/:id` | mode, expectedSettingsVersion, commandId | Mod seçildiği anda kalıcı ayar yazısı; conflict 409. Mevcut run'ın modu değişmez. |
| `PATCH /api/projects/:id/draft` | code, expectedVersion, commandId | Yeni version; eski yazı 409. |
| `POST /api/projects/:id/runs` | message, mode, expectedDraftVersion, commandId, runtimeId? | 202 + runId; taslak uyuşmazlığında 409, aktif işte `RUN_ACTIVE`. Runtime varsa bu tarayıcıya doğrulama atanır. |
| `POST /api/runs/:id/cancel` | commandId | İdempotent iptal talebi; terminal sonuç korunur. |
| `POST /api/runs/:id/input` | requestId, response, commandId, runtimeId? | Yalnız o run'ın hâlâ açık sorusu için geçerli. Runtime verilirse oturum sahipliği doğrulanır; reload sonrası sonraki kod kontrolü yeni lease'e atanır. |
| `PATCH /api/proposals/:id` | candidateCode, expectedProposalVersion, commandId | Aday version artar; kod kontrolü stale olur. |
| `POST /api/proposals/:id/decisions` | action, resolvedCode?, nextCandidateCode?, expectedDraftVersion, expectedProposalVersion, commandId | Kabul/ret/all/kapat; çalışma metni, kalan aday ve karar aynı transaction'da güncellenir. |
| `POST /api/projects/:id/restore` | revisionId, expectedDraftVersion, commandId | Geçmişi silmeden yeni çalışma sürümü. |
| `GET /api/projects/:id/events` | Last-Event-ID veya after | SSE replay; yoksa proje snapshot'ıyla senkronizasyon. |
| `POST /api/validations/:id/result` | commandId, assignedRuntimeId, runtimeEpoch, codeHash, engineVersion, sampleManifestVersion, checks | Yalnız beklenen aktif runtime ve atanmış validation işi için doğrulanmış parent köprüsünden kabul edilir; standart idempotency kuralı geçerli. |
| `POST /api/runtimes` | commandId, runtimeEpoch, engineVersion, sampleManifestVersion | Yerel oturuma bağlı server UUID ve 45 saniyelik validation lease'i. Ses başlatmaz. |
| `PATCH /api/runtimes/:id` | commandId, runtimeEpoch | Aynı oturum lease'i yeniler; epoch yalnız ilerler. Eski epoch işleri stale olur. |

Tüm endpoint'ler proje aidiyetini ve şemayı kontrol eder. Bir kullanıcılı olması rastgele path/ID'yi kabul etme nedeni değildir. Diff hunks UI'da hesaplanabilir; sunucu istemciden gelen eski sürüm veya modeli otorite saymaz. `resolvedCode` kullanıcı tarafından düzenlenebilir olduğu için son kaydedilecek belgedir; kabul eylemi bağlamı ayrıca event'e yazılır. Kodun güvenli çalması bundan ayrı doğrulanır.

Kısmi ret için `nextCandidateCode` zorunludur: reddedilen farkı baz metne döndürür, kalan adayı korur. Kısmi kabulde `resolvedCode` yeni çalışma kodudur, `nextCandidateCode` kalan adaydır. Sunucu beklenen sürümleri, şemayı ve eylemin belge değişimini kontrol eder. Karar event'i önceki/sonraki aday metni ile kabul edilen kod hash'ini saklar; öneri version'ı artar. Ret tek başına çalışma kodunu veya aktif revision'ı değiştirmez. Böylece A farkı reddedilip B kabul edildikten sonra reload, A'yı yeniden bekleyen fark olarak göstermez.

Kısmi kabul aynı transaction içinde draft/revision, kalan aday, Proposal `baseCode/baseDraftVersion/baseCodeHash`, proposal version ve karar event'ini birlikte ilerletir. Böylece kendi kabulü kalan farkları stale yapmaz. Özgün üretim bazı Run.inputSnapshot/karar geçmişinde korunur. A kabul → reload → B kabul çalışır; aradaki harici manuel edit B'yi stale yapar. Ret-only yeni draft/revision oluşturmaz.

Proje modu üretim yapılmasını beklemeden ayar komutuyla kaydedilir; varsayılan Standard, ilk settingsVersion 0. Başarılı mutasyon settingsVersion artırır; aynı commandId retry artırmaz. İki projedeki seçimler bağımsızdır. UI kayıt hatasını gösterir; eski ayarın kaydedildiğini iddia etmez.

Hata biçimi: `{ error: { code, message, retryable, details? } }`. Temel kodlar: `VERSION_CONFLICT`, `PROPOSAL_STALE`, `RUN_ACTIVE`, `AUTH_REQUIRED`, `RATE_LIMITED`, `PROVIDER_UNAVAILABLE`, `VALIDATION_FAILED`, `AUDIO_UNAVAILABLE`, `BUDGET_EXCEEDED`. Ham stack/secret son kullanıcı yanıtına eklenmez.

## Event ve run sözleşmesi

Beste niyeti belirgin değilse model, kod yerine bir defalık `clarification: { prompt, questions: [{ id, question, options }] }` döndürebilir. 1–3 kısa Türkçe soru, her soruda 2–4 seçenek ve serbest metin yanıtı desteklenir; müzik teorisi bilgisi gerekmez. Bu yanıtta `code` boş, `samples/sourceIds` boş dizidir; normal adayda `clarification:null` kullanılır. Sunucu şemayı doğrular, mevcut `InputRequest` üzerinden soruyu kalıcılaştırır ve aktif bütçeyi duraklatır. Yanıt `/input` komutuyla aynı thread'de yeni tur açar, ilk taslak snapshot'ını ve kalan bütçeyi korur; yanıt metni brief/retrieval'a katılır. Otomatik yanıt, ikinci soru turu veya yeni süre bütçesi verilmez. Açık istekler ve hedefli editler doğrudan besteye gider. Bu uygulama sorusu provider'ın araç/izin sorusu değildir; yanıt native `answerInput` çağrısına gönderilmez.

`Run.metrics = { wallMs, waitingMs, activeMs }`: duvar süresi, kullanıcı girdisini bekleyen birleşik süre ve aktif süre; `wallMs = waitingMs + activeMs`. Eşzamanlı soruların süreleri iki kez toplanmaz. Parent ve bütün child deadline'ları aynı global aktif bütçeyi kullanır. `durationSeconds` istenen destekli 30–90 saniyelik jam süresidir; üretim gecikmesi değildir. `task.updated` gerçek provider işi için varsa `threadId/turnId`, görünür kısa `result` taşır; gizli muhakeme içermez.

SSE zarfı: `{ seq, type, projectId, runId?, at, data }`. Türler: `run.started`, `message.delta`, `task.updated`, `input.requested`, `validation.requested`, `validation.updated`, `proposal.ready`, `proposal.updated`, `revision.created`, `run.finished`. Her delta için yeni DB transaction zorunlu değildir; metin parçaları sıralı gruplanabilir ama terminal snapshot kalıcı olmalıdır.

Reconnect'te aynı seq iki kez işlenmez. İstemcinin event boşluğu varsa server snapshot getirir; geçmişi tamamlamak için model tekrar çağrılmaz. Bir işin terminal durumu sonrasında gelen provider/child olayları o işi yeni öneriye çeviremez. Kullanıcı logout/backend restart olayı live socket sahipliği ile karıştırılmaz.

Snapshot'taki tasks/validations/validationRequests kalıcı event geçmişinden aynı transaction'da türetilir. Terminal run'ın task özeti gerekirse terminal duruma indirilir; sonuçlanmış veya terminal run'a ait validation isteği yeniden çalıştırılmaz. Bir snapshot kaydı canlı runtime yetkisi değildir: client yalnız kendi mevcut lease ID/epoch'uyla eşleşen atanmış isteği işler; backend ayrıca hâlâ pending canlı işi denetler. Reload yeni runtime kaydı alır, eski kaydı kullanarak ses/model başlatmaz.

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> running
    queued --> cancelled
    queued --> failed
    queued --> interrupted
    running --> waiting_input
    waiting_input --> running
    waiting_input --> cancelled
    waiting_input --> failed
    running --> completed
    running --> failed
    running --> cancelled
    running --> interrupted
    waiting_input --> interrupted
```

`completed` başarılı, kalıcı sonuç içindir. Bütçe bitiminde daha önce doğrulanmış aday sunulmuşsa `completed/finishReason=budget` olabilir; geçerli aday yoksa `failed/BUDGET_EXCEEDED`. Kullanıcı iptali `cancelled`; backend kaybı `interrupted`. Yeniden deneme yeni run'dır. Bekleyen soruya sonradan gelen cevap terminal işi canlandırmaz.

## Diff ve snapshot algoritması

1. Generate önce taslağı flush eder; input snapshot gerçek `draftVersion + codeHash + code` içerir.
2. Model tam aday belge üretir. Proposal baz ve adayı saklar; metin farkı editör tarafından çıkarılır.
3. Manuel çalışma bazdan ayrılmışsa öneri stale olur. İlk sürüm otomatik rebase yapmaz; kullanıcı adayı inceleyebilir ama güncel kod üzerine kabul için yeniden üretim gerekir.
4. Kısmi kabul güncel resolved metni transaction ile kaydeder; kalan farklar yeni baz üzerinden hesaplanır. Kontrol sonuçları hash'e göre yenilenir. Ret, kabul edilmiş gibi kaydedilmez.
5. Play/Uygula tam snapshot ve güncel kontrolleri kullanır. Sonradan gelen autosave veya aday editi seçilmiş snapshot'ı değiştirmez.

## Ses mesajları

Ana UI ile runtime arasında dar MessageChannel: `prepare`, `validate`, `play`, `scheduleApply`, `stop`, `preview`, `dispose`. Yanıtlar `ready`, `validationResult`, `transportState`, `applied`, `runtimeError`.

Her mesaj `requestId`, `runtimeEpoch` ve gerekiyorsa `codeHash` taşır. Eski/dispose edilmiş runtime'ın sonucu reddedilir. Runtime cookie/token almaz. Parent yalnız doğru porttan beklenen şemayı kabul eder; genel `window.message` trafiği güvenilir sayılmaz. Payload içinde HTML, shell komutu veya keyfi dosya yolu yürütülmez.

Üretilen JavaScript güvenilir controller/validation otoritesiyle aynı yetki alanına konmaz. Eval tarafının sahte `validationResult`/`applied` mesajı doğru runtime ID'si taşısa da başarı sayılmaz; atanmış iş/hash/engine/sample/epoch ve güvenilir kontrol kanalı doğrulanır. G02 bu sınırı sahte sonuç saldırısıyla dener. Opaque audio tarafı uygulama API'sine doğrudan erişmez; gerekiyorsa parent doğrulanmış sonucu mevcut yerel oturum/CSRF ile iletir.

Parent controller lease'i 15 saniyede bir yeniler; Stop/realm yenilenmesi sonrası güncel epoch'u bildirir. Generate bu lease'in runtimeId'sini taşır. `validation.requested` tam kod/hash, sürümler, epoch ve 30–90 saniyelik süreyi içerir; yalnız atanmış parent işi işler. Sonuç, controller.prepare çıktısından gelir; otomatik Play yapılmaz. Backend en fazla 5 saniye ve kalan run bütçesi kadar bekler. Tarayıcı yoksa `not_run`, yanıt yoksa `unavailable`; başarı uydurulmaz, aday metin korunabilir. Kimlik/sürüm/epoch uyuşmazlığı, başka oturum ve terminal run sonrası yeni sonuç reddedilir. Aynı commandId retry'si önceki sonucu döndürür. Lease'ler restart'ta geçersizdir; istek/sonuç event'leri SQLite'da kalır. Yeniden kayıt yeni UUID alır, geçmiş sonuç güncel çalma yetkisi vermez.

Temel transport durumları: stopped, preparing, playing, queued, previewing, error. `scheduleApply` ancak hazır kod için; Stop herhangi bir durumdan stopped'a gider ve epoch/queue kontrolü eski applied olayını etkisiz kılar. Actual audio clock/cycle index esas alınır, browser `setTimeout` müzik clock'u yerine geçmez.

Tek aktif ses sahibi sekme kuralı: uygulama tek canonical origin'den açılır. Ana UI, Play/Preview sırasında `elmali-audio` adlı exclusive Web Lock'u `ifAvailable` ile almayı dener; kuyrukta bekleyip kendiliğinden ses başlatmaz. Kilit yoksa başka sekmede ses olduğunu gösterir. Stop/proje değişimi/dispose sesi durdurup kilidi bırakır. Sekme kapanışından sonra başka sekme ancak yeni açık Play/Preview ile sahip olur; `steal` kullanılmaz. İlk Chromium ortamında iki sekmede ilk Play kilidi T03.2'de doğrulanır; Apply/Stop genişletmesi T07, Preview genişletmesi T14'te tamamlanır. [Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API).

## Kanıt gerektiren deneyler

| Kapı | Deney ve çıktı | Geçiş koşulu / başarısızlıkta yol |
|---|---|---|
| G01 — Codex | Kurulu şema, abonelik turu, izin/config denetimi, cancel/resume. Çıktı: sürüm ve temizlenmiş olay örneği. | İlgisiz global hook/araç ve proje dışı yazı engellenir; başarısızsa kısıtsız çalıştırma yerine başlatma yöntemi yeniden tasarlanır. |
| G02 — İzolasyon | Strudel paket uyumu, frame/worker ayrımı, sample yükleme, sonsuz döngü sırasında UI kurtarma ve eval kodundan sahte validation/transport mesajı. | Veri/ağ izolasyonu, kontrol otoritesi ayrımı ve sonlandırılabilir eval kanıtlanır. Worker yaklaşımı yetersizse ayrı denetlenen runtime süreci incelenir; aynı kilitlenebilir iframe yeterli sayılmaz. |
| G03 — Transport | Sabit tempo okuma, 120→128 BPM sınır geçişi, hazırlık gecikmesi ve Stop. | Çalan sürümün sınırında tek scheduler geçişi, doğru tempo ve kontrol edilebilir ses; geçemezse özellik tamamlanmış işaretlenmez. |
| G04 — Alt görev | Kurulu native çocuk görev veya ayrı app-server thread'leriyle araştırma/inceleme ve toplu cancel. | En çok 2 alt işin durumu/sonucu/iptali gözlenir; bir yöntem kanıtla seçilir, metin içindeki rol etiketleri gerçek alt görev gibi sunulmaz. |

G01/G02 erken; G03 kontrol edilen düzenleme fazında; G04 modlardan önce yapılır. Her biri `docs/validation.md` içine adım, sürüm, sonuç ve seçilen karar olarak kaydedilir. Bu dosya henüz sonuç raporu değildir. Teknik geçiş koşulu başarısızsa hedef sessizce küçültülmez; uygulanabilir alternatif ve etkisi belgelenir.

## Gereksinim → test → görev eşlemesi

| Senaryo ID | Gereksinimler | Örnek test | Görev |
|---|---|---|---|
| E01 | AGT-01/02/08 | Abonelik, izin sorusu, bağlantı ve limit hatası | T02 |
| E02 | AUD-01/07/08 | Bilinen pattern, sample, güvenlik ve kurtarma | T03 |
| E03 | PRJ-02/03, UI-03/04 | AI sırasında manuel edit ve stale Accept all | T05/T06/T08 |
| E04 | PRJ-04/05 | A'yı reddet/B'yi kabul et/reload; bozuk birleşim ve tekrarlı komut | T06 |
| E05 | AUD-02/03/04/09 | Ölçüde uygula, yeni kuyruk, Stop ve iki sekmede tek ses sahibi | T07 |
| E06 | PRJ-06/07, AGT-09 | Revision restore; queued restart/waiting_input provider kaybı; crash sonrası replay | T08 |
| E07 | KNW-01–04 | Tür/alias kapsamı ve çalışan Strudel tarifleri | T09/T10/T11 |
| E08 | KNW-05–08 | Kaynaksız/bozuk/çelişkili bilgi ve prompt injection | T12 |
| E09 | AGT-05/06/07 | Bütçe, iptal, alt görev timeout ve geç sonuç | T13 |
| E10 | AUD-05/06, UI-06 | Sessizlik/clipping, preview ve not-run sonucu | T14 |
| E11 | UI-01–08 | İlk üretim, hedefli edit, klavye ve reload | T15 |

Performans denemeleri aynı istek/seed/model ayarı ve sıcak/soğuk koşulları kaydeder. İlk küçük örneklemde ölçülen süreler raporlanır; anlamlı örneklem olmadan percentile veya tür başarı yüzdesiyle kesin sonuç verilmez. Kullanıcı beğenisi ayrıca istenir; otomatik test geçmişse dinleme değerlendirmesi yapılmış sayılmaz.

### İsteğe bağlı canlı geçiş (14 Ekim 2026)

Trusted parent `scheduleApply` komutuna yalnız `transitionBars: 4` ekleyebilir. Runtime başka değerleri, farklı BPM'yi ve sürmekte olan fade üzerine yeni Apply'ı reddeder. Kuyruk kimliği/hash/epoch sözleşmesi değişmez; smooth işlem için `applied` başlangıç sınırını tanımlar ama ancak dört ölçü tamamlanınca gönderilir. Karma çıkış geçiş sırasında yeni kodun sağlık kanıtı sayılmaz; yeni sağlık penceresi fade sonundan başlar.

Canlı UI yalnız o sekmede başarılı generate yanıtının `runId` bilgisini kaydeder; yeni SSE görünmesi tek başına otomatik kabul yetkisi değildir. Enable anında mevcut run'lar kapsam dışıdır. Aday prepare → halen aynı baz/adayı doğrula → mevcut accept_all transaction → aynı değişmez adayı smooth Apply sırasıyla yürür. Belirsiz kabul yeniden otomatik denenmez; mevcut receipt retry arayüzü korunur. Stop/mod kapatma/epoch/proje değişikliği geç sonucu ses uygulamasına dönüştürmez.

### Çoklu yerel sample paketi — 14 Ekim 2026

`prepare` trusted mesajı `samples: Record<soundName, ArrayBuffer>` taşır. Parent yalnız bundle'daki manifest yollarını credentials omit/redirect error ile okur ve tüm dosyaların byte sayısı/SHA-256 değerlerini doğrular. Frame önce event izin listesini doğrular, sonra yalnız kullanılan adları decode/register eder; her await sonrası epoch/prepare serial denetlenir. Sampler `speed` 0.25–4 değerini playbackRate'e uygular; index yalnız 0, melodic-root mapping ve otomatik hi-hat choke yoktur. Her sample kaynağı synth ile aynı crossfade wrapper'ını kullanır. Sample sürümü değiştiğinden önceki validation yeni kodu/sesi yetkilendirmez.

## 17 Ekim 2026 — müzikal niyet ve gelişim bağlamı

Composition context additive fields: `brief.intent = {mode, explicit, replaceLayers, reason}`, `brief.supersededConstraints = [{messageId,text,reason}]`, `development = {version,cards}`, `musicPlan = {version,intent,scope,phraseBars,tempoBpm,durationSeconds,preserved,replaceLayers,techniqueIds,sections,constraints,status,listening}`. Plan status is `proposed-not-verified`, listening `not_run`; this is not the model’s executed/audio-validated form. Original candidate wire schema stays `{code,explanation,sourceIds,samples}`. Old persisted run JSON is not rewritten; new fields are created on new composition preparation.

Priority: backend safety/authority policy > current user musical request > skill defaults > retrieved source data. Superseded history and request-specific accepted/rejected decisions remain audit evidence, not permanent musical constraints. Latest explicit fresh request retires historical musical clauses; protected roles explicitly restated in that request survive. No user draft or historical message is mutated by resolution.

Development retrieval is a request-local in-memory SQLite FTS5 index of at most32 validated package cards (shipped12), with at most3 selected cards and at most3 total verified recipe examples. Sources must remain sourced; examples must remain runtime_verified with matching engine/sample versions. No migration or external retrieval service. The existing Standard child review receives `musicalReview` with a bounded code/plan rubric, existing `{summary,issues}` response and lifecycle/budget. Exact unchanged fresh/transform/develop code causes VALIDATION_FAILED and uses only existing repair budget. Neither a changed hash nor a clean judge response is listening evidence.

## Sample kütüphanesi — 17 Ekim 2026

`GET /api/samples` tüm projelerden metadata/kod snapshot'larını döndürür. `POST /api/samples` commandId, projectId, expectedDraftVersion, name, kind, durationSeconds ve isteğe bağlı audioBase64/bpm/bars alır. UI izole offline render sonrası WAV ile kaydeder; API kod-only snapshot'ı da destekler. Eski draft 409, aynı receipt aynı sonuç; farklı payload 409. Snapshot ile WAV tek transaction'da schema v4 `samples` tablosuna yazılır. Ses için receipt payload yalnız SHA256 içerir. `GET /api/samples/:id/audio` oturumlu PCM WAV indirmedir; listede binary taşınmaz. Bounded 24 MiB JSON/16 MiB WAV; gerçek süre, waveform backend'de dosyadan hesaplanır.

V4 migration öncesi v1/v2/v3 tutarlı backup alınır. Sample WAV'lar mevcut SQLite backup/restore içinde atomik korunur; bundled CC0 sample dosyalarının disk/manifest sahipliği değişmez. Export yeni `render/renderResult` mesajıyla aynı exact identity/epoch/request sınırını izler. Offline realm Stop/finally'da kaldırılır; ağ açılmaz. Kütüphane WAV preview tek-sekme audio lock'u alır, global Stop bırakır. [Detay](../SPEC-sample-workshop.md).
