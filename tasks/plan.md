# Uygulama planı — yerel AI müzik stüdyosu

Durum: T01–T14, T15.1/2/4 ve yeni T16–T19 teknik uygulaması entegre ve doğrulanmış; T15.3 ile son ürün kabulü açık. `825e34a` üzerinde 578 unit/sınır ve 70 Chromium testi, typecheck/lint/build geçti. 12 Ekim Orca run'ında üç task/dispatch tamamlandı, üç worker kaynağı released; 11 Ekim tarihsel 25 görev kaydı korunur. Gerçek değerlendirme Fast/Deep boşluğunu ve insan dinlemesi gereğini korur. Tarih: 12 Ekim 2026. Yeni kapsam/kanıt: [studio planı](../docs/plans/2026-10-12-studio-experience.md), [validation](../docs/validation.md).

Son DAG durumu: uygulama ve R00/R01/R02 bağımsız inceleme düzeltmeleri entegre. T15 ana40 faz ve dört sınırlı ek çağrı sonuçlandı; başarısızlıklar korunuyor. Sonraki hazır iş T15.3: mevcut modelde Fast başarısızlığının kapsamı koruyan gecikme çözümü, Deep için eksik kabul kanıtı ve paketlenmiş örneklerin kullanıcı dinlemesi. Model/efor değişimi için kullanıcı yanıtı yok; mevcut ayar korunur, sınırsız yeniden deneme yapılmaz. Görev/requirement ID'leri değişmez.

Kapsam ve modül kaynağı: [SPEC.md](../SPEC.md). API, veri, durum geçişleri ve deney kapıları: [contracts.md](../docs/contracts.md). [Araştırma](../docs/research/2026-10-11-local-ai-music-studio.md) kaynak arşividir. İşlerin durumu yalnız [todo.md](todo.md) üzerinde tutulur. Aynı plan ayrıntılandırılmıştır; eski görev ID'leri korunmuştur.

## Hedef ve bitiş koşulu

Kullanıcı localhost'ta Türkçe konuşarak Codex üzerinden 30–90 saniyelik techno/house jam üretir. Kod elle düzenlenebilir; AI değişiklikleri diff olarak kabul/reddedilir. Kabul kayıt oluşturur. Kullanıcı Uygula dediğinde doğrulanmış sürüm sonraki ölçüde çalmaya başlar. Konuşma, kod ve tercihler yeniden açılışta korunur.

Fast ilk doğrulanmış öneri için 30–60 saniye, Standard 1–3 dakika hedefler. Bu aralıklar ölçülene kadar performans garantisi değildir. İlk sürüm Codex kullanır; gerektiğinde araştırma ve inceleme yapan alt agent'lar da Codex'tir. Claude, Deep, ses dosyası yükleme, WAV/MIDI export ve model fine-tuning bu planın dışında.

Tamamlanma, yalnız çalışan arayüz anlamına gelmez: görevler ve kontrol noktaları geçmeli; gerçek tarayıcı ve Codex deneyi kayıt altına alınmalı; müzikal kalite kullanıcının dinleme değerlendirmesiyle teknik doğrulamadan ayrı raporlanmalı. Techno/house kapsamındaki boşluklar tür matrisinde görünür kalmalı.

## Teknik kararlar

| Alan | Planlanan çözüm |
|---|---|
| UI ve editör | React, TypeScript, Vite; CodeMirror 6 ve merge. Masaüstü için chat/kod panelleri. |
| Ses | Sürümü sabitlenmiş Strudel; ayrı, kısıtlı tarayıcı runtime'ı. Tam paket bileşimi T03'te kanıtlanır. |
| Yerel backend | Node.js/TypeScript + Fastify; HTTP komutları ve SSE olayları. |
| Agent bağlantısı | Kurulu resmi `codex app-server`, stdio üzerinden. Ayrı Codex modülü; genel provider framework'ü yok. |
| Kalıcılık ve arama | SQLite, FTS5 ve yerel sample/bilgi dosyaları. Çalışan uygulama için cloud backend yok. |

Başlangıç doğrulama ortamı mevcut macOS ve Chromium. Diğer tarayıcılar test edilmeden destekleniyor diye sunulmaz. Paket sürümleri kurulum sırasında güncel upstream ve birbirleriyle uyumluluk kontrolüyle seçilip kilitlenir.

