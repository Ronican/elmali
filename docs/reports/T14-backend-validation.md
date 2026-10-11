# T14.1 backend assigned-browser validation

Outcome: complete backend module and authenticated route binding, awaiting coordinator-owned product integration. No model or audio execution occurred.

## Dispatch and commits

- Task `task_d4bf86560383`, dispatch `ctx_627adf78494c`, worker `orca_session_id:21a43125-365a-4c27-b109-1be388a28205`.
- Exact authorized base: `921ddf060951ce1a19a80fea7d982112d357dd73`; independently verified with `git rev-parse HEAD`, clean checkout. Coordinator confirmed same SHA through blocking Orca question and inbox message `msg_3bf1c45aef34`.
- `7f75759`: session-owner accessor, ephemeral validation service, HTTP routes and initial RED/GREEN tests.
- `e7dfc10`: lifecycle/HTTP/SSE/SQLite regression coverage and persistence-failure cleanup.
- Report follows these implementation commits; coordinator should integrate both commits and this report commit.

## Exported API and integration boundary

```ts
const { getSessionOwner } = registerLocalSession(app, { origin });
const service = createValidationService({
  store, engineVersion, sampleManifestVersion,
  // Optional deterministic clock; Vitest fake timers cover native timers.
  now: () => Date.now(),
});
registerValidationRoutes(app, { service, getSessionOwner });

service.register(owner, { commandId, runtimeEpoch, engineVersion, sampleManifestVersion });
service.renew(owner, runtimeId, { commandId, runtimeEpoch });
service.getOwnedRuntime(owner, runtimeId); // throws for expired/foreign leases
await service.request({ projectId, runId, runtimeId, code, durationSeconds, signal, timeoutMs });
service.submit(owner, validationId, resultCommand);
service.close(); // synchronous, idempotent; settle promises before store.close()
```

`registerValidationRoutes` mounts POST `/api/runtimes`, PATCH `/api/runtimes/:id`, POST `/api/validations/:id/result`. Registration returns 201; renewal/results return 200. Invalid schema returns 400, stale/conflicting assignment or command returns 409, foreign active assignment returns 403, guard rejects absent session with 401 and invalid CSRF/source with 403, registry capacity returns 429. Close stops maintenance and per-job timers; pending promises resolve unavailable when persistence succeeds and reject when persistence fails.

The local-session accessor uses an opaque random owner UUID from the existing guard-authorized request. It exposes neither cookie nor CSRF. Existing Host, Origin, fetch-site, session expiry, duplicate-cookie and timing-safe CSRF guards remain intact. It fails for requests the guard did not authorize.

**Coordinator product work:** instantiate with installed engine/sample versions; mount routes once; call `service.getOwnedRuntime(getSessionOwner(request), runtimeId)` during run start before accepting runtimeId; pass that checked runtimeId through the internal validation request, with cancellation signal and remaining run timeout. `request` is a trusted internal API, not an HTTP endpoint: authenticated run-start owner checking remains essential. Request/run/project pairing is verified in the backend. Close validation service before closing SQLite. UI owner renews every 15 seconds and forwards only trusted controller.prepare results; no automatic Play. No edits to app.ts, runs.ts, run-state.ts, store.ts, shared types, package/lock, migrations, UI/audio sources or plans.

## Behavior and safety

