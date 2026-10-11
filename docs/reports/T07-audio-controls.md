# T07 — audio transport hardening

2026-10-11. Orca task task_c69ecc07a6d6, dispatch ctx_c986926197ca. Exact clean integration base independently verified: 6b83d513ad2b838927d470a000a15c945c1d6403. Coordinator granted exclusive real audio port4312; Playwright isolated contexts and test-server-owned temporary SQLite directory. No real Codex, user data, shared/UI/backend/config changes.

## RED → GREEN

`ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'single audio clock'` failed the actual AudioContext assertion: target4.205804989s, acknowledgement4.011247166s (194.558ms early). The trusted runtime was instrumented at MessagePort.postMessage and AudioContext.resume; this measures the real audio clock independently of the implementation's reply fields. Environment/import errors were not counted as RED.

Keep scheduler lookahead, separate audible acknowledgement. Meter wakes only report Apply when AudioContext.currentTime reaches targetTime. Latest Apply replaces the immutable queue, including a second request during scheduler pre-roll: trusted synth/sample handles cancel the already-enqueued candidate; replacement emits at the same original bar boundary. Inside the final20ms synthesis lead-time guard a new request uses the following safe boundary; no partial-bar enqueue. Stop invalidates epoch, queue, pending commands and late prepare. Fresh realm after Stop clears Strudel context pools. Failed prepare invalidates selected validation without disturbing active or queued audio. Validation/active/queued getters return copies. Concurrent Stop/dispose and failed runtime mount remain bounded by550ms recovery plus browser overhead. Active synthesis errors now use persistent play/apply correlation, stop output and surface SYNTHESIS_FAILED rather than replying to a consumed prepare ID.

GREEN commands:

- `npm test -- tests/audio-bridge.test.ts tests/audio-events.test.ts`:32/32.
- `npm run typecheck`, `npm run lint`, `npm run build`:passed.
- `ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts`:17/17,44.2s, actual Chromium/Web Audio.
- `git diff --check`:passed.

Browser coverage retains G02's fourteen network/storage/control attacks (zero attack requests), infinite eval/query responsiveness, local sample integrity, trusted gesture and two-tab Web Lock. Adds latest Apply/edit/prepare failure, mutable returned snapshots, queued Stop/late prepare, unavailable mount/dispose, synthesis failure and pre-roll replacement. Existing actual120→128 quarter-onsets, missed boundary deferral, native delay tail and repeated Stop/replay pass.120BPM30/60/90s normalize to15/30/45cycles; invalid duration/event overload/dynamic or ambiguous tempo remain explicit errors.

## Files and delivery

Changed src/audio/bridge.ts,controller.ts,frame.ts and tests/audio-smoke.spec.ts; report is this file. Commit is the commit containing this report (`git log --format=%H -- docs/reports/T07-audio-controls.md`); exact SHA sent to coordinator after commit, avoiding a self-referential SHA. No dependency added.

## Limits

Acknowledgement may arrive one100ms meter wake late or later under suspended/background execution, never before target audio time. Audio deadlines are scheduled on the real clock; OS/device acoustic latency and musical listening quality are unmeasured. CPU-worker cancellation is preserved; OS heap containment remains G02's documented gap. Native delay tested, broad effects/hardware/background stress not claimed. Health/preview are subsequent T14; product UI acceptance remains integration-owned.

## Coordinator review follow-up: final20ms

After T14 commitf719358d1524a712e532c9f397bfbe2b3699f8f1, a targeted RED reproduced silent deferral: real inside-guard Apply produced zero missedBoundary events (expected1). GREEN adds exported BoundaryUpdate metadata to both onQueued/onMissedBoundary: targetCycle,targetTime,optional priorCommitted:{codeHash,targetCycle,targetTime},optional requestedAt. Previous and new audible acknowledgements remain independent; this condition must be displayed as deferral, not replacement.

Actual requestedAt2.188480726s, already-committed target2.205804989s (17.324ms lead), new safe target4.080804989s. Both actual acknowledgements delivered in order. `ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'inside final20ms|pre-roll|single audio clock'`:3/3,15.4s. Fresh typecheck/lint/build and diff check passed. User-controlled browser timing executes the real controller command, no fake AudioContext clock. Cancelling/reissuing under the10ms minimum event lead would risk a partial bar; the visible deferral preserves the clock contract.

Typecheck correction: the guard follow-up's browser regression cast was too narrow (TS2352), so its initial typecheck did not pass; the earlier command summary was incorrect. The test now uses exported BoundaryUpdate and optional metadata fields directly. Fresh typecheck/lint pass after this test-only correction; runtime behavior was unchanged by that correction. Subsequent coordinator review requires evaluating pre-boundary cancellation below20ms;20ms is a scheduler policy, not a measured irreversible hardware boundary.