Müzik runtime'ı backend kimliğine veya dosya araçlarına erişemez. Localhost servisi origin/host ve yerel oturumu doğrular. Modelin kodu ana uygulama bağlamında veya backend'de `eval` edilmez. Timeout/kurtarma ve ses durdurma yolu T03'te denenir; iframe tek başına CPU izolasyonu garantisi sayılmaz.

## Veri ve değişiklik sözleşmesi

`Project` geçerli brief'i, tercihleri ve seçilen modu taşır. `Revision` değişmez kod snapshot'ıdır. `Proposal` baz taslağın kod/sürüm/hash bilgisini, aday metni ve kontrol sonuçlarını taşır. `Run` durum, iptal ve provider thread/turn bağlantısını; `Source` kaynak/sürüm/lisans ve doğrulama durumunu taşır. Bunlar kavramsal sınırlar; ilk gün bütün tablolar oluşturulmaz.

Kabul edilmiş kod, manuel çalışma, öneri, çalan ve uygulanmayı bekleyen snapshot birbirine karıştırılmaz. Üretimin bazı gerçek taslağın `draftVersion + codeHash + code` değeridir; yalnız kabul edilmiş revizyon yetmez. Kısmi kabulün sonucu yeniden doğrulanır. Hatalı kod kaydedilebilir; kontrol geçmeden çalmaya uygulanamaz. Eski baza ait öneri sessizce uygulanmaz. Kaydetme ve revizyon oluşturma transaction ile yapılır; bekleyen öneriler ve manuel taslak da yeniden açılışta kurtarılır.

Uygula tıklandığı andaki geçerli snapshot'ı kuyruğa alır. Sonraki yazı değişikliği kuyruğu değiştirmez; yeni Uygula bekleyen snapshot'ı değiştirir. Stop bekleyen geçişi de iptal eder. Yeniden açılış otomatik ses başlatmaz. Üretimi iptal etmekle sesi durdurmak farklı kontrollerdir.

Agent oturumu tek hafıza kaynağı değildir. Her üretim güncel kod, brief, kabul/ret kararları ve ilgili kaynakları alır. Bir kullanıcının beğenisi genel müzik bilgisi olarak kaydedilmez. Kaynak dokümanlar agent talimatlarını veya araç yetkilerini değiştiremez.

## Üretim ve bilgi akışı

İstek → brief + güncel taslak snapshot'ı → ilgili Strudel/tür bilgisi → gerektiğinde araştırma → kod önerisi → kontroller → diff → kullanıcı kabul/ret.

Fast ağırlıkla yerel bilgi ve tek aday kullanır. Standard gerektiğinde Codex araştırma/inceleme alt görevleri açar. Alt görevler kaynak ve öneri döndürür; aktif kodu yazmaz. Başlangıç bütçeleri [agent-runtime sözleşmesinde](../SPEC-agent-runtime.md): Fast 0 alt görev/1 onarım; Standard en çok 2 alt görev/2 onarım. Native alt görev yönetimi kurulu protokolde yetersizse backend'in yönettiği ayrı Codex thread'leri denenir; G04 kanıtı olmadan özellik var sayılmaz.

Strudel skill'i syntax, tempo/cycle, enstrümanlar, efektler, düzenleme ve doğrulama yöntemini öğretir. Tür bilgisi aranan ayrı kaynaklardadır. Techno/house kapsam matrisi ana/alt türleri ve alias'ları, kaynak güvenini, müzikal özellikleri ve çalıştırılmış örnek durumunu izler. İlk test kümesi geniş müzik kapsamının yerine geçmez.

Öğrenme: kaynak getir → köken/sürüm/lisans kaydet → örneği kontrol et → doğrulama durumuyla erişilebilir yap. Çalıştırılmamış bir tarif doğrulanmış tarif gibi kullanılmaz. Skill metni araştırma sonuçlarıyla otomatik yeniden yazılmaz.

## Fazlar ve bağımlılıklar

| Faz | Görevler | Görünen sonuç |
|---|---|---|
| 1 — Teknik doğrulama | T01–T03 | Localhost açılır, Codex yanıtı gelir, bilinen Strudel örneği çalar/durur. |
| 2 — İlk çalışan ürün akışı | T04–T06 | Chat'ten öneri, düzenlenebilir diff ve kabul/ret; kullanıcı başlatınca ses. |
| 3 — Güvenilir düzenleme | T07–T09 | Ölçüde uygulama, yeniden açılışta kurtarma, doğrulanmış Strudel skill'i. |
| 4 — Müzik bilgisi | T10–T12 | Techno/house retrieval, kaynaklı beste ve kalıcı bilgi/tercih kaydı. |
| 5 — Modlar ve kalite | T13–T15 | Fast/Standard, kontrollü alt görevler, gerçek ses ölçümü ve uçtan uca doğrulama. |

