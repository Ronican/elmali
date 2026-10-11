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

F1 implementation/test/report commit: `23081f09ffe707a9e9236c8b39ce0ba6dfe6a214`.

### Limits

No actual Codex, audio, browser, external network, or ports 4310/4317/4318 were used. Browser confirmation belongs to root/T15. SQLite records are fixture-owned, never user data. No backend/shared/package/lock/migration/plan/audio changes in F1.

## F2 — successful research-open persistence

Contract: KNW-05/08. Coordinator extended this dispatch to `server/runs.ts` and `server/orchestrator.test.ts` in `msg_c19694f8f277`; the blocking scope question then granted `server/knowledge.ts` and `server/knowledge.test.ts` for the guarded existing promotion API. Read research transport, composition preparation, all upsert/promotion callers, knowledge identity/quarantine rules, and SQLite ingestion before editing.

- Cause: preparation filtered out all existing research source IDs, including discovery candidates from earlier failed opens. The run composition could contain a newly opened excerpt while SQLite still held only discovery metadata.
- Existing `upsert` deliberately marks changed records stale, and `promoteSource` refuses stale records. Changing the filter alone would break that quarantine contract.
- Change: existing `promoteSource(id, openedSource?)` validates supplied provenance and atomically updates only a current candidate with the exact discovery-only marker, matching ID/URL, and a sourced opened record. Default promotion behavior and global upsert rules remain unchanged. Run preparation invokes this transition for eligible existing discoveries; new sources retain their existing import/promotion path.
- Files: `server/runs.ts`, `server/knowledge.ts`, `server/orchestrator.test.ts`, `server/knowledge.test.ts`, this report. No SQL deletion/reset, new abstraction/dependency, trust reset, or recipe/audio validation promotion.

### RED

`ELMALI_TEST_PORT=4316 npm test -- server/orchestrator.test.ts` → **1 failed / 4**. First Standard search discovered a source but opening returned fixture HTTP 503. Second Standard run successfully opened the same URL, yet persisted evidence remained `Discovery only; source not yet opened or checked.` instead of `Newly opened fixture source evidence.`

Transport is deterministic `createResearch` injection, provider is the existing fixture, SQLite is a real temporary file. No external network/model is involved. Additional direct promotion boundary assertions failed before the optional opened-source behavior was implemented; stale/rejected rejection already passed.

### GREEN and safety

`ELMALI_TEST_PORT=4316 npm test -- server/orchestrator.test.ts server/knowledge.test.ts server/retrieval.test.ts server/research.test.ts server/compose.test.ts server/product-context.test.ts` → **143 passed / 143, 6 files**.

Successful two-run transition and a separately reopened SQLite connection contain the actual excerpt and sourced status. Five run-level negative cases leave persisted stale/rejected/sourced/divergent-candidate/different-URL records unchanged and keep the run running. Eight direct boundary cases reject quarantine, trusted/divergent evidence, mismatched URL/ID, unopened state, or missing license without writes. A SQLite trigger proves evidence/status rollback on failure and successful retry after the trigger is removed.

F2 implementation/test/report commit: `318e11a857259007104b6a20f788312add5139ad`. Final documentation checkpoint records both source commit SHAs; coordinator can cherry-pick F1 then F2 then that checkpoint.

## Final validation and resource ownership

- `ELMALI_TEST_PORT=4316 npm test -- --maxWorkers=1` → **467 passed / 467, 38 files, 18.18 s**. One worker at a time avoids concurrent fixed-port listener conflicts; the entire normal Vitest suite ran.
- `npm run typecheck` → passed; `npm run lint` → passed; `git diff --check` → passed.
- No actual Codex/audio/browser experiments or external research requests. Test HTTP uses assigned port 4316; fixture-owned apps/services/stores/listeners and temporary DB directories close through cleanup hooks. No persistent app server was started.
- Browser/end-user confirmation remains root/T15 responsibility. Build was not run; both frontend/server TypeScript checks passed. Source promotion establishes opened provenance, not factual review, runtime/audio verification, or listening quality.
- All edits remain in coordinator-approved ownership. Shared/package/lock/migrations/plan/audio files remain unchanged. Public push was not performed.
