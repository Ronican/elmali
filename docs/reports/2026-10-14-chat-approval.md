# Sohbetten toplu öneri kabulü — 14 Ekim 2026

Kaynak: `codex/panel-resize`, başlangıç SHA `1fdd817`.

Kullanıcı isteği: öneri kararlarını kolay erişilebilir yapmak; otomatik kabul sağlıklı değilse tüm değişiklikleri tek eylemle kabul etmek.

Sohbet geçmişinin dışında, mesaj kutusunun üstünde Tümünü kabul et, Öneriyi kapat ve Öneriyi incele bulunur. Kabul yalnız kaydeder, Play/Uygula ayrı kalır. Sonraki mesaj korunur. Eski/boş öneriler kabul edilemez; sonuç belirsizse aynı karar receipt'i yeniden sorgulanır. Araç izinleri, kullanıcı soruları ve RAG davranışı değişmedi. Yeni bağımlılık veya skill eklenmedi.

Dosyalar: `src/chat.tsx`, `src/styles.css`, `src/proposals.ts`, `src/proposal-panel.tsx`, `tests/quick-approval.spec.ts`. İki görünümün eski öneri/döngü süresi/değişiklik hesabı ortak `proposalReview` üzerinden aynı kalır; autosave ve transaction yolu yeniden kullanılır.

## Bu değişiklik için yeni doğrulama

- RED: `ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/quick-approval.spec.ts`: 3 test beklenen sohbet onay düğmesi bulunamadığı için başarısız.
- GREEN: aynı komut, kayıp yanıt testi eklenmiş son sürüm: 4/4 PASS. 375 ve 1200 px konum, mesaj korunması, eski öneri engeli, sessiz kabul, tek receipt/tek revision kurtarma.
- `ELMALI_TEST_PORT=4327 npm test -- src/proposals.test.ts src/project-state.test.ts --no-file-parallelism`: 20/20 PASS.
- `ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/quick-approval.spec.ts tests/studio-design.spec.ts tests/bootstrap.spec.ts tests/editor.spec.ts tests/recovery.spec.ts tests/panel-resize.spec.ts --grep-invert @audio`: 22 PASS, 1 FAIL. `recovery.spec.ts:122` geri alma sonrası aday metni fill/reload kontrolünde yinelenmiş metin görüldü; bu ilk hata korunur.
- Takip koşusu: `ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/studio.spec.ts tests/recovery.spec.ts --grep-invert @audio`: 17/17 PASS, yukarıdaki kurtarma testi dahil. İlk aralıklı hatanın kök nedeni bu kapsamda kanıtlanmadı.
- `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: PASS. Build 500 kB chunk uyarısı veriyor.

Testler ayrı fixture sunucusu ve geçici veri kullandı. Gerçek Codex üretimi/ses deneyi yapılmadı; gerçek müzikal kabul iddiası yok. Push yapılmadı.
