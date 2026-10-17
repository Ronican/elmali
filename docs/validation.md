# Entegrasyon ve gerçek deney kanıtı

12 Ekim 2026. Yeni T16–T19 entegrasyon kanıtı aşağıdadır; tam v1 kabulü T15.3 nedeniyle açık. Ürün ilerlemesi [todo](../tasks/todo.md), Orca lifecycle/commit eşlemesi [orchestration](orchestration.md) içindedir.

## 12 Ekim — Studio experience

Kaynak `825e34a22ce1ce8601fa2ea22e98e4a028688709`, branch `feature/studio-experience`. Yeni kanıt önceki 11 Ekim değerlendirmesini değiştirmez.

- `ELMALI_TEST_PORT=4325 npm test -- --no-file-parallelism` → **578/578, 39 dosya, 57.10s**; [ham log](evaluation/2026-10-12/root-unit.log). Önceki root koşusu 570/571 idi: `server/app.test.ts` eski `elmali-strudel-v1` metnini bekliyordu. `9e0890e` gerçek composition context içindeki v2 ve 64 karakter SHA'yı doğrular; [ilk failure](evaluation/2026-10-12/root-unit-initial.log) korunur.
- `npm run typecheck`, `npm run lint`, `npm run build` geçti. Yeni bağımlılık/migration yok. Build mevcut >500 kB client-chunk uyarısını korur (711.23 kB, gzip 233.86 kB); bu performansın ölçüldüğü iddiası değildir.
- `TMPDIR=/tmp/elmali-root-final-testtmp ELMALI_TEST_PORT=4325 ELMALI_UI_AUDIO=1 npm run test:e2e` → **70/70 Chromium, 5.1 dakika**, exit 0; [ham log](evaluation/2026-10-12/root-e2e.log). Gerçek browser/ses, FixtureProvider; 25 tarifin tamamı aynı koşuda geçti. `ELMALI_RECORD_AUDIO_EVIDENCE` kullanılmadı, paketlenmiş tarihsel artifact'ler yeniden yazılmadı. Gerçek ürün Codex çağrısı başlatılmadı. Evaluation fixture'ındaki Vite public-manifest import uyarıları logda korunur; assertion failure yok.

**T16 ses:** [rapor](reports/T16-audio-output.md). Varsayılan %50 seviyede sessiz/normal sinüs fixture'ları önceki sürüme göre yaklaşık +9.5/+9.7 dB dijital çıkış verir. Root quiet peak 0.01349478, normal 0.10962462; aşırı kaynak sinyali hâlâ clipping hatası verirken ana çıkış peak 0.799062 altında kalır. Mute/Stop ve pre-safety sağlık ölçümü korunur. Bu LUFS, hoparlör kalibrasyonu veya diğer uygulamalarla dinleme karşılaştırması değildir.

**T17 bilgi:** [rapor](reports/T17-musical-knowledge.md). 28 tür kartı, 36 birleştirilmiş kaynak, 25 özgün CC0 tarif; bunlar 22 tür ID'sini örnekler, her tür için dinleme onayı değildir. Yirmi yeni tarifin exact hash/engine/sample/epoch ve ≥4s pre-safety sağlık artifact'leri incelenerek pakete alındı. Skill + en fazla iki odaklı armoni/groove/tını/capability referansı, altı kart/üç tarif bütçesiyle bağlama girer. Tüm resmi Strudel capability aileleri haritalandı; dış runtime API'leri açılmadı. İnsan beğenisi, bütün loop gelişimi ve yeni bağlamla canlı üretim ölçülmedi.

**T18 UI:** [rapor](reports/T18-studio-design.md). UI UX Pro Max 2.15.0 ve Impeccable 4.5.2 gerçek upstream skill'leri uygulandı. Chat→öneri→kabul→Play/Uygula ayrımı, mobil paneller, kalıcı Stop/ses kontrolü, okunur editör, düzenlenebilir başlangıçlar ve açık soru seçenekleri eklendi. 320/375/768/1440 px, odak, kontrast, IME ve reduced-motion kontrolleri raporda; VoiceOver/fiziksel mobil klavye kontrol edilmedi.

