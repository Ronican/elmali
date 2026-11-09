# Canlı düzenleme ve dört ölçülük geçiş — 14 Ekim 2026

Başlangıç: `codex/panel-resize`, `f5f9cdc`; güncel yerel main/origin-main tabanı `3f7d736`, önceki panel ve onay geliştirmeleri korunarak devam edildi. Kullanıcı açıkça canlı düzenleme modu ve dört ölçü seçti. Push yapılmadı.

## Davranış ve sınırlar

- Varsayılan kapalı, Play sonrası açılabilir; yalnız bu sekmenin başarılı generate yanıtıyla sahiplenilen yeni run'lar otomatik kontrolden/kabulden geçer. Mod açılırken var olan öneriler/run'lar dahil edilmez.
- Aday tam snapshot olarak prepare edilir. Stale baz, değişmiş aday, belirsiz kayıt, Stop/epoch/proje/mod değişikliği geç sonucun müziğe uygulanmasını engeller. Kabul mevcut transaction/receipt yoludur; ses uygulaması ayrı adımdır.
- Aynı BPM: eski clock'un ölçü sınırında başlayıp dört ölçüde tamamlanan doğrusal, tamamlayıcı kaynak kazancı crossfade'i. Tek scheduler; mevcut ve yeni synth/sample kaynakları AudioParam rampasına girer. Efekt kuyrukları doğal olarak söner. Fade sırasında sağlık yeni adaya atfedilmez; yeni ölçüm penceresi fade sonunda başlar.
- Stop bütün sesi ve fade'i kapatır. Stop/preview/proje değişimi/reload modu kapatır. Devam eden fade'e yeni Apply reddedilir; yeni canlı istek mevcut fade bittikten sonra işlenebilir.
- **Farklı BPM otomatik uygulanmaz.** Tempo rampası, enstrüman kimliğiyle sıralı orkestrasyon ve yoğun polifoni için dinleme değerlendirmesi açıktır. Bu dilim bütün sürümler arasında crossfade yapar. Rahatsız etmeyen müzikal sonuç yalnız teknik ölçümden garanti edilmez.
- Gerçek model çağrısı yapılmadı. Model bütçesi/auth, corpus, Strudel skill veya sample manifest değiştirilmedi. Yeni ses bankası eklenmedi. [Envanter](2026-10-14-instrument-inventory.md).

## Kaynaklar

`src/live-editing.ts`: opt-in ve istek sahipliği; `src/project-state.ts`: başarılı yerel run kimliği bildirimi; `src/App.tsx`, `src/styles.css`, `src/transport-panel.tsx`: seçenek/durum/erişilebilirlik; `src/transport.ts`, `src/audio/controller.ts`: tipli transitionBars; `src/audio/frame.ts`, `src/audio/crossfade.ts`: clock ve kaynak rampası. SPEC/contracts/README ve task devam kayıtları güncellendi. Yeni bağımlılık/skill kurulmadı; bu dilim RAG içeriği genişletmiyor.

## Doğrulama kaydı

- RED `npm test -- src/audio/crossfade.test.ts`: çağrılabilir stub üzerinde başlangıç incoming gain 0 yerine 1 assertion'ı başarısız. GREEN: hedef test geçti.
- `ELMALI_TEST_PORT=4327 npm test -- --no-file-parallelism`: **579/579**, 40 dosya PASS (bu çalışmadaki yeni koşu).
- İlk geniş browser: `ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/audio-smoke.spec.ts tests/live-editing.spec.ts tests/quick-approval.spec.ts tests/studio-design.spec.ts tests/panel-resize.spec.ts`: **47 PASS / 1 FAIL**. Kompakt yükseklikte klavye odaklı starter 0.39 px kırpıldı; focus scroll-margin eklendi. Bu koşuda tüm orijinal tariflerin gerçek runtime/sağlık testi de PASS; insan dinlemesi değildir.
- İkinci bağımsız RED: `ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'sample first prepared'`: yeni yüklenen kick erken peak 0.1415, beklenen <0.1061. Sebep prepare'ın kick kaydını kazanç wrapper'ı dışında yenilemesi. Ortak wrapper prepare ve play tarafından kullanıldı; ended kaynaklar sahiplik kümesinden temizlenir.
- Son hedef unit: `npm test -- src/audio/crossfade.test.ts src/transport.test.ts src/project-state.test.ts tests/audio-bridge.test.ts`: **35/35 PASS**.
- Son birleşik browser: `ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/audio-smoke.spec.ts tests/live-editing.spec.ts tests/quick-approval.spec.ts tests/studio-design.spec.ts tests/panel-resize.spec.ts --grep-invert 'T09 every original recipe'`: **48/48 PASS** (1.9 dakika). Kick rampası ve kompakt klavye testleri artık PASS. Aynı çalışmada daha önce geçmiş 2.8 dakikalık tüm tarif koşusu tekrar edilmedi; onun kanıtı ilk geniş koşuya aittir.
- Son `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: PASS. Build mevcut 500 kB chunk uyarısını veriyor.
- Test fixture sunucusu koşu sonunda kapandı; kullanıcı uygulaması durdurulmadı.

Fixture port 4326 tek Chromium worker/ses sahibi; unit port 4327 ayrı geçici veri. Kullanıcı DB/auth kullanılmadı. Önceki failure kayıtları sonraki PASS ile silinmedi. T15.3/insan dinlemesi açık kaldı.
