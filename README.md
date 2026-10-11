# Elmali

Türkçe chat ile Strudel kodu üretmek, düzenlemek ve çalmak için tek kullanıcılı yerel müzik stüdyosu. Mevcut ChatGPT girişini resmi yerel Codex üzerinden kullanır; ücretli API'ye fallback yapmaz. Güncel uygulama ve kabul durumu [iş listesinde](tasks/todo.md), gerçek deney kanıtları [doğrulama kaydında](docs/validation.md) tutulur.

Güncel teknik doğrulama: **542 unit/sınır testi,59 Chromium testi**; typecheck/lint/build geçti. Gerçek Codex+ses ile9Standard tür çifti doğrulandı. **Tam v1 kabulü açık:** mevcut modelde10Fast ilk isteği60s bütçeye takıldı; Deep House ve insan dinlemesi tamamlanmadı. [Gerçek sonuçlar ve dinleme paketi](docs/reports/T15-real-evaluation.md) başarısız denemeleri de içerir.

## Kurulum ve çalıştırma

Node **22.23.1** ve npm kullanılır. Doğrudan bağımlılıklar kesin sürümlerle, geçişli bağımlılıklar `package-lock.json` ile kilitlidir.

Resmi `codex` executable'ı PATH üzerinde bulunmalı ve ChatGPT hesabıyla giriş yapılmış olmalı. G01, Codex **0.162.1** ile doğrulandı; uygulama hesabın token'ını okumaz/kopyalamaz. Giriş yoksa resmi `codex login` akışını kullan. Yapılandırılmış model resmi katalogda doğrulanarak kullanılır; model belirtilmemişse katalog varsayılanı seçilir. Yapılandırılmış model bulunamazsa sessiz model değişimi yapılmaz. Efor ayarı korunur; Fast/Standard süreleri sağlayıcı garantisi değildir.

```sh
npm ci
npm run dev
```

Tarayıcıda **http://127.0.0.1:4310** aç. Canonical origin budur; `localhost` Host'u kabul edilmez. Dev, Fastify ve Vite middleware'ini aynı Node sürecinde çalıştırır; ikinci HTTP portu veya bağımsız server child'ı açmaz. UI hot reload kullanır; backend dosyası değişince komutu yeniden başlat. Ctrl+C sunucuyu, Vite watcher'larını ve HMR bağlantısını kapatır.

Production kullanım:

```sh
npm run build
npm run start
```

Build, izole ses runtime'ını üretir; UI'ı `dist/client/`, backend'i `dist/server/` içine yazar. Start derlenmiş Node backend'i çalıştırır, statik UI'ı sunar; Vite dev server gerektirmez. Komutları repository kökünden çalıştır. Eksik UI build'i başlangıçta hata verir. Sunucu yalnız `127.0.0.1` dinler; varsayılan port 4310, gerekirse `PORT=4315 npm run start`. Port değişince canonical origin aynı portu kullanır. SIGINT/SIGTERM temiz kapanış başlatır.

`GET /api/health` → `{ "ok": true }`. Host ve varsa Origin canonical origin ile uyuşmalıdır; `Origin: null` ve farklı port/kaynak reddedilir. UI yerel HttpOnly/SameSite oturumu açar; yazma istekleri CSRF doğrulaması taşır.

