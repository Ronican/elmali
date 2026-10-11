# İş listesi — yerel AI müzik stüdyosu

[Plan](plan.md), [ürün sözleşmesi](../SPEC.md), [teknik sözleşmeler](../docs/contracts.md). Durum: geliştirme başlamadı. Sıradaki dilim: T01.1. Üst görev ID'leri korundu; aşağıdaki alt dilimler uygulama birimidir. Dosya yolları öneridir; mevcut kod değildir. Her alt dilim yaklaşık 1–5 dosya hedefler; gereken yerde bölünür.

Tamamlanan her dilimin altına `Kanıt: komut → sonuç; ilgili dosya/rapor; kalan risk` eklenir. Kutular yalnız bu kanıtla işaretlenir. G01–G04 deneylerinin sonuç raporu henüz mevcut değildir.

## Faz 1 — Teknik doğrulama

### [ ] T01 — Localhost uygulama iskeleti

Sözleşme: SPEC komut/yapı bölümü, UI-01.

- [ ] T01.1 — Paket/TypeScript/Vite tabanı ve boş React ekranı; `npm run dev` ile localhost açılışı.
- [ ] T01.2 — Lint/tip/build/test araç yapılandırması; kilitli bağımlılıklar. İlk davranış testinden önce boş test paketine başarı kanıtı uydurma.
- [ ] T01.3 — Production build + yerel start ve çalışma talimatı; tek komuttan süreçlerin temiz kapanışı için başlangıç düzeni.

