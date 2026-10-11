# T06.1 / T08.1 / T15.1 — UI foundation

11 Ekim 2026. Sonuç: bu dispatch'in foundation kapsamı başarılı; bütün T06/T08/T15 veya v1 kabulü değildir. İlerleme listesi ve ortak sözleşmeler değiştirilmedi.

## Dispatch ve Git

- Task: `task_fb83ff02138a`; dispatch: `ctx_fe65bb2bfeba`.
- Worker: `orca_session_id:450f5c72-c4bd-438b-b375-770643cb5e23`; coordinator: `term_36b35743-00a8-4b48-a83d-4f3d9ee4939e`.
- Worktree: `/Users/ronican/orca/workspaces/elmali/elmali-t06-ui`.
- Exact base: `b1a13a139d3b5b05fe6740696129fb85e835de2f`; başlangıç `git rev-parse HEAD` aynı SHA'yı döndürdü, çalışma ağacı temizdi. Coordinator `msg_bcfa715d24ef` ve blocking ask cevabında bağımsız doğruladı.
- Uygulama commit'leri: `89674d2fde17776a08261c3db82254b8ef3f8d7f` kayıt/kurtarma çekirdeği; `6504a1243debce5d20669daa305127f3dbba7186` stüdyo/editor/browser akışları; `2f49bf776147ee2d4e468f2a122d27afb6331d35` coordinator review sonrası busy flush ve güncel kayıt receipt'i. Rapor ayrı docs commit'lerindedir.

Orca CLI: `/Applications/Orca.app/Contents/Resources/bin/orca`. Doğal checkpoint'lerde inbox okundu ve delivery'ler işlendi/ack edildi; 5 dakikalık heartbeat'ler exact task/dispatch ile gönderildi. Native child veya OMX Team başlatılmadı. `tests/smoke.spec.ts` tabanda bulunmadı; coordinator blocking ask cevabıyla mevcut `tests/bootstrap.spec.ts` sahipliğini devretti. Browser doğrulaması bu gerçek dosyayı kullanır.

## Teslim edilen davranış

Gerçek T04 API'siyle proje oluşturma, seçme, yeniden açma; aynı projede çalışma taslağı ve Fast/Standard ayarı. SQLite kaynak gerçektir; localStorage yalnız son seçilen proje kimliğini tutar. API istemcisi `/api/session` üzerinden same-origin cookie/CSRF oturumunu kurar; oturum sona ererse 401 sonrası bir kez yeniler ve aynı mutasyon payload/commandId ile devam eder.

CodeMirror doğal edit, undo, klavye odağı ve Mod+S flush sağlar. İki hızlı edit 400 ms sessizlikte yalnız son belgeyi kaydeder. Kuyruk yazıları sıralar; flush uçuş halindeki kaydı ve bu sırada oluşan daha yeni metni bekler. Kayıp yanıt sonrası eski komutun aynı kimlik ve payload ile sonucu alınır, ardından daha yeni belge ayrı komutla kaydedilir.

Hata/409 yerel metni silmez. Kayıt durumu görünür kalır; yeniden deneme, yerel metin indirme ve conflict'te sunucudaki metni ayrı inceleme sunulur. Kullanıcının açık yerel kurtarma eylemi güncel server version üzerinden yazar; sessiz rebase/overwrite yoktur. Proje değişimi/oluşturma, başarısız flush sırasında gerçekleşmez. Eski veya kirli taslağa gelen snapshot yerel metni ezemez.

Mod seçimi Generate beklemeden ayrı optimistic settingsVersion ile kaydolur; yanıt çalışma taslağını değiştirmez. Mod kayıt hatası ve tekrar komut kimliği korunur. Mevcut revizyonlar listelenir, kodları incelenir ve restore yeni revizyon yaratır. Kayıp restore yanıtında editör geçici salt okunurdur; aynı komut sonucu alınmadan proje geçişi engellenir. Kesin 4xx ret bu belirsizlik bariyerini kaldırır ve metni korur.

## Tasarım varsayımları

SPEC wireframe tek görsel referanstır; dış ürün, marka, görsel veya asset kopyalanmadı. Mevcut charcoal/lime paleti korundu; sınırlı accent yalnız seçim, focus ve kayıt durumunda kullanıldı. Sıkı header, solda sohbet, sağda geniş kod alanı ve içerikten bağımsız transport alanı seçildi. Yerel UI dış font/network yüklemez.

Paneller native range kontrolüyle klavyeden yeniden boyutlanır. 760 px altında sohbet/kod sekmeleri vardır; ok/Home/End tuşları ve roving focus desteklenir. Proje açılışı kod başlığına focus taşır; Tab editörden çıkabilir. Başlıklar/etiketler semantiktir, kayıt mesajı renk dışında metinle verilir. Kod token renkleri koyu zeminde okunabilir açık renklere ayarlandı. IME Enter gönderme olarak yorumlanmaz; Shift+Enter doğal yeni satırdır.

