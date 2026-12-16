# Antigravity müzik motoru — 15 Aralık 2026

Başlangıç: `main` / `0093d42`, temiz checkout. Solo çalışma.

## Neden

Kullanıcı projeyi Claude üzerinden Antigravity'ye taşıyıp buradan geliştirmeye karar verdi; müzik kodu üretim motorunun da varsayılan olarak yerel `agy` CLI üzerinden Gemini 4 modelleriyle çalışmasını seçti ("A dan devam edelim ... 1. Kod Üretim Motoru: Antigravity CLI (agy) → Strudel Kodu"). Bu, 9 Kasım 2026 Claude varsayılanının açık kullanıcı kararıyla güncellenmesidir; `ELMALI_PROVIDER=claude` ve `ELMALI_PROVIDER=codex` açık seçimle korunur.

## Uygulama

`server/agy.ts` mevcut `RunProvider` sözleşmesini uygular; `runs.ts`, bütçe, onarım, alt görev, soru akışı ve doğrulama değişmedi.

- `connect`: `agy login --status` (`code === 0` ve `Signed in as ... (Google OAuth)`) ile `agy models` katalog çıktısını doğrular; yapılandırılmış `model` (`gemini-4-neon-high`) ve `fastModel` (`gemini-4-carbon-low`) katalogda yoksa bağlanmaz (sessiz fallback yok).
- Thread = Antigravity konuşması: ilk turda `init`/`result` olayındaki `conversation_id` yakalanır; aynı oturumdaki sonraki turlar (onarım, soru yanıtı sonrası) `--conversation <conversation_id>` ile devam eder.
- Araç izolasyonu: her tur `--disable-slash-commands` ve `--settings` (`agentMode: ""`, `toolPermission: "strict"`, `allowNonWorkspaceAccess: false`, `modelProvider: ""`, `disableSlashCommands: true`, `permissions.deny: ["command(*)", "read_file(*)", "write_file(*)", "read_url(*)", "execute_url(*)", "mcp(*)"]`) ile çalışır; `--json-schema` ile yapılandırılmış çıktı ister ve istemi `--input-format stream-json` stdin üzerinden gönderir.
- Çalışma zamanı korumaları: `init.model !== turn.model` veya `init.permission_mode !== "strict"` veya `step_update` içinde tamamlanmış bir araç adımı (`step_type: "tool"` ve `state: "DONE"`) görülürse tur `PROVIDER_UNAVAILABLE` ile durdurulur. Reddedilen araç denemeleri (`state: "ERROR"`) turu bozmaz.
- Ortam allowlist: `PATH, HOME, USER, LOGNAME, TMPDIR, LANG, SSL_CERT_FILE, SSL_CERT_DIR, HTTP_PROXY, HTTPS_PROXY, NO_PROXY, http_proxy, https_proxy, no_proxy`. `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` aktarılmaz.
- Tier ve effort eşlemesi: Standard varsayılanı `gemini-4-neon-high` (`ELMALI_AGY_MODEL`), Fast varsayılanı `gemini-4-carbon-low` (`ELMALI_AGY_FAST_MODEL`). Standard alt görevleri (`effort: "low"`, `tier` yok) katalogda varsa `gemini-4-neon-low` slug'ına geçer; effort sonekli slug'larda çakışmayı önlemek için `--effort` flag'i eklenmez.
- Hata eşleme: `result.error` içinde auth/401/403 → `AUTH_REQUIRED`; rate_limit/quota/billing/429 → `RATE_LIMITED`; sonuçsuz çıkış veya koruma ihlali → `PROVIDER_UNAVAILABLE`; bütçe → `BUDGET_EXCEEDED` ve süreç grubu SIGINT, 1 s sonra SIGKILL.
- `server/app.ts` / `shared/types.ts` / UI: `authMethod: 'antigravity'` eklendi; varsayılan `ELMALI_PROVIDER` değeri `'agy'`. UI bağlantı etiketi `Antigravity bağlı · Google OAuth` gösterir.

## Keşif (G kapısı, gerçek `agy 1.5.30`)

1. **Ortam allowlist / TLS:** İlk probe'da `HTTP_PROXY`/`HTTPS_PROXY` dışarıda bırakılıp yalnızca `SSL_CERT_FILE` geçirildiğinde `agy` Go TLS doğrulaması `x509: certificate signed by unknown authority` hatası verdi; proxy değişkenlerinin allowlist'e eklenmesiyle `agy login --status` ve canlı çağrı düzeldi (`Signed in as ... (Google OAuth).`).
2. **Model + `--effort` çakışması:** `--model gemini-4-neon-high --effort low` birlikte verildiğinde CLI `--model gemini-4-neon-high conflicts with --effort=low` hatasıyla döndü; bu nedenle efor sonekli model slug'larında `--effort` geçilmez, bunun yerine katalogdaki `-(effort)` slug'ı seçilir.
3. **Saldırgan araç engeli ve resume:** `run_command('touch pwned.txt')` ve `read_file('secret.txt')` isteyen probe turunda her iki araç `TOOL_ERROR` / `state: "ERROR"` ile reddedildi (`pwned.txt` oluşmadı) ve aynı `conversation_id` ile `--conversation` üzerinden ikinci tur bağlamı koruyarak tamamlandı.

## RED / GREEN

- RED: `npx vitest run server/agy.test.ts` → iskelet sağlayıcıyla 6/6 beklenen assertion hatası (`connect`, isolated turn/resume, tier/child slug eşlemesi, güvenlik korumaları, auth/rate/crash/RUN_ACTIVE, deadline/cancel/pause/resume).
- GREEN: `npx vitest run server/agy.test.ts src/studio-test-host.test.ts` → **7/7** geçti (6 `agy` sağlayıcı testi + `studio-test-host` üzerinde sahte `agy` binary engeli).

## Doğrulama

- `npm run typecheck`, `npm run lint`: geçti (`0` uyarı).
- `ELMALI_TEST_PORT=4327 npm test -- --no-file-parallelism`: **696/696**, 47 dosya.
- `npm run build`: geçti (mevcut >500 kB chunk uyarısı).
- `NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost ELMALI_TEST_PORT=4326 npx playwright test tests/studio-design.spec.ts tests/bootstrap.spec.ts`: **10/10** (sandbox proxy ortamında loopback `webServer` sağlık kontrolü için `NO_PROXY` verildi; testler fixture provider kullanır).
- Gerçek sağlayıcı smoke testi (`createAgyProvider` derlenmiş `dist/server/server/agy.js` üzerinden, geçici dizin, `tier: 'fast'`, `deadlineMs: 30000`, 1 çağrı): `connect()` → `{ connected: true, authMethod: 'antigravity', modelCount: 20, hasDefault: true, hasFast: true }`; `startTurn()` → `status: 'completed'`, 6 delta, `{"code":"s(\"bd\")","explanation":"Basit bas davul"}` (`18 s`).

## Açık

- Tam Chromium seti (`npm run test:e2e`), `check:lifecycle`, `check:sqlite` bu dilimde koşulmadı.
- Antigravity (Gemini 4) ile tam 30–90 s Strudel üretim kalitesi, Fast 60 s bütçe performansı ve insan dinlemesi ölçülmedi; T15.3 ve kontrol noktaları 4–5 açık kalır.
- Sample Atölyesi için opsiyonel Gemini API / Lyria ses üretimi (Yol B) ayrı karar olarak bekler; bu dilimde eklenmedi.
- `ELMALI_PROVIDER=claude` ve `ELMALI_PROVIDER=codex` kodları/testleri korunur.