**T19 sorular:** [rapor](reports/T19-clarification.md). Tek tur, 1–3 gündelik soru, seçenek/serbest yanıt; açık istekler doğrudan ilerler. “Sen seç / Beni şaşırt” kalıcı profil oluşturmaz. Aynı thread/yeni turn, reload sonrası sahipli güncel validation lease'i, idempotent input retry, stale draft, iptal/geç olay ve bekleme bütçesi doğrulanır. Canlı modelin soru seçimi/yanıt kalitesi fixture sonucundan türetilmez.

Fixture kapanış regression'ı process-group SIGTERM ile yakalanıp `f5291cd` içinde düzeltildi; yalnız sahipli geçici dizin temizlenir. Bu oturum 4310 kullanıcı uygulamasını durdurmadı, kullanıcı DB/auth dosyalarını fixture yapmadı; `check:lifecycle`/`check:sqlite` yeniden çalıştırılmadı. Orca üç task/dispatch completed ve üç resource released; [runtime](evaluation/2026-10-12/root-orca-final.json), [task](evaluation/2026-10-12/root-orca-tasks-final.json). Push yok.

Birleşik koşu sonrası kaydedilmiş Playwright/server/browser PID'leri `92662,92663,92664,92696,92707` yok; 4322/4323/4324/4325/4318 üzerinde listener yok. İzole TMPDIR altında fixture DB veya Chromium profile dizini kalmadı. Kullanıcının 4310 uygulaması yeni backend'i yüklemek için yeniden başlatılmalı; bu oturum onu durdurmadı.

**Açık kabul:** T15.3/Fast 60s başarısızlıkları, Deep House gerçek üretim kanıtı ve insan dinlemesi açık. Teknik veri/skill genişlemesi bu sonuçları geriye dönük PASS yapmaz.

## 11 Ekim — Önceki entegrasyon sonucu

Ürün/test kaynağı021136d üzerinde542/542 (38dosya,21.69s), typecheck/lint/build geçti. Son tam `ELMALI_TEST_PORT=4310 ELMALI_UI_AUDIO=1 npm run test:e2e` → **59/59 Chromium,3.2dk**, [ham log](evaluation/2026-10-11/root-final-e2e.log). Model fixture, ses gerçek; normal suite gerçek Codex çağırmaz. Son kanıt commit'leri bb7a96a/6fce476 → root820672e/214661f; source/test diff değişmedi, yeni artifact'lerle lint geçti.

Gerçek T15 toplam33generation isteği: eski cohort2, corrected cohort27, ayrı supplemental4. Corrected40 planlı faz **13passed/14failed/13blocked** olarak korunur; hepsi yapılmış veya başarılı sayılmaz. Dört ek çağrı geçti. Birleşik teknik kanıt9/10Standard tür çiftini kapsar; Fast10initial60s bütçede, Deep initial180s bütçede başarısız. Başarılı ana Standard fazlar40.545–180.001s aktif, medyan104.159s (yalnız13başarılı faz). Bütçeler/model/efor değişmedi. [Detaylı rapor](reports/T15-real-evaluation.md) gerçek Run/commit/clock/task kimliklerini içerir.

Gerçek Dub chat→diff→Accept all→Uygula51.ölçü→Stop→sessiz reload geçti; kabulv2 hash'i ile çalan snapshot ayrımı gözlendi. Eski Dub initial child'ının iptal acknowledgment'ı olay geçmişinde eksik; fiziksel süreç kapanışı bunu geriye dönük kanıtlamaz. Yeni lifecycle/ordering düzeltmeleri testli; eski kayıt değiştirilmedi. Per-run model/efor metadata'sı, bütün loop insan dinlemesi/estetik kalite ve bazı geç bölüm sesleri ölçülmedi. G01hook pozitif-kontrol duyarlılığı/canlı kota-logout, OS heap containment/Chromium dışı motor ve akustik cihaz gecikmesi aşağıdaki kapı sınırlarıdır.

