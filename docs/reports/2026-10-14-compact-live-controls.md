# Kompakt canlı düzenleme kontrolü

Kaynak başlangıcı: 30535b3; dal codex/panel-resize.

Sohbet üstündeki canlı düzenleme kutusu ses kontrollerine taşındı. Açıklama varsayılan kapalı, klavyeyle erişilebilir “Nasıl çalışır?” ayrıntısında gösterilir; canlı işlem/hata mesajları görünür kalır. Aynı BPM sınırı açıklamaya eklendi. Masaüstünde kontrol ve transport yardımı aynı satırı paylaşır; dar ekranlarda sarılır. Opt-in, Stop, reload ve dört ölçülük geçiş mantığı değişmedi.

Dosyalar: src/App.tsx, src/transport-panel.tsx, src/styles.css. Yeni dependency yok. Düşük etkili yerleşim değişikliği için yeni yapay unit testi yazılmadı; mevcut davranış regresyonları çalıştırıldı.

Doğrulama: typecheck, lint, build geçti (build mevcut büyük chunk uyarısını verdi). ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/live-editing.spec.ts tests/studio-design.spec.ts: 12/12 geçti. Son CSS satır düzeninden sonra studio-design suite tekrar çalıştırıldı; 8/8 geçti. Gerçek model çağrısı yok; testler fixture provider kullandı. Çalışan uygulama içi tarayıcıda sohbetin kutusuz başladığı ve seçeneğin alt çubukta olduğu görsel olarak kontrol edildi. Safari ses uyumluluğu bu yerleşim değişikliğinin kapsamı dışında ve çözülmüş sayılmıyor.

## Kullanıcı düzeltmesi — sohbetle bağlantı

280c16e sonrasında kullanıcının tercihiyle kontrol sohbetin üstüne geri alındı. Büyük kutu yerine kompakt satır kullanılır; açıklama varsayılan kapalıdır ve yalnız açıldığında alan kullanır. Alt çubuğa eklenen slot ve yerleşim kuralları kaldırıldı. İşlem mesajları görünür kalır. Yeni doğrulama: typecheck/lint/build ve aynı iki browser suite 12/12 geçti; git diff --check temiz. Build büyük chunk uyarısı sürüyor.
