# T06 product studio integration — live checkpoint

Task `task_7ea469b2f0e5`, dispatch `ctx_0fd8c10b03d6`, worker `orca_session_id:2ea934e9-094e-4739-8942-334efc877264`. Coordinator `term_36b35743-00a8-4b48-a83d-4f3d9ee4939e`. CLI `/Applications/Orca.app/Contents/Resources/bin/orca`. Exact clean launch HEAD/base `953dd05e6f0ce3ad773ea41b6389f0125140f4fe` verified against coordinator inbox and ask answer. No new workers, real Codex, user-data fixtures, or production provider fallback.

Coordinator-authorized dependency cherry-picks: shared validation contract `921ddf0` → `3fbed26`; audio boundary API `f25a973` → `52f8a02`; owner test typing correction `e59ee18` → `8999962`; true pre-boundary replacement `3325504` → `daa0b88`. These shared/audio changes are owner-authored imports, not UI worker mutations.

## Behavior delivered at first checkpoint

- Real `/api/status`, session/CSRF, project/settings/draft/run/input/cancel/proposal/decision/restore APIs. Generate awaits successful autosave and uses its current server version. Pending proposal requires explicit close. Active production preserves unsent text and offers explicit cancel-and-send. Enter/Shift+Enter/IME maintained.
- SSE uses atomic snapshot.lastSeq, duplicate suppression, terminal-event rejection, connection recovery and snapshot refresh on gaps. Global sequence gaps may represent other projects; refresh never triggers generation. Server metadata refresh preserves dirty or uncertain local documents. Old project stream closes on switch; active run cancels and audio stops before project replacement.
- Installed CodeMirror `unifiedMergeView`, `Chunk.build`, `originalDocChangeEffect` and navigation commands provide an editable independent inline candidate and keyboard diff. Candidate autosave is versioned, retains errors and retry IDs. Per-hunk accept/reject and all/close use actual transactional backend decisions; acceptance never plays audio. Manual code makes old proposals stale; explicit close-and-regenerate captures current draft.
- Actual audio controller bound through lazy UI transport, nativeEvent captured before awaits, immutable flushed selection, exact hash/engine/sample/epoch checks, mandatory syntax/runtime/sample gating, separate active/queued/accepted/proposed labels, preview invalidation, Stop/disposal and actual volume API. Controller is never created by project loading or acceptance. Real audio browser validation is withheld until coordinator grant; these controls are not yet full audio acceptance evidence.

## RED evidence

| Command | Actual failure |
| --- | --- |
| `ELMALI_TEST_PORT=4315 ELMALI_STUDIO_FIXTURE=1 npm run test:e2e -- tests/studio.spec.ts` | Working actual HTTP + temporary SQLite + Chromium; initial chat test expected enabled Gönder, received disabled. |
| `npm test -- src/events.test.ts` | Callable reducer stub: 2 failures, expected streamed `Ritim` but empty, expected cancelled but running. |
| `npm test -- src/proposals.test.ts` | Callable hunk stub: 2 failures, expected two hunks but zero, expected accepted128 but120. |
| Browser candidate/decision scenario | Commit-success/response-loss plus SSE removed pending proposal and retry control; actual30s timeout on detached retry button. Pending command retry now renders independently of proposal lifetime. Target GREEN1/1. |
| `ELMALI_TEST_PORT=4315 ELMALI_STUDIO_FIXTURE=1 npm run test:e2e -- tests/studio.spec.ts tests/editor.spec.ts tests/recovery.spec.ts tests/bootstrap.spec.ts` | 16/17 passed; uncertain restore SSE overwrote locked local code, expected `s("bd*4")`, received empty. |
| `npm test -- src/project-state.test.ts` | Same restore regression, 1/9 failure: expected saved work, received restored. GREEN9/9 after uncertainty barrier applied to SSE and refreshed snapshot. |

Dependency install `npm ci --ignore-scripts` was environment setup, not RED. Official CodeMirror reference fetch returned403; installed6.12.2 declarations were read before implementation. Syntax/runtime/sample success is only actual controller evidence; audioHealth:not_run remains legitimate.

## Validation and remaining work

First checkpoint fresh `npm run typecheck`, `npm run lint`, `npm run build` all exit0. `ELMALI_TEST_PORT=4315 ELMALI_STUDIO_FIXTURE=1 npm run test:e2e -- tests/studio.spec.ts tests/editor.spec.ts tests/recovery.spec.ts tests/bootstrap.spec.ts` →17/17 Chromium PASS19.9s, including actual lost-response recovery and SSE disconnection. `npm test` →230/230 across22 files after restore regression (full result verified before commit). Existing foundation tests now assert enabled product controls and silent transport; intentional stale-tab test disconnects its SSE to preserve an actual old-version conflict.