Orca25task/dispatch completed,25resource released; [runtime kaydı](evaluation/2026-10-11/root-orca-final.json), [task kaydı](evaluation/2026-10-11/root-orca-tasks-final.json). Branch/worktree/transcript korunur; push/yayın yok.140artifact SHA256 root'ta doğrulandı. Üç sentetik SQLite snapshot yerel olarak korundu, Git'e eklenmedi; final snapshot SHA256 `36bb45292aa70e3a0a787ed225ee1c9b9e3e630a6e409cac3fcb348014d6b6d7`.

[Dinleme talimatları](evaluation/2026-10-11/LISTENING.md) mevcut sentetik çalışma DB'sini kullanır. Geçici çalışma dizini ileride silinirse, repository içindeki kalıcı snapshot'tan **yeni boş** bir dizine README backup/restore yöntemiyle kopya aç: `docs/evaluation/2026-10-11/final/elmali.sqlite`. Kanıt snapshot'ını doğrudan çalışma DB'si yapma. İnsan dinlemesi istenen30–90s formu ve korunacak katmanları kapsamalı;4s sağlık penceresi tam dinleme değildir.

## Tarihsel checkpoint'ler

Aşağıdaki sonuçlar kendi commit ve zamanındaki durumu korur; güncel sonuç üsttedir.

Güncel kaynak `021136d`: **542/542 test (38 dosya,21.69s)** ve typecheck/lint/build geçti. [Native deadline sırası](reports/T13-native-deadline-fix.md) global saatten önce gelen provider bütçe hatasının doğrulanmış adayı kaybetmesini düzeltir; beş expiry kaynağı, invalidated aday, auth/rate/provider ayrımı, duplicate/geç olay ve gerçek SQLite yeniden açılışı test edildi. Son28 Chromium sonucu aşağıdaki b03bc94 checkpoint'ine aittir; sonraki kod farkı backend bütçe kararı ve tek Türkçe UI açıklamasıdır. Aynı ürün/test kaynağına sahip worker `fcc936d` ile gerçek T15 değerlendirmesi15:30 UTC'de devam etti; önceki başarısız kayıtlar korunur. Aşağıdaki eski commit'li sonuçlar tarihsel checkpoint'lerdir.

Önceki birleşmiş kaynak `b03bc94`: **524/524 test (38 dosya,21.66s)**, typecheck/lint/build ve **Chromium28/28 (44.9s)** geçti. Test kümesi harness4, recovery6, studio18; yedi studio akışı gerçek Web Audio, model fixture. Gerçek değerlendirmede bulunan boş satır/full-document karşılaştırması, child iptalinin completed gösterilmesi ve PREPARE_ONLY inceleme bağlamı düzeltildi. Root ilgili91 testi ayrıca6.98s'de geçirdi. T15 kalan Standard istekleri bu kaynakla devam eder; önceki sonuçlar aşağıda tarihsel olarak korunur.

Önceki kaynak `04e9849`: **515/515 test (38 dosya,21.06s)**, typecheck/lint/build geçti. T15'in gerçek config keşfinde katalog varsayılanının yapılandırılmış modeli ezmesi düzeltildi; resmi sıfır-turn start artık config ile aynı Astra/xhigh döndürür. Boş thread'e ek resume girişimi başarısız kaydedildi, gerçek resume başarısı sayılmaz. [T15 raporu](reports/T15-real-evaluation.md) eski iki başarısız cohort çağrısını ve config RED/GREEN kanıtını korur. Düzeltilmiş kaynakla yeni40-faz cohort14:19:56'da başladı; ilk iki Fast başlangıcı da60s budget timeout verdi. Teknik/müzikal kabul tamamlanmış değildir.

Önceki entegrasyon `995eab8`: **508/508 unit/HTTP/SQLite test (38 dosya, 20.45s)**, typecheck/lint/build geçti. Son restore guard değişiminden sonra **recovery Chromium 6/6 (10.5s)**; kayıp restore yanıtında aday editörü salt okunur kalır, aynı command receipt'i alınır ve sonraki aday değişimi reload'da korunur. Kaynak31c6c6c → root995eab8; ilk restore23081f0 ve kaynak kanıtı318e11a da birleşimdedir. T15 canlı ağacı9536132 ile üretim/test dosyaları Git diff üzerinden aynıdır. Aşağıdaki önceki checkpoint'ler kendi kapsam ve tarihsel sonuçlarını korur.

