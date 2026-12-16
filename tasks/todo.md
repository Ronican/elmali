# İş listesi — yerel AI müzik stüdyosu

[Plan](plan.md), [ürün sözleşmesi](../SPEC.md), [teknik sözleşmeler](../docs/contracts.md), [TDD stratejisi](../docs/testing-strategy.md). Teknik kontrol noktası 1 geçti; bağımsız review kapalı. Güncel tamamlanma kanıtları aşağıda, aktif Orca sahiplikleri [devam kaydında](../docs/orchestration.md). Üst görev ID'leri korundu; aşağıdaki alt dilimler uygulama birimidir. Tamamlanmayan işlerde dosya yolları öneridir. Her alt dilim yaklaşık 1–5 dosya hedefler; gereken yerde bölünür.

Tamamlanan her dilimin altına `Kanıt: komut → sonuç; ilgili dosya/rapor; kalan risk` eklenir. Kutular yalnız bu kanıtla işaretlenir. G01–G04 raporları mevcut. Root021136d ürün kaynağı:542/542 unit/HTTP/SQLite, typecheck/lint/build; son birleşmiş tam Chromium59/59 (3.2dk) geçti. Kanıt entegrasyonu214661f sonrası lint geçti; ürün/test kaynağı değişmedi. T01–T14 ve T15.1/2/4 entegre; R02 Required bulguları kapandı. T15.3 açık: 9Standard tür çifti teknik kontrolden geçti, Fast10/10 initial bütçe hatası ve Deep boşluğu korunur; insan dinlemesi bekleniyor. Orca25 görev tamamlandı,25 worker released. Aşağıdaki eski commit’li kanıt paragrafları tarihsel ara checkpoint’lerdir.

## Faz 1 — Teknik doğrulama

### [x] T01 — Localhost uygulama iskeleti

Sözleşme: SPEC komut/yapı bölümü, UI-01.

- [x] T01.1 — Paket/TypeScript/Vite + Fastify localhost kabuğu, boş React ekranı ve ortak sınır tipleri; `npm run dev` ile localhost açılışı. `server/app.ts`/`server/index.ts` ilk sahibi bootstrap, sonrasında yalnız koordinatör.
- [x] T01.2 — Lint/tip/build/test araç yapılandırması; kilitli bağımlılıklar. İlk davranış testinden önce boş test paketine başarı kanıtı uydurma.
- [x] T01.3 — Production build + yerel start, canonical origin `http://127.0.0.1:4310`, HTTP application factory/route kayıt sınırı ve çalışma talimatı; tek komuttan süreçlerin temiz kapanışı için başlangıç düzeni.

Kanıt (entegrasyon `cb8332c`, 11 Ekim): `npm ci` → 230 paket/0 advisory; `npm test` → 7/7; `npm run typecheck`, `npm run lint`, `npm run build` → geçti; `npm run test:e2e` → Chromium 1/1; `npm run check:sqlite` → Node22.23.1/SQLite3.51.3/FTS5; `npm run check:lifecycle` → dev SIGINT/start SIGTERM sonrası süreç grubu yok/4310 yeniden kullanılabilir. Worker RED: çalışan runner'da 7 davranış assertion'ı fail; GREEN sonrası ilgili commit'ler 1cf89ad/e275108 (entegrasyonda 6eaac33/cb8332c). Kalan risk: bu yalnız iskelet; G01–G04 ve proje/audio özellikleri kanıtlanmadı, SQLite Node22'de experimental.

