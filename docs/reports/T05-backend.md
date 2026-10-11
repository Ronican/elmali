# T05 / T06 backend decisions / T08 recovery

Launch base: `639b4aa02d31677b2dc7fbcadd4bc52e24af44d4` (coordinator confirmed).
Scope transfers: coordinator explicitly granted app/index composition and store/store tests. Existing JSON tables reused; no migration, dependency, shared, UI or audio changes.

## Foreground lock RED → GREEN

`npm test -- server/runs.test.ts`: RED, second foreground did not throw `RUN_ACTIVE` (assertion failure, working Vitest/real temporary SQLite). Initial missing Vitest was environment bootstrap, not RED; `npm ci --ignore-scripts` fixed it without package/lock changes.

Same command GREEN: 1/1; second project has zero runs and original draft unchanged. Run captures actual draft code/version/hash, command is transactional/idempotent, one global foreground persisted lock.

Real Codex resource transferred exclusively after fixture verification; no audio authorization. Final validation/SHAs recorded below as slices settle.