T15 canlı değerlendirme başladı: ilk iki Fast başlangıcı60s aktif bütçede zaman aşımına uğradı; öneri/çalma yok. Başarısız kayıtlar korunur, bağlı edit yapılmış sayılmaz. Final SQLite foreground kilitleri ve sahipli süreç/port/lock temizliği doğrulandı. Kalan değerlendirme devam ediyor;40 başarı veya müzikal kalite iddiası yok.

| Kapı | Gerçek kanıt | Sınır |
|---|---|---|
| G01 | [Codex0.162.1](experiments/G01-codex-0.162.1.md): ChatGPT auth, streaming, resume, araç izolasyonu, native iptal; [T05](reports/T05-backend.md): gerçek ürün HTTP/SQLite önerisi. | Canlı kota/logout ve hook pozitif-kontrol duyarlılığı ölçülmedi; API fallback yok. |
| G02 | [Ses izolasyonu](experiments/G02-audio-isolation.md): opaque iframe + sonlandırılabilir eval Worker, gerçek örnek/sample, sonsuz döngüde UI/Stop, sahte mesaj ve ağ saldırıları. | OS heap kotası/containment ve Chromium dışı motorlar kanıtlanmadı. |
| G03 | [Ses saati](experiments/G03-audio-clock.md):120→128 BPM, gerçek ölçü sınırı, kaçırılan sınır, Stop ve efekt kuyrukları; T07 gerçek-clock acknowledgment düzeltmesi. Root6405ae9'da son17ms ikinci Uygula eski planlanmış notaları iptal edip aynı ölçüye geçti; geçmiş sınır sonraki güvenli ölçüye ertelendi. | Akustik cihaz gecikmesi ve dinleme beğenisi ölçülmedi. |
| G04 | [Alt thread lifecycle](experiments/G04-codex-threads.md): gerçek provider thread/turn IDs, iki child started/completed-interrupted, start-ack iptal yarışı düzeltildi. Ürün Fast/Standard bütçe ve child bağlantısı e68e31f'de entegre edildi; T13 gerçek child interruption ve cleanup sonrası foreground release'i doğruladı. | T15'in toplu üretim/edit kabulü sürüyor; gizli native child kontrolü iddiası yok. |

Önceki root checkpoint6405ae9: `npm test && npm run typecheck && npm run lint && npm run build && npm run test:e2e -- tests/audio-smoke.spec.ts` zinciri exit0; gerçek ses Chromium26/26,2.9dakika. Ayrı root7fa43a2 checkpoint'inde bootstrap/editor/recovery/studio17/17 Chromium19.6s geçti. Sayılar ayrı suite sonuçlarıdır. Sonraki üretim entegrasyonu bu checkpoint'e dahil değildir.

T14 gerçek pre-safety ses penceresi: sessizlik peak/RMS0/0; normal sinüs0.072/0.032;16 square synth3.604/1.483. Sessizlik/clipping ayrı başarısız, final volume0 iken kaynak clipping'i gizlenmiyor. Eşik ve süreler [T14 raporunda](reports/T14-audio-health-preview.md). Ölçüm tek pencereye aittir, bütün parçanın estetik onayı değildir.

Önceki root c82427c: kaynaklı üretim/child bütçeleri, chat/diff/transport, süreli revision ve assignment API/UI bağlantısı entegre. `ELMALI_TEST_PORT=4310 npm test -- --no-file-parallelism` →447/447 (37 dosya,17.47s); typecheck/lint/build geçti. Önceki aynı UI/audio kodunda `ELMALI_TEST_PORT=4310 ELMALI_UI_AUDIO=1 npm run test:e2e` →56/56 Chromium,3.4dakika; son backend sonrası `-- tests/studio.spec.ts` →18/18,29.3s. Bu suite'ler gerçek tarayıcı/ses ve fixture model kullanır; gerçek40 Codex isteğin yerine geçmez.

