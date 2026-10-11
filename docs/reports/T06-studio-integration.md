# T06 product studio integration

## Dispatch and scope

Task `task_7ea469b2f0e5`, dispatch `ctx_0fd8c10b03d6`, worker `orca_session_id:2ea934e9-094e-4739-8942-334efc877264`, coordinator `term_36b35743-00a8-4b48-a83d-4f3d9ee4939e`, CLI `/Applications/Orca.app/Contents/Resources/bin/orca`. Exact clean launch HEAD/base `953dd05e6f0ce3ad773ea41b6389f0125140f4fe` verified against coordinator inbox and blocking ask answer. Orca only; no new workers. Source, package, shared and migration changes outside UI ownership are exact coordinator-authorized owner imports, not worker-authored changes.

UI consumer integration is delivered and verified across actual chat/project/diff/audio/validation/knowledge APIs. Explicit offline research fixture seam is mounted and final gates passed. Product task status and whole T15 musical acceptance belong to coordinator.

## Delivered behavior

- Session/CSRF and actual HTTP/SQLite project creation, selection, settings, draft autosave, run start, input, cancellation, proposal/candidate decisions and restore. Generate flushes successfully before freezing fresh version and lease; failed save prevents generation or audio selection. Open proposal explicitly closes before another run. Active production preserves composer text and offers explicit cancel-and-send; Cancel remains separate from musical Stop. Enter, Shift+Enter and IME rules retained.
- Atomic snapshot cursor and actual SSE reconnect/dedup/gap refresh without second generation. Old stream closes on project replacement; run resolves/cancels, documents flush and audio stops before switch. Dirty or uncertain local text survives snapshots, delayed events and lost mutation receipts. Decision, cancel, input, restore and draft retries preserve command identity. New source IDs refresh public metadata without touching dirty draft.
- Installed CodeMirror6.12.2 unified merge/diff APIs provide independent editable candidate, versioned persistence, save errors, keyboard navigation and transactional per-hunk/all/close actions. A-reject/B-accept/reload and A-accept/reload/B-accept preserve semantics; manual edits make remaining changes stale. Invalid candidate acceptance still saves; it never starts audio. Duration-only equal-code acceptance works and persists through reload/restore.
- Actual controller APIs bind native gesture captured synchronously before flush/prepare, immutable selection, exact hash/engine/sample/epoch and pinned duration normalization. Mandatory syntax/runtime/sample checks gate playback; health not_run is legitimate. Active, queued, working, accepted and proposed snapshots have separate labels. Apply targets next safe bar; normal edits preserve queued selection, latest Apply replaces or visibly defers, missed boundary carries frozen metadata. Stop clears queue; Preview stops main/queue, editing invalidates it, exit never resumes. Volume and other-tab ownership use actual controller. Playing and prepared loop durations are explicit.
- Silent lease registers on active project/open/reload, renews every15s and after epoch change; fresh reload UUID cannot authorize old assignments. Generate still ensures freshness. Only current lease/epoch/project/active-run assignment prepares exact server code and persists actual checks; no automatic Play or invented successful checks. Result response-loss retry preserves one exact body/command. Real task/input/status and source/coverage data render without fake model tasks. Native IDs are optional keyboard-accessible details; synthetic terminal text is Turkish, actual public summaries stay intact. Source, runtime verification, signal health and listening are distinct.

## RED → GREEN evidence

| Command/scenario | Actual RED and correction |
| --- | --- |
| `ELMALI_TEST_PORT=4315 ELMALI_STUDIO_FIXTURE=1 npm run test:e2e -- tests/studio.spec.ts` | Initial actual HTTP/temporary SQLite/browser chat expected enabled Gönder, got disabled; minimal chat integration enabled product controls. |
| `npm test -- src/events.test.ts` | Callable reducer stub2fail: streamed Ritim absent, terminal cancellation stayed running. Later obsolete question persisted after resume; now public parent running event clears it. |
| `npm test -- src/proposals.test.ts` | Callable hunk stub2fail: zero vs two chunks; accepted120 vs128. Installed Chunk math handles insert/delete/newlines and partial rebase. |
| Lost decision browser | Successful SQLite commit plus lost response/SSE closed proposal removed retry button; retry now survives proposal lifetime and creates exactly one revision. |
| Browser restore; `npm test -- src/project-state.test.ts` |16/17 browser and1/9 unit failed because uncertain restore snapshot erased locked manual text; uncertainty barrier protects both SSE and snapshot. Lost cancel later expected two receipt attempts, got one; terminalized pending cancellation now retries same ID. |
| `npm test -- src/transport.test.ts` |60s cached validation accepted30s request; duration normalization now exact. Failed evaluation exposed no failed check; exact selected hash now records honest failure. Missed boundary expected frozen30s label, got old60s; boundary map now moves selection metadata and remains bounded to current/prior committed targets. |
| `npm test -- src/studio-test-host.test.ts` | Default host initially returned official-provider disconnected status with inert Codex stub; fixed unconditional explicit fixture. Later temporary UI-root marker absent because launcher used dist; now explicit root and assigned port, GREEN with dist/client temporarily absent and restored. |
| `ELMALI_TEST_PORT=4315 ELMALI_UI_AUDIO=1 npm run test:e2e -- tests/studio.spec.ts -g 'assigned browser validation'` | Expected persisted runtime passed, got not_run; wired current assigned runtime bridge, actual prepare and actual result API. |
| `ELMALI_TEST_PORT=4315 npm run test:e2e -- tests/studio.spec.ts -g 'fresh silent leases'` | Expected one project-open registration, got zero; App now ensures silent lease on project-id change. GREEN1/1: two distinct reload UUIDs, zero run requests, zero AudioContexts in all current frames, stopped transport. |
| `npm test -- src/project-state.test.ts` | Completed run introduced new source ID but cached metadata stayed empty (expected1, got0); unknown source IDs now refresh actual summary, GREEN13/13 preserving dirty local work. |

