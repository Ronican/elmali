# Enstrüman envanteri — 14 Ekim 2026

Kaynak: `src/audio/events.ts` izin listesi, `public/audio/manifest.json`, `src/audio/frame.ts`, `scripts/audio-samples.mjs`, `skills/strudel/references/capabilities.md`. Mevcut motor core/mini/transpiler 1.2.6; webaudio/superdough 1.3.0.

| Gerçekte erişilebilir ses | Kullanılabilecek rol | Sınır |
| --- | --- | --- |
| sine | Sub bass, yumuşak ton, vurmalı sentez | Akustik enstrüman kaydı değil |
| triangle | Yumuşak bass, kısa melodi | Piyano/çalgı bankası değil |
| sawtooth | Filtreli bass, lead/pad benzeri katman | Gerçek yaylı kaydı değil |
| square | Keskin synth bass/lead | FM veya fiziksel model değil |
| elmali_kick | Yerel kick sample | Tek sample, index 0 |

Manifestteki kick'in dosya boyutu ve SHA-256 değeri bu incelemede eşleşti. 44.1 kHz mono PCM16, 0.3 s, deterministik matematiksel üretim; CC0-1.0. Üçüncü taraf kayıt eklenmedi.

Yok: gerçek kapalı/açık hi-hat, clap, snare, shaker, conga/bongo/tom bankaları; piyano/Rhodes/organ, gitar, yaylı ve üflemeli sample bankaları; noise/FM/soundfont. Synth ile bir rolün taklit edilmesi bu enstrümanın gerçekten bulunduğu anlamına gelmez. Üst Strudel'in yetenekleri uygulamanın izin listesi değildir.

Tech-house için önerilen ilk genişleme sırası bir ürün değerlendirmesidir: kapalı/açık hi-hat → clap/snare → shaker/conga/bongo → elektrik piyano/organ. Bunlar henüz kurulmadı. Ayrı ses kökeni/lisans, yerel asset + checksum, manifest sürümü, validator ve yükleyici, composition envanteri/Strudel bilgi paketi, tarif uyumluluğu ve gerçek ses/dinleme kanıtı birlikte güncellenmeli. Yalnız RAG metnine çalgı adı eklemek çalışır destek sağlamaz. Mevcut tarifleri hash değiştirerek doğrulanmış saymak uygun değil.

## Sonraki geliştirme

Bu raporun başlangıç envanteri tarihsel durumdur. Aynı gün kullanıcı onayıyla percussion-v2 paketi eklendi: sekiz özgün sentezlenmiş vurmalı sample. Güncel kapsam ve yeni test kanıtı [paket raporunda](2026-10-14-percussion-pack.md); akustik kayıt/soundfont eklenmedi.