Browser uses port4315, own Playwright contexts and mkdtemp SQLite. `scripts/studio-test-server.mjs` explicitly imports existing `FixtureProvider` and creates actual product app with `{provider,dataDir,uiRoot,port}`; test-only disconnect/complete controls never enter production index. Standard `scripts/test-server.mjs` ALWAYS uses this explicit fixture composition. Real production start/dev lifecycle smoke remains in `scripts/check-lifecycle.mjs`; production index retains official Codex.

## Default E2E isolation correction

Coordinator integration review caught a serious launcher bug in457ebd5: new studio tests sent generations by default, while the wrapper still selected fixture only with an environment flag. Coordinator's default root suite therefore invoked official Codex on disposable test data,10 passed/7 failed; seven real test-data starts were observed (two completed/four cancelled/one running at capture), with later terminal status unavailable after normal test-server teardown. Coordinator corrected its attempted SIGINT statement: exact Playwright PID had already exited, so no forced-stop success is claimed. This worker's prior browser commands all explicitly selected fixtures and performed no actual Codex inference.

Correction: standard wrapper unconditionally launches `studio-test-server.mjs`. `npm test -- src/studio-test-host.test.ts` RED1/1: spawned default host with Codex replaced by an inert local executable, expected fixture connected true, received false. GREEN1/1 after correction: actual default host status, explicit fixture stats, real HTTP/SQLite run202 and exactly one fixture start; blocked executable never invoked. This test does not launch an actual Codex binary. Child SIGTERM and awaited exit release4315; only test-owned temp paths cleaned.

Open: mounted validation assignment service, source/coverage API and T13 event integrations await owner commits; real audio UI Play/Apply/Stop/Preview awaits exclusive resource grant. Human listening/real Codex/whole T15 acceptance are coordinator-owned. Existing Vite>500kB chunk warning remains; no config/package/lock edits. Final exact commands, commit SHAs, screenshots and risk accounting will replace this live checkpoint after integration settles.

## Audio and next integration checkpoint

Coordinator granted exclusive UI audio at `msg_9dd24dd2d76d` after its root26/26 audio sweep; no actual audio was executed before grant. Owner6405ae9 imported as855fd6f, resolving append context by retaining only its two new T07 regressions and required AudioHealth import. Root accepted mechanical resolution. Shared Run duration/metrics/task identities c278c55 imported45114da; canonical snapshot7494bea imported9863c9c.

`ELMALI_TEST_PORT=4315 ELMALI_UI_AUDIO=1 npm run test:e2e -- tests/studio.spec.ts -g '@audio'` →3/3 actual Chromium PASS15.2s. First Play flushes and creates a real running AudioContext; actual AudioWorklet nonzero source health is passed; Apply capturesv2 while ordinaryv3 edit leaves queue unchanged, old clock changes to128BPM, Stop clears queue, reload stays silent. Preview stops main, explicit exit and candidate edits stop without automatic resume. Other-tab ownership error is visible; project create stops/unlocks and other tab takes ownership only on a new Play click. These are controller/UI integration evidence, not human listening approval.

Further RED/GREEN: `npm test -- src/project-state.test.ts` lost-cancel receipt expected two same-ID requests, got one; now preserves terminalized pending cancellation and retries its receipt. `npm test -- src/events.test.ts` resumed parent retained obsolete input question; now actual public running task clears it. `npm test -- src/transport.test.ts` same-code60s cache incorrectly accepted30s; now exact pinned whole-bar normalization gates reuse. Same command failed-evaluation check expected failed but undefined; now exact selected hash carries honest failed/unavailable/not_run checks without disrupting active sound. Source URL test rejects executable/opaque/guessed links.

New validation client consumer is unit-tested but not yet wired to Generate until actual mounted backend merges. Tests prove one exact assigned runtime/epoch, prepare without Play/Preview/Apply, audioHealth:not_run, same command/payload on response-loss retry, no revalidation and no authority from another lease/old epoch. Fifteen-second lease heartbeat and epoch renewal use actual documented APIs. `npm test -- src/validation-client.test.ts src/transport.test.ts src/events.test.ts src/project-state.test.ts src/sources.test.ts` →22/22. This checkpoint intentionally precedes authorized exact rootfdb9c4d merge for full mounted validation/knowledge/duration/snapshot integrations; no full settlement claimed.