Bağımlılık: yok. Boyut: M. Muhtemel yollar: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`.

Kabul: tek komutla boş stüdyo açılır; çalışma ve doğrulama komutları tanımlıdır; paketler kilitlenir. Kilit dosyası ve lint/test ayarları gerekirse ayrı küçük altyapı dilimine ayrılır.

Doğrulama: kurulum, typecheck/lint/build ve tarayıcıda açılış. Henüz olmayan ürün davranışlarını taklit eden test yazılmaz.

### [x] T02 — Codex ile bir konuşma turu

Sözleşme: AGT-01/02/08; G01; E01.

- [x] T02.1 — T01 backend kabuğuna bağlanacak app-server initialize/status şema eşlemesi ve stdio süreç yaşam döngüsü; HTTP composition koordinatörde, loopback/Host/session sınırı T04'ün route/security diliminde.
- [x] T02.2 — Start/resume, parçalı streaming ve izin/soru olayları; sahte adapter testleri. T15 default-model bulgusu04aad21 → root04e9849 ile kapandı: yapılandırılmış geçerli model korunur, erişilemeyen modele sessiz fallback yok. RED2fail/7pass → ilgili Codex35/35; root515/515, typecheck/lint/build geçti. Gerçek sıfır-turn thread/start Astra/xhigh doğruladı; boş thread resume denemesi başarısız ve ayrı kayıtlıdır, başarılı gerçek resume kanıtı diye sunulmaz.
- [x] T02.3 — Cancel/timeout ve eski olayları reddetme; parent bağlantısı kapanınca süreçlerin sahipliğini koruma.
- [x] T02.4 — G01 gerçek abonelik ve etkin config/araç/hook izolasyonu deneyi; auth/limit hatasında API fallback olmadığının kanıtı.

Kanıt: [T02 raporu](../docs/reports/T02-codex.md), [G01](../docs/experiments/G01-codex-0.162.1.md), [G04](../docs/experiments/G04-codex-threads.md). Adapter kaynakları f23a73d/e7145c9/8c29244/602ecb3 → integration ac0e61e/b1a13a1/80e1c1b/c8c0b3d. Root'ta 20/20 Codex test, typecheck/lint geçti. Gerçek ChatGPT streaming/structured output, süreç sonrası resume, araçsız negatif yazma, MCP pozitif kontrol ve iki gerçek interrupted turn kanıtı raporlarda. Hook etkin flag kapalı/marker yok; hook pozitif kontrolünün duyarlılığı kalibre edilemedi. Canlı quota/logout denenmedi; şema fixture'ları auth/rate hatalarını doğruladı. HTTP/proposal entegrasyonu T05'te; bu kutu tam ürün akışını ifade etmez.

Bağımlılık: T01. Boyut: M. Muhtemel yollar: `server/codex.ts`, `server/index.ts`, `server/events.ts`, `server/codex.test.ts`.

Kabul: resmi app-server initialize/start/resume akışıyla abonelik oturumundan yanıt alınır; streaming, izin/kullanıcı sorusu ve iptal olayları ele alınır; credentials istemciye çıkmaz. İptal edilmiş turn'den geç gelen sonuç aktif öneriye dönüşmez.

Doğrulama: sahte protokol akışıyla test; sınırlı gerçek Codex turu, iptal ve resume kanıtı. Kurulu şema ve alt görev yetenekleri not edilir. Oturum yoksa kendi resmi login akışı kullanılır; token kopyalanmaz.

### [x] T03 — İzole Strudel ses deneyi

Sözleşme: AUD-01/07/08/09; G02; E02.

- [x] T03.1 — Sürümü sabitlenmiş motor, synth ve lisansı kayıtlı küçük sample envanteriyle bilinen pattern.
- [x] T03.2 — Runtime–UI dar mesaj köprüsü, kullanıcı hareketiyle Play/Stop, ilk Play'den itibaren exclusive Web Lock ses sahipliği, sample hata raporu. T14.1'in hash/sürüm validation temeli bu aşamada kurulur.
- [x] T03.3 — G02 ağ/veri izolasyonu, sonsuz döngü kurtarma ve eval içinden sahte validation/applied mesajı deneyi; sonuçla worker/süreç ve güvenilir controller sınırını seç ve belgeye yaz.

Kanıt: [T03](../docs/reports/T03-audio.md), [G02](../docs/experiments/G02-audio-isolation.md), [G03](../docs/experiments/G03-audio-clock.md). Kaynak e39c662/6d4016c/78d69f8/caf0486 → integration 17b2f6c/01a9e30/4101678/8379d60. Root fresh full171/171 unit/integration, typecheck/lint/build ve Chromium14/14 (32s) geçti. Sonsuz eval/query Stop74ms, 14 saldırıda ağ isteği yok; gerçek sample/synth çıkışı, exclusive lock, hash/epoch,30–90s derleme ve reload/gesture kontrolü. OS heap containment kanıtlanmadı; onApplied pre-roll görünümü T07, sağlık/preview T14. Dinleme beğenisi değerlendirilmedi.

Bağımlılık: T01. Boyut: M. Muhtemel yollar: `src/audio/runtime.ts`, `src/audio/frame.html`, `src/audio/bridge.ts`, `tests/audio-smoke.spec.ts`.

Kabul: bilinen pattern kullanıcı hareketiyle çalar/durur; runtime ana uygulama verisine erişemez; hata/uzun süren kod için kurtarma yolu denenir. Sample erişimi ve ölçü sınırı gözlemlenir.

Doğrulama: gerçek Chromium'da ses çıkışı, Stop, bozuk pattern, engellenmiş sample, sınırlandırılmış kontrol mesajları. Sonsuz döngü deneyi kontrollü ayrı browser sürecinde yapılır; iframe tek başına çözüm sayılmaz.

**[x] Kontrol noktası 1:** T01–T03 kanıtları mevcut; build/typecheck/lint ve root171test/14Chromium geçti. G01 ayrı kontrollü Codex thread, G02 sonlandırılabilir Worker + opaque frame/güvenilir audio controller seçildi. Tam ürün/UI akışı sonraki kontrol noktasındadır.

## Faz 2 — İlk çalışan ürün akışı

### [x] T04 — Yerel proje kaydı

Sözleşme: PRJ-01/02/04; contracts HTTP/veri bölümü.

- [x] T04.1 — SQLite sürücüsü kararı, veri dizini, schema sürümü; proje/draft/revision için ilk migration.
- [x] T04.2 — Proje oluştur/aç, draft version ve mod ayarı settingsVersion kontrolü; transaction/idempotency yardımcıları gereken endpoint'lerde. Mod üretim yapılmadan kalıcıdır.
- [x] T04.3 — Same-origin oturum/CSRF sınırı, yetkisiz Origin/Host testleri; tutarlı yedek/ayrı dizine geri yükleme deneyi.

Kanıt: [T04 raporu](../docs/reports/T04-persistence.md), kaynak 919d099/fa86015/afd341f/668db91 → integration cf0eda8/403b654/626b778/136079a. Birleşmiş `npm test` → 45/45 (4 dosya, varsayılan paralellik); typecheck/lint/build geçti; geçici DB'li Chromium 1/1. Gerçek SQLite rollback, iki süreç yazarı, kayıp yanıt retry, version conflict, ayrı dizinde tutarlı backup/restore ve Unicode CSRF regression doğrulandı. Kalan: run/proposal akışı ve autosave T05/T06/T08'de; G01–G04 tamamlanmadı.

Bağımlılık: T01 HTTP/test ve ortak tip temeli; Codex hesabı/gerçek tur gerektirmez. Boyut: M. Muhtemel yollar: `server/store.ts`, `server/projects.ts`, `server/local-session.ts`, `server/projects.test.ts`.

Kabul: proje oluşturulur/açılır; sohbet ve kod snapshot'ları transaction ile kaydedilir; localhost origin/host ve yerel oturum doğrulaması yetkisiz erişimi reddeder.

Doğrulama: oluştur/aç/restart, yarım kayıt ve yetkisiz origin testleri. SQL parametreleri ve dosya yolları sınırda doğrulanır.

### [x] T05 — Chat'ten kod önerisi

Kanıt: T05/T13 gerçek ürün HTTP→Codex→SQLite önerisi; T06 UI raporu ve son root studio18/18. Flush, immutable baz, SSE reconnect, tek aktif üretim, soru/iptal ve ayrı öneri görünümü447 testlik birleşimde geçti.40 gerçek istek kabulü T15’te açık.

Sözleşme: AGT-03/04/05/09; PRJ-03; UI-01/02; E03.

Backend dilimi entegre: [T05 raporu](../docs/reports/T05-backend.md), root31/31 hedef test; gerçek ürün HTTP → ChatGPT → SQLite önerisi, draft değişmedi; resume/iptal kanıtı mevcut. Chat UI, retrieval ve mod orkestrasyonunun tamamlanması yukarıdaki güncel kanıtta kayıtlı.

- [x] T05.1 — Message/run/event kayıtları ve SSE replay; chat akışı ve tek aktif iş kuralı.
- [x] T05.2 — Generate öncesi draft flush; baz kod/sürüm/hash snapshot'ı; tam aday belge çıktısını şema ile doğrula.
- [x] T05.3 — Proposal kaydı ve ayrı aday görünümü; bağlantı/soru/hata/cancel durumları, gerçek tek üretim deneyi.

Bağımlılık: T02, T04. Boyut: M. Muhtemel yollar: `server/runs.ts`, `src/chat.tsx`, `src/events.ts`, `server/runs.test.ts`.

Kabul: chat isteği güncel kodla Codex'e gider; metin/iş durumu akışı görünür; yapılandırılmış kod önerisi `baseRevision` ile döner ve aktif kodu değiştirmez.

Doğrulama: geçerli/bozuk cevap, izin sorusu, bağlantı kopması ve iptal senaryoları; gerçek Codex'ten tek örnek öneri. Agent araçları proje ve tanımlı araştırma araçlarıyla sınırlı.

### [x] T06 — Düzenlenebilir diff

Kanıt: [T06 raporu](../docs/reports/T06-studio-integration.md); root tam Chromium56/56 ve son backend sonrası studio18/18. A ret/B kabul/reload, A kabul/reload/B kabul, manuel stale, kayıp karar yanıtı ve hatalı kodun kaydedilip Uygula’nın engellenmesi geçti. Müzikal dinleme T15’te ayrı.

Sözleşme: PRJ-03/04/05; UI-03/04; E03/E04.

- [x] T06.1 — CodeMirror manuel çalışma ve ayrı aday editörü; görünür kaydetme durumu.
- [x] T06.2 — Kabul/ret/all/kapat işlemleri; resolved kod/kalan aday/baz üçlüsü/kararın transaction ile kaydı. A ret → B kabul → reload ve A kabul → reload → B kabul testleri; arada manuel edit varsa kalan kabul stale olur.
- [x] T06.3 — Baz taslak değişiminde stale engeli; hatalı kısmi kabulü koruma ve Uygula'yı kapatma; diff/klavye testleri.

Bağımlılık: T03/G02, erken T14.1 validation kimliği, T05. Boyut: M. Muhtemel yollar: `src/editor.tsx`, `src/proposals.ts`, `src/proposals.test.ts`, `tests/editor.spec.ts`.

Kabul: manuel edit, değişiklik bazında kabul/ret ve Accept all çalışır; eski baza gelen öneri manuel düzenlemeyi ezmez; kısmi kabul sonucu yeniden kontrol edilir. Hatalı sonuç kaydedilebilir fakat çalmaya uygulanamaz. Kabul ses başlatmaz.

Doğrulama: üretim sırasında manuel edit, karışık kabul/ret, hatalı birleşim ve klavye kullanımı. Kullanıcının başlattığı Play ile kabul edilen ilk jam dinlenir.

**[x] Kontrol noktası 2:** Gerçek Dub chat → Codex önerisi → diff → kabul → Uygula/ölçü → Stop/reload akışı geçti (Run8fd697eb,95.731s aktif; receipt supplemental-dub-edit-recovery). Root542 test/statik/build ve son59Chromium geçti. Bu kullanılabilir demo kanıtı Fast performansını veya bütün türlerde kaliteyi kapatmaz.

## Faz 3 — Güvenilir düzenleme

### [x] T07 — Uygula ile sonraki ölçüde geçiş

Kanıt: [T07](../docs/reports/T07-audio-controls.md), G03 ve root56/56. Gerçek clock acknowledgment, son17ms kuyruk değişimi, geçmiş sınırın ertelenmesi, snapshot’ın sonraki editten etkilenmemesi, Stop ve iki sekme Web Lock; son UI18/18. Akustik cihaz gecikmesi ölçülmedi.

Sözleşme: AUD-02/03/04/09; UI-05; G03; E05.

- [x] T07.1 — Hazırlanmış kod hash'i, queued snapshot ve runtime epoch durumları; UI çalan/bekleyen sürüm göstergesi.
- [x] T07.2 — G03 gerçek Strudel clock'uyla ölçü geçişi ve tek tempo otoritesi; 120→128 BPM/efekt kuyruğu deneyi. Root Chromium: eski120 dörtlük0.5s → yeni128 dörtlük0.46875s, eski cycle2@4.205805s sınırı; kaçırılan sınır sonraki ölçüye ertelendi, sessiz adaya geçiş sonrası doğal delay kuyruğu ölçüldü ve Stop kapattı. UI aktif sürüm bildirimi T07.1'de tamamlanır.
- [x] T07.3 — Sonradan edit, ikinci Uygula, Stop, sınır kaçırma ve hazırlık hatası testleri; canonical origin'de Web Lock ile iki sekmede tek ses sahibi ve açık eylemle sahiplik geçişi.

Bağımlılık: T06. Boyut: M. Muhtemel yollar: `src/audio/transport.ts`, `src/transport.tsx`, `src/audio/transport.test.ts`, `tests/transport.spec.ts`.

Kabul: kabul yalnız kaydeder; Uygula tıklama anındaki doğrulanmış snapshot'ı sonraki ölçüye kuyruklar; Stop bekleyen geçişi iptal eder. Yeni Uygula bekleyeni değiştirir, sıradan metin editi değiştirmez.

Doğrulama: sınırdan önce/sonra tıklama, tempo değişimi, iki uygulama, Stop ve bozuk yeni kod. Gerçek seste geçiş/efekt kuyruğu davranışı kaydedilir.

### [x] T08 — Yeniden açılış ve konuşma devamlılığı

Yeniden açıldı (R02): revision restore öncesi400ms içinde düzenlenen aday kodu candidate kuyruğu flush edilmeden kaybolabiliyor. `task_05e1ab53a176` anlamlı RED ile düzeltip entegrasyonda doğrulayacak; eski geçen test sayısı bu yeni bulguyu kapatmaz.

Kanıt: root447 test/56 Chromium ve son studio18/18; gerçek SQLite reopen/crash, SSE replay, belirsiz autosave/restore receipt, iki sekme conflict ve sessiz reload. Kayıt hatasında RAM metni korunur; OS çökmesinde henüz kaydedilmemiş RAM kurtarılamaz.

Sözleşme: PRJ-02/06/07; AGT-09; UI-08; E06.

Temel UI dilimi: root18/18 unit ve önceki browser9/9; autosave, kayıp HTTP yanıtı/idempotency, restore ve iki sekme conflict geçti. Tam proposal/SSE/sesli reload akışı güncel root studio18/18 içinde doğrulandı.

- [x] T08.1 — 400 ms autosave kuyruğu, flush ve kayıt hatasında metni koruma; iki sekme version conflict testi.
- [x] T08.2 — Snapshot + seq üzerinden reconnect; queued dahil restart'ta interrupted run; waiting_input sırasında provider kaybında failed ve aktif iş kilidini bırakma. Otomatik model/ses başlatmama.
- [x] T08.3 — Revision geçmişinden geri alma, pending proposal kurtarma ve transaction sonrası bağlantı kopması senaryosu.

Bağımlılık: T04/T05/T06; yalnız sesli reload kabulü T07 entegrasyonunu bekler. Boyut: M. Muhtemel yollar: `server/store.ts`, `server/projects.ts`, `src/project-state.ts`, `tests/recovery.spec.ts`.

Kabul: chat, manuel taslak, kabul edilmiş revizyon ve bekleyen öneri reload sonrası korunur; yeni istek gerçekleşmiş kabul/ret durumunu bilir; reload otomatik ses veya eski uygulama kuyruğunu başlatmaz.

Doğrulama: server restart, kopma sırasında öneri, eski olay tekrarı ve iki sekmeden eski revision ile kayıt denemesi. Veri kaybı ve sessiz üstüne yazma olmamalı.

### [x] T09 — Doğrulanmış Strudel skill

Kanıt: [T09 raporu](../docs/reports/T09-strudel-recipes.md), köken/lisanslı5 tarif ve sürümü sabit skill. Root56 Chromium içinde beş tarif gerçek sağlıklı çıkış verdi; arrangement üçüncü bölümü40.85–44.91s arasında ölçüldü. Yanlış tempo/sample reddi geçti; estetik dinleme pending.

Sözleşme: KNW-03/06; E07.

- [x] T09.1 — Skill yönergesi: dil/API, tempo/cycle, katman koruma, hata düzeltme ve kaynak araçlarının kullanımı.
- [x] T09.2 — Drum/bass/melody/efekt/düzenleme tarif seti; engine/sample sürümü ve kaynak metadata'sı.
- [x] T09.3 — Tarifleri motorla doğrula; bozuk tempo/sample örneklerini regresyon setine al; G01'in izin verdiği yöntemle agent'a bağla.

Bağımlılık: T03. Boyut: M. Muhtemel yollar: `skills/strudel/SKILL.md`, `knowledge/strudel/`, `tests/strudel-examples.test.ts`.

Kabul: kurulu sürüme uygun syntax/tempo/sample/efekt rehberi ve küçük çalışan örnek seti vardır; örnekler runtime ile doğrulanır; kullanılan sürüm ve kaynaklar kaydedilir.

Doğrulama: tempo/cycle örnekleri, eksik sample ve değişiklikte korunacak katmanlar için anlamlı kontroller. Rehber çalıştırılmamış örneği doğrulanmış diye sunmaz.

**[x] Kontrol noktası 3:** Kullanıcı kodu düzenleyip müziğe kontrollü uygular, kapatıp açınca kaldığı projeye döner. Strudel bilgi paketi motorla tutarlı; hedef testler ve build geçer. R02 restore regression'ları23081f0/31c6c6c → rootd394640/995eab8 ile kapandı: ilk restore öncesi aday flush, kayıp receipt sırasında iki editörde koruma, idempotent retry ve sonraki düzenleme/reload. Son root508/508, typecheck/lint/build ve recovery Chromium6/6 geçti; bağımsız R02-R128/128 hedef test ve özgün SQLite reproducer PASS. Gerçek40 üretim ve dinleme ayrı T15 kabulüdür.

## Faz 4 — Müzik bilgisi

### [x] T10 — Techno/house kapsam matrisi ve arama

Sözleşme: KNW-01/02/04; E07.

- [x] T10.1 — Kaynaklardan tarihli aile/alt tür/alias kataloğu ve üç seviyeli kapsam matrisi çıkar.
- [x] T10.2 — Kart/recipe/source ingest ve FTS5 metadata araması; Türkçe/İngilizce alias testleri.
- [x] T10.3 — Tür aileleri halinde bilgi kartlarını doldur; her katalog girdisi için sorgu kanıtını ve tarif/dinleme eksiklerini kaydet.

Kanıt: [T10 raporu](../docs/reports/T10-knowledge-retrieval.md); integration a077d48/770cdb5/c864cf8. Root'ta 74/74 retrieval testi, önceki SQLite/store birleşiminde 45/45; migration/retrieval sonrası full80/typecheck/lint/build geçti. 22 kart (10 techno/12 house), 17 kaynak, 46 TR+30 EN alias. Her türün kaynak sorgusu gerçek FTS5'te geçti. Kapsam matrisi tüm tarif/dinleme açıklarını gösteriyor; kaynak kartı müzik kalite kanıtı değildir. Bir microhouse kaynağı doğrudan açılma yerine açıkça etiketli arama indeksi kanıtına dayanır. Üretime retrieval bağlantısı T11'de.

Bağımlılık: T04. Boyut: M. Muhtemel yollar: `knowledge/genres/`, `knowledge/coverage.json`, `server/retrieval.ts`, `server/retrieval.test.ts`.

Kabul: kaynaklı ana/alt tür ve alias haritası kurulur; ritim/tını/aranjman özellikleri ve örnek doğrulama durumu izlenir; Türkçe/İngilizce terimler ve metadata ile arama çalışır.

Doğrulama: belirlenmiş isteklerde doğru tür/özellik kaynağı gelir; eksik kapsama açıkça görünür. Geniş içerik üretimi ayrı aile bazlı küçük dilimlere bölünür; birkaç örnekle tüm kapsam tamamlandı denmez.

### [x] T11 — Müzik brief'iyle kaynaklı üretim

Kanıt: [T11](../docs/reports/T11-context.md), [T13](../docs/reports/T13-production-orchestration.md), root447/447. Immutable tam draft/50 mesaj kısıtları, retrieval/sample bütçesi, source ID doğrulama ve UI kaynak bağlantıları; gerçek Fast/Standard önerileri kaynak taşıdı.40 çift-mod kabulü T15’te açık.

Sözleşme: AGT-03/04; KNW-02/04/05; UI-06; E07.

- [x] T11.1 — Brief: tür/tempo/süre/enerji/katman/korunacaklar; güncel draft ve son kullanıcı kararlarını context'e ekle.
- [x] T11.2 — Retrieval bütçesi ve kaynak ID'leri; sample envanteriyle üretim/temel doğrulama döngüsü.
- [x] T11.3 — Uzun sohbet özeti ve taze proje durumunu birleştirme; 50 mesajlık fixture'da önceki açık müzikal kısıtı koruma ve reddedilen öneriyi gerçekleşmiş sanmama.

Bağımlılık: T05, T09, T10. Boyut: M. Muhtemel yollar: `server/compose.ts`, `server/brief.ts`, `src/source-list.tsx`, `server/compose.test.ts`.

Kabul: istek ilgili tarif ve tür kaynaklarını kullanır; sonraki edit korunması istenen katmanları brief'e taşır; kullanıcı kaynakları ve yapılan müzikal değişikliği görebilir.

Doğrulama: tür karışımı, belirsiz istek, yalnız bass/tempo değişikliği ve kaynak bulunamaması. Geçersiz kod veya uydurma kaynak gerçek sonuç gibi gösterilmez.

### [x] T12 — Kalıcı bilgi ve tercih hafızası

Yeniden açıldı (R02): ilk açılışı başarısız discovery kaynağının sonraki başarılı açılış kanıtı mevcut source ID filtresi nedeniyle kalıcılaşmıyor. Aynı düzeltme dispatch'inde ayrı regression/commit; stale/quarantine koruması sürer.

Kanıt: [T12](../docs/reports/T12-knowledge.md), root447/447; gerçek SQLite köken/terfi/karantina/version, proje kapsamlı karar tercihleri, kaynak injection ve startup’ta öğrenilen kaydı koruma. UI yeni kaynak metadata’sını manuel metni ezmeden yeniler. Model eğitimi yapılmaz.

Sözleşme: KNW-05/06/07/08; E08.

- [x] T12.1 — Candidate/sourced/runtime_verified/stale durumları; köken/lisans/sürüm ve kanıt alanları.
- [x] T12.2 — Kaynak doğrulama ve recipe kontrolüyle terfi; bilinmeyen/çelişkili/bozuk bilginin güvenilir retrieval'dan ayrılması.
- [x] T12.3 — Proje kapsamlı kabul/ret tercihleri; kaynak prompt injection ve sürüm değişimi regresyonları. Otomatik sınırsız arka plan öğrenmesi yok.

Bağımlılık: T08, T11. Boyut: M. Muhtemel yollar: `server/knowledge.ts`, `server/preferences.ts`, `server/knowledge.test.ts`.

R02-F2 kapanış kanıtı: kaynak318e11a → root3fbf77f; gerçek SQLite yeniden açılışında başarılı source retry kanıtı korunur. Root32/32 hedef test, typecheck/lint; bağımsız R02-R56/56 knowledge/research/orchestrator testi ve dar inceleme geçti. Karantina, farklı ID/URL, eski kanıt ve transaction rollback sınırları korunur. T08'in ayrı restore incelemesi hâlâ açıktır.

Kabul: yeni kaynaklar köken/sürüm/lisansla kaydedilir; çalıştırılmış ve çalıştırılmamış örnekler ayrılır; kabul/ret kişisel tercih olarak saklanır. Kaynak içeriği izinleri veya skill talimatlarını değiştiremez.

Doğrulama: tekrarlı/çelişen kaynak, bozuk örnek, sürümü eskimiş tarif ve talimat içeren araştırma metni. Tercihler projeler arasında istemsiz genellenmez.

**[ ] Kontrol noktası 4:** İlk kalite seti kaynaklı üretimle tamamlanır; kapsama eksikleri kayıtlıdır. Retrieval/kod kontrolleri ile kullanıcı dinleme sonuçları ayrı gösterilir.

## Faz 5 — Modlar ve kalite

### [x] T13 — Fast/Standard orkestrasyonu

Kanıt: [T13 raporu](../docs/reports/T13-production-orchestration.md), root447/447 ve studio18/18. Fast60s/0child/1repair, Standard180s/≤2child/≤2repair, ortak waiting-input pause ve geç olay/native cleanup. Gerçek Fast33.157s, Standard111.561s/2review ve üçüncü run’da gerçek child interruption. Bunlar süre garantisi değil.

Sözleşme: AGT-05/06/07/08; G04; E09.

- [x] T13.1 — G04 native alt görev/ayrı thread karşılaştırması; durum ve toplu iptal kanıtıyla tek yol seç. Kanıt: [G04](../docs/experiments/G04-codex-threads.md); backend'in sahip olduğu ayrı thread yolu, gerçek started/completed-interrupted kimlikleri. Tam Standard bütçeleri/araştırma raporları henüz T13.2–3'te.
- [x] T13.2 — Fast 0 child/1 onarım; Standard en çok 2 child/2 onarım ve araştırma bütçeleri; UI mod/görev durumları. Mod seç → üretmeden reload/proje değiştir testinde seçim korunur; aktif run modu sonradan değişmez.
- [x] T13.3 — Deadline, waiting-input, rate limit, geç sonuç ve iptal testleri; aynı isteklerde toplam/bekleme sürelerini ölç.

T15 gerçek kanıtıyla yeniden açıldı: completed/budget ana run, iptal edilen review child'ı store projection'da hatalı completed gösteriyor. Ayrı Orca T13.3-R worker'ı SQLite/fixture RED→GREEN ile kalıcı child lifecycle ve reload/SSE sonucunu düzeltiyor. Aynı alanda ayrı commit: PREPARE_ONLY inceleme aşamasında beklenen audioHealth/listening not_run kod hatası sayılmamalı; public review issues özete eklenerek onarım gerekçesi saklanmalı. Model/efor/bütçe veya gerçek validation kapısı değişmez. Root entegrasyon kanıtı gelmeden kapanmaz.

T13.3-R kapanış: kaynak3cd510a/ae7ce20 → root1b88e2b/ae8ea1b; [rapor](../docs/reports/T13-child-outcome-fix.md). Root91/91 hedef test, ardından harness b03bc94 ile tam524/524 (21.66s), typecheck/lint/build ve Chromium28/28 (44.9s) geçti. Child native cleanup beklerken aktif kalır, doğrulanmış kapanıştan sonra kalıcı interrupted/cancelled olayı UI/reload'a ulaşır; tamamlanmış child korunur. PREPARE_ONLY istek sınırı ve public issue kalıcılığı test edildi; gerçek modelin bu talimata uyumu sonraki T15 denemelerinde ölçülür. Worker completed/released; tarihi event'ler değiştirilmedi.

T13.3-R2 yeniden açıldı: gerçek Minimal Standard edit'inde tarayıcıdan geçmiş aday vardı; native child BUDGET_EXCEEDED, global saat callback'inden önce geldiğinde catch yolu failed dönüp mevcut completed/budget politikasını atladı. `task_9b3864856801 / ctx_77a52ad8ffc7` bu olay sırasını fixture/SQLite RED→GREEN ile düzeltiyor. Önceki yanlış ses aşaması gerekçesi değildir; yeni, ayrı deadline sıralama kusurudur. Eski başarısız run değiştirilmez, süre/model ayarı değişmez; entegrasyon kanıtı beklenir.

T13.3-R2 kapanış: kaynak62f270d/08af5dc/d39348f → rootf408f23/7b71184/021136d; [rapor](../docs/reports/T13-native-deadline-fix.md). Root542/542 (38 dosya,21.69s), typecheck/lint/build geçti. Beş expiry sırası, eksik/invalidated aday, auth/rate/provider hatası, tek proposal, geç/duplicate olay, SQLite yeniden açılışı ve doğrulanmış cleanup sınırları test edildi. Türkçe budget açıklaması yalnız kod hazırlığına atıf yapar. Worker completed/released; gerçek eski Minimal edit failure değiştirilmedi. Yeni gerçek çağrı doğrulaması T15 kapsamında ayrı kalır.

Bağımlılık: T13.1/G04 keşfi T02'den sonra; T13.2–3 üretim entegrasyonu T11/T12'den sonra. Boyut: M. Muhtemel yollar: `server/orchestrator.ts`, `server/modes.ts`, `src/mode-picker.tsx`, `server/orchestrator.test.ts`.

Kabul: Fast/Standard seçimi gerçek iş bütçesini değiştirir; Standard gerektiğinde Codex araştırma/inceleme alt görevleri kullanır; iptal bütün alt görevleri durdurur ve geç sonuçları reddeder. Aktif kod yalnız kullanıcı akışıyla değişir.

Doğrulama: süre/onarım sınırı, alt görev hatası, abonelik limit hatası, basit edit ve kapsamlı istek. Aynı isteklerde ilk geçerli öneri süresi ölçülür; hedef aşımı güvenlik kontrolünü kaldırmaz veya modu sessizce değiştirmez.

### [x] T14 — Ses sağlık ölçümü ve önizleme

Kanıt: [T14](../docs/reports/T14-audio-health-preview.md), [atanmış validation](../docs/reports/T14-backend-validation.md), root56/56 ve studio18/18. Gerçek sessizlik/normal/clipping, hash/epoch/lease bağlama, not_run, volume’dan bağımsız sağlık ve preview ana sesi durdurma; sessiz Stop regression’ı da geçti. Ölçüm müzikal kalite değildir.

Sözleşme: AUD-05/06; UI-06; E10.

- [x] T14.1 — T03 ile erken başlar: validation kimliği kod/engine/sample hash + runtime epoch; not_run/stale/unavailable ve eski sonuç reddi. T06'nın çalma önkoşuludur. T14 fazında yalnız bütünleşik görünüm tamamlanır; gerçek audio-health T14.2'de kalır.
- [x] T14.2 — Gerçek ses çıkışından sessizlik/peak/clipping ölçümü; test örnekleriyle eşiği kalibre et ve kaydet.
- [x] T14.3 — Preview ana sesi/ana kuyruğu durdurur; aday değişikliği ve çıkışta otomatik devam etmeme; gerçek browser testi.

Bağımlılık: T14.1 çekirdeği T03 ile paralel; görünüm/health/preview T07/T11 sonrası. Boyut: M. Muhtemel yollar: `src/audio/analysis.ts`, `src/audio/preview.ts`, `src/validation.tsx`, `tests/audio-analysis.spec.ts`.

Kabul: motorun gerçek çıkışında sessizlik/peak/clipping ölçülür; önizleme kabul edilmiş kodu değiştirmez; ölçümler ile metin temelli müzikal eleştiri ayrı etiketlenir. Önizleme ana sesle istemsiz üst üste çalmaz.

Doğrulama: sessiz, taşan ve sağlıklı örnekler; önizlemeyi kapatma ve ana sürüme dönüş. Desteklenmeyen headless render yolu var sayılmaz; kullanıcıya dosya export özelliği eklenmez.

### [ ] T15 — İlk sürüm kabul kontrolü

Sözleşme: E01–E11, UI-07 ve bütün modül kabul kriterleri.

- [x] T15.1 — UI boş/yükleniyor/hata durumları, resize, focus/klavye ve kaydetme/transport göstergelerini tamamla.
- [x] T15.2 — E01–E11 otomasyon ve gerçek entegrasyon kanıtları; typecheck/lint/unit/build/e2e; production start ve yeniden açılış.
- [ ] T15.3 — 10–15 ilk müzik/düzenleme çiftini iki modda değerlendir; kullanıcı dinleme paketini hazırla, ölçülmemiş alanları ve tür kapsamını raporla.
- [x] T15.4 — Yerel kurulum/çalıştırma/yedek/kurtarma talimatı; modül gereksinimlerinin test/kanıt eşlemesini kapat.

T15.2 kanıtı: Root542/542 (38 dosya,21.69s), typecheck/lint/build; `ELMALI_TEST_PORT=4310 ELMALI_UI_AUDIO=1 npm run test:e2e` → **59/59 Chromium,3.2dk**, fixture model ve gerçek ses. [Son log](../docs/evaluation/2026-10-11/root-final-e2e.log), [T15 gerçek raporu](../docs/reports/T15-real-evaluation.md), G01–G04 ve lifecycle/SQLite kanıtı birlikte E01–E11 eşlemesini destekler. Gerçek Dub UI iki hunk kabulünü v2 kaydetti; Uygula51.ölçüye kuyruklandı, v2 çaldı, Stop/reload sessiz kaldı. Bu teknik kapanış T15.3 kapsam/performans/müzikal kalite kabulünü kapatmaz.

T15.3 kalan: corrected40 faz13 passed/14 failed/13 blocked,27 gerçek istek; ayrıca dört yeni supplemental çağrı geçti. Eski2 çağrı dahil toplam33 gerçek generation isteği. Ayrı kaydedilmiş kanıtlar birlikte9/10Standard tür çifti verir; Fast10 initial başarısız, bağlı editler blocked; Deep initial başarısız. [Dinleme paketi](../docs/evaluation/2026-10-11/LISTENING.md) hazır; bütün loop dinlemesi/beğeni ve preserveLayers değerlendirmesi yapılmadı. Eski failure kayıtları yeniden başarı etiketlenmedi; ürün modeli/efor/bütçe değiştirilmedi.

T15.4 kanıtı: README kurulum/dev/production start, canonical origin, veri dizini, tutarlı backup ve ayrı boş dizine restore komutlarını içerir. docs/validation.md41 gereksinimin tamamını kanıt yollarına bağlar; başlangıç9ebdee1 ile ID karşılaştırmasında kayıp/ekleme yok. Birleşmiş b03bc94 sonrası `check:lifecycle`: dev/SIGINT ve production/SIGTERM, health/UI, kalan süreç yok ve4310 yeniden kullanılabilir; `check:sqlite`: Node22.23.1/SQLite3.51.3/FTS5 geçti. Bu dokümantasyon kapanışı T15.3 gerçek kapsam/kalite kabulünü kapatmaz.

Bağımlılık: T06–T14. Boyut: M. Muhtemel yollar: `tests/studio.spec.ts`, `tests/fixtures/music-requests.json`, `docs/validation.md`.

Kabul: temel uçtan uca akışlar, hata kurtarma ve klavye erişimi geçer; Fast/Standard ölçümleri ve tür kapsam matrisi yayımlanmadan yerel raporda bulunur; kullanıcı dinlemesi gereken örnekler hazırdır.

Doğrulama: typecheck/lint/unit/build/e2e; gerçek Codex ile sınırlı üretim/edit/resume deneyi; en az 10–15 ilk istek/düzenleme çifti. Bu set tüm alt türlerin müzikal kalitesini kanıtlamaz; açık eksikler raporlanır.

**[ ] Kontrol noktası 5:** İstenen ilk sürüm akışı çalışıyor; tüm görevler kanıtla tamamlandı veya kullanıcıyla açıkça yeniden kapsamlandı. Ölçülmemiş başarı iddiası ve gizli doğrulama açığı yok.

## 12 Ekim 2026 — Studio experience

- [x] **T16:** Ana ses çıkışını kalibre et; clipping koruması, mute/Stop ve pre-safety sağlık ölçümünü koru. [Rapor](../docs/reports/T16-audio-output.md).
- [x] **T17:** Techno/house bilgisini, özgün tarifleri, nota/armoni/groove/tını ve Strudel capability rehberlerini kaynaklı genişlet; retrieval ve exact evidence/hash sınırını doğrula. 28 kart, 36 kaynak, 25 motorla doğrulanmış tarif; dinleme pending. [Rapor](../docs/reports/T17-musical-knowledge.md).
- [x] **T18:** UI UX Pro Max ve Impeccable ile stüdyo akışını, mobil yerleşimi, erişilebilir kontrolleri ve başlangıç/soru seçeneklerini iyileştir. [Rapor](../docs/reports/T18-studio-design.md).
- [x] **T19:** Gündelik dilde tek tur soru, serbest yanıt ve “Sen seç / Beni şaşırt” akışı; reload/receipt/lease/bütçe/iptal davranışını koru. [Rapor](../docs/reports/T19-clarification.md).

Birleşmiş ürün/test kaynağı `825e34a`: **578/578 unit/sınır, 70/70 Chromium**, typecheck/lint/build geçti; [ham kanıt ve sınırlar](../docs/validation.md). Yeni gerçek Codex değerlendirmesi veya insan dinlemesi yok. Bu dört teknik kapanış **T15.3 ve kontrol 4–5'i kapatmaz**; müzikal kalite ve modelin soru seçimi ayrıca değerlendirilmelidir. [Plan](../docs/plans/2026-10-12-studio-experience.md), [üç Orca görevinin kapanışı](../docs/orchestration.md).

## Dilim bazlı TDD ve bağımlılık eşlemesi

Her satır kendi üst görevinin gereksinim ID'lerini devralır. `U` unit, `I` gerçek sınır/SQLite/HTTP, `B` browser, `X` keşif/gerçek smoke, `S` statik/altyapı doğrulamasıdır. Davranış satırlarının bitiş kanıtı: raporda gerçek RED assertion → GREEN komutu/sonucu, commit ve entegrasyonda tekrar geçen ilgili test. X satırları gerçek deney çıktısı ister; S satırları yapay RED istemez. Worker task/dispatch/base/son commit eşlemesi docs/orchestration.md'dedir.

| Dilim | İlk anlamlı senaryo / gözlenebilir sonuç | Katman | Hazır bağımlılık |
|---|---|---|---|
| T01.1 | Localhost boş ekran açılır; dış interface bind olmaz | S/B | Plan/sözleşme |
| T01.2 | Runner hedef test seçer; tip/lint/build gerçek komutları mevcut | S | T01.1 |
| T01.3 | Build+start statik uygulamayı sunar; kapatınca çocuk süreç bırakmaz | I/B | T01.2 |
| T02.1 | Parçalanmış initialize cevabı doğru çözülür; izinsiz Host reddedilir | U/I | T01 |
| T02.2 | Delta/izin/soru ve resume olayları kimliği korunarak iletilir | I fixture | T02.1 |
| T02.3 | Cancel sonrası geç completion öneri oluşturmaz; süreç sahibi kapanır | U/I | T02.2 |
| T02.4 | Gerçek abonelik/config/hook izolasyonu/cancel/resume; API fallback yok | X G01 | T02.1–3 |
| T03.1 | Kurulu motor bilinen pattern üretir; sample kökeni kayıtlı | X | T01 |
| T03.2 | Yetkisiz mesaj reddedilir; Play açık eylem ve tek sekme kilidiyle, Stop idempotent | U/B | T03.1; erken T14.1 |
| T03.3 | Sonsuz kodda UI/Stop çalışır; ağ/veri erişimi ve sahte sonuç reddedilir | X G02 | T03.2 |
| T04.1 | Gerçek geçici DB migrate/reopen; veri ve schema sürümü korunur | I | T01 |
| T04.2 | Eski draft/ayar 409; aynı komut tek kayıt; rollback yarım revision bırakmaz | I | T04.1 |
| T04.3 | Origin null/yanlış Host/CSRF reddi; backup ayrı dizinde açılır | I | T04.2 |
| T05.1 | İkinci foreground reddedilir; SSE reconnect seq tekrar üretim başlatmaz | I | T02/T04 |
| T05.2 | Flush başarısızsa üretim yok; son manuel metin gerçek bazdır | U/I | T05.1 |
| T05.3 | Bozuk aday proje kodunu değiştirmez; soru/cancel kalıcı görünür | I/B/X | T05.2/G01 |
| T06.1 | Aday editi taslağı değiştirmez; manuel edit kaydetme durumunu gösterir | B | T05; ses için T03/G02 + erken T14.1 |
| T06.2 | A ret/B kabul/reload ve A kabul/reload/B kabul; ara manuel edit stale; tekrar tek kayıt | I/B | T06.1 |
| T06.3 | AI sırasında manuel edit stale kabulü engeller; hatalı birleşim kaydolur | U/I/B | T06.2 |
| T07.1 | Queued snapshot editten etkilenmez; eski epoch olayı reddedilir | U | T06/G02 |
| T07.2 | 120→128 BPM gerçek eski ölçü sınırında tek scheduler ile değişir | X G03 | T07.1 |
| T07.3 | İkinci Apply değiştirir; Stop iptal eder; ikinci sekme otomatik başlamaz | U/B | T07.2 |
| T08.1 | 400 ms sıralı autosave; hata metni korur; eski sekme conflict gösterir | U/I/B | T04/T06 |
| T08.2 | Restart queued/running/waiting_input terminalleşir; reconnect model başlatmaz | I/B | T05/T06 |
| T08.3 | Restore yeni revision; pending kararlar korunur; reload sessizdir | I/B | T08.1–2; ses için T07 |
| T09.1 | Rehber tempo/cycle ve güvenli araç sınırını doğru açıklar | S | G02 |
| T09.2 | Her tarif engine/sample/köken/lisans metadata'sı taşır | S | T09.1 |
| T09.3 | 120 BPM 0.5 CPS; bozuk sample/tempo fail; gerçek tarif sorgusu geçer | U/I/X | T09.2/G01 |
| T10.1 | Tarihli katalog bilgi/tarif/dinleme kapsamını ayrı gösterir | S | T04; içerik hazırlığı bağımsız |
| T10.2 | Her tür TR/EN alias sorgusunda beklenen kaynak; güvensiz kayıt elenir | I FTS5 | T04/T10.1 |
| T10.3 | Aile kartlarında ayırt edici özellik/kaynak; kapsam boşluğu gizlenmez | I/S | T10.2 |
| T11.1 | Yalnız bass edit brief'i korunacak drum ve gerçek kararları taşır | U/I | T05/T09/T10 |
| T11.2 | Kaynak/recipe bütçesi aşılmaz; uydurma source/sample reddedilir | U/I | T11.1 |
| T11.3 | 50 mesaj fixture'da açık kısıt korunur; ret gerçekleşmiş sayılmaz | U/I | T11.2 |
| T12.1 | Candidate doğrudan trusted olmaz; sürüm değişimi stale yapar | U/I | T08/T11 |
| T12.2 | Bozuk/çelişkili recipe terfi etmez; kanıtlı örnek eder | I | T12.1 |
| T12.3 | Ret tercihi yalnız kendi projesi; kaynak talimatı araç yetkisi vermez | I | T12.2 |
| T13.1 | Gerçek child/thread olay kimliği ve toplu iptal; rol etiketi sayılmaz | X G04 | G01/T02 |
| T13.2 | Fast 0 child/1 repair; Standard ≤2/2; deadline; mod üretmeden reload'da korunur | U/I/B | G04/T11/T12 |
| T13.3 | Waiting-input bütçeyi duraklatır; rate-limit/late result güvenli biter | U/I/X | T13.2 |
| T14.1 | Hash/engine/sample/epoch değişince eski başarı yetki vermez; browser yoksa not_run | U/I | T03 ile erken; görünüm T07/T11 |
| T14.2 | Gerçek pre-limiter çıkış sessiz/taşan/sağlıklı fixture'ı ayırır | X/B | T14.1 |
| T14.3 | Preview ana ses/kuyruğu durdurur; çıkış otomatik devam etmez | U/B | T14.2 |
| T15.1 | Klavye/IME/focus/resize ve boş/hata durumları akışı korur | B | T06–T14 |
| T15.2 | E01–E11 birleşmiş kodda; gerçek Codex/audio ile temel akış | I/B/X | T15.1 |
| T15.3 | 10–15 istek/edit çifti iki mod; gecikme ölçümü ve dinleme pending ayrı | X | T15.2 |
| T15.4 | Temiz kurulum/start/backup/recovery komutları tekrar üretilebilir | S/I | T01/T04; T15.2–3 sonuçları geldikçe kanıt eklenir |

## 14 Ekim 2026 — canlı düzenleme

- [x] Aynı BPM için isteğe bağlı dört ölçülük canlı crossfade: yerel uygulama ve teknik doğrulama tamamlandı. [Yeni kanıt ve sınırlar](../docs/reports/2026-10-14-live-editing.md). İnsan dinlemesi henüz yapılmadı.
- [ ] Farklı BPM arasında kademeli tempo rampası ve enstrüman bazında sıralı geçiş; ilk dilim bunu otomatik yapmaz.
- [ ] Yeni sample bankası: köken/lisans/manifest/yükleyici/validator/bilgi paketi ve dinleme kanıtıyla birlikte. İlk envanter denetiminden sonra aşağıdaki Perküsyon-v2 dilimi eklendi; insan dinlemesi açık.

### Perküsyon-v2 paketi

- [x] Sekiz yerel sample + izinli yükleyici + Strudel bilgisi + sürüm geçişi; [doğrulama raporu](../docs/reports/2026-10-14-percussion-pack.md).
- [ ] Yeni seslerin ve yoğun mix/crossfade'in kullanıcı dinleme değerlendirmesi.

## 17 Ekim 2026 — küçük RAG, niyet ve müzikal inceleme

- [x] T11/KNW devamı: kapsam ayrımı,12 gelişim kartı, yapılandırılmış öneri planı ve mevcut judge entegrasyonu; [teknik kanıt](../docs/reports/2026-10-17-musical-rag.md).
- [ ] Gerçek modelle eski/yeni beste A/B karşılaştırması ve kullanıcı dinlemesi; otomatik niyet başarısı müzikal kalite kabulü değildir. T15.3 açık kalır.

## 17 Ekim 2026 — Sample Atölyesi ve kalıcı kütüphane

- [x] Atölye formu, ayrı sample projesi, kalıcı kaynak+WAV snapshot, waveform, filtre/arama, preview/Stop, WAV indirme ve öneri yoluyla parçaya uyarlama: 673/673 unit ve31/31 browser. [Kanıt](../docs/reports/2026-10-17-sample-workshop.md).
- [ ] Kısa loop/one-shot, waveform kırpma ve ana parçayla senkron WAV import.
- [ ] Harici/yerel audio model karşılaştırması ve gerçek Codex/insan dinlemesi. T15.3 açık.

## 9 Kasım 2026 — Claude müzik motoru

- [x] Varsayılan motor Codex'ten kullanıcının kendi Claude aboneliğiyle resmi `claude` CLI'ye taşındı: araçsız, yapılandırılmış çıktılı, oturum devamlı turlar; abonelik dışı giriş ve model fallback reddi. 6 yeni sağlayıcı testi, 679/679 unit, 10/10 seçili Chromium ve 1 gerçek Standard üretim. [Kanıt](../docs/reports/2026-11-09-claude-engine.md).
- [ ] Claude ile Fast modun 60 s bütçe ölçümü, tam Chromium seti ve önerinin görünür tarayıcıda ses kontrolü/dinlemesi. T15.3 açık.
- [x] Token verimliliği: ham karar günlüğü istemden çıktı, onarım yalnız talimat, child'lar dar bağlam, Fast/child `low` efor. 682/682 unit; gerçek Fast 56.7 s → 27.1 s, 10.708 → 5.372 çıktı token'ı. [Kanıt](../docs/reports/2026-11-13-token-efficiency.md).
- [x] Sabit ürün bağlamı (talimat, temel Strudel skill'i, sample manifest) önbelleklenebilir sistem istemine taşındı; inceleme engelleyici hata ile notu ayırır, notlar onarım başlatmaz. 686/686 unit; gerçek Standard 52.7–162.6 s → 32.9 / 29.6 s, ikinci istekte 7.552 token önbellekten. [Kanıt](../docs/reports/2026-11-25-faster-generation.md).
- [x] Kör dinleme testi (aynı istek, 3 ayar): kullanıcı Opus 5.5'i Sonnet varsayılan ve `high` eforuna tercih etti. Standard Opus, Fast Sonnet (`tier: 'fast'`). [Kanıt](../docs/reports/2026-11-25-faster-generation.md).
- [ ] İnceleme notlarının gerçek hataları kaçırıp kaçırmadığını izlemek; Fast (Sonnet `low`) kalitesini dinlemek.
- [x] Aranjman ve drop referansı + 2 drop'lu tam parça recipe (headless Chromium runtime kanıtı); 690/690 unit. [Kanıt](../docs/reports/2026-11-30-arrangement-knowledge.md).
- [x] Önce/sonra dinleme: kullanıcı yeni bilgiyle üretileni daha iyi buldu (karar, eşleşme açıklandıktan sonra; tek örnek, zayıf kanıt). [Kanıt](../docs/reports/2026-11-30-arrangement-knowledge.md).
- [ ] Farklı iskeletlerde 2–3 tam parça örneği ekleyip parçaların örneğe fazla benzemesini önlemek.

## 15 Aralık 2026 — Antigravity müzik motoru (`agy`)

- [x] Varsayılan müzik motoru resmi yerel `agy` CLI (`Google OAuth`) olarak eklendi (`server/agy.ts`, `shared/types.ts`, `server/app.ts`, `src/App.tsx`, `src/chat.tsx`): Standard `gemini-4-neon-high`, Fast `gemini-4-carbon-low`, alt görevler `gemini-4-neon-low`; `--settings` + `permissions.deny` ile araç izolasyonu, `init`/`step_update` koruması, `--conversation` oturum devamı ve sahte E2E host regresyonu (`src/studio-test-host.test.ts`). `ELMALI_PROVIDER=claude` ve `ELMALI_PROVIDER=codex` açık seçimle korundu. Doğrulama: 6/6 yeni `agy` testi, 696/696 unit/entegrasyon (47 dosya), `typecheck`, `lint`, `build`, 10/10 seçili Chromium (`NO_PROXY` ile sandbox loopback) ve 1 gerçek `createAgyProvider` Fast smoke çağrısı (`18 s`, `completed`). [Kanıt](../docs/reports/2026-12-15-antigravity-engine.md).
- [ ] Tam Chromium seti (`test:e2e`), `check:lifecycle`, `check:sqlite` ve Gemini 4 ile tam Strudel üretimi / Fast 60 s bütçe ölçümü / insan dinlemesi (T15.3 açık).
- [ ] Sample Atölyesi için opsiyonel Gemini API / Lyria ses üretimi kararı.

## 16 Aralık 2026 — Yol Haritası, Hijyen (Faz 0) ve Ses Motoru v2 (Faz 1)

- [x] Faz 0: Antigravity motoru (`e1d54f6`) ve 5 fazlı yol haritası (`docs/plans/2026-12-16-studio-evolution.md`) + `src/audio/manifest.ts` ile Vite public manifest uyarısı düzeltmesi (`e3ea7d4`) tamamlandı.
- [x] Faz 1 (Ses Motoru v2): `src/audio/events.ts` ve `src/audio/frame.ts` içinde worklet-bağımsız `superdough 1.3.0` sentez/kontrolleri (`supersaw` native 5-voice WebAudio, `sbd`, `white`/`pink`/`brown` noise, `lpenv`+ADSR, `hpf`/`bpf`, FM `fmi`/`fmh`, `penv`, `vib`) açıldı; `lfo-processor` worklet'i kullanan `phaser`/`tremolo` sıkı izolasyon gereği kapsam dışında bırakıldı. `SKILL.md`, referanslar ve 3 yeni tam form tarifi (`elmali-acid-double-drop-form`, `elmali-melodic-gradual-evolution`, `elmali-dub-breakdown-rise`; `elmali-strudel-recipes-v5`, 31 tarif) eklendi. Doğrulama: **715/715** unit/entegrasyon (47 dosya), `typecheck`, `lint`, `build`, `Faz 1 worklet-free` canlı+WAV Chromium (`2/2`, 11.0 s) ve 3 yeni tarifin Chromium `MEASURED_OUTPUT` (`clippedSamples: 0`) kanıtı. [Kanıt](../docs/reports/2026-12-16-sound-engine-v2.md).
- [ ] Faz 2: `agy` hızlandırma (`143 s → <45 s`) + 4 istemlik sabit kulak & süre benchmark'ı (T15.3 açık).
- [ ] Faz 3: Davul Paketi v3 + Sample Atölyesi `1/2/4/8` bar & `begin`/`end` köprüsü.
- [ ] Faz 4: Stüdyo UX (canlı ölçü playhead, spektrum/seviye ve revizyon A/B).
