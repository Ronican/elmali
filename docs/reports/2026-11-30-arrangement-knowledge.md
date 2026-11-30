# Aranjman ve drop bilgisi — 30 Kasım 2026

Başlangıç: `feature/faster-generation` / `f0bf88b`. Solo çalışma; yalnız kaynak doğrulaması bir okuma alt agent'ıyla yapıldı. Kullanıcı isteği: kalite artsın, parçalar sıradan olmasın; katman katman girişler ve drop'lar.

## Eklenenler

- `skills/strudel/references/arrangement.md`: `arrange` ile bar bazlı form, katmanları teker teker getirme, build-up, drop öncesi boşluk, drop kontrastı, kick/bas alanı. Anahtar sözcüklerle seçilir (drop, build, yükselen, yavaşça, katman, intro, enerji …); mevcut "en fazla iki referans" sınırı değişmedi.
- İki özgün CC0 tam parça recipe: `elmali-techno-drop-form`, `elmali-deep-house-drop-form` (30 bar: intro, groove, kicksiz build, 1 bar boşluk, yeni hook ile drop, outro). Corpus `elmali-strudel-recipes-v4`.
- 4 yeni kaynak (Ableton Making Music: Dramatic Arc, Subtractive Arranging, Song Form; Learning Music song structure); `beatport-peak` ve `strudel-factories` yeniden kullanıldı. Yalnız bağlantı ve özgün özet; metin/örnek/ses kopyalanmadı. Hızlanan roll, filtre rampası, drop öncesi boşluk ve seviye önerisi kaynak iddiası değil, proje pratiğidir (referansta böyle yazılı).
- `server/compose.ts`: aranjman referansı seçildiğinde 3 recipe yerinden biri en iyi eşleşen `drop` etiketli tam parçaya ayrılır.

## Bulunan hata

İlk GREEN denemesinde arama `elmali-techno-drop-form`'u 1. sırada döndürdüğü halde envantere girmedi: gelişim kartlarının örnek recipe'leri 3 yerin tamamını dolduruyordu. Bu yüzden yukarıdaki ayrılmış yer eklendi.

## RED / GREEN

- RED: `ELMALI_TEST_PORT=4327 npx vitest run server/product-context.test.ts tests/strudel-examples.test.ts --no-file-parallelism` → 5 beklenen hata (26≠28 recipe; drop isteği referansı/örneği almıyor).
- GREEN: tam unit **690/690**; typecheck, lint, build, `git diff --check` geçti. `knowledge/coverage.json` kaynak sayısı 33→37.

## Runtime kanıtı

`ELMALI_TEST_PORT=4323 ELMALI_RECORD_AUDIO_EVIDENCE=1 ELMALI_RECIPE_IDS=elmali-techno-drop-form,elmali-deep-house-drop-form npx playwright test tests/audio-smoke.spec.ts -g 'T09 every original recipe'` → 1 passed (1,1 dk), headless Chromium. Kaynak: `f0bf88b` + bu değişiklik. İkisi de 120 BPM / 30 bar, `MEASURED_OUTPUT`, tepe 0,260 / 0,237, 0 clipped. `ELMALI_RECIPE_IDS` bu dilimde eklendi; eski kanıt dosyaları yeniden yazılmadı. Sağlık ölçümü 4 saniyelik pencere, dinleme değildir; `listening: pending`.

## Kör dinleme (30 Kasım, kullanıcı)

Aynı istek ("128 bpm dark techno olsun ve arkadan yavaşça yükselen bir piano olsun"), Standard, Opus 5.5; proje adlarına atama rastgele. A = `f0bf88b` (önce), B = `76ca36a` (sonra).

| | activeMs | ana çıktı token'ı | onarım | aranjman referansı | recipe envanteri |
| --- | --- | --- | --- | --- | --- |
| A (önce) | 62,4 s | 5.072 | 0 | yok | 3 house |
| B (sonra) | 62,7 s | 5.844 | 0 | var | techno drop formu + 2 house |

Kullanıcı ilk dinlemede kararsız kaldı. Eşleşme ve iki kodun yapı farkı açıklandıktan **sonra** "B daha iyi" dedi; bu yüzden karar tam kör değildir. Her sürümden tek örnek, tek dinleyici: zayıf bir olumlu işaret, kalite kanıtı değil.

Gözlem: B'nin kodu techno drop örneğinin iskeletine çok yakın (bölüm sırası ve uzunlukları büyük ölçüde aynı, bas kalıbı neredeyse aynı; notalar ve piyano katmanları özgün). Parçaların birbirine benzemesi riski var.

## Açık

- Farklı iskeletlerde 2–3 tam parça örneği (çift drop, breakdown'lu uzun yükseliş, boşluksuz kademeli gelişim) ve benzerlik izleme.
- Ses tasarımı ve miks bölümleri; beğeni kütüphanesi.