`npm ci --ignore-scripts` was environment setup, not RED. Official CodeMirror reference fetch403; installed declarations read before using unfamiliar merge APIs. New client/source tests initially GREEN are coverage, not fabricated RED. One partial-edit browser initially reloaded before autosave; corrected test to await actual saved status, not a product defect. An empty-state failure record dereferenced null during integrated browser load; actual pageerror diagnosed and explicit failure/snapshot guards fixed it.

Review mutation: temporarily inverted runtimeEpoch equality, transport tests failed3/5; source restored from copy and normal tests passed5/5. No mutation remains.

## Browser and audio evidence

First nonaudio UI gate17/17 passed19.9s. After mounted backend APIs and duration migration:

`ELMALI_TEST_PORT=4315 ELMALI_UI_AUDIO=1 npm run test:e2e -- tests/studio.spec.ts tests/bootstrap.spec.ts tests/editor.spec.ts tests/recovery.spec.ts` →24/24 passed35.6s, including7 actual runtime/audio cases. Assigned result persisted in SQLite and survived reload while health stayed not_run and playback stopped. Equal-code30s acceptance selected actual30s loop after reload. Invalid accepted code persisted while actual120BPM sound continued and Apply stayed disabled. Failed save prevented Play/Apply selection. First Play created real running AudioContext and continuous nonzero source AudioWorklet health passed. Queuedv2 survived ordinaryv3 edit, switched actual tempo128BPM, Stop cleared queue, reload stayed silent. Preview/exit/candidate edit stopped without resume; another tab reported ownership until project switch released it and explicit new Play succeeded.

`ELMALI_TEST_PORT=4315 npm run test:e2e -- tests/studio.spec.ts -g 'Turkish chat|Standard reports|manual edit after partial'` →3/3 passed3.6s. Actual child-review thread/status/result and run metrics, mounted knowledge coverage, manual edit after partial accept/reload, and1440/390 diff screenshots verified. Coordinator reviewed both screenshots with no blocking layout issue. Foundation checks also cover1440/1024/768/390/320 overflow, resize, focus, save keyboard, tabs and IME. Retained evidence:

- `tests/fixtures/studio/evidence/diff-1440.png`
- `tests/fixtures/studio/evidence/diff-390.png`

Exclusive actual audio grant `msg_9dd24dd2d76d` preceded every worker Play/Preview. Resource explicitly released by `msg_0089ec4d2b00`; after release only coordinator-authorized silent registration/no-Play fixture work occurred. Last missed-boundary metadata fix was unit-verified after release; forced missed-boundary UI rerun is not claimed. Underlying owner controller boundary regressions are imported and coordinator independently verified them.

## Gate results and isolation

Final fresh gates at final source checkpoint:

| Command | Result |
| --- | --- |
| `ELMALI_TEST_PORT=4315 npm test -- --no-file-parallelism` |414/414,36files PASS16.16s, including new owner seam and source-refresh regression. |
| `npm run typecheck` |exit0, client and server. |
| `npm run lint` |exit0, zero warnings. |
| `npm run build` |exit0; client705.60kB, gzip232.19kB, existing chunk warning retained. |
| `ELMALI_TEST_PORT=4315 npm run test:e2e -- tests/studio.spec.ts tests/bootstrap.spec.ts tests/editor.spec.ts tests/recovery.spec.ts --grep-invert '@audio'` |20/20 PASS23.7s after all latest imports and silent registration. |
| `git diff --check` |exit0. |

