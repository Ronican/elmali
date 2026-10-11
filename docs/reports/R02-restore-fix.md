# R02 restore / research regression repair

11 Ekim 2026. Supervised Orca task `task_05e1ab53a176`, dispatch `ctx_44ba535a66ec`.
Exact base: `d55d0d06c3e79ff879b5c0d448862d6b21029e82`; clean HEAD matched coordinator evidence before edits.

## F1 — restore preserves candidate edits

Contract: PRJ-02/04/06, UI-03/08. Read every `install`, `candidateQueue`, and `restore` caller, autosave, API, proposal service, store restore transaction, and recovery tests before implementation.

- Cause: `restore()` flushed only the working draft, then `install()` disposed the pending candidate autosave queue. An edit followed immediately by Restore lost its local candidate text before the 400 ms autosave.
- Change: first restore attempt also awaits `candidateQueue.flush()` before creating the restore command. Existing autosave receipts, restore retries, version checks, and uncertainty handling are reused; no new abstraction or dependency.
- Files: `src/project-state.ts`, `tests/restore-candidate.test.ts`, this report. Unit fixture composes actual `createProjectState`, real temporary file SQLite, run state, and proposal service; timers prevent accidental autosave from hiding the bug. All state and DB resources close before the fixture-owned temporary directory is removed.

### RED

Initial `ELMALI_TEST_PORT=4316 npm test -- tests/restore-candidate.test.ts` could not find Vitest. `npm ci` installed the locked dependencies without package/lock changes; this environment failure is **not RED**.

After fixture refinement, same command: **2 failed / 2** on unchanged production code:

1. Persisted candidate remained `A\nB` instead of `A\nB // local candidate` after immediate restore.
2. Candidate-write-only SQLite trigger was never reached: Restore resolved instead of rejecting `candidate write failed`.

The trigger rejects only candidate text changes, so unrelated restore stale metadata updates remain permitted; failure proves the missing candidate flush rather than incidental restore transaction failure.

### GREEN and compatibility

`ELMALI_TEST_PORT=4316 npm test -- tests/restore-candidate.test.ts src/project-state.test.ts src/autosave.test.ts server/proposals.test.ts server/projects.test.ts server/store.test.ts` → **64 passed / 64, 6 files**.

Five new SQLite boundary tests prove immediate persistence/reopen/history preservation, failed candidate write retaining RAM text and blocking restore until retry, waiting for in-flight autosave, lost candidate and restore response retries using identical receipts without duplicate versions/revisions, and optimistic restore conflict preserving candidate plus the other writer's draft.

`npm run typecheck` → passed. `npm run lint` → passed.

### Limits

No actual Codex, audio, browser, external network, or ports 4310/4317/4318 were used. Browser confirmation belongs to root/T15. SQLite records are fixture-owned, never user data. No backend/shared/package/lock/migration/plan/audio changes in F1.

## F2 — successful research-open persistence

Coordinator explicitly extended this dispatch to `server/runs.ts` and `server/orchestrator.test.ts` in message `msg_c19694f8f277`. Separate RED/GREEN and commit follow F1; successful-open transition is limited to same-URL discovery candidates, preserving quarantine and existing trusted evidence.