Sohbet alanı şu aşamada yalnız yerel, gönderilmeyen bir composer'dır. Gönder, Play, Stop, Uygula, Önizleme ve ses seviyesi etkin değildir; nedenleri görünürdür. Kod/ses kontrolü “Çalıştırılmadı” gösterir. Bu UI ses ya da model başlatmaz.

## Gerçek RED kanıtı

| Komut / dilim | Gerçek assertion sonucu |
| --- | --- |
| `npm test -- src/autosave.test.ts` — çağrılabilir başarısız stub | 7/7 FAIL. 400 ms testi `expected [] to deeply equal ['kick + bass']`; flush testi `expected true to be false`; hata/409 testleri `promise resolved undefined instead of rejecting`. Import/ortam hatası değildir. |
| `ELMALI_TEST_PORT=4315 npm run test:e2e -- tests/editor.spec.ts` — mevcut kabuk | 2/2 FAIL. `expect(getByRole('textbox', {name:'Yeni proje adı'})).toBeVisible()` için `element(s) not found`. Gerçek çalışan build/server/Chromium üzerinde eksik ürün davranışı. İlk locator timeout turu ayrıca görüldü; assertion RED sonraki açık visibility kontrolünden alındı. |
| `npm test -- src/project-state.test.ts` — kayıp restore yanıtı regression | 1 FAIL / 4 PASS: `expected 'later text' to be 'saved work'`. Yanıt belirsizken edit bariyeri eksikti. |
| Aynı hedef komut — kesin restore 409 ret regression | 1 FAIL / 5 PASS: `expected 'revision' to be null`. Kesin ret sonrası belirsizlik bariyeri kaldırılmıyordu. |
| Aynı hedef komut — coordinator `msg_2eb07ab5950f` review regression'ları | 2 FAIL / 6 PASS: busy settings işlemi sırasında `flush()` için `promise resolved undefined instead of rejecting`; başarılı flush sonrası snapshot için boş code/hash ve version 0, beklenen `new code`/server hash/version 1. |
| `ELMALI_TEST_PORT=4315 npm run test:e2e -- tests/bootstrap.spec.ts -g 'keyboard resize'` | `aria-selected` beklenen `true`, alınan `false`: dar sekmede ArrowLeft çalışmıyordu. |

Browser test seçicilerinde kayıt/mod status isimlerinin kısmi eşleşmesi ve iç içe history summary eşleşmesi düzeltildi. Proje kimliği okuması oluşturmanın gerçekten seçildiğini bekler; resize testi açılış focus'unu bekler. Bu test hazırlık düzeltmeleri ürün RED'i olarak sayılmadı. Fake clock yalnız autosave unit testlerinde kullanıldı; browser süreleri gerçektir.

## Son GREEN doğrulaması

| Komut | Sonuç |
| --- | --- |
| `npm test` | 70/70 PASS, 9 dosya. Foundation unit testleri ve mevcut gerçek SQLite/HTTP/provider fixture testleri. |
| `npm run typecheck` | Exit 0; client ve server TS. |
| `npm run lint` | Exit 0; sıfır lint warning. |
| `npm run build` | Exit 0; üretim client/server build. Vite 500 kB chunk uyarısı var, aşağıda açık. |
| `ELMALI_TEST_PORT=4315 npm run test:e2e -- tests/editor.spec.ts tests/recovery.spec.ts tests/bootstrap.spec.ts` | 9/9 Chromium PASS, 9.5 s; son tur. |

`git diff --check` geçti. Test server 4315 ve kendi `mkdtemp` SQLite dizinini kullandı; launcher kapanışta yalnız kendi dizinini temizledi. Her Playwright testinin browser context'i ayrıdır; iki-sekme senaryosu tek testin iki sayfasıdır. Gerçek Codex/audio çağrısı veya kullanıcı veri fixture'ı yoktur.

Browser kanıtı: proje create/edit/reload/iki proje arasında reopen; Generate olmadan mod/reload; autosave hata ve engellenen switch/retry; gerçek iki sekme 409 ve yerel metnin açık kurtarılması; restore/reload ve geçmişin korunması; SQLite commit'ten sonra kaybedilen draft/restore yanıtları ve tekrarın tek sürüm/revizyon üretmesi. Klavye resize, Mod+S, editörden Tab, dar sekmede ArrowLeft, IME Enter/Shift+Enter ve 320/768/1024/1440 px taşmama/transport görünürlüğü doğrulandı. Başarılı smoke turunda browser console error/warning ve pageerror sıfırdır; hata senaryoları bilerek network abort/409 üretir.