Bağımlılık: yok. Boyut: M. Muhtemel yollar: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`.

Kabul: tek komutla boş stüdyo açılır; çalışma ve doğrulama komutları tanımlıdır; paketler kilitlenir. Kilit dosyası ve lint/test ayarları gerekirse ayrı küçük altyapı dilimine ayrılır.

Doğrulama: kurulum, typecheck/lint/build ve tarayıcıda açılış. Henüz olmayan ürün davranışlarını taklit eden test yazılmaz.

### [ ] T02 — Codex ile bir konuşma turu

Sözleşme: AGT-01/02/08; G01; E01.

- [ ] T02.1 — Backend kabuğu ve app-server initialize/status şema eşlemesi; loopback/Host sınırı, stdio süreç yaşam döngüsü.
- [ ] T02.2 — Start/resume, parçalı streaming ve izin/soru olayları; sahte adapter testleri.
- [ ] T02.3 — Cancel/timeout ve eski olayları reddetme; parent bağlantısı kapanınca süreçlerin sahipliğini koruma.
- [ ] T02.4 — G01 gerçek abonelik ve etkin config/araç/hook izolasyonu deneyi; auth/limit hatasında API fallback olmadığının kanıtı.

Bağımlılık: T01. Boyut: M. Muhtemel yollar: `server/codex.ts`, `server/index.ts`, `server/events.ts`, `server/codex.test.ts`.

Kabul: resmi app-server initialize/start/resume akışıyla abonelik oturumundan yanıt alınır; streaming, izin/kullanıcı sorusu ve iptal olayları ele alınır; credentials istemciye çıkmaz. İptal edilmiş turn'den geç gelen sonuç aktif öneriye dönüşmez.

Doğrulama: sahte protokol akışıyla test; sınırlı gerçek Codex turu, iptal ve resume kanıtı. Kurulu şema ve alt görev yetenekleri not edilir. Oturum yoksa kendi resmi login akışı kullanılır; token kopyalanmaz.

### [ ] T03 — İzole Strudel ses deneyi

Sözleşme: AUD-01/07/08; G02; E02.

- [ ] T03.1 — Sürümü sabitlenmiş motor, synth ve lisansı kayıtlı küçük sample envanteriyle bilinen pattern.
- [ ] T03.2 — Runtime–UI dar mesaj köprüsü, kullanıcı hareketiyle Play/Stop, sample hata raporu.
- [ ] T03.3 — G02 ağ/veri izolasyonu ve sonsuz döngü kurtarma deneyi; sonuçla worker/süreç sınırını seç ve belgeye yaz.

Bağımlılık: T01. Boyut: M. Muhtemel yollar: `src/audio/runtime.ts`, `src/audio/frame.html`, `src/audio/bridge.ts`, `tests/audio-smoke.spec.ts`.

Kabul: bilinen pattern kullanıcı hareketiyle çalar/durur; runtime ana uygulama verisine erişemez; hata/uzun süren kod için kurtarma yolu denenir. Sample erişimi ve ölçü sınırı gözlemlenir.

Doğrulama: gerçek Chromium'da ses çıkışı, Stop, bozuk pattern, engellenmiş sample, sınırlandırılmış kontrol mesajları. Sonsuz döngü deneyi kontrollü ayrı browser sürecinde yapılır; iframe tek başına çözüm sayılmaz.

**[ ] Kontrol noktası 1:** T01–T03 kanıtları mevcut; build/typecheck/lint geçer. Codex ve Strudel entegrasyon engelleri çözülmüş veya somut alternatifle plan güncellenmiş.

## Faz 2 — İlk çalışan ürün akışı

### [ ] T04 — Yerel proje kaydı

Sözleşme: PRJ-01/02/04; contracts HTTP/veri bölümü.

- [ ] T04.1 — SQLite sürücüsü kararı, veri dizini, schema sürümü; proje/draft/revision için ilk migration.
- [ ] T04.2 — Proje oluştur/aç ve draft version kontrolü; transaction/idempotency yardımcıları gereken endpoint'lerde.
- [ ] T04.3 — Same-origin oturum/CSRF sınırı, yetkisiz Origin/Host testleri; tutarlı yedek/ayrı dizine geri yükleme deneyi.

Bağımlılık: T02. Boyut: M. Muhtemel yollar: `server/store.ts`, `server/projects.ts`, `server/local-session.ts`, `server/projects.test.ts`.

Kabul: proje oluşturulur/açılır; sohbet ve kod snapshot'ları transaction ile kaydedilir; localhost origin/host ve yerel oturum doğrulaması yetkisiz erişimi reddeder.

Doğrulama: oluştur/aç/restart, yarım kayıt ve yetkisiz origin testleri. SQL parametreleri ve dosya yolları sınırda doğrulanır.

### [ ] T05 — Chat'ten kod önerisi

Sözleşme: AGT-03/04/05/09; PRJ-03; UI-01/02; E03.

- [ ] T05.1 — Message/run/event kayıtları ve SSE replay; chat akışı ve tek aktif iş kuralı.
- [ ] T05.2 — Generate öncesi draft flush; baz kod/sürüm/hash snapshot'ı; tam aday belge çıktısını şema ile doğrula.
- [ ] T05.3 — Proposal kaydı ve ayrı aday görünümü; bağlantı/soru/hata/cancel durumları, gerçek tek üretim deneyi.

Bağımlılık: T02, T04. Boyut: M. Muhtemel yollar: `server/runs.ts`, `src/chat.tsx`, `src/events.ts`, `server/runs.test.ts`.

Kabul: chat isteği güncel kodla Codex'e gider; metin/iş durumu akışı görünür; yapılandırılmış kod önerisi `baseRevision` ile döner ve aktif kodu değiştirmez.

Doğrulama: geçerli/bozuk cevap, izin sorusu, bağlantı kopması ve iptal senaryoları; gerçek Codex'ten tek örnek öneri. Agent araçları proje ve tanımlı araştırma araçlarıyla sınırlı.

### [ ] T06 — Düzenlenebilir diff

Sözleşme: PRJ-03/04/05; UI-03/04; E03/E04.

- [ ] T06.1 — CodeMirror manuel çalışma ve ayrı aday editörü; görünür kaydetme durumu.
- [ ] T06.2 — Kabul/ret/all/kapat işlemleri; resolved kod/kalan aday/kararın transaction ile kaydı. A'yı reddet → B'yi kabul et → reload testinde A geri gelmez.
- [ ] T06.3 — Baz taslak değişiminde stale engeli; hatalı kısmi kabulü koruma ve Uygula'yı kapatma; diff/klavye testleri.

Bağımlılık: T03, T05. Boyut: M. Muhtemel yollar: `src/editor.tsx`, `src/proposals.ts`, `src/proposals.test.ts`, `tests/editor.spec.ts`.

Kabul: manuel edit, değişiklik bazında kabul/ret ve Accept all çalışır; eski baza gelen öneri manuel düzenlemeyi ezmez; kısmi kabul sonucu yeniden kontrol edilir. Hatalı sonuç kaydedilebilir fakat çalmaya uygulanamaz. Kabul ses başlatmaz.

Doğrulama: üretim sırasında manuel edit, karışık kabul/ret, hatalı birleşim ve klavye kullanımı. Kullanıcının başlattığı Play ile kabul edilen ilk jam dinlenir.

**[ ] Kontrol noktası 2:** Türkçe chat → Codex önerisi → diff → kabul → Play akışı çalışır; hedef testler, typecheck/lint/build geçer. İlk kullanılabilir demo.

## Faz 3 — Güvenilir düzenleme

### [ ] T07 — Uygula ile sonraki ölçüde geçiş

Sözleşme: AUD-02/03/04; UI-05; G03; E05.

- [ ] T07.1 — Hazırlanmış kod hash'i, queued snapshot ve runtime epoch durumları; UI çalan/bekleyen sürüm göstergesi.
- [ ] T07.2 — G03 gerçek Strudel clock'uyla ölçü geçişi ve tek tempo otoritesi; 120→128 BPM/efekt kuyruğu deneyi.
- [ ] T07.3 — Sonradan edit, ikinci Uygula, Stop, sınır kaçırma ve hazırlık hatası testleri; canonical origin'de Web Lock ile iki sekmede tek ses sahibi ve açık eylemle sahiplik geçişi.

Bağımlılık: T06. Boyut: M. Muhtemel yollar: `src/audio/transport.ts`, `src/transport.tsx`, `src/audio/transport.test.ts`, `tests/transport.spec.ts`.

Kabul: kabul yalnız kaydeder; Uygula tıklama anındaki doğrulanmış snapshot'ı sonraki ölçüye kuyruklar; Stop bekleyen geçişi iptal eder. Yeni Uygula bekleyeni değiştirir, sıradan metin editi değiştirmez.

Doğrulama: sınırdan önce/sonra tıklama, tempo değişimi, iki uygulama, Stop ve bozuk yeni kod. Gerçek seste geçiş/efekt kuyruğu davranışı kaydedilir.

### [ ] T08 — Yeniden açılış ve konuşma devamlılığı

Sözleşme: PRJ-02/06/07; AGT-09; UI-08; E06.

- [ ] T08.1 — 400 ms autosave kuyruğu, flush ve kayıt hatasında metni koruma; iki sekme version conflict testi.
- [ ] T08.2 — Snapshot + seq üzerinden reconnect; queued dahil restart'ta interrupted run; waiting_input sırasında provider kaybında failed ve aktif iş kilidini bırakma. Otomatik model/ses başlatmama.
- [ ] T08.3 — Revision geçmişinden geri alma, pending proposal kurtarma ve transaction sonrası bağlantı kopması senaryosu.

Bağımlılık: T07. Boyut: M. Muhtemel yollar: `server/store.ts`, `server/projects.ts`, `src/project-state.ts`, `tests/recovery.spec.ts`.

Kabul: chat, manuel taslak, kabul edilmiş revizyon ve bekleyen öneri reload sonrası korunur; yeni istek gerçekleşmiş kabul/ret durumunu bilir; reload otomatik ses veya eski uygulama kuyruğunu başlatmaz.

Doğrulama: server restart, kopma sırasında öneri, eski olay tekrarı ve iki sekmeden eski revision ile kayıt denemesi. Veri kaybı ve sessiz üstüne yazma olmamalı.

### [ ] T09 — Doğrulanmış Strudel skill

Sözleşme: KNW-03/06; E07.

- [ ] T09.1 — Skill yönergesi: dil/API, tempo/cycle, katman koruma, hata düzeltme ve kaynak araçlarının kullanımı.
- [ ] T09.2 — Drum/bass/melody/efekt/düzenleme tarif seti; engine/sample sürümü ve kaynak metadata'sı.
- [ ] T09.3 — Tarifleri motorla doğrula; bozuk tempo/sample örneklerini regresyon setine al; G01'in izin verdiği yöntemle agent'a bağla.

Bağımlılık: T03. Boyut: M. Muhtemel yollar: `skills/strudel/SKILL.md`, `knowledge/strudel/`, `tests/strudel-examples.test.ts`.

Kabul: kurulu sürüme uygun syntax/tempo/sample/efekt rehberi ve küçük çalışan örnek seti vardır; örnekler runtime ile doğrulanır; kullanılan sürüm ve kaynaklar kaydedilir.

Doğrulama: tempo/cycle örnekleri, eksik sample ve değişiklikte korunacak katmanlar için anlamlı kontroller. Rehber çalıştırılmamış örneği doğrulanmış diye sunmaz.

**[ ] Kontrol noktası 3:** Kullanıcı kodu düzenleyip müziğe kontrollü uygular, kapatıp açınca kaldığı projeye döner. Strudel bilgi paketi motorla tutarlı; hedef testler ve build geçer.

## Faz 4 — Müzik bilgisi

### [ ] T10 — Techno/house kapsam matrisi ve arama

Sözleşme: KNW-01/02/04; E07.

- [ ] T10.1 — Kaynaklardan tarihli aile/alt tür/alias kataloğu ve üç seviyeli kapsam matrisi çıkar.
- [ ] T10.2 — Kart/recipe/source ingest ve FTS5 metadata araması; Türkçe/İngilizce alias testleri.
- [ ] T10.3 — Tür aileleri halinde bilgi kartlarını doldur; her katalog girdisi için sorgu kanıtını ve tarif/dinleme eksiklerini kaydet.

Bağımlılık: T04. Boyut: M. Muhtemel yollar: `knowledge/genres/`, `knowledge/coverage.json`, `server/retrieval.ts`, `server/retrieval.test.ts`.

Kabul: kaynaklı ana/alt tür ve alias haritası kurulur; ritim/tını/aranjman özellikleri ve örnek doğrulama durumu izlenir; Türkçe/İngilizce terimler ve metadata ile arama çalışır.

Doğrulama: belirlenmiş isteklerde doğru tür/özellik kaynağı gelir; eksik kapsama açıkça görünür. Geniş içerik üretimi ayrı aile bazlı küçük dilimlere bölünür; birkaç örnekle tüm kapsam tamamlandı denmez.

### [ ] T11 — Müzik brief'iyle kaynaklı üretim

Sözleşme: AGT-03/04; KNW-02/04/05; UI-06; E07.

- [ ] T11.1 — Brief: tür/tempo/süre/enerji/katman/korunacaklar; güncel draft ve son kullanıcı kararlarını context'e ekle.
- [ ] T11.2 — Retrieval bütçesi ve kaynak ID'leri; sample envanteriyle üretim/temel doğrulama döngüsü.
- [ ] T11.3 — Uzun sohbet özeti ve taze proje durumunu birleştirme; 50 mesajlık fixture'da önceki açık müzikal kısıtı koruma ve reddedilen öneriyi gerçekleşmiş sanmama.

Bağımlılık: T05, T09, T10. Boyut: M. Muhtemel yollar: `server/compose.ts`, `server/brief.ts`, `src/source-list.tsx`, `server/compose.test.ts`.

Kabul: istek ilgili tarif ve tür kaynaklarını kullanır; sonraki edit korunması istenen katmanları brief'e taşır; kullanıcı kaynakları ve yapılan müzikal değişikliği görebilir.

Doğrulama: tür karışımı, belirsiz istek, yalnız bass/tempo değişikliği ve kaynak bulunamaması. Geçersiz kod veya uydurma kaynak gerçek sonuç gibi gösterilmez.

### [ ] T12 — Kalıcı bilgi ve tercih hafızası

Sözleşme: KNW-05/06/07/08; E08.

- [ ] T12.1 — Candidate/sourced/runtime_verified/stale durumları; köken/lisans/sürüm ve kanıt alanları.
- [ ] T12.2 — Kaynak doğrulama ve recipe kontrolüyle terfi; bilinmeyen/çelişkili/bozuk bilginin güvenilir retrieval'dan ayrılması.
- [ ] T12.3 — Proje kapsamlı kabul/ret tercihleri; kaynak prompt injection ve sürüm değişimi regresyonları. Otomatik sınırsız arka plan öğrenmesi yok.

Bağımlılık: T08, T11. Boyut: M. Muhtemel yollar: `server/knowledge.ts`, `server/preferences.ts`, `server/knowledge.test.ts`.

Kabul: yeni kaynaklar köken/sürüm/lisansla kaydedilir; çalıştırılmış ve çalıştırılmamış örnekler ayrılır; kabul/ret kişisel tercih olarak saklanır. Kaynak içeriği izinleri veya skill talimatlarını değiştiremez.

Doğrulama: tekrarlı/çelişen kaynak, bozuk örnek, sürümü eskimiş tarif ve talimat içeren araştırma metni. Tercihler projeler arasında istemsiz genellenmez.

**[ ] Kontrol noktası 4:** İlk kalite seti kaynaklı üretimle tamamlanır; kapsama eksikleri kayıtlıdır. Retrieval/kod kontrolleri ile kullanıcı dinleme sonuçları ayrı gösterilir.

## Faz 5 — Modlar ve kalite

### [ ] T13 — Fast/Standard orkestrasyonu

Sözleşme: AGT-05/06/07/08; G04; E09.

- [ ] T13.1 — G04 native alt görev/ayrı thread karşılaştırması; durum ve toplu iptal kanıtıyla tek yol seç.
- [ ] T13.2 — Fast 0 child/1 onarım; Standard en çok 2 child/2 onarım ve araştırma bütçeleri; UI mod/görev durumları.
- [ ] T13.3 — Deadline, waiting-input, rate limit, geç sonuç ve iptal testleri; aynı isteklerde toplam/bekleme sürelerini ölç.

Bağımlılık: T02, T11, T12. Boyut: M. Muhtemel yollar: `server/orchestrator.ts`, `server/modes.ts`, `src/mode-picker.tsx`, `server/orchestrator.test.ts`.

Kabul: Fast/Standard seçimi gerçek iş bütçesini değiştirir; Standard gerektiğinde Codex araştırma/inceleme alt görevleri kullanır; iptal bütün alt görevleri durdurur ve geç sonuçları reddeder. Aktif kod yalnız kullanıcı akışıyla değişir.

Doğrulama: süre/onarım sınırı, alt görev hatası, abonelik limit hatası, basit edit ve kapsamlı istek. Aynı isteklerde ilk geçerli öneri süresi ölçülür; hedef aşımı güvenlik kontrolünü kaldırmaz veya modu sessizce değiştirmez.

### [ ] T14 — Ses sağlık ölçümü ve önizleme

Sözleşme: AUD-05/06; UI-06; E10.

- [ ] T14.1 — Validation sonuçlarını kod/engine/sample hash bağlamıyla tut; not_run/stale/unavailable durumları.
- [ ] T14.2 — Gerçek ses çıkışından sessizlik/peak/clipping ölçümü; test örnekleriyle eşiği kalibre et ve kaydet.
- [ ] T14.3 — Preview ana sesi/ana kuyruğu durdurur; aday değişikliği ve çıkışta otomatik devam etmeme; gerçek browser testi.

Bağımlılık: T03, T07, T11. Boyut: M. Muhtemel yollar: `src/audio/analysis.ts`, `src/audio/preview.ts`, `src/validation.tsx`, `tests/audio-analysis.spec.ts`.

Kabul: motorun gerçek çıkışında sessizlik/peak/clipping ölçülür; önizleme kabul edilmiş kodu değiştirmez; ölçümler ile metin temelli müzikal eleştiri ayrı etiketlenir. Önizleme ana sesle istemsiz üst üste çalmaz.

Doğrulama: sessiz, taşan ve sağlıklı örnekler; önizlemeyi kapatma ve ana sürüme dönüş. Desteklenmeyen headless render yolu var sayılmaz; kullanıcıya dosya export özelliği eklenmez.

### [ ] T15 — İlk sürüm kabul kontrolü

Sözleşme: E01–E11 ve bütün modül kabul kriterleri.

- [ ] T15.1 — UI boş/yükleniyor/hata durumları, resize, focus/klavye ve kaydetme/transport göstergelerini tamamla.
- [ ] T15.2 — E01–E11 otomasyon ve gerçek entegrasyon kanıtları; typecheck/lint/unit/build/e2e; production start ve yeniden açılış.
- [ ] T15.3 — 10–15 ilk müzik/düzenleme çiftini iki modda değerlendir; kullanıcı dinleme paketini hazırla, ölçülmemiş alanları ve tür kapsamını raporla.
- [ ] T15.4 — Yerel kurulum/çalıştırma/yedek/kurtarma talimatı; modül gereksinimlerinin test/kanıt eşlemesini kapat.

Bağımlılık: T06–T14. Boyut: M. Muhtemel yollar: `tests/studio.spec.ts`, `tests/fixtures/music-requests.json`, `docs/validation.md`.

Kabul: temel uçtan uca akışlar, hata kurtarma ve klavye erişimi geçer; Fast/Standard ölçümleri ve tür kapsam matrisi yayımlanmadan yerel raporda bulunur; kullanıcı dinlemesi gereken örnekler hazırdır.

Doğrulama: typecheck/lint/unit/build/e2e; gerçek Codex ile sınırlı üretim/edit/resume deneyi; en az 10–15 ilk istek/düzenleme çifti. Bu set tüm alt türlerin müzikal kalitesini kanıtlamaz; açık eksikler raporlanır.

**[ ] Kontrol noktası 5:** İstenen ilk sürüm akışı çalışıyor; tüm görevler kanıtla tamamlandı veya kullanıcıyla açıkça yeniden kapsamlandı. Ölçülmemiş başarı iddiası ve gizli doğrulama açığı yok.
