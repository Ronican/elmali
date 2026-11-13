# Claude müzik motoru — 9 Kasım 2026

Başlangıç: `main` / `048cd1f`, temiz checkout. Solo çalışma; Orca run veya worker yok.

## Neden

Gerçek Standard üretim testi Codex ile 8 ms içinde `PROVIDER_UNAVAILABLE` ile bitti. Kök neden: kurulu Codex `0.147.0` kataloğunda (`gpt-5.6-terra`, `gpt-5.6-luna`) `~/.codex/config.toml` içindeki `gpt-6.1-sol` yoktu (`Configured model unavailable in catalog`). Kullanıcının ücretli ChatGPT/Codex üyeliği bittiği için güncelleme çözüm değildi. Kullanıcı, müzik motorunu kendi Claude aboneliği ve resmi CLI ile çalıştırmaya karar verdi (seçenek: "Claude aboneliği (CLI)"). Bu, SPEC/AGENTS'taki "Claude motoru v1 dışı" kuralının açık kullanıcı kararıyla değiştirilmesidir.

## Kullanım şartları

Resmi [legal-and-compliance](https://code.claude.com/docs/en/legal-and-compliance) sayfasına göre OAuth (Claude abonelik) girişi aboneliğin sahibinin olağan kullanımı içindir. Üçüncü taraf geliştiricilerin kendi uygulamalarına Claude.ai girişi sunması veya başkaları adına abonelik kimliğiyle istek yönlendirmesi yasaktır. Elmali tek kullanıcılı, yerel ve yalnız sahibinin kullandığı bir uygulama; giriş Anthropic'in kendi akışıyla değiştirilmemiş `claude` binary'sinde yapılır, uygulama token görmez. Uygulama başkalarına dağıtılırsa abonelik yolu kullanılamaz; o durumda API anahtarı yolu ayrı karar gerektirir. Pro/Max limitleri "olağan, bireysel kullanım" varsayar.

## Uygulama

`server/claude.ts` mevcut `RunProvider` sözleşmesini uygular; `runs.ts`, bütçe, onarım, alt görev, soru akışı ve doğrulama değişmedi.

- `connect`: `claude auth status`; yalnız `loggedIn: true` ve `authMethod: "claude.ai"` bağlı sayılır. API anahtarı/console girişi `unknown`, giriş yok `none`.
- Thread = Claude oturumu: ilk tur `--session-id <uuid>`, sonraki turlar (onarım, soru yanıtı sonrası) `--resume <uuid>`.
- Her tur: `claude -p --output-format stream-json --verbose --include-partial-messages --model <model> --tools "" --safe-mode --strict-mcp-config --mcp-config '{"mcpServers":{}}' --setting-sources "" --disable-slash-commands --permission-prompts none --system-prompt <sabit> --json-schema <şema>`; istek stdin ile gider.
- Ortam allowlist: `PATH, HOME, USER, LOGNAME, TMPDIR, LANG, SSL_CERT_*`. `ANTHROPIC_API_KEY` vb. aktarılmaz (sessiz API faturalandırmasını önler). stderr saklanmaz.
- `system/init` olayında oturum kimliği, model (`claude-opus-5-5` veya `ELMALI_CLAUDE_MODEL`), yalnız `StructuredOutput` aracı ve boş MCP doğrulanır; aksi halde tur başarısız olur.
- Sonuç `structured_output` JSON'u olarak run servisine gider; `input_json_delta` parçaları açıklama akışı için delta olarak iletilir.
- Hata eşleme: `authentication_failed`/401/403 → `AUTH_REQUIRED`; `rate_limit`/`billing_error`/429 → `RATE_LIMITED`; sonuçsuz çıkış → `PROVIDER_UNAVAILABLE`; bütçe → `BUDGET_EXCEEDED` ve süreç grubu SIGINT, 1 s sonra SIGKILL.
- `server/app.ts`: varsayılan Claude; `ELMALI_PROVIDER=codex` eski yolu açıkça seçer. UI durum metni "Müzik motoru bağlantısı" etiketiyle "Claude bağlı · Claude aboneliği" gösterir.

## Keşif (G kapısı, gerçek CLI)

Claude Code `2.1.319` resmi `install.sh` ile kuruldu (betik okundu, checksum doğrulamalı). İki küçük gerçek çağrı: (1) boş ortamda `USER/LOGNAME` olmadan CLI "Not logged in" döndü; allowlist'e eklendi. (2) şemalı tur: araç listesi `["StructuredOutput"]`, model `claude-opus-5-5`, `result.structured_output` dolu; `--resume` aynı oturumu sürdürdü (`num_turns: 2`). Oturum dökümleri `~/.claude/projects/` altında saklanır (resume için gerekli).

## RED / GREEN

- RED: `npx vitest run server/claude.test.ts` → iskelet sağlayıcıyla 6/6 beklenen assertion hatası (bağlantı, şemalı çıktı/oturum devamı, auth/rate eşleme, model fallback reddi, deadline/cancel süreç sonlandırma, sonuçsuz çıkış/RUN_ACTIVE).
- GREEN: 6/6. İlk koşuda 3 test kendi sıralama varsayımım yüzünden düştü (eşzamanlı süreçler); testler sırayı açıkça bekleyecek şekilde düzeltildi, sağlayıcı davranışı değişmedi.
- `src/studio-test-host.test.ts` regression'ı PATH'te engelli bir `claude` ile genişletildi: normal E2E host'u gerçek Claude'u da başlatamaz.

## Doğrulama

- `ELMALI_TEST_PORT=4327 npm test -- --no-file-parallelism`: **679/679**, 46 dosya.
- `npm run typecheck`, `npm run lint`, `npm run build`: geçti (mevcut >500 kB chunk uyarısı).
- `ELMALI_TEST_PORT=4326 npx playwright test tests/studio-design.spec.ts tests/bootstrap.spec.ts`: **10/10**.
- Gerçek ürün testi (kullanıcı onaylı, 1 istek, "Test · üretim 9 Kasım" projesi): Standard, README örnek isteği. `completed`, 95.7 s aktif süre, 2 bağımsız inceleme child'ı, 2.021 karakterlik `pending` öneri. Uygulama içi tarayıcı paneli gizliyken çalıştığı için ses hazırlık kontrolü `AUDIO_UNAVAILABLE` verdi; bir onarım turu açıklamayı buna göre yazdı. Öneri görünür tarayıcıda "Çalışma kodunu kontrol et" ile doğrulanmalı.

## Açık

- Tam Chromium seti, `check:lifecycle`, `check:sqlite` bu dilimde koşulmadı.
- Claude ile Fast 60 s bütçesi ölçülmedi; Opus 5.5 gecikmesi Fast için fazla olabilir (`ELMALI_CLAUDE_EFFORT=low` ölçülerek değerlendirilmeli; bütçe sessizce değiştirilmez).
- İnsan dinlemesi ve müzikal kalite karşılaştırması yok. T15.3 açık.
- Codex kodu ve testleri `ELMALI_PROVIDER=codex` için korunur.