Kritik sıra: T01 temel/sözleşme → paralel T02 (G01), T03 (G02) ve T04 → T05 → T06 → T07 (G03). T08 depolama/recovery, T05/T06'dan sonra ses T07'yi beklemeden ilerleyebilir; sesli reload kontrolü T07 entegrasyonunda tamamlanır. T09 G02'den, T10 T04'ten sonra bağımsızdır. T11, T05/T09/T10'u birleştirir. G04 keşfi T02 sonrasında erkene alınır; T13 üretim entegrasyonu T11/T12'yi bekler. T15 bütünleşik son kontrol noktasıdır.

Gerekçe: gerçek SQLite kalıcılığı Codex hesabına, recovery ise ölçü scheduler'ına bağlı değildir. T04'ün T02 bağımlılığı T01 HTTP/test temeline indirildi; T08'in T07 bağımlılığı yalnız sesli kabul senaryosuna ayrıldı. G04 belirsizliği son faza bırakılmaz. Ürün gereksinimleri ve görev ID'leri korunur.

Uygulama sırasındaki ayrım: T06.1 editör/proje ve T08.1 autosave temeli T04'ten sonra başlar; chat/diff/transport bağlantısı T05/G02 hazır olana kadar tamamlanmış sayılmaz. Bu bağımsız, Codex/audio çağrısı yapmayan UI lane'i geçici dördüncü worker'ı gerekçelendirir. T05/T06 kararlarının ve T08 run recovery'nin backend dilimi birlikte aynı worker'dadır; transaction sınırı iki worktree'ye bölünmez.

Bağımsız R00 incelemesiyle ek düzeltmeler: T14.1'in zorunlu validation kimliği/invalidation çekirdeği T03'e ve T06 öncesine alındı; audio-health ölçümü T14.2'de kalır. Tek sekme ses kilidi ilk Play'de T03.2'de kurulur. T06.2 kendi kısmi kabulünde kalan önerinin bazını atomik ilerletir; manuel edit stale kalır. Proje modunun üretimden bağımsız kalıcı yazma endpoint'i ve G02 sahte kontrol sonucu saldırısı contracts'a eklendi. Bunlar kapsam artışı değil mevcut PRJ/AUD güvence boşluklarının kapatılmasıdır.

İlk üç görevde mimari varsayım başarısızsa ilgili sınır düzeltilir; teknik engelin üstüne özellik eklenmez. Çalışan her faz sonunda sonuç ve doğrulama kanıtı kullanıcıya gösterilir. Olağan yerel geliştirme için her görevde yeniden izin istenmez; kapsamı değiştiren karar ayrıca konuşulur.

## Doğrulama stratejisi

Uygulanacak kısa sözleşme: [testing-strategy.md](../docs/testing-strategy.md). Unit/integration/outside-in katmanları risklerine göre seçildi; görev bazlı RED senaryoları ve bağımlılıkları todo'nun TDD eşlemesindedir. G01–G04 deneyleri keşif olarak kaydedilir; üretime taşınan sonuç regression testi alır.

1. Protokol ve durum testleri: streaming olayları, izin soruları, iptal, tekrar bağlanma, eski turn olayları, revision çakışması ve kısmi kabul.
2. Gerçek tarayıcı: kullanıcı hareketiyle ses başlatma, Stop, ölçüde geçiş, editör, reload ve izole runtime hatası.
3. Üretim kontrolleri: parse/transpile, erişilebilir sample'lar, sınırlı pattern sorgusu ve kısa ses sağlık ölçümü.
4. Müzikal değerlendirme: kaynaklı brief'e uygunluk ve kullanıcı dinlemesi; salt kod yorumunu işitsel değerlendirme diye sunmama.
5. Mod ölçümleri: aynı isteklerde ilk geçerli öneriye kadar süre, hata/onarım, kullanılan kaynaklar ve kabul tercihleri; soğuk/sıcak başlangıç ayrımı.

