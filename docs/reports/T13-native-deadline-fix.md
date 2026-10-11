# T13.3-R2 — native deadline ordering

Task `task_9b3864856801`, dispatch `ctx_77a52ad8ffc7`. Clean starting HEAD verified with `git rev-parse HEAD`: `ab767a22a343b570b977e48afb113ea19417172e`, matching assigned base `ab767a2`. Implementation/test commit: `62f270dae3c6d1f57a9d3755ef753588bcc6b325`.

## Reported failure and contract

Coordinator supplied T15 Minimal Standard EDIT run `0b8ff070-d127-41d9-8831-75722b077851`: candidate passed browser syntax/runtime/sample at 15:08:00; child `4977ea09-3e50-410d-86cf-c41fe3496bff`, native thread `01a12b81-a974-7202-b470-37bc73f9f9fe`, returned `BUDGET_EXCEEDED` at 15:09:56.204; parent failed after 180004ms. This worker did not access or rerun that evaluation. Its historical failure remains unchanged.

Read workspace AGENTS.md, SPEC.md, SPEC-agent-runtime.md, docs/contracts.md, docs/testing-strategy.md, T13 tasks/todo.md section, and prior T13 reports. AGT-07 permits a previously checked candidate as `completed/finishReason=budget`; absent or invalidated candidates must fail. The global timer already implemented this policy, but native child errors, parent finished errors, candidate deadline checks and start/repair rejection catches could fail first and discard the fallback.

## RED

Dependencies were absent in this clean worktree. `npm ci --ignore-scripts` installed 245 packages, audited 246 with zero vulnerabilities, and left package/lock files unchanged. Bootstrap is not RED evidence.

2026-10-11 18:14:09 TRT:

```sh
ELMALI_TEST_PORT=4316 npm test -- tests/runs-http.test.ts -t 'deadline during review' --no-file-parallelism
```

Exit 1: **3 failed, 1 passed, 40 skipped**. Existing HTTP/temporary file-backed SQLite test was expanded with deterministic native-child completion, native-parent completion and native-child start-rejection ordering. All three native-first cases expected a fully validated candidate's parent to be `completed` with foreground still held, but received `failed`. The global-first case passed. Fake Date moved to the actual run deadline with `vi.setSystemTime`, without delivering timers; native expiry therefore reached backend handling before the captured global callback. This is an assertion failure in the product behavior, not an environment/import failure.

## GREEN and safety coverage

`server/runs.ts` adds one guarded `finishBudget(id)` decision using the existing validatedCandidates map, saveCandidate transaction and cleanup. Global expiry, parent budget-finished events, completeCandidate deadline/native child errors, repair start catches and initial launch catches share it. Only recognized budget errors take this branch. Cancelled events retain cancellation behavior; auth, rate-limit, provider and validation errors retain existing failure handling. Already-terminal runs ignore later expiry, preventing duplicate proposal/terminal persistence or redundant cleanup from a stale timer.

No validation requirements or candidate invalidation rules changed. A concrete review issue still removes the candidate before repair. Native child failures retain their durable failed result; pending children become interrupted only after confirmed cleanup, preserving the earlier T13 lifecycle fix. All native cancellation promises and pending start/candidate work still settle before foreground release.

2026-10-11 18:14:58 TRT: same RED command exited 0, **4 passed /40 skipped**. Expanded safety command at 18:15:56:

```sh
ELMALI_TEST_PORT=4316 npm test -- tests/runs-http.test.ts -t 'deadline during review|cannot turn|invalidates budget' --no-file-parallelism
```

Exit 0: **18 passed /40 skipped**. Final matrix additionally covers delayed original parent start acknowledgment, yielding 20 deadline/safety cases in the full suite. Tests prove:

- Five expiry origins, each with fully passed syntax/runtime/sample or absent validation: one persisted proposal and completed/budget only for the passed candidate; no invented candidate otherwise. Independent SQLite reopen preserves proposal count, parent outcome and raw child identity/outcome.
- Held cancellation gate retains foreground and rejects an overlapping run; release occurs after confirmation. Late global callbacks and duplicate native parent/child completion, both during cleanup and after release, cannot append events or proposals. Working draft remains unchanged.
- Auth, rate-limit and provider failures from parent or child at deadline remain failed with their original code even with a previously validated candidate; no repair or proposal is invented.
- Concrete review issue invalidates fallback before global expiry, repair-start budget rejection, parent completion at deadline or parent budget failure. SQLite reload preserves failed/BUDGET_EXCEEDED, no proposal, unchanged draft and the concrete public review issue.

## Final verification and delivery

2026-10-11 18:16:52 TRT: `ELMALI_TEST_PORT=4316 npm test -- tests/runs-http.test.ts server/runs.test.ts server/orchestrator.test.ts server/provider-codex.test.ts server/store.test.ts --no-file-parallelism` exited 0: **94/94 tests in four existing files**, 7.82s. The extra `server/provider-codex.test.ts` selector does not exist and contributed no tests; actual provider tests were included in the full suite below.

`npm run typecheck`, `npm run lint`, `npm run build`, and `git diff --check` exited 0. Build preceded the full suite to satisfy existing studio-host static artifact prerequisites. Build retained the existing >500-KiB client chunk advisory; Node retained its experimental SQLite warning.

2026-10-11 18:17:24 TRT: `ELMALI_TEST_PORT=4316 npm test -- --no-file-parallelism` exited 0: **542/542 tests, 38 files**, 22.17s. No backend/test source changed after these checks. Local implementation commit `62f270d` contains only `server/runs.ts` and `tests/runs-http.test.ts`; initial report commit is `08af5dc`. Coordinator inbox checked after tests and before report creation; no follow-up present at that checkpoint.

Changed files: `server/runs.ts`, `tests/runs-http.test.ts`, `docs/reports/T13-native-deadline-fix.md`, plus the expressly authorized static copy below in `src/chat.tsx`. Reused existing persistence, validation, clock and cleanup; no dependency added. No model, effort, budget, prompt, schema, shared/package/lock, migration, plan, audio/harness or historical evaluation changes. No new workers, live Codex, browser, audio, or product research network execution.

## Authorized Turkish outcome copy

Final pre-completion inbox check received coordinator message `msg_9664742a819b`, extending scope only to clear Turkish text for lowercase `finishReason='budget'` in `src/chat.tsx`. Existing reason lookup otherwise displayed raw English `budget`. One mapping now says: “Üretim bütçesi bitti. Kod hazırlık kontrollerinden geçen aday öneri olarak sunuldu.” Copy describes preparation checks and does not claim audioHealth or listening passed. No other UI behavior changed.

Coordinator explicitly requested no artificial test for static copy; source review verified the existing finishReason lookup uses the new key. `npm run typecheck`, `npm run lint`, and `git diff --check` were rerun after this one-line copy change and exited 0. No browser was used. Copy/report follow-up is a small separate local commit; final SHA is supplied in worker_done.

## Remaining risk

Fixtures prove deterministic backend ordering and existing provider cleanup confirmation semantics; they do not prove a new real native run or listening quality. Root independently integrates/rechecks these commits; any subsequent T15 evaluation remains separately authorized and owned. If native cancel and provider close both fail, the existing safety contract retains foreground rather than falsely claiming cleanup. Historical failed evaluation records are not rewritten.
