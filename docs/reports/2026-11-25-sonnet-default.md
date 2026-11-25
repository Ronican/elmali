# Varsayılan Claude modeli Sonnet 5.5 — 25 Kasım 2026

Başlangıç: `main` / `08dee3c`. Solo çalışma. Kullanıcı isteği: Opus 5.5 abonelik limitini hızlı tüketiyor; daha az token harcayan model denensin. Kullanıcı tek denemeden sonra Sonnet 5.5'i varsayılan yapma kararı verdi ("Evet, varsayılan yap").

## Gerçek deneme (kullanıcı isteğiyle 1 Fast istek, "Sonnet testi" projesi)

`ELMALI_CLAUDE_MODEL=claude-sonnet-5-5 npm run dev`; istek: "122 BPM sakin bir deep house: sıcak bas, yumuşak akorlar ve hafif hi-hat". Sonuç `completed`, öneri bekliyor.

| | Opus 5.5 (13 Kasım, "Ses testi") | Sonnet 5.5 (25 Kasım) |
| --- | --- | --- |
| UI'da gönder → tamamlandı | 27,1 s | 8,7 s |
| Çıktı token'ı | 5.372 | 929 |
| Girdi (cache write) | ~62,6 bin | ~23,3 bin |

Kaynak: Claude oturum kaydı (`~/.claude/projects/...codex-workspace`), init modeli `claude-sonnet-5-5`. Projeler ve istekler farklı olduğu için birebir A/B değildir. Uygulama içi tarayıcı panelinde Play `AUDIO_UNAVAILABLE` verdiği için dinleme yapılmadı.

## Değişiklik

- `server/claude.ts`: `DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5-5'`. Opus `ELMALI_CLAUDE_MODEL=claude-opus-5-5` ile seçilir. Model doğrulaması ve sessiz fallback yasağı değişmedi.
- README ve SPEC-agent-runtime varsayılan model satırları güncellendi.

## RED / GREEN

- RED: `npx vitest run server/claude.test.ts`, test beklentisi Sonnet'e çevrildikten sonra 3 beklenen hata (sağlayıcı hâlâ Opus bekliyor → model uyuşmazlığı).
- GREEN: sabit değiştirildi; model uyuşmazlığı testi "farklı model" olarak Opus'u kullanacak şekilde güncellendi. 6/6.

## Açık

- Müzik kalitesi (insan dinlemesi) ve Standard modda Sonnet süresi/inceleme kalitesi ölçülmedi. T15.3 açık.
