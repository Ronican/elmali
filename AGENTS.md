# Elmali çalışma sözleşmesi

Kullanıcının oturumdaki AGENTS.md ve talimatları önceliklidir. SPEC.md, ilgili SPEC-*.md, docs/contracts.md, docs/testing-strategy.md ve görevin tasks/todo.md bölümünü oku.

- Bu çalışma gözetimli Orca Run/Task/Dispatch akışıdır. Native subagent/OMX Team ile değiştirme. Yeni worker başlatma; kapsam/ortak dosya ihtiyacını koordinatöre ilet.
- Yalnız dispatch'in dosya sahipliğinde çalış. Planlar, shared sözleşmeler, package.json/lockfile ve migrations tek yazarlıdır. Görev açıkça devretmedikçe değiştirme.
- Davranış diliminde aynı worker RED → GREEN → gerekirse REFACTOR yapar. Ortam/import hatası RED değildir. Kanıtı docs/reports/<görev>.md içinde tut; gerçek komut/sonuç/commit/risk yaz.
- Git base SHA'yı görevin verdiği SHA ile doğrula. Mevcut çalışmayı koru, küçük yerel commit'ler yap. Public push, veri silme veya kapsam değişimi yetkisi yok.
- Ayrı test DB/port/browser context kullan. Gerçek Codex ve audio deneyleri kaynak sahibine aittir. Kullanıcı verisini fixture yapma; auth token okuma/kopyalama.
- Keşif G01–G04 için sahte TDD kanıtı yok. Failing kapıyı gizleme, kapsamı koruyan alternatif dene ve escalation yap.
- Doğal checkpoint'te Orca inbox'ı oku. Tamamlanınca canlı preamble'ın exact task/dispatch/handle/CLI ile worker_done komutunu bir kez gönder, sonucu açık succeeded/failed belirt; sonra idle.

Koordinatör ürün ilerlemesini tasks/todo.md'ye yalnız birleşmiş doğrulama ile yazar. Orca runtime lifecycle otoritesidir; docs/orchestration.md yalnız eşleme ve devam kaydıdır.
