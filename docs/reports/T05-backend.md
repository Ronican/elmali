# T05 / T06 backend decisions / T08 recovery

Launch base: `639b4aa02d31677b2dc7fbcadd4bc52e24af44d4` (coordinator confirmed).
Scope transfers: coordinator explicitly granted app/index composition and store/store tests. Existing JSON tables reused; no migration, dependency, shared, UI or audio changes.

## Foreground lock RED → GREEN

`npm test -- server/runs.test.ts`: RED, second foreground did not throw `RUN_ACTIVE` (assertion failure, working Vitest/real temporary SQLite). Initial missing Vitest was environment bootstrap, not RED; `npm ci --ignore-scripts` fixed it without package/lock changes.

Same command GREEN: 1/1; second project has zero runs and original draft unchanged. Run captures actual draft code/version/hash, command is transactional/idempotent, one global foreground persisted lock.

Real Codex resource transferred exclusively after fixture verification; no audio authorization. Final validation/SHAs recorded below as slices settle.

## Proposal decisions / restart

`npm test -- server/proposals.test.ts` RED 2/2: partial reject→accept→reload left old draft, partial accept→reload left original base triple. GREEN after transactional decisions: 6/6 including persisted manual-edit stale, candidate-only edit, same/different commandId, version conflict, invalid merged code saved with `validationStatus:not_run`, and injected SQLite failure rolling back draft/revision/proposal/decision/events/command.

`npm test -- server/proposals.test.ts server/runs.test.ts` restart RED: 3 status cases retained `inputRequest` after interruption. GREEN clears obsolete input and marks queued/running/waiting_input interrupted; foreground released without provider generation.

Atomic `ProjectSnapshot.lastSeq` added. Manual write/restore marks pending proposals stale durably. Existing restore creates a new revision without deleting history.

`npm test -- server/runs.test.ts server/proposals.test.ts tests/runs-http.test.ts`: 19/19 GREEN, including real port4311 SSE abort/resume, strict increasing seq, no restart, terminal late/duplicate suppression, input timeout/provider loss, live answer validation, and cancel-during-start keeping foreground until native cleanup. `npm run typecheck` and `npm run lint` pass.

Foreground slice `cd2ed65`; coordinator shared input types cherry-pick `d98758c` (source `fed26cf`); proposal/recovery slice `911c2ed`.

Full suite at first composition checkpoint: `npm test` → 139/139 (14 files). `npm test -- server/app.test.ts` → 4/4 real SQLite reopen/product routing/revision restore/three startup states; provider connect/start counters remain zero on reopen. `npm run build` passed.

Own partial acceptance event regression RED: received `['stale','pending']` instead of `['pending']`. `commitRevision` checks accepting proposal ownership and skips only that proposal when marking other pending proposals stale. GREEN: `npm test -- server/proposals.test.ts server/app.test.ts tests/runs-http.test.ts` → 20/20, typecheck/lint passed.

Canonical output `{code,explanation,sourceIds,samples}`: sources not selected in T05 means `sourceIds:[]`, named samples must exist in shipped manifest. This verifies schema/resource metadata only; browser/audio validation remains `not_run`.
