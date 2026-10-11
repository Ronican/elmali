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

## Final authoritative boundary semantics (supersedes20ms policy)

Coordinator challenged the arbitrary20ms limit. Replaying the new latest-only assertion against the previous committed runtime gave a genuine RED: old128 candidate remained among post-boundary events. No API/device evidence justified declaring a future target irrevocable. Replace whenever the true AudioContext clock is still before target, cancel old trusted sound handles, and allow replacement events below the scheduler's normal10ms lookahead guard. If true clock has crossed target, queue next full bar and preserve both real acknowledgements; pending committed transitions retain BoundaryUpdate deferral metadata.

Actual Chromium cancellation proof: target2.211609977s; request2.194285714s (17.324ms before). Old sine source was enqueued with start2.211609977s, stopped at audioTime2.194285714s before onset. New triangle source was enqueued at audioTime2.194285714s with the same2.211609977s onset. Only144BPM candidate acknowledged; no128 onset remained at/after boundary. Crossed-clock case: request2.211700680s after old target2.205804989s; no cancellation, old128 acknowledged at that boundary and latest144 at4.080804989s, visibly queued. Real source.start/source.stop and real currentTime were instrumented; no fake clock or arbitrary minimum audio lead claimed.

`ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'inside final20ms|crossed audio boundary'`:2/2,11.1s; earlier combined clock/pre-roll suite3/3,15.3s. Fresh typecheck/lint/build passed. Sub-quantum/hardware/background timing still unmeasured; this proof covers the requested Chromium path and an actual17ms cancellation/reissue. The earlier20ms deferral report is historical, not final behavior.

## Final bounded recovery / immutable Play startup review

Lost-ack RED: actual Play starts sound but its trusted playing reply is delayed4500ms beyond4000ms command timeout. Controller rejected/unlocked while old meter count continued40→49 after rejection. GREEN: non-prepare/non-stop command timeout closes/replaces the runtime and then surfaces AUDIO_TIMEOUT; startup failure waits for Stop before releasing its exact held lock. Stale lock callbacks check playback intent before holding, and an older startup cannot release a successor's lock. Delayed reply cannot revive epoch; other tab obtains ownership only after explicit Play. Prepare timeout alone preserves old active audio.

Independent reviewer identified mutable prepared across startup await. This audio owner reproduced through real AudioContext.resume barrier: Prepare120/kick A, start Play A and hold resume, complete Prepare144/triangle B, release resume. RED first scheduled event was144/triangle while controller attributed Play to A. GREEN captures selected Prepared before first await, then checks epoch after resume, initAudio and AudioWorklet startup; active remains120/kick while latest selected preparation remains144. Stop cannot revive startup across epoch. No corpus/skill remapping needed.

Actual continuous worklet measurement also avoids polling a kick waveform at the same silent inter-onset phase: original instantaneous sample poll intermittently observed0 or0.000970<0.001 despite actual positive signal. Sample smoke now checks the real accumulated pre-safety health peak; timed-out playback checks recorded real meter history before timeout. Threshold remains0.001 and no passed status is fabricated. Product meter's instantaneous contract is unchanged.

Final affected real Chromium sweep:
`ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'Play captures prepared|timed-out Play|known sample|first Play|T14 preview|Stop cancels|inside final20ms|crossed audio boundary|single audio clock'` →10/10,45.8s. Includes actual clock/source cancel/start, immutable startup, late reply/timeout cleanup, replay/exclusive owner, queued Stop and preview boundaries. Previous whole audio24/24,2.6m included unchanged T09/T14 actual signal/recipe cases; coordinator requested bounded recovery verification without repeating unaffected corpus execution.

Fresh default fullunit encountered only T01 port4310 EADDRINUSE (174/175); bootstrap supports ELMALI_TEST_PORT. No foreign listener stopped or unowned test changed. Rerun full suite on owned4312:175/175. Fresh typecheck/lint/build and diff check passed. Final completion/source release awaits commit and final inbox check.