Bekleyen kabul işleri: iki modda10 gerçek istek/edit çifti ve kullanıcı dinleme paketi. Bunlar henüz tamamlandı sayılmaz. R02-R dar yeniden inceleme128/128 hedef test ve özgün SQLite reproducer ile tüm Required bulguları kapattı; gerçek deneme yetkisi13:57 UTC'de T15 worker'ına verildi. Sessiz runtime/evaluation bağlantısı, Stop ve birleşmiş E01–E11 browser senaryoları yukarıdaki koşularda geçti.

R02 kaynak kalıcılığı bulgusu318e11a → root3fbf77f ile kapandı: önce açılamayan discovery kaynağının sonraki başarılı açılışı aynı ID/URL için atomik olarak kaydedilir. Root32/32 hedef test, typecheck/lint; bağımsız R02-R56/56 knowledge/research/orchestrator testi geçti. Stale/rejected/trusted/farklı kanıtın üzerine yazılmaz; gerçek SQLite rollback ve yeniden açılış test edildi. Restore retry sırasında aday editörün açık kalmasına ilişkin ek P1'in kapanışı üstteki995eab8 kanıtındadır.

## Kabul senaryoları ve kanıt yolları

Başlangıç commit'i9ebdee1 ile güncel SPEC dosyalarının statik ID karşılaştırması:41 modül gereksinimi korunuyor, eklenen/silinen ID yok; T01–T15 üst görevleri korunuyor. Aşağıdaki gruplar bütün modül ID'lerini açık yazar. Bu eşleme test sonucu veya henüz açık gerçek kabulün yerine geçmez.

| Gereksinimler | Görev ve temel kanıt |
|---|---|
| PRJ-01, PRJ-02, PRJ-03, PRJ-04, PRJ-05, PRJ-06, PRJ-07 | T04–T08; store/proposals/project-state testleri, recovery/studio Chromium, R02-R veri kaybı regression'ları |
| AUD-01, AUD-02, AUD-03, AUD-04, AUD-05, AUD-06, AUD-07, AUD-08, AUD-09 | T03/T07/T09/T14; G02/G03, audio-smoke ve studio gerçek Web Audio testleri |
| KNW-01, KNW-02, KNW-03, KNW-04, KNW-05, KNW-06, KNW-07, KNW-08 | T09–T12; retrieval/knowledge/preferences/research/Strudel örnek testleri; T15 tür ve dinleme değerlendirmesi açık |
| AGT-01, AGT-02, AGT-03, AGT-04, AGT-05, AGT-06, AGT-07, AGT-08, AGT-09 | T02/T05/T11/T13; G01/G04, Codex transport/provider fixture'ları, gerçek HTTP/SSE/SQLite, T13 gerçek run ve T15 ölçümleri |
| UI-01, UI-02, UI-03, UI-04, UI-05, UI-06, UI-07, UI-08 | T06–T08/T13–T15; editor/recovery/studio Chromium ve project-state testleri; T15 kabul açık |

Bu tablo testlerin yerini gösterir; canlı değerlendirme sonucunun yerine geçmez. Güncel unit/sınır testleri üstteki542 testlik root koşusuna dahildir. Gerçek model, gerçek ses ve fixture kanıtları ayrı tutulur.

