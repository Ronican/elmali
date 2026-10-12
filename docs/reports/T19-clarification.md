# T19 — Birlikte beste için kısa sorular

12 Ekim 2026; base `8d96a1f`, `feature/studio-experience`. Yeni bağımlılık veya API endpoint'i yok. Ürün model/efor/bütçesi değişmedi.

Modelin yapılandırılmış yanıtı kod adayı veya tek tur açıklayıcı soru olabilir. En fazla üç soru, her birinde iki–dört gündelik seçenek; serbest yanıt mevcut input komutundan gider. Açık istek/hedefli edit soru gerektirmez. Yanıt kalıcı konuşmaya ve yeniden kurulan brief/retrieval'a girer; aynı provider thread'i yeni turla devam eder. İlk kod snapshot'ı korunur, aradaki manuel edit öneriyi stale yapar. Kaydetme/çalma yine kullanıcı eylemidir.

Waiting-input mevcut saat ve timeout mekanizmasını kullanır. Yanıtsız süre etkin bütçeden düşmez; yanıttan sonra kalan süre devam eder. Terminal run canlanmaz, aynı commandId ikinci üretim açmaz, tamamlanmış soru turunun geç input/delta/completion olayları yeni turu sahiplenemez. Provider hata ve native budget olaylarının mevcut davranışı korunur.

## Doğrulama

- RED: `ELMALI_TEST_PORT=4325 npm test -- tests/clarification.test.ts` ilk 5 testin tamamı `running` yerine `waiting_input` beklentisinde kaldı. Yeni geç-olay senaryosu ayrıca eski sorunun yeniden açıldığını gösterdi.
- GREEN: clarification, runs-http, orchestrator ve studio-test-host toplam **77/77**; gerçek geçici SQLite/HTTP, provider fixture. Bekleme bütçesi, retry, stale taslak, iptal, schema sınırları ve ikinci soru turu kapsandı.
- Typecheck/lint geçti. Browser/bütünleşik kanıt [validation](../validation.md) içinde tamamlanır.
- İlk Chromium denemesinde datalist alanının rolü `combobox` olduğundan test seçicisi etikete düzeltildi. Sonraki deneme gerçek istemci hatasını yakaladı: retry kaydının yerel `id` alanı input HTTP gövdesine sızıyor, sunucu şeması yanıtı reddediyordu. İstemci yalnız sözleşmedeki üç alanı gönderir; bu mevcut native soru yanıtlarını da düzeltir.
- Reload sonrası eski runtime lease'ine giden kod kontrolü ayrıca yakalandı. Yanıt komutu isteğe bağlı güncel `runtimeId` taşır; sunucu aynı yerel oturumun sahipliğini kontrol eder. Yabancı lease 403 ile reddedilir; eski kontrolün yetkisi taşınmaz. Retry aynı runtime/command receipt'ini korur.
- Son hedef koşu: clarification/run HTTP/project-state **86/86**, typecheck/lint/build geçti. `ELMALI_TEST_PORT=4325 npm run test:e2e -- tests/clarification.spec.ts` **1/1 Chromium, 2.4s**: reload, serbest yanıt, aynı thread/yeni turn, yeni lease üzerinde runtime PASS, değişmeyen draft ve sessiz transport.

Gerçek Codex çağrısı yapılmadı. Modelin uygun anda soru seçme sıklığı, yanıt kalitesi ve canlı structured-output davranışı fixture başarısından türetilmez. İnsan dinlemesi ve T15 Fast/Deep House kabul boşlukları açık kalır.