Screenshot'lar bu worktree'nin gitignore altındaki 9/9 browser test çıktılarıdır; 1440 ve 320 görselleri açılıp incelendi:

- `test-results/bootstrap-keyboard-resize--507d0-or-and-transport-accessible-chromium/studio-1440.png`
- `test-results/bootstrap-keyboard-resize--507d0-or-and-transport-accessible-chromium/studio-1024.png`
- `test-results/bootstrap-keyboard-resize--507d0-or-and-transport-accessible-chromium/studio-768.png`
- `test-results/bootstrap-keyboard-resize--507d0-or-and-transport-accessible-chromium/studio-320.png`
- `test-results/bootstrap-built-studio-ren-c1d07-d-exposes-truthful-controls-chromium/shell.png`

## Değişen dosyalar ve entegrasyon sınırı

| Dosyalar | Rol |
| --- | --- |
| `src/App.tsx`, `src/styles.css` | Türkçe stüdyo, erişilebilir durumlar/resize/sekme/transport, gerçek proje/mod/recovery UI. |
| `src/editor.tsx` | CodeMirror helper; bağımsız instance kullanılabilir. Aday/proposal UI bu dispatch'te bağlanmadı. |
| `src/api.ts`, `src/api.test.ts` | Session/CSRF, T04 endpoint şekilleri, Türkçe network hata sınırı. |
| `src/autosave.ts`, `src/autosave.test.ts`, `src/project-state.ts`, `src/project-state.test.ts` | Seri kayıt, flush, kimlikli retry, proje/settings/restore bariyerleri ve snapshot koruması. |
| `tests/editor.spec.ts`, `tests/recovery.spec.ts`, `tests/bootstrap.spec.ts`, bu rapor | Gerçek browser davranışları ve kanıt. |

Yeni dependency, genel store framework'ü veya erken run/proposal/audio protokolü eklenmedi. `server/**`, `shared/**`, `src/audio/**`, package/lock/config, migrations, plan/SPEC ve tasks/todo değiştirilmedi. Mevcut React/CodeMirror/native browser kontrolleri kullanıldı.

Sonraki UI dispatch'i `createApi`, `createProjectState` ve `CodeEditor` üzerinden bağlanabilir. `flush()` Generate/Uygula öncesi bariyerdir: başka async action busy sahibiyse açık reject verir, sessiz success değildir; consumer bu rejection sonrası işlem başlatmamalıdır. Başarılı awaited flush sonrası `getState().snapshot.draft`, API receipt'inin güncel kaydedilmiş code/version/codeHash/updatedAt alanlarını içerir. UI editörü yine `state.save.code` kullanır; uçuş halindeki eski belge receipt'i daha yeni yerel metni değiştirmez. `acceptSnapshot()` kirli/kayıt süren/belirsiz restore durumunda `false` döner; chat/SSE metadata entegrasyonu yerel draft'ın yerine bütün snapshot'ı kurmamalıdır. T04 settings cevabı `Project`, draft cevabı `Draft`, create/get/restore cevabı `ProjectSnapshot` şeklidir. Bu dispatch için ortak import/veri şekli değişikliği gerekmedi.

## Açık kapsam ve risk

- Chat/SSE/run/proposal/diff kararları, aday editinin davranış kabulü, gerçek Codex, audio/transport ve tam T06/T08/T15 kabulü sonraki dispatch'lerindir. Mobil ses desteği veya dinleme doğrulaması iddiası yoktur.
- Başarısız/henüz bitmemiş yerel taslak RAM'dedir; beforeunload uyarısı ve indirme sunulur, fakat zorla kapanma/crash sonrası kaydedilmemiş metnin korunacağı vaat edilmez. SQLite ikinci bir localStorage draft otoritesiyle çoğaltılmadı.
- T04 manuel autosave yeni immutable revizyon oluşturmaz. Restore geçmişte var olan revizyonları korur/yeni restore revizyonu yaratır; son manuel taslak restore ile yer değiştirir. UI bunu açıklar, revision kodunu gösterir ve önce yerel indirme sağlar.
- Üretim client chunk'ı 642.43 kB, gzip 212.22 kB; Vite chunk-size uyarısı kaldı. Build başarılıdır; bundling/config sahipliği genişletilmedi, performans kabulü veya bütçe iddiası yoktur.
- Gerçek screen reader/axe ve müzikal değerlendirme çalıştırılmadı. DevTools MCP mevcut değildi; izole Playwright Chromium ve doğrudan screenshot incelemesi kullanıldı. Browser görünümü/rol/etiket/focus/klavye doğrulaması gerçek testlerle yapıldı.
