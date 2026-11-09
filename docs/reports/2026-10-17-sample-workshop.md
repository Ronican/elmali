# Sample Atölyesi ve kütüphane

Başlangıç: `codex/panel-resize` / `f5b0ce0`, temiz checkout. Kullanıcının mevcut geliştirmelerinin devamı; başka dal/push/provider/model/dependency eklenmedi. Solo çalışma; aktif worker/dispatch yok.

## Davranış

Atölye ayrı sample projesinde mevcut Codex/RAG/Strudel generation akışını kullanır. Ana draft önce flush edilir ve korunur. Kabul edilen kod, kütüphaneye kaydet ile izole worker/frame doğrulamasından ve gerçek OfflineAudioContext render'ından geçer. WAV, source snapshot, name/kind, gerçek tempo/ölçü/süre, waveform ve engine/sample sürümleri SQLite içinde atomik saklanır. PCM16/44.1kHz/stereo dosya ve kaynak kod reload sonrası korunur. Kod-only API snapshot da desteklenir; UI her yeni kayıtta WAV üretir.

Dinle gerçek saklanan WAV'ı açar; shared Web Lock/Stop/pagehide/volume korunur. Kaynak kod yeni projede düzenlenebilir; seçili parçaya uyarlama normal model önerisi/kabul akışıdır. Ana orkestraya WAV import veya eşzamanlı audition değildir. Harici ses modeli henüz yok. UI arama, tür filtresi, yenile, waveform, gerçek süre/BPM, WAV indirme sunar.

## RED / keşif / düzeltmeler

- `npm test -- server/samples.test.ts`: iki beklenen assertion RED: POST stub501 yerine201 kayıt ve400 invalid metadata bekleniyordu. Schema v4/transaction/receipt implementasyonu sonrası GREEN.
- Kurulu @strudel/webaudio offline render ve superdough context setter kodu incelendi. Generated code yine worker'da değerlendirilir; yalnız bounded validated event batch offline trusted synth'e ulaşır. Yeni framework/provider veya ağ yetkisi yok.
- `npm test -- src/audio/wav.test.ts`: sessiz PCM için beklenen `SILENT_SAMPLE` yoktu; gerçek assertion RED. Finite/peak kontrolü sonrası 2/2 GREEN. Güvenlik eğrisi ve 5ms uç fade PCM export'a uygulanır; health/listening PASS iddia edilmez.
- İlk browser locator select option metnini de erişilebilir ada katıyordu; tür alanı açık aria-label aldı.
- Çok MB WAV üzerinde deep object equality test süresini aştı; byte equality `Buffer.equals` ile aynı semantik sonuç doğrulandı, timeout yükseltilmedi.
- İlk geniş browser28/30: ek sarmalayıcı flex alanını bozarak mobil/masaüstü hızlı onayı transport altına itti. `display:contents`, mobil min-height ve sample-panel override düzeltildi; hedef7/7 geçti.
- İlk tam unit sandbox içinde localhost EPERM ile başarısızdı; ortam hatası RED/PASS sayılmadı. Yetkili localhost koşusunda672/673; mevcut evaluation fixture'ın1000ms wall sınırı yük altında bir senaryoda doldu. İzole67-test tekrarında farklı bir negatif kontrol satırı yine1000ms sınırına takıldı (66/67). Negatif kontrol matrisi gecikme testi olmadığı için yalnız o matrise requestMs4000 verildi; ayrı deadline testi80ms olarak korundu. Ürün Fast60s/Standard180s ve gerçek evaluation default süreleri değişmedi. Son tam tekrar aşağıda.
- v3→v4 pre-migration backup, reopen, zorlanmış migration rollback ve ayrı hedefe WAV byte-exact backup/restore test edildi. Schema testlerinin güncel version beklentileri4, future-version rejection5 oldu.

## Son doğrulama

- `ELMALI_TEST_PORT=4327 npm test -- --no-file-parallelism`: **673/673**,45 dosya,78.95s.
- `ELMALI_TEST_PORT=4326 ELMALI_UI_AUDIO=1 npm run test:e2e -- tests/sample-workshop.spec.ts tests/studio.spec.ts tests/live-editing.spec.ts tests/quick-approval.spec.ts tests/clarification.spec.ts`: **31/31**,53.9s.
- `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: geçti. Build mevcut >500kB chunk uyarısını koruyor.
- Normal dev sunucu26270 ile4310'da yeniden açıldı; `/api/health`200 `{ok:true}`. Yeniden başlatmadan önce aktif üretim sayısı0 doğrulandı. Normal startup schema4 ve pre-migration-v3 backup varlığı doğrulandı; kullanıcı verisi fixture yapılmadı.
- Ham başarılı unit/browser logları [evaluation dizininde](../evaluation/2026-10-17/sample-workshop/). UI screenshot `/tmp/elmali-sample-library.png` incelendi; dar ekran taşması ve hızlı onay konumu otomasyonda kontrol edildi.

 Testler fixture provider kullanır; gerçek Codex çağrısı ve kullanıcı DB'siyle test yapılmadı. Browser testleri gerçek Chromium offline ses dosyası, bundled percussion, PCM peak/duration, lock/Stop/reload, ayrı proje ve proposal kabulünü kapsar. Safari ve insan dinlemesi ölçülmedi.

## Açık sınırlar

[Sözleşme](../../SPEC-sample-workshop.md): kısa one-shot/1–8 ölçü, waveform kırpma, senkron WAV import ve harici/yerel audio model karşılaştırması açık. Render sonundaki efekt kuyruğu kesilir; 5ms fade iyi müzikal loop garantisi değildir. Renderer ses varlığını doğrular, kullanıcı beğenisini doğrulamaz. WAV kütüphanesi disk kullanır; büyüyen kütüphane için pagination/storage bakım işi ayrı. T15.3 açık.
