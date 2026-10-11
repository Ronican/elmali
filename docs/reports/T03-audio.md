# T03 audio worker evidence

Dispatch `ctx_ff0347a06b54`, task `task_f16e9f06f2d6`, base `0dcefbc36e27b2764ec8e804690288435d25d6f2` confirmed by coordinator. Clean starting worktree; sole audio resource owner, port 4312. No Codex calls, user data, credentials or unrelated file edits.

## Bridge RED → GREEN (same worker/worktree)

`npm ci`: 230 packages, zero advisories, Node 22.23.1.

RED `npm test -- tests/audio-bridge.test.ts` (11 October 2026, 14:18 Istanbul): **11/11 assertion failures**, runner/imports work. Callable stub accepted stale/forged messages and failed to clear state. Expected false received true, expected playing received stopped, expected stopped received queued. Includes epoch/request/type/hash/engine/sample mismatch, malformed payload, eval-port forgery, duplicate reply and Stop invalidation.

GREEN `npm test -- tests/audio-bridge.test.ts`: **11/11 pass** (14:19 Istanbul). `npm run typecheck` and `npm run lint`: pass. Narrow port identity plus assigned request/type/full tuple/epoch and exact payload keys; Stop clears pending/active/queued and advances epoch. No refactor needed.

## Discovery

Official registry: core/mini/transpiler 1.2.6; webaudio 1.3.0 depends on core 1.2.6 and superdough 1.3.0. All declare AGPL-3.0-or-later. Exact dependency request sent to coordinator; package/lock remain coordinator-owned.

Experiment details and final verification/commit evidence will be appended before settlement. G02/G03 are discovery, not fabricated TDD. Listening quality and T14 calibrated health remain unmeasured.

## Discovery checkpoint (11 October 2026)

Browser: eight original scenarios pass (21.6s). Real WAV peak 0.009–0.052, sine ~0.045; output meter attached to actual superdough destination gain. No listening quality claimed. Infinite eval/query remains in Worker; Stop measured 29–70ms, recovery succeeds. Fourteen attacks include network/API/storage/import/nested Worker, direct and inherited-native forged controller messages, and oversized event count; no attack requests observed.

Replay regression exposed upstream retained audio controller/node pools and cross-context onended errors. Closing audio then replacing the entire opaque frame/port/epoch avoids reuse; errors now fail browser tests. Transient activation alone allowed automatic playback in the experiment; Play now requires trusted native input Event plus active activation. No autoplay policy override added.

Queued snapshot regression RED: `ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'queued snapshot'`: expected 128 BPM, received 144 (newly prepared candidate replaced queued reference). GREEN same command: 1/1 pass after queue captures immutable prepared object.

G03 targeted missed-boundary and delay-tail experiments: 2/2 pass, 9.3s. Missed target cycle1 at2.205805s moved to cycle2 at4.205805s (old120 BPM bar2s). Apply to silence scheduled no new notes yet native delay output remains after boundary: peak0.003418 at2.507755s (>0.3s after boundary). Stop closes audio and ends meters. Full evidence will be consolidated in experiment reports.

## Duration and lifecycle RED → GREEN

`ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'explicit 30'` RED: expected30/60/90 duration metadata, received undefined despite working real pattern runtime (1 assertion failure). GREEN:1/1 pass; actual executed120BPM maps30/60/90s to15/30/45 whole bars. Final extended case also proves constant event `.cps(128/240)`90s→48bars, and precise unsupported duration/event budget/dynamic/conflicting tempo errors. Installed `.cpm` source was checked: it transforms pattern rate, not global scheduler tempo; an initial test assumption that it implied128 transport was corrected to official `.cps` control, without rewriting upstream semantics.

`ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'prepare captures'` RED1: mutated caller input after async hashing led to128BPM under original120 code hash, expected120. Copying input before first await fixed that assertion. RED2 then exposed concurrent Stop returning two rejected promises instead of two fulfilled results (same running browser boundary,4.5s). Shared in-flight shutdown fixes overlapping Stop; final targeted GREEN1/1 pass (1.2s). Stop clears validation and final state is stopped. These are real behavior failures, not missing import/environment errors.

## Final evidence and handoff

| Check | Actual result |
|---|---|
| `ELMALI_TEST_PORT=4312 npm test` |39/39 pass,3 files;32 audio +7 bootstrap,14:48:43 Istanbul |
| `npm run typecheck` |pass |
| `npm run lint` |pass, zero warnings |
| `node scripts/audio-build.mjs` |self-contained Worker428060/frame737353 bytes; exact CSP SHA256 recorded in G02 |
| `npm run build` |pass; generated runtime copied to built public assets |
| `ELMALI_TEST_PORT=4312 npm run test:e2e` |14/14 real Chromium pass,35.4s;13 audio + existing shell |
| `git diff --check` |pass |
| `lsof -nP -iTCP:4312 -sTCP:LISTEN` |no listener after suite; exit1 with no rows, expected unused port |

Commits: `e39c662` bridge RED/GREEN; `10a7a0f` is coordinator dependency commit `7f45d1e` cherry-picked unchanged; `6d4016c1e6dbe52dd150897e95077f5f2e16d42f` isolated engine/source/test/build inventory; `78d69f872efb6f82fbfadd6b77a92ebb6440323c` normalized30–90s horizon and snapshot/Stop regressions. Coordinator already integrated bridge/runtime as17b2f6c/01a9e30 and owns build/dev script integration. Do not cherry-pick the dependency commit again.

Implementation ownership: `src/audio/{bridge,controller,events,eval-worker,frame}.ts`, local vendor declarations; `tests/audio-{bridge,events}.test.ts`, `tests/audio-smoke.spec.ts`, `tests/fixtures/audio/demo.ts`; `scripts/audio-{build,samples}.mjs`; pinned WAV/manifest/license/notice and generated-asset ignore under `public/audio/`; G02/G03 experiment reports and this report. No independently authored package/lock/shared/server/UI/config/migrations/plans changes. Existing patterns and installed bundler reused; no additional dependencies requested after Strudel. Generated runtime HTML is not committed. Codebase-memory tools unavailable and no `.codegraph/` index existed, so discovery used scoped direct source/contract reads.

UI API: `createAudioController({onState,onEvidence,onApplied,onQueued,onMissedBoundary})`; `prepare(string | {code,codeHash?,engineVersion?,sampleManifestVersion?,durationSeconds?})`; `play(nativeEvent)` from trusted click/pointerup/keydown; `stop()`; `dispose()`. React passes `event.nativeEvent`. Validation includes content/engine/sample/epoch plus normalized BPM/cycles/duration; audioHealth stays not_run. `scheduleApply()` and queue callbacks are early T07 support, not completed T07 UI integration.

Remaining risks: `onApplied` arrives at scheduling pre-roll; T07 display must respect targetTime before claiming audible active version (coordinator recorded this next-stage work). Finite event compiler supports30–90s constant-tempo jams and rejects unknown controls/over-budget/dynamic transport; no universal unrestricted Strudel support. Worker CPU timeout is proven, OS heap containment is not. Worklet-only effects/reverb were not claimed verified; measured native delay tail passes. No calibrated T14 pre-limiter audio-health, preview or listening-quality judgment, no device calibration. Coordinator must independently rerun merged evidence; this worker does not mark plan tasks complete.
