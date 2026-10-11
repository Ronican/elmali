# TDD çalışma sözleşmesi

11 Ekim 2026. Kapsam ve ID'ler mevcut SPEC/plan ile aynıdır. G01–G04 keşif deneyidir; davranış bilinmeden yazılmış sahte RED kanıtı değildir.

## Seçilen yaklaşım

| Yaklaşım | Kullanım ve gerekçe | Sınır |
|---|---|---|
| Klasik, sonuç odaklı unit | Revision/proposal/run geçişleri, bütçe, snapshot ve ölçü kararları; hızlı ve deterministik. | Private metot/mock çağrı sırası sözleşme değildir. |
| Gerçek sınır entegrasyonu | Geçici SQLite/FTS5, transaction/rollback, HTTP/SSE ve kurulu Codex protokol fixture'ları. | Bellek DB taklidi gerçek transaction/restart kanıtının yerine geçmez. |
| Dıştan içe kritik akış | Türkçe chat → öneri → diff → kabul → Uygula → çalma; ayrıca stale, reload ve iki sekme. | Her uç durum pahalı browser testine taşınmaz; alt katmanda kilitlenir. |
| Hata önce / tablo testleri | Bug için reproducer; terminal durumlar, geç sonuçlar ve bütçe kombinasyonları tablo testi. | Property testi yalnız daha iyi karşı örnek buluyorsa; yeni bağımlılık şart değil. |
| Gerçek smoke ve dinleme | Sınırlı Codex abonelik/iptal/resume, gerçek Chromium/Web Audio ve ölçü geçişi. | Mock, AudioContext varlığı veya kod yorumu gerçek ses/dinleme kanıtı değildir. |

## Her davranış diliminde

1. **RED:** çalışan test ortamında en küçük gözlenebilir davranışı sınayan testi yaz, çalıştır, beklenen assertion/ürün davranışı nedeniyle başarısızlığı kaydet. Eksik paket, import veya çalışmayan servis RED sayılmaz; önce bunları düzelt. Gerekirse açık başarısız stub üzerinden davranışı sınamak için çağrılabilir sınır oluştur.
2. **GREEN:** en küçük doğru implementasyonu yap; hedef testi çalıştır. AAA, anlamlı adlar, bağımsız fixture ve sonuç assertion'ları kullan.
3. **REFACTOR:** yalnız yararlıysa sadeleştir; etkilenen testleri tekrar çalıştır. Davranış ve testi aynı worker/worktree yürütür.
4. **Kanıt:** rapora komut, beklenen RED nedeni, GREEN sonucu, değişen dosyalar, commit SHA ve açık risk yaz. Koordinatör entegrasyon sonrasında ilgili testleri yeniden çalıştırır.
5. **Faz geçişi:** mevcut package script'leriyle typecheck/lint/test/build ve ilgili browser senaryosu. Komut henüz tanımlı değilse çalışıyor diye yazılmaz. Statik doküman/config için yapay test yok; coverage/test sayısı kotası yok.

## İzolasyon ve test verisi

Her worktree ayrı geçici veri dizini/SQLite, ayrılmış port ve browser context kullanır. Kullanıcının gerçek proje verisi fixture olmaz. Saat, rastgele seed ve provider çıktısı deterministic sınırdan enjekte edilir; gerçek motor fixture'ları ayrıca tutulur. SSE testinde gerçek localhost bağlantısı koparılır ve Last-Event-ID ile bağlanır; Fastify inject tek başına streaming kanıtı değildir.

Gerçek Codex çağrılarını yalnız G01/G04 sahibi yürütür; gerçek ses deneylerini yalnız audio sahibi yürütür. Koordinatör bu kaynakları sonraki dalgalara açıkça devreder. Portlar başlangıçta bootstrap 4310, Codex 4311, audio 4312, state 4313, UI 4314, entegrasyon 4310; E2E boş port veya kendi ayrılmış portunu kullanır. Kalıcı auth verisi okunmaz/kopyalanmaz.

## Entegrasyonu engelleyen risk senaryoları

| Alan | Gerekli kanıt |
|---|---|
| Veri ve diff | Manuel edit sırasında stale öneri; A ret/B kabul/reload; aynı commandId aynı/farklı payload; transaction rollback; eski sekme yazısı; restore geçmişi korur. |
| Run ve bağlantı | Tek aktif foreground; parçalı JSON/stream; izin varsayılan ret; parent/child cancel ve geç sonuç; SSE replay/dedupe; queued/running/waiting_input restart; model otomatik başlamaz. |
| Ses | Hash/sürümle validation; hazır snapshot kuyruğu; edit kuyruğu değiştirmez; ikinci Uygula; Stop ve geç applied; gerçek 120→128 sınırı/kaçırılan sınır/efekt kuyruğu; tek sekme sahibi; preview/reload otomatik devam etmez. |
| Bilgi ve UI | Her katalog türünde TR/EN retrieval; kaynak kökeni/lisans; candidate/stale güven filtresi; proje tercihi; injection veri olarak kalır; klavye/IME/focus; kayıt hatası metni korur. |

## Keşif kapılarının kaydı

G01–G04 raporları `docs/experiments/` altında sürüm, tam yeniden üretim adımı, temizlenmiş gerçek çıktı, başarısız deneme ve alternatif kararı taşır. Öğrenilen davranış üretime taşınırken regression test eklenir. `docs/validation.md` bu kanıtları bağlar; kapı başarısı deney raporundaki olumlu kanıt gerektirir. İnsan dinlemesi ayrı `pending` kalabilir; teknik ses ölçümü müzikal beğeni değildir.

## Komutların durumu

Başlangıçta package.json/test runner yoktu. T01.2 script'leri oluşturdu, lockfile'ı kilitledi ve gerçek RED/GREEN çıktısını kaydetti. `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` ve `npm run test:e2e` çalışır; son sonuçlar docs/validation.md içindedir. Hedef dosya seçimi runner'ın belgelenmiş biçimiyle kullanılır; E2E başlatıcısı kendi test veri dizinini kapatıp temizler. Gerçek Codex smoke normal test suite'inde kendiliğinden çalışmaz.

T15 gerçek değerlendirmesi ayrı sahipli dizin ve pozitif Codex/audio yetkisiyle çalışır. Terminal başarısızlık korunur; bağlı edit için başlangıç üretimi uydurulmaz. Kanıtlanmış bir düzeltmeden sonraki kalan işler yeni kaynak commit'ini kendi kayıtlarında taşır. Ayrı supplemental doğrulama önceki başarısız kaydı yeniden başarılı diye etiketlemez. PREPARE_ONLY incelemesinde audioHealth/listening not_run beklenir; gerçek ölçüm yalnız açık Play/Preview sonrasıdır.
