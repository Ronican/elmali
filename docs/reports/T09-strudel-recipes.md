# T09 — original pinned Strudel skill and recipes

2026-10-11. Orca tasktask_c69ecc07a6d6/dispatchctx_c986926197ca. Sequential audio owner after T07/T14; original exact integration base6b83d513ad2b838927d470a000a15c945c1d6403. Exclusive actual audio4312; temporary test-server DB and isolated Chromium contexts. No real Codex, backend/importer/shared/UI/package changes.

## RED → actual runtime GREEN

`npm test -- tests/strudel-examples.test.ts` failed a meaningful trust gate in a working environment: expected runtime_verified, received sourced. Five new original recipes initially had runtimepending,checkedAtnull and were not labelled verified. After actual execution, exact code SHA-256,engine/sample versions,60s/30cycles/120BPM and measured health were compared before promotion. Every evidence path and checkedAt now matches its recipe. Listening remains pending.

`ELMALI_RECORD_AUDIO_EVIDENCE=1 ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'inside final20ms|T09'`:3/3,1.2m. Includes every recipe in the actual isolated runtime and wrong120BPM conversion/missing sample regressions. No mocked evaluator or offline API used. Arrangement runs into its third section after40s; its measured4s window starts40.843900s and ends44.907392s, so the later bass/melody layers were rendered, not merely scheduled. Remaining recipes have full rendered4.063492s signal windows.

| Original role / ID | Peak | RMS | Checked UTC |
|---|---:|---:|---|
|drum:elmali-techno-drum|0.146287|0.023722|12:20:23.030Z|
|bass:elmali-house-bass|0.058370|0.008901|12:20:29.503Z|
|melody:elmali-house-melody|0.089616|0.024791|12:20:34.687Z|
|effects:elmali-techno-echo|0.056806|0.007505|12:20:40.032Z|
|arrangement:elmali-techno-arrangement|0.134870|0.025887|12:21:26.397Z|

All windows passed measured output,0clipped samples. The echo initially failed an instantaneous meter assertion at a legitimate rest even while its full signal window had passed; test corrected to full-window peak, preserving sparse rhythm. Wrong `setcps(120/60)` and `setcpm(120)` each fail UNSUPPORTED_TEMPO (480BPM); public/default `bd` fails MISSING_SAMPLE; `setcps(0.5)` returns120BPM and local kick succeeds. Earlier G02 tests retain30/60/90s and dynamic/ambiguous tempo/event-limit checks.

## Corpus / skill handoff

`knowledge/strudel/recipes.json` has KnowledgeCorpus shape `{version,sources,cards:[],recipes}`. Each recipe matches server/retrieval.ts Recipe: id/title/family/genreId/aliases/tags/sourceIds/reviewedAt/status/origin/license/bpm/code/purpose/engineVersion/sampleManifestVersion/validation/listening. Families/genreIds are existing techno or house; representative roles only, no whole-genre coverage claim. IDs above are stable. Sources: strudel-cycles,strudel-synths,strudel-effects,strudel-mini.

Each `knowledge/strudel/evidence/<recipeId>.json` carries id,checkedAt,codeHash,engineVersion,sampleManifestVersion,runtimeEpoch,bpm,loopCycles,durationSeconds,canonical shared checks,actual health window,scheduled event deadlines,listeningpending,method. Evidence dates/hashes come from actual runtime, not manually invented success. Backend later binds these proofs to its validationId/assignedRuntimeId; controller currently exposes code/version/epoch, not backend job IDs. No fictitious assignment IDs added. Canonical checks contain `{status}` objects; verifyRecipe's adapter may flatten statuses after genuine assignment/provenance checks. Corpus import/agent loading remains later backend ownership as dispatched.

Skill at `skills/strudel/SKILL.md` is compact original instruction: fixed4/4,120BPM0.5CPS,whole-bar30–90s horizon,onsets/continuations,layer-preserving edits,pinned native synth/local sample vocabulary,allowed numeric ranges,repair and actual evidence boundaries. Original recipe/sample code CC0-1.0; installed engine AGPL notices retained separately. Kick manifest/hash/provenance unchanged; no third-party sample/music copied. Human hearing/musical quality not claimed.

Official sources browsed2026-10-11: [cycles](https://strudel.cc/understand/cycles/),[synths](https://strudel.cc/learn/synths/),[effects](https://strudel.cc/learn/effects/),[mini notation](https://strudel.cc/learn/mini-notation/),[samples](https://strudel.cc/learn/samples/). Source summaries are original and short; no docs examples copied. Upstream Codeberg automatic open failed; installed source/package pins were inspected and upstream provenance link retained. Original sample is mathematical CC0, not a public sample bank.

## Checks and delivery

Target unit `npm test -- tests/strudel-examples.test.ts tests/audio-analysis.test.ts tests/audio-bridge.test.ts tests/audio-events.test.ts`:36/36. Fresh typecheck/lint/build passed. Whole-repository `npm test`:175/175,13files. Owned actual audio sweep24/24,2.6m (before subsequent T07 timeout recovery follow-up); all five recipe executions and both conversion/sample regressions passed. Canonical source-collision regression ensures strudel-cycles exactly reuses knowledge/sources.json; other source IDs are unique. Skill-creator quick_validate.py cannot run because environment lacks PyYAML; no project dependency added. Stdlib checks for frontmatter/name/description,unfinished placeholders and every relative link passed; real recipe behavior has independent browser tests.

Changed skills/strudel/SKILL.md;knowledge/strudel/recipes.json and five evidence files;tests/strudel-examples.test.ts;T09 scenarios in tests/audio-smoke.spec.ts;this report. Commit is the commit containing this report; exact SHA sent afterward. T07 future-target cancellation and test-only type correction were delivered in separate preceding commits3325504/aa007f3, with historical guard follow-ups explicitly superseded in T07 report.

## Remaining limits

No full genre inventory or listening quality claim. Human listening and broad reverb/hardware/background timing remain pending. Recipe importer, real agent skill attachment and product UI acceptance belong to following backend/UI integration owners; no user data/auth/provider calls made. Source health windows are signal checks, not whole60s musical approval; arrangement later section was actually sampled. OS heap containment remains G02's documented gap.