## Doğrulama

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run check:lifecycle
npm run check:sqlite
```

Hedef seçimi: `npm test -- tests/bootstrap.test.ts` ve `npm run test:e2e -- tests/bootstrap.spec.ts`. Vitest unit/integration `*.test.ts` dosyalarını; Playwright `tests/*.spec.ts` browser senaryolarını çalıştırır. Boş suite başarı olarak kabul edilmez. Browser ve lifecycle kontrolünden önce build gerekir. E2E kendi 4310 sunucusunu başlatır; mevcut dev/start sunucusunu önce kapat. Playwright her test için ayrı browser context kullanır. Screenshot/başarısızlık trace'i `test-results/` altındadır.

Paralel worktree'lerde `ELMALI_TEST_PORT=4314 npm run test:e2e` ile koordinatörün ayırdığı portu seç. Unit/HTTP suite için `ELMALI_TEST_PORT=4314 npm test -- --no-file-parallelism` kullan: ortak atanmış portu kullanan dosyalar sırayla çalışır. `check:lifecycle` daima4310 kullanır ve diğer4310 kontrolleriyle seri yürütülür. E2E ve lifecycle başlatıcıları ayrı geçici SQLite veri dizinini temizler; kullanıcı verisini fixture yapmaz. Gerçek Codex smoke normal suite içinde kendiliğinden çalışmaz.

İstisna: müzik değerlendirme harness'inin browser fixture'ı ayrıca4318 kullanır; unit fixture atanmış `ELMALI_TEST_PORT` değerini izler. Tam browser suite sırasında4318'i başka worktree veya canlı değerlendirmeyle paylaşma.

`check:lifecycle`, macOS/Linux üzerinde gerçek npm dev/start süreçlerini başlatır; health/UI yanıtını, SIGINT/SIGTERM sonrası process group'un tamamen kapanmasını ve 4310 portunun tekrar kullanılmasını doğrular. Ayrı geçici veri dizini temizlenir. SQLite kontrolü yalnız bellekte TEMP FTS5 probe'u oluşturur; uygulama schema'sı veya kullanıcı DB'si oluşturmaz. Node'un SQLite API'si bu sürümde experimental; sürücü kararı ve migration/transaction/backup kanıtı T04'e aittir.

## Veri ve çalışma sınırları

`shared/types.ts`, [teknik sözleşmenin](docs/contracts.md) tarayıcı/server ve UI/audio mesaj biçimlerini taşır; runtime schema doğrulaması değildir. Provider wire protokolü `server/codex.ts` adapter'ına aittir. CodeMirror6 ve Strudel paketleri lockfile ile kilitlidir. Strudel lisans metni ve sample kökeni `public/audio/` içinde bulunur.

macOS varsayılan veri dizini **`~/Library/Application Support/Elmali/`**; SQLite chat/taslak/revision/öneri/kararları burada tutar. Farklı mutlak dizin için `ELMALI_DATA_DIR=/tam/yol npm run dev` kullan. Schema v3'e yükseltmede mevcut v1/v2 DB önce tutarlı yerel yedeğe alınır. Kaydedilmemiş RAM metni işletim sistemi çökmesinde kurtarılamaz; UI kayıt hatasını gösterir ve metni açık oturumda korur.

Kabul kodu kaydeder; Uygula doğrulanmış snapshot'ı ölçü sınırına kuyruklar. Stop sesi, üretimi iptal ise Codex işini durdurur. Reload ses veya model işini kendiliğinden başlatmaz. Ses sağlık ölçümü müzikal beğeni değildir; dinleme değerlendirmesi ayrı kaydedilir.

## Yedek ve ayrı dizinde kurtarma

Sunucuyu Ctrl+C ile kapat. Repository kökünde, yeni bir hedef dizine tutarlı SQLite yedeği al:

```sh
ELMALI_BACKUP_DIR="$HOME/Elmali-yedek-$(date +%Y%m%d-%H%M%S)" node --input-type=module <<'JS'
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createStore } from './server/store.ts';
const store = createStore({ dataDir: process.env.ELMALI_DATA_DIR ?? join(homedir(), 'Library', 'Application Support', 'Elmali') });
try { console.log(await store.backupTo(process.env.ELMALI_BACKUP_DIR)); }
finally { store.close(); }
JS
```

Geri yüklemede yedek dosyanın ve yeni, boş hedef dizinin mutlak yollarını ver. Mevcut verinin üzerine yazılmaz:

```sh
ELMALI_BACKUP_FILE=/tam/yedek/elmali.sqlite ELMALI_RESTORE_DIR=/tam/yeni-kurtarma node --input-type=module <<'JS'
import { restoreBackup } from './server/store.ts';
const store = await restoreBackup({ backupPath: process.env.ELMALI_BACKUP_FILE, dataDir: process.env.ELMALI_RESTORE_DIR });
console.log(store.path);
store.close();
JS
ELMALI_DATA_DIR=/tam/yeni-kurtarma npm run start
```

Yedek proje/chat/kod geçmişini içerir; Codex hesabının giriş bilgisi bu veritabanında tutulmaz. Eski veri dizinini doğrulama tamamlanana kadar koru.
