# Ses Motoru v2 ve Çeşitli Tam Form Tarifleri — 16 Aralık 2026

Başlangıç: `main` / `e3ea7d4` (Faz 0A `e1d54f6` `agy` motoru ve Faz 0B `e3ea7d4` yol haritası + manifest uyarısı düzeltmesi sonrası). Solo çalışma.

## Kapsam

1. **Worklet-bağımsız `superdough 1.3.0` sentez ve kontrollerini açma (`src/audio/events.ts`, `src/audio/frame.ts`, `src/instruments.tsx`):**
   - Yeni sesler: `supersaw` (5 sesli native WebAudio stereo detuned saw, `detune` `[0..1]`), `sbd` (analog pitch-sweep sub bass drum), `white`, `pink`, `brown` gürültü osilatörleri.
   - Yeni kontroller: filtre zarfı (`lpenv`, `lpattack`, `lpdecay`, `lpsustain`, `lprelease`), yüksek/bant geçiren filtre (`hcutoff`/`.hpf`, `hresonance`/`.hpq`, `bandf`/`.bpf`, `bandq`/`.bpq`), FM sentezi (`fmi`/`.fm`, `fmh`, `fmattack`, `fmdecay`, `fmsustain`, `fmrelease`), pitch zarfı ve vibrato (`penv`, `pattack`, `pdecay`, `vib`, `vibmod`).
   - `src/audio/frame.ts` içinde hem canlı `play()` hem `OfflineAudioContext` `render()` yollarında `registerNativeSupersaw(ctx)` çağrılır; `wrapSound` artık tüm `SYNTH_NAMES` + `SAMPLE_NAMES` kümesini sarar.
2. **Keşfedilen worklet sınırı:**
   - `superdough 1.3.0` içinde `getPhaser` (`phaserrate`/`phaserdepth`) ve `tremolo`/`tremolosync` (`tremolodepth`/`tremolophase`) `getLfo()` üzerinden `lfo-processor` AudioWorklet'ini çağırdığı için `initAudio({ disableWorklets: true })` sınırında `SYNTHESIS_FAILED` hatasına yol açtı.
   - Sıkı `disableWorklets: true` sınırı korunarak `phaser` ve `tremolo`/`tremolosync` allowlist'e alınmadı; `SKILL.md`, `timbre.md`, `arrangement.md` ve `capabilities.md` içinde açıkça worklet-gerektiren (kapsam dışı) kontroller olarak belgelendi.
3. **3 yeni özgün CC0 tam form tarifi (`elmali-strudel-recipes-v5`, toplam 31 tarif):**
   - `elmali-acid-double-drop-form`: çift drop iskeleti (`sbd`, `lpenv` asit bas, `white` noise `.hpf` yükseliş, `supersaw` breakdown, FM perküsyon, `triangle` lead).
   - `elmali-melodic-gradual-evolution`: boşluksuz kademeli gelişim (`supersaw` offbeat pad, FM tuşlular, `.hpf`, `triangle` motif).
   - `elmali-dub-breakdown-rise`: uzun breakdown + geç drop (`pink` gürültü, `.bpf` dub akorları, `sbd`, `triangle` dub cevabı).

## RED / GREEN

- **RED (`tests/audio-events.test.ts`):** `npx vitest run tests/audio-events.test.ts` → 6 beklenen hata (`supersaw`, `sbd`, `white`, `pink`, `brown` ve yeni kontroller `MISSING_SAMPLE` ile reddedildi).
- **GREEN:** `npx vitest run tests/audio-events.test.ts` → **48/48** geçti (yeni ses/kontroller kabul edildi; `pulse`, `bytebeat`, `shape`, `distort`, `crush`, `coarse`, `stretch`, `phaserrate`, `tremolosync` ve sınır dışı değerler reddedildi).

## Doğrulama

- `npm run typecheck`, `npm run lint`: geçti (`0` uyarı).
- `ELMALI_TEST_PORT=4327 npm test -- --no-file-parallelism`: **715/715** (47 dosya) geçti.
- `npm run build`: geçti (Vite public manifest uyarısı yok).
- `NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost ELMALI_TEST_PORT=4326 npx playwright test tests/audio-smoke.spec.ts -g "Faz 1 worklet-free|T09 wrong 120BPM"`: **2/2** geçti (`11.0 s`) — yeni sesler canlı Chromium'da sağlıklı çaldı ve `OfflineAudioContext` WAV render'ı geçerli `RIFF`/`WAVE` üretti.
- 3 yeni tarifin headless Chromium runtime kanıtı (`NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost ELMALI_TEST_PORT=4326 ELMALI_RECORD_AUDIO_EVIDENCE=1 ELMALI_RECIPE_IDS=... npx playwright test tests/audio-smoke.spec.ts -g 'T09 every original recipe'`, `2.1 dk`, `120 BPM`, `30 bar`):
  - `elmali-acid-double-drop-form`: `MEASURED_OUTPUT`, `peak: 0.4722`, `rms: 0.0492`, `clippedSamples: 0`, pencere `36.81–40.86 s`, `listening: pending`.
  - `elmali-melodic-gradual-evolution`: `MEASURED_OUTPUT`, `peak: 0.1982`, `rms: 0.0309`, `clippedSamples: 0`, pencere `36.74–40.79 s`, `listening: pending`.
  - `elmali-dub-breakdown-rise`: `MEASURED_OUTPUT`, `peak: 0.3276`, `rms: 0.0582`, `clippedSamples: 0`, pencere `36.75–40.81 s`, `listening: pending`.

## Açık

- Yeni ses paleti ve 3 tarifin insan dinleme değerlendirmesi (`listening: pending`) ve Faz 2 (`agy` hızlandırma + 4 istemlik sabit kulak/süre benchmark'ı) sonraki adımdadır.
