# R01-Fix2 — matched Codex RPC error cleanup

2026-10-11. **Result: fixed and fixture-verified; ready for coordinator integration.**

## Authority and scope

- Task `task_d93d700308b1`, dispatch `ctx_c99228863bc6`, worker `orca_session_id:2d64bb48-3432-4100-b16d-1ecb5c1dde27`; supervised Orca, no subworkers.
- Worktree `/Users/ronican/orca/workspaces/elmali/elmali-r01-codex-fix`, branch `Ronican/elmali-r01-codex-fix`.
- Coordinator supplied exact base **`cd8ee1ca9b27e87e9b9fea9ca2cfa521889bf959`** in `msg_8e49d1b7b782`; `test "$(git rev-parse HEAD)" = cd8ee1ca9b27e87e9b9fea9ca2cfa521889bf959` passed before edits. Initial tracked worktree was clean.
- Read AGENTS.md, SPEC.md, SPEC-agent-runtime.md, docs/contracts.md, docs/testing-strategy.md, relevant T02/T13 todo sections, and R01-foundation-review.md. Read/reused the temporary reproducer's matched-request settlement assertion; unrelated audio reproducer was not copied.
- Owned changes only: `server/codex-transport.ts`, `tests/codex-transport.test.ts`, this report. No provider, session, app, run, shared, package/lockfile, plan or migration changes.

## Defect and smallest fix

A matching `{id:1,error:null}` response cleared its deadline and deleted its waiter before `record(value.error)` threw. The existing malformed-frame shutdown could reject other callers, but the matched caller remained pending forever.

The transport now validates the error record and constructs the sanitized `CodexError` before clearing/removing the waiter. Validation failure leaves every waiter available to the existing `close(error)` cleanup. This replaces the old multi-line error branch with one construction and one rejection; no new helper, dependency or protocol schema was added.

Numeric matching, successful RPC results, legitimate error records, unsolicited notifications, secret sanitization, deadline handling and the 1 MiB frame limit retain their existing behavior. Unknown response IDs still follow the existing discard path.

## Actual RED → GREEN evidence

Environment bootstrap: initial `npm test -- tests/codex-transport.test.ts` failed with `vitest: command not found`; **not RED**. `npm ci --offline --ignore-scripts --no-audit --no-fund` installed 245 locked packages from cache, without network or package/lockfile changes. Existing transport baseline then passed **4/4**.

Added canonical fake-clock regressions before changing production code:

- Matching malformed error values: `null`, `[]`, string containing `PRIVATE-secret`, number, boolean. Two pending requests must both reject exactly once with the sanitized protocol-frame error; no successful settlement, no timers immediately after failure or after clock drain, idempotent close, late response ignored, new requests rejected as closed.
- Legitimate error records `{}` and `{message:'PRIVATE-secret',data:null}` still reject only the matched caller with `PROVIDER_UNAVAILABLE`; another pending request can complete normally and both deadline timers are cleared.

**RED, 15:41:18 local:** `npm test -- tests/codex-transport.test.ts` exited 1: **5 failed / 6 passed / 11 total**. All five malformed cases failed at `expect(rejected).toHaveBeenCalledTimes(2)`: **expected 2 calls, got 1**. Real transport ran; fake timers fully drained; no environment/import error or timeout manufactured the failure.

**GREEN, 15:41:31 local:** after the transport-only fix, the same command exited 0: **11/11 passed**.

## Final verification and delivery

| Command | Actual result |
|---|---|
| `npm test -- tests/codex-transport.test.ts tests/codex-provider.test.ts tests/codex-process.test.ts tests/codex-integration.test.ts` | Exit 0; **4 files / 27 tests passed**, 1.13 s, 15:41:59 local. Integration/process tests use the checked-in fake Codex executable and isolated temporary directories. |
| `npm run typecheck` | Exit 0; client and server TypeScript checks passed. |
| `npm run lint` | Exit 0; repository ESLint with zero warnings passed. |
| `git diff --check` and `git diff --cached --check` | Exit 0. |

Regression + production fix commit: **`636cade5218d93cfc568a65da49cd9ad78fd4e51`**, `fix: retain RPC waiter until error response validation`; 2 files, 54 insertions, 5 deletions. This report is delivered in a separate documentation commit; its SHA is included in the worker completion message. Final tracked diff is restricted to the three owned files.

## Limits and remaining work

No real Codex inference/auth, audio, network, listener, browser/E2E, build or full non-Codex test suite was run. Malformed provider shutdown is proven at the transport boundary; the fixture integration suite verifies existing connect/shutdown behavior, not a real provider emitting malformed errors. Frame-size logic was unchanged and was not separately exercised by this regression.

Coordinator owns merge, independent integration checks and any later real smoke. No source work remains in this slice; approval of the wider foundation and the separate audio finding is outside this task.
