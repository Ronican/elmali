# T13.3-R — public child lifecycle and review boundary

Task `task_07d310ff1b2c`, dispatch `ctx_9b60c10cc4ef`; source HEAD verified before edits: `fb08e820ae5b46caf1017e0543f05e8aa6d66bea`. AGT-06/07, G04 regression slice. Fixtures only: Node v22.23.1, Vitest v5.0.3, independent temporary file-backed SQLite, `ELMALI_TEST_PORT=4316`. No live evaluation/provider/audio/browser accessed; no new agents.

## Lifecycle RED

Initial command could not run because this new worktree had no dependencies (`sh: vitest: command not found`, exit127); this is **not RED evidence**. `npm ci --ignore-scripts` installed245 packages, audited246, zero vulnerabilities; package/lock unchanged.

`ELMALI_TEST_PORT=4316 npm test -- tests/runs-http.test.ts -t 'deadline during review' --no-file-parallelism` → exit1, **2 failed /38 skipped**. While native cancellation was held behind a fixture gate, expected child `running`, got `completed` for validated parent completed/budget and `failed` for unvalidated parent failed/BUDGET_EXCEEDED.

`ELMALI_TEST_PORT=4316 npm test -- server/store.test.ts -t 'budget reload' --no-file-parallelism` → exit1, **2 failed /18 skipped**. Independently reopened SQLite incorrectly projected unfinished child as `completed`, both while foreground held (expected running) and for historical released parent (expected interrupted).

After only correcting projection, rerunning the first command → exit1, **2 failed /38 skipped**: raw last durable child `task.updated` was still `running`, expected `interrupted`. This separately proves missing durable terminal event rather than only a display defect.

Coordinator messages `msg_3d9a7d60c97b` and `msg_fae20df7f9bb` extended ownership to `src/project-state.ts` and existing state tests for caller repair. `ELMALI_TEST_PORT=4316 npm test -- src/project-state.test.ts -t 'updates remain visible' --no-file-parallelism` → exit1, **3 failed /13 skipped**: confirmed cancelled/interrupted/failed child SSE updates remained running after parent terminal.

## Lifecycle GREEN

`server/runs.ts`: after all native cancel promises resolve, or rejected cancellation is followed by confirmed provider close, persist terminal events for unfinished child tasks before releasing foreground in the same SQLite transaction. Budget/shutdown/failure cleanup uses interrupted; user cancellation uses cancelled. Preserve already-completed/failed child events and native identities, including delayed turn acknowledgments. Queued child receives its real thread identity after thread creation.

`server/store.ts`: pending cleanup keeps child event status unchanged. Historical unfinished children whose parent is terminal and no longer holds foreground project interrupted rather than inheriting completed; this fallback does not rewrite historical raw events. Parent task projection and parent outcome remain unchanged.

`src/project-state.ts`: apply cancellation/interruption/failure to a known unfinished child even after parent terminal; preserve project/sequence guards, known thread/turn identity, ignore late running/completed or unknown-child updates. A queued child's newly confirmed native identity can be attached.

Tests cover validated completed/budget parent with native child interruption; raw durable event and independent SQLite reload; unvalidated deadline; pending cancellation foreground ownership; child turn/thread creation races; cancellation failure awaiting provider close; completed first child preserved during later child cancellation; stale/late UI events. An intermediate strengthened race assertion exposed a missing late turnId; cleanup now uses the acknowledged child identity. Initial typecheck found misuse of the Run-only activeRun helper with task data; fixed using existing status values, no type changes.

`ELMALI_TEST_PORT=4316 npm test -- tests/runs-http.test.ts server/store.test.ts server/orchestrator.test.ts src/project-state.test.ts src/events.test.ts --no-file-parallelism` → exit0, **91/91 tests,5 files**,7.46s. `npm run typecheck` and `npm run lint` → exit0. `git diff --check` required before commit.

Lifecycle changed files: `server/runs.ts`, `server/store.ts`, `tests/runs-http.test.ts`, `server/store.test.ts`, `src/project-state.ts`, `src/project-state.test.ts`, this report. Commit SHA will be recorded after creation; root independently integrates and verifies.

## Remaining scope and risks

Adjacent review persisted only summary despite issues driving repair. Proposed bounded summary+issues result was escalated in `msg_d5756ad65779`; coordinator approved separate review-stage commit in `msg_3d9a7d60c97b`/`msg_ebf63fafbedf`. That implementation and its RED/GREEN evidence follow separately.

Historical raw events remain historical; projection cannot prove their original provider outcome. No real native-provider, browser, musical listening or evaluation proof is claimed. Fixture cancellation promises represent the existing provider's confirmation boundary; if provider cancellation and close both fail, foreground remains held and no confirmed terminal child event is emitted. No model, effort, budget, validation gate, shared schema, dependency, migration, plan, UI rendering or audio changes.
