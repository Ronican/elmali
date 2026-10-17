# Sample Atölyesi — 17 Ekim 2026

Kullanıcının onayladığı yeni ürün kapsamı: ayrı sample üretim alanı ve kalıcı, projeler arası kütüphane. Önceki v1 WAV export dışı kuralı bu özellik için genişletildi; MIDI, dosya upload ve harici ücretli sağlayıcı eklenmedi.

## Kullanıcı akışı

- Sample Atölyesi: ad, ses tarifi, perküsyon/bas/melodi/atmosfer, 40–240 BPM, yaklaşık 30/60/90 saniye. Motor süreyi tam 4/4 ölçüye hizalar.
- Yeni sample ayrı proje açar; mevcut autosave flush edilir. Mevcut resmi Codex üretim, RAG, skill, bütçe, proposal ve güvenli validation yolu kullanılır. Serbest tarifin müzikal doğruluğu dinleme gerektirir.
- Öneri kabul edildikten sonra çalışma kodu kütüphaneye kaydedilir. İsim/tür/kod/hash/motor sürümleri, gerçek render temposu/ölçüsü/süresi, WAV ve dalga biçimi birlikte saklanır.
- Kaydetme önce snapshot'ı izole worker/frame içinde hazırlar ve OfflineAudioContext ile render eder; dosya ve kodun atomik kaydı beklenen taslak sürümüyle yapılır. Renderer hatasında kütüphane başarı göstermez.
- Kütüphane arama/tür filtresi, gerçek WAV dinleme/indirme, yeni projede kod düzenleme ve seçili parçaya uyarlama önerisi sunar. Uyarlama normal AI önerisidir; WAV'ı doğrudan ana orkestraya yüklemez ve otomatik müzik başlatmaz.
- Preview ana müziği durdurur; aynı `elmali-audio` Web Lock kullanılır. Stop, proje değişimi, pagehide ve reload sesi kapatır. Diğer sekmenin sesi otomatik devralınmaz.

## Veri ve ses sınırları

Schema v4: `samples(id,data,audio)`; metadata JSON, WAV SQLite BLOB. Küçük yerel kütüphanede backup/restore atomikliğini korumak için BLOB tercih edildi. 30 saniye stereo 44.1 kHz/16-bit WAV yaklaşık 5.3 MB; kütüphane büyüdükçe depolama/migration ayrı değerlendirilmeli.

API: GET/POST `/api/samples`, GET `/api/samples/:id/audio`. Oturum/Host/Origin/CSRF mevcut sınırlarını devralır. POST command idempotency, beklenen draftVersion, bounded metadata ve PCM header/süre doğrulaması. Kayıtlı snapshot çalışma kodu değişince değişmez. Audio payload receipt içinde çoğaltılmaz, hash'i kullanılır. API medya/code eşleşmesi için kriptografik üçüncü taraf doğrulama iddia etmez; medya yerel istemcinin render çıktısıdır.

Export yalnız validated event batch'i trusted renderer'a verir; generated code ana UI/backend üzerinde çalışmaz. Renderer 44.1 kHz stereo PCM16, mevcut studio güvenlik eğrisi ve iki uçta 5 ms fade uygular. Export post-safety dosyadır; pre-limiter health veya insan dinleme PASS sayılmaz. Efekt kuyruğu loop sonunda kesilir; kısa edge fade ritmik/müzikal loop kalitesini garanti etmez.

## Açık devam işleri

- 1/2/4/8 ölçülük kısa loop ve one-shot için ana 30–90 saniye validation sözleşmesini gevşetmeyen ayrı sample süresi protokolü.
- Dalga biçimi üzerinde kırpma/fade düzenleme; sürümlü türetilmiş WAV kaydı.
- Ana parçayla eşzamanlı, ölçüye senkron WAV audition/import; bu sürüm yalnız kaynak motifini öneri yoluyla uyarlar.
- Harici veya yerel audio modelini gerçek kalite/maliyet/donanım/lisans ölçümüyle seçmek; yeni API/auth/provider fallback yok.
- Safari offline render ve playback, gerçek Codex sample kalite testi, insan dinlemesi.
