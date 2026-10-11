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
