# Token verimliliği — 13 Kasım 2026

Başlangıç: `feature/claude-engine` / `02339fc`. Solo çalışma. Kullanıcı isteği: tek talepte harcanan token azalsın, bekleme kısalsın. Efor değişikliği bu açık kullanıcı isteğine dayanır.

## Ölçüm (Claude oturum kayıtları, `~/.claude/projects/...codex-workspace`)

Ana üretim turu 7–13 bin çıktı token'ı (çoğu düşünme) ve 35–61 s; inceleme turu 4–5 bin token ve 18–25 s. Girdi her çağrıda ~50–80 bin token, önbellek okuması yok. "gecedeneme" Fast isteğinde girdi 262 bin karakter / 319 bin token: 177 bin karakteri ham karar günlüğüydü (`decisions`), aynı kararlar sınırlı `projectPreferences` özetinde zaten vardı. İnceleme turu tüm bağlamı (Strudel skill 16 bin, inventory 22 bin karakter, kararlar) yeniden alıyordu; onarım turu aynı oturumda tüm istemi yeniden gönderiyordu.

## Değişiklik

- Ana istem: ham `decisions` günlüğü gönderilmez; sınırlı (son 32) `projectPreferences` projeksiyonu kalır. DB kaydı değişmedi.
- Onarım: aynı oturum bağlamı tuttuğu için yalnız somut onarım talimatı gönderilir (≤2 KiB hata metni).
- İnceleme child'ı: yalnız istek, mevcut kod, aktif brief (niyet/kısıt/koru/süre/tempo/enerji/katman/tür), müzik planı, aday, müzikal inceleme ve doğrulama sonucu. Skill, inventory, sample manifest, tercih/karar geçmişi yok.
- Kaynak araştırması child'ı: yalnız istek, açılmış araştırma alıntıları ve seçili kaynak inventory'si.
- Efor (`server/modes.ts`): Fast kompozisyon ve onarım `low`; Standard kompozisyon sağlayıcı varsayılanı (Opus 5.5: `medium`); tüm child turları `low`. Model ve bütçeler değişmedi.

## RED / GREEN

- RED: `ELMALI_TEST_PORT=4327 npx vitest run tests/runs-http.test.ts --no-file-parallelism` → 4 beklenen assertion hatası (istemde `decisions` var; onarım istemi `"composition"` içeriyor; inceleme istemi tam bağlamı taşıyor; efor yok). Mevcut bir test ham `decisions` bekliyordu; kasıtlı davranış değişikliği olarak "gönderilmez" beklentisine çevrildi, kalıcı ret kararının `projectPreferences` ile ulaştığı assertion korunuyor.
- GREEN: 63/63; tam unit **682/682**; typecheck ve lint geçti.

## Gerçek ölçüm (kullanıcı isteğiyle 1 Fast istek, "Ses testi" projesi)

Deep house isteği: `completed`, **27.1 s** (önceki Fast: 56.7 s), çıktı **5.372 token** (önceki Fast: 10.708). Girdi ~62.6 bin token (cache write). Projeler farklı olduğu için birebir A/B değildir; müzikal kalite ve dinleme ölçülmedi.

## Açık

- Girdinin çoğu Strudel skill + bilgi inventory'si. Sabit skill'i sistem istemine taşıyıp önbellekten okutmak sonraki adım; içerik kırpma kalite etkisi ölçülmeden yapılmamalı.
- Soru yanıtı sonrası devam turu tüm istemi yeniden kurar (aynı oturum); ayrıca sadeleştirilebilir.
- Standard'da düşük eforlu incelemenin sorun yakalama oranı ölçülmedi. Fast `low` efor ile kalite farkı dinleme gerektirir.
