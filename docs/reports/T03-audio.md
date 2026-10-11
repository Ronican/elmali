# T03 audio worker evidence

Dispatch `ctx_ff0347a06b54`, task `task_f16e9f06f2d6`, base `0dcefbc36e27b2764ec8e804690288435d25d6f2` confirmed by coordinator. Clean starting worktree; sole audio resource owner, port 4312. No Codex calls, user data, credentials or unrelated file edits.

## Bridge RED → GREEN (same worker/worktree)

`npm ci`: 230 packages, zero advisories, Node 22.23.1.

RED `npm test -- tests/audio-bridge.test.ts` (11 October 2026, 14:18 Istanbul): **11/11 assertion failures**, runner/imports work. Callable stub accepted stale/forged messages and failed to clear state. Expected false received true, expected playing received stopped, expected stopped received queued. Includes epoch/request/type/hash/engine/sample mismatch, malformed payload, eval-port forgery, duplicate reply and Stop invalidation.

GREEN `npm test -- tests/audio-bridge.test.ts`: **11/11 pass** (14:19 Istanbul). `npm run typecheck` and `npm run lint`: pass. Narrow port identity plus assigned request/type/full tuple/epoch and exact payload keys; Stop clears pending/active/queued and advances epoch. No refactor needed.

## Discovery

Official registry: core/mini/transpiler 1.2.6; webaudio 1.3.0 depends on core 1.2.6 and superdough 1.3.0. All declare AGPL-3.0-or-later. Exact dependency request sent to coordinator; package/lock remain coordinator-owned.

Experiment details and final verification/commit evidence will be appended before settlement. G02/G03 are discovery, not fabricated TDD. Listening quality and T14 calibrated health remain unmeasured.