T01 ile gerçek test komutları tanımlandı ve çalıştırıldı: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run test:e2e`. Güncel sayılar ve sonuçlar todo/raporlardadır. Her görevin anlamlı hedef testi çalıştırılır; tip/lint/build ilgili kontrol noktalarında topluca doğrulanır. Deterministik testler sürekli gerçek model çağrısı yapmaz; abonelik entegrasyonu ayrıca sınırlı gerçek smoke deneyiyle ölçülür.

## Başlıca belirsizlikler

| Belirsizlik | Çözüleceği iş |
|---|---|
| Kurulu Codex protokolü, izin/oturum ve alt görev iptali | T02 ve T13; kurulu sürümün şemasıyla gerçek deney. |
| Strudel'in izole ortamda sample/audio çalışması, ölçü sınırı ve durdurulamayan kod | T03 ve T07; bilinen örnekler ve hata senaryoları. |
| Geniş tür bilgisinin iyi duyulan üretime dönüşmesi | T10–T11 ve T15; kapsam matrisi ve dinleme örnekleri. |
| Fast/Standard gecikmeleri | T13 ve T15; ölçüm, sınırlı bütçe, servis limitlerini açık gösterme. |
| Gerçek ses analizi yolunun paketlerle uyumu | T14; motorun gerçek çıkışından ölçüm, desteklenmeyen render yolunu varsaymama. |

İlk teknik faz için önceki 0.5–1.5 geliştirme günü tahmini korunuyor; T03 sonucu takvimi değiştirebilir. Diğer fazların takvimi ilk çalışan akış ve tür kapsam matrisi sonrası güncellenir. Bütün alt türlerde eşit kalite için şimdiden bir teslim süresi verilmiyor.

## Planı uygulama yöntemi

1. İş listesinden bağımlılıkları tamamlanmış sıradaki dilimi seç. Yalnız ilgili modül sözleşmesini ve ortak sözleşmenin gereken bölümünü yükle.
2. Görevdeki girdileri/çıktıları doğrula; davranış testi gereken yerde önce başarısız örneği kur. Belirsiz SDK/engine davranışını G01–G04 deneyine bağla.
3. Küçük dilimi uygula, hedef testi çalıştır, sonucu oku. Gereksinimden sapma varsa sözleşmeyi gerekçesiyle güncelle; özelliği sessizce azaltma.
4. Dilimi kanıtıyla işaretle: değişen dosyalar, test komutu/sonucu, manuel kontrol ve kalan risk. Bir sonraki dilime geç.
5. Faz kontrol noktasında bütünleşik build/tip/lint ve ilgili browser akışını doğrula. Kullanıcıya çalışan sonucu göster; ilk 15 üst görevin tamamlanması tek başına test kanıtı değildir.

T01–T15 üst görevlerdir; altındaki numaralı dilimler tek çalışma oturumlarının hedefidir. Aynı dosyaları değiştiren işler sırayla yürür. Orca Run/Task/Dispatch lifecycle otoritesidir; todo yalnız entegrasyonu doğrulanmış ürün ilerlemesidir. [Orca devam kaydı](../docs/orchestration.md) task/dispatch/branch/base/commit eşlemesini taşır; ikinci ürün ilerleme kaydı değildir.

## Orca çalışma dalgaları ve tek yazarlık

1. Koordinatör plan/sözleşme günceller; bağımsız Orca review worker'ı inceler. T01 bootstrap worker'ı package/config/test/shared tip temelini kurar. Başlangıçta 2 worker; review düzeltmeleri uygulanmadan ürün dilimi dağıtılmaz.
2. Bootstrap entegre edilip doğrulanınca ayrı child worktree'lerde T02 ve T03 başlar; üçüncü lane T04 olabilir. Her worker kesin Git base SHA'sını doğrular; parent metadata'sı base kanıtı değildir.
3. Hazır DAG'a göre state/chat, audio ve bilgi/UI dalgaları dağıtılır. Gerçek Codex çağrıları tek worker'a, ses deneyleri tek audio worker'ına tahsis edilir. Aynı davranışın test/kodu ayrılmaz.
4. Küçük commit'ler integration/elmali-v1'e alınır; koordinatör hedef testleri ve faz kontrollerini birleşmiş kodda çalıştırır. Plan/ortak sözleşme/entegrasyon düzeltmeleri koordinatör yetkisindedir.
5. worker_done değerlendirilir, soru/escalation yanıtlanır; settlement sonrası worker reuse veya release edilir, sonra delivery ack yapılır. Timeout ölüm kanıtı değildir. Son rapor hiçbir reclaimable worker bırakmaz.

`package.json`, lockfile, test/build config ve `shared/` ilk dalgada yalnız T01 worker'ının; sonrasında koordinatörün. Migration/store yalnız state worker'ının; devir açık mesajla yapılır. Plan/SPEC/contracts/todo yalnız koordinatörün. Diğer worker'lar gereken değişiklikleri talep eder; kendi alan raporlarını ayrı dosyaya yazar. Kullanıcının son tercihi kodlama worker'larında `gpt-6.1-sol`/`high`; runtime effective launch doğrulanır. Koordinatörün modeli değiştirilmez.

## Detay düzeyinin sınırı

Kullanıcı davranışları ve durum/API sözleşmeleri şimdi yazılıdır. Strudel izolasyon tekniği, kurulu Codex'in etkin araç ayarları, ölçü geçişi ve alt görev yönetiminin gerçek mekanizması deney kapılarıdır. Bu dört teknik ayrıntıya kanıt olmadan kesin paket/API adı atamak planı daha güvenilir yapmaz; deneyin çıktısı ve kabul şartı şimdiden tanımlanmıştır.

Kullanıcıdan yeni kapsam yanıtı gerekmiyor. Güncel task/dispatch ve sahiplik docs/orchestration.md'dedir; ilk tam ürün akışı T06 entegrasyonunda doğrulanır.

## 14 Ekim 2026 — canlı düzenleme dilimi

Kullanıcı açıp kapatılabilir, dört ölçülük canlı geçiş seçti. İlgili sözleşmeler AUD-01/02/03/04/09 ve UI-05 korunarak isteğe bağlı trusted UI akışı genişletildi. Aynı BPM crossfade, yerel run sahipliği, exact aday kontrolü/kabulü, Stop/reload/manuel edit korumaları ve enstrüman envanteri bu dilimdedir. Tempo rampası ve katman kimliğine göre sıralı orkestrasyon açık kalır. Eski T15 kabul boşlukları bu çalışmayla kapanmaz.

## 14 Ekim 2026 — perküsyon-v2

Kullanıcı onayıyla sekiz özgün sentezlenmiş yerel vurmalı ses eklenir. Dosya üretimi/CC0 kökeni, hash'li manifest, validator/yükleyici/crossfade, Strudel yönergesi ve Türkçe/İngilizce retrieval örneği birlikte güncellenir. 25 eski tarif yeni sample sürümünde tekrar ölçülür; yeni paket örneğiyle toplam 26. Eski kanıtlar `docs/evaluation/2026-10-14/pre-percussion-v1/` altında korunur. Gerçek provider çağrısı yoktur; insan dinlemesi ayrı açık kalır.

## 17 Ekim 2026 — RAG ve müzikal kapsam (T11/KNW devamı)

Mevcut perküsyon/canlı düzenleme dilimlerinin devamı olarak `codex/panel-resize`, başlangıç0c95dbd üzerinde solo çalışma; önceki kullanıcı özellikleri korunur. Sıra: kapsam ayrımı RED/GREEN → kaynaklı12 gelişim kartı ve geçici FTS → yapılandırılmış öneri planı → mevcut Standard judge rubriği →30 sentetik istek karşılaştırması → geniş test/browser doğrulaması. Ortak dosyalar tek yazar; yeni provider/dependency/migration/model bütçesi yok. Gerçek model ve kullanıcı A/B dinleme değerlendirmesi ayrı, yapılmadı. Kanıt: docs/reports/2026-10-17-musical-rag.md.

## 17 Ekim 2026 — Sample Atölyesi

Devam eden `codex/panel-resize`, başlangıç `f5b0ce0`; kullanıcı geliştirmelerinin devamı. Solo sahiplik: UI/API/migration/audio/tests/docs. Sıra: kalıcı snapshot RED → v4 migration/receipt → izole offline render keşfi → waveform/kütüphane → shared audio ownership → fixture browser → geniş regression. Referans: SPEC-sample-workshop.md. Harici model seçimi, kısa loop/one-shot, waveform edit ve senkron WAV import açık; ilk dilimin kapsamı ayrı raporlanır. Ücretli/gerçek Codex deneyi bu koşuda yapılmaz.