- Server UUID runtime IDs, exact installed engine/sample versions, safe nonnegative epoch, 45-second same-session lease; maximum 1024 live runtimes and 1024 pending assignments. Periodic/opportunistic pruning, no restart restoration of leases.
- Registration/renewal use existing durable command receipts but cannot recreate an expired or restarted runtime. Retry does not extend lease. Epoch advance invalidates pending jobs; lower epoch or old registration retry cannot undo it.
- Internal request derives hash, assigned runtime identity/epoch and versions on server, verifies project/run existence and pairing, checks active run, rejects invalid code/sizes/NaN/duration, and persists `validation.requested` before waiting. Duration is 30–90 seconds.
- Missing browser produces durable `not_run` immediately. Invalid/expired selected runtime produces explicit unavailable reason. Wait ends within minimum of 5 seconds, caller timeout and run deadline; pending expiry, abort, terminal run and epoch drift cannot later pass.
- Exact pending assignment is required for new result. Caller cannot substitute project/run: those fields are outside accepted result schema and project/run are retained internally. Hash/versions/runtime/epoch must match. All four checks require canonical nested objects, status allowlist and optional UTF-8 messages up to 2048 bytes. Prepare-only `audioHealth` must be `not_run`.
- Result commit and receipt are atomic using existing SQLite commands/events. Promise resolves only after commit. Identical command/payload replays saved receipt without another event; altered payload conflicts. Recorded successful receipts remain historical after reconnect/restart/terminal state; a new result command cannot adopt old assignment. History is never current play authority.
- Registry and pending state live only in service memory. SQLite request/result events survive reopening. No new tables, migration or transaction held over await. Returned records are cloned to prevent caller mutation of lease/assignment identity.

## Actual RED → GREEN evidence

1. **Assigned forged epoch/hash:** `npm test -- server/validations.test.ts`, 11 October 2026 15:18:42 local, failed 1/1 with `AssertionError: expected [Function] to throw an error`. Callable stub registered runtime, created real SQLite run and persisted assigned request; forged reply was accepted by stub. No missing import/environment failure. Implemented exact assignment checks. Same command at 15:20:08 passed 1/1.
2. **Authenticated HTTP owner binding:** `npm test -- tests/validations-http.test.ts`, 15:20:50, failed 1/1: expected 201, received 401. Callable accessor stub denied otherwise guard-authenticated request. Implemented guard-proof owner accessor. `npm test -- server/validations.test.ts tests/validations-http.test.ts server/local-session.test.ts`, 15:21:07, passed 10/10 including existing session guard suite.
3. **Bounded cleanup on persistence failure:** `npm test -- server/validations.test.ts -t 'close rejects pending'`, 15:25:13, failed: expected close not to throw, received `database is not open`. Real SQLite deliberately closed while assignment pending. Added detach/reject on failed persistence and timer failures. Same command at 15:25:37 passed selected 1/1 (44 other tests unselected by filter); final whole suite has no skipped tests.

A real SSE test initially hit Fastify fixture lifecycle error (registering hooks after inject boot); this was not counted as RED. Moved event registration before bootstrap in owned fixture, and reran successfully.

## Final fresh verification

- `npm test -- server/validations.test.ts tests/validations-http.test.ts server/local-session.test.ts`: **75/75**, 3 files, 4.33 seconds at 15:26:10. Real temporary SQLite and loopback port **4316**, fixture sessions only. Coverage includes forged identities, cross-session/CSRF, malformed schemas/NaN, prepare fake audio-health, abort, all terminal states, timeout/run deadline, lease expiry/renewal, epoch, service restart, SQLite reopen receipts/history and both 1024 limits.
- `npm test`: **289/289**, 21 files, 4.80 seconds at 15:26:27; no skipped tests. Existing fixture-only provider/audio tests included; no real Codex or audible audio.
- `npm run typecheck`: exit 0, both client/server TypeScript projects.
- `npm run lint`: exit 0, zero warnings; targeted lint also exit 0.
- `npm run build`: exit 0, audio bundle generation, Vite production build and server TypeScript emit. Static bundling did not start audio. Existing Vite warning: application bundle exceeds 500 kB, not changed in this backend task.
- `git diff --check`: exit 0. Working tree clean before adding report.

## Changed files and limits

`server/validations.ts`, `server/validations.test.ts`, `server/local-session.ts`, `server/local-session.test.ts`, `tests/validations-fixture.ts`, `tests/validations-http.test.ts`, this report. Existing command/event helpers, StoreError, route/body validators and run-state active checks reused; no dependency or persistence abstraction added.

Product route/run/UI integration is intentionally incomplete in this worker branch and is coordinator-owned. Real browser controller.prepare/G02 behavior and real audio-health are not re-proven by backend fixtures. Real Codex/audio resources and user data were not used. Durability of result/event writes relies on available SQLite; failure rejects pending promise rather than presenting an unpersisted success. Process crash can leave historical requested events without updated events; startup never treats those as pending authority.
