# T15 listening package — human judgment pending

All projects/data are synthetic T15-owned fixtures. No WAV/MIDI, cloud upload or user-project copy was produced. Original failed calls and main checkpoint remain unchanged; supplemental calls have distinct Run/command IDs and receipts.

## Locate exact accepted code

`final/listening-package.json` contains main initial/edit input, accepted code/hash/version, public messages/source IDs, validation and all attempt records. `supplemental-*.json` contains the distinct UI/regression input, accepted code, real proposal, public messages and persisted events. `accepted-inspection-green.json` supplies the separate real Dub initial Play/Stop check after its original HARNESS_ERROR. `final/metrics.json` links final native task outcomes, thread/turn IDs and timings; `final/failure-table.md` keeps every failed/blocked phase visible.

Current owned DB: `/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-i60r3t/data/elmali.sqlite`. Consistent final snapshot: `docs/evaluation/2026-10-11/final/elmali.sqlite` (local durable file; Git ignores SQLite). Original failed-cohort DB: `/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-M6ULz3/data/elmali.sqlite`.

## Reproduce listening without generation

After coordinator allocates port/audio again, start from repository root with the synthetic DB explicitly selected:

```sh
PORT=4318 ELMALI_DATA_DIR=/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-i60r3t/data npm run dev
```

1. Open `http://127.0.0.1:4318` in a fresh Chromium context. Select `T15 <case-id> standard` in **Proje seçimi**; exact project IDs are in `final/metrics.json`.
2. Verify accepted draft hash/version against the package. For initial versus edit, use saved revision history or copy the exact packaged accepted code into a separate synthetic project; preserve original evaluated revisions. Do not submit chat or regenerate.
3. Click **Çalışma kodunu kontrol et**, then **Play**. Listen to the full 30–90 second form, including its late edited phrase; inspect actual **Kod ve ses kontrolleri** and BPM/duration labels.
4. Compare initial/edit against fixture `preserve` and `listeningQuestions`. Record taste/genre judgment separately from technical signal checks.
5. Click **Stop**, reload to confirm silence, close browser/app and release audio. These instructions were not executed as a new post-evaluation session.

Four-second DOM health windows prove measured pre-safety output only during those windows. Melodic ending, Industrial late stabs, Chicago response section, Acid second-half filter, Tech last four bars, Afro second-half percussion and Dub final eight bars lie outside initial four-second windows. Code comparison supports preservation/change intent; it does not establish full-loop audio health, subjective taste or cultural genre authenticity.

Per-Run model/effort and random seed were not persisted. Safe official diagnostics after the configuration fix observed configured/selected `gpt-6-astra`/`xhigh`; this is not historical per-turn proof. Production budgets stayed Fast60s/Standard180s, official configured ChatGPT Codex only.