| Senaryo | Otomatik davranış kontrolü | Gerçek deney / kalan kabul |
|---|---|---|
| E01 abonelik/protokol | `tests/codex-transport.test.ts`, `tests/codex-provider.test.ts`, run HTTP izin/hata testleri | G01/T05; canlı kota/logout denenmedi |
| E02 motor/izolasyon | `tests/audio-smoke.spec.ts`, `tests/strudel-examples.test.ts` | G02; OS heap sınırı ölçülmedi |
| E03 manuel edit/stale | `src/project-state.test.ts`, `tests/studio.spec.ts` | Root56/56 ve son backend sonrası18/18 |
| E04 kısmi karar/idempotency | `server/proposals.test.ts`, `tests/studio.spec.ts` | A ret/B kabul/reload; A kabul/reload/B kabul; hatalı aday kalıcılığı |
| E05 Uygula/Stop/ses sahibi | `src/transport.test.ts`, `tests/audio-smoke.spec.ts`, `tests/studio.spec.ts` | G03 gerçek ses saati; root56/56 ve18/18 |
| E06 crash/reload/restore | `server/app.test.ts`, `server/store.test.ts`, `tests/runs-http.test.ts`, `tests/recovery.spec.ts` | Gerçek SQLite yeniden açılışı, HTTP/SSE reconnect; reload otomatik üretim/ses yok |
| E07 kaynak/tarif kapsamı | `server/retrieval.test.ts`, `server/compose.test.ts`, `tests/strudel-examples.test.ts` |12 Ekim: 28 tür kartı/25 motorla doğrulanmış tarif; müzikal kalite genellenmez |
| E08 bilgi/tercih güveni | `server/knowledge.test.ts`, `server/preferences.test.ts`, `server/research.test.ts` | Köken/karantina/version/injection; model eğitimi iddiası yok |
| E09 bütçe/alt görev/iptal | `server/runs.test.ts`, `server/orchestrator.test.ts`, `tests/runs-http.test.ts` | G04; T13 üç ürün run'ı ve gerçek child interruption |
| E10 sağlık/preview | `tests/audio-analysis.test.ts`, `tests/audio-smoke.spec.ts`, `tests/studio.spec.ts` | Gerçek pre-safety ses ölçümü; dinleme pending |
| E11 Türkçe uçtan uca | `tests/bootstrap.spec.ts`, `tests/editor.spec.ts`, `tests/recovery.spec.ts`, `tests/studio.spec.ts` | Birleşmiş UI suite geçti;40 planlı değerlendirme fazının gerçek sonuçları T15'te kaydediliyor |

## 12:34–12:36 UTC entegrasyon hatası

UI checkpoint6571d85 sonrası `npm run test:e2e -- tests/bootstrap.spec.ts tests/editor.spec.ts tests/recovery.spec.ts tests/studio.spec.ts` yanlış launcher varsayılanını ortaya çıkardı: fixture yalnız `ELMALI_STUDIO_FIXTURE=1` ile seçildiği için normal suite gerçek resmi Codex sağlayıcısına bağlandı. Sonuç10 passed/7 failed,2.2 dakika; fixture beklenen kodu gerçek modelden beklemek doğru test değildir.

Geçici test SQLite'ından7 gerçek run başlangıcı gözlendi: yakalama anında2 completed,4 cancelled,1 running. Kullanıcının gerçek veri dizini kullanılmadı. Süreç normal suite sonunda teardown yaptı; koordinatörün SIGINT girişiminden önce PID çıkmıştı. Sonrasında test PID'leri ve4310 listener yoktu. Son run'ın native terminal bildirimi ayrıca yakalanmadı; maliyet/token miktarı ölçülmedi, başarılı smoke diye sayılmıyor. Düzeltme89f947a→root7fa43a2: normal E2E launcher koşulsuz fixture kullanır. Spawn edilmiş host ve PATH içindeki inert codex detector regression'ı RED→GREEN, root1/1 geçti; gerçek çağrılar ayrı pozitif opt-in ile kalır.

## R01 bulgularının çözümü

Bağımsız [R01 review](reports/R01-foundation-review.md) iki gerçek hata üretti. Play sırasında yeni prepare'ın seçilen snapshot'ı değiştirmesi011a9a5→root6405ae9 ile düzeltildi; gerçek Chromium eşzamanlı prepare/startup testi ve kayıp Play cevabında Stop testi26/26 içinde geçti. Eşleşen malformed RPC error'ın promise'ini sahipsiz bırakması636cade→roota69f49f ile düzeltildi; root21/21 transport/provider fixture testi geçti. [Düzeltme raporu](reports/R01-codex-fix.md) sahte saatte null/array/primitive hataların bütün bekleyenleri kapatıp timer bırakmadığını kaydeder. Bu Codex düzeltmesi için gerçek model çağrısı gerekmedi.

## 17 Ekim 2026 — Sample Atölyesi

Ayrı üretim projesi, yerel source+WAV kütüphanesi, v4 migration ve offline render için [yeni rapor](reports/2026-10-17-sample-workshop.md). Bu dilim gerçek Codex kalite değerlendirmesi veya Safari/audio insan dinleme kabulünü kapatmaz.