Final silent browser gate includes live trusted sourceId/title/link from actual selected inventory, native review IDs inside optional details, offline injected ResearchResult and real SQLite decisions. No additional model/audio play after resource release. Prior actual7/7 audio evidence remains separate. Final1440/390 images read and inspected; original coordinator-reviewed images retained alongside `tests/fixtures/studio/evidence/diff-final-1440.png` and `diff-final-390.png`.

Earlier mounted snapshot full serial4315 suite412/41236files passed15.84s; typecheck/lint/build exit0. Prior394/394 gate also passed. Intermediate393/394 plus targeted18/19 retries failed only EADDRINUSE4311 while authorized T13 `node tests/runs-codex-smoke.mjs` PID66763 held that port; no process was signalled. Owner a9a65d2 moved test fixture port to assigned env; subsequent412 gate proved recovery. Owner26766ba corrected schema3 expectations while retaining backup/WAL/future-schema checks after initial391passed2failed migration mismatch.

Explicit `scripts/studio-test-server.mjs` imports existing FixtureProvider and actual createApp with test-owned mkdtemp SQLite, own4315 and UI root. Owner e17fe81 researchService seam is consumed by explicit test-only no-network result with truthful gaps/no invented sources; summary/sourceIds and summary/issues schemas are handled separately. Default wrapper always starts this test composition; production index remains official Codex with no hidden fallback. Test-only fault injection/disconnect/complete routes never enter production. Browser faults may lose selected responses, but acceptance/revision/core state decisions use real HTTP and SQLite. Host regression replaces Codex executable with inert local stub and proves it never runs; authenticated fixture tokens never leave test.

## Commits and files

UI-owned checkpoints:457ebd59e639bc53b2c9aad5f09a3d6be3e92d84 (chat/SSE/diff),89f947a (safe default host),c6b90f7 (transport/source/validation consumer preparation),d0429fe (clean-build/assigned-port host),ae1efa29a7a21bc9c8c21f3992ee70c68f5b0eac (assigned validation/duration/fixtures/screenshots),5aff57f5d341cd1c961a8388885faf01d98e7f66 (silent project lease). Final source/fixture checkpoint `28dd175569dae50b398777a5fea1d69e23f91805`; this report is committed separately as final evidence.

Authorized imports:921ddf0→3fbed26, f25a973→52f8a02, e59ee18→8999962,3325504→daa0b88,5361b02→b7be12e,7494bea→9863c9c,6405ae9→855fd6f,c278c55→45114da,fdb9c4d→efe5978 merge,2af2562→db75630,997d534→5705989,26766ba→f399646,a9a65d2→ddd84d2,e17fe81→be4dfd7 (explicit research injection seam). Merge duplicate conflicts kept newer own UI; incoming full audio smoke preserved T09 prerequisites and owner T07 tests. No public push.

Owned UI source changes: `src/App.tsx`, `api.ts`, `chat.tsx`, `editor.tsx`, `events.ts`, `project-state.ts`, `proposal-panel.tsx`, `proposals.ts`, `sources.tsx`, `styles.css`, `transport-panel.tsx`, `transport.ts`, `validation-client.ts`, `validation.ts`; units `events.test.ts`, `project-state.test.ts`, `proposals.test.ts`, `sources.test.ts`, `studio-test-host.test.ts`, `transport.test.ts`, `validation-client.test.ts`. Owned integration files: `scripts/studio-test-server.mjs`, `scripts/test-server.mjs`, `tests/studio.spec.ts`, `tests/bootstrap.spec.ts`, `tests/editor.spec.ts`, `tests/recovery.spec.ts`, four retained screenshot files and this report. No worker-authored audio/backend/shared/package/lock/config/plan/SPEC changes.

## Limits and incident accounting

No worker real Codex inference or subjective listening approval. T15 musical pairs, all-device audio and human listening remain coordinator/source-owner scope. Existing Vite705kB chunk warning retained; no new dependency or config workaround. Failed unsaved text remains in memory with unload warning/download; forced process crash survival is not claimed. Silent audio frame teardown concern: read-only frame.stop unconditionally calls getAudioContext, potentially creating a suspended context when a never-played realm closes; audio owner was notified, current-frame zero-context regression does not claim teardown allocation absence.

Coordinator integration found the first launcher bug before isolation correction: its default root suite10passed7failed invoked official Codex on disposable test data because the old wrapper required explicit fixture flag. Seven test-data starts were observed (two completed/four cancelled/one running at capture); later terminal state unavailable after normal teardown. Attempted exact-PID SIGINT found PID already exited; forced-stop success is not claimed. This worker's earlier browser commands explicitly selected fixture and made no actual inference. Corrected unconditional fixture plus inert-executable regression closes the automatic default test path.
