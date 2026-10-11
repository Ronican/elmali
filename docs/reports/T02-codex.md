# T02 — official isolated Codex adapter

Outcome: T02.1–4 adapter slice and early T13.1/G04 discovery implemented/verified; HTTP/run persistence/full mode orchestration integration belongs to coordinator and later tasks.

## Dispatch and Git authority

Task task_d4cc224d125a; dispatch ctx_7479bf9a7cb3; worker orca_session_id:bc4c07a2-ecf7-4334-8b4d-205bed24ce6c; coordinator term_36b35743-00a8-4b48-a83d-4f3d9ee4939e. Assigned port 4311, exclusive real Codex smoke owner; no audio experiments or new workers.

Observed clean HEAD 0dcefbc36e27b2764ec8e804690288435d25d6f2 before edits. TASK initially omitted its explicit base SHA, so Orca ask requested it. Coordinator confirmed this exact authorized base, integrated/verified T01 and resolved R00 review before edits. npm ci installed 230 packages/0 advisories in this checkout without package/lock edits.

Read AGENTS.md, SPEC.md, SPEC-agent-runtime.md, docs/contracts.md (HTTP/events/G01/G04), docs/testing-strategy.md and T02/T13 todo sections. Protocol discovery used installed CLI-generated TS/JSON schema and version-matched official upstream source. Codebase-memory/CodeGraph surfaces were unavailable/not indexed; ordinary bounded file discovery used instead.

## Delivered surface

createCodexProvider({workspaceDir,codexCommand?,requestTimeoutMs?,onLifecycle?}) in server/codex.ts:

| Operation | Observable behavior |
|---|---|
| connect | Concurrent callers share initialization; effective runtime isolation checked before thread/turn; sanitized ProviderStatus plus paginated model/effort catalog. |
| startThread / resumeThread | Backend-owned provider IDs, selected catalog model, official OpenAI/ChatGPT endpoint, read-only sandbox, no dynamic tools/environments/capability roots; resume caller must bind persisted ID to authorized application project. |
| startTurn | Text input up to 1 MiB for legal draft/chat/bounded context, optional outputSchema up to 32 KiB, model-supported effort, 60s default/180s maximum deadline, optional parentTurnId/rootTurnId attribution. |
| subscribe / answerInput | Identity-bearing delta, public question/permission request and one local terminal event; answer validated against open opaque request; tool grants disabled, cancellation defaults to deny. |
| cancel / close | Late-event/input rejection, bounded wait for actual activation/interruption, timeout fallback kills owned process group; close cancels all owned active threads. |

onLifecycle exposes only method/threadId/turnId/status/itemType for positive native lifecycle evidence, excluding raw config/account/error/hidden reasoning. inspectIsolation returns configured server and tool counts. It does not grant project authority.

Permission acceptance intentionally cannot broaden the tool-free generation boundary. Question answers are maps from provider question ID to string[]; shared InputRequest stays unchanged. RPC acknowledgment timeout is independent of the turn deadline; waiting_input pauses the turn timer and resumes its remaining duration. Backend T13 remains responsible for durable budgets/total-versus-wait accounting.

Transport uses official newline-delimited JSON with UTF-8 fragment decoding, size bounds, request matching, timeout, malformed-frame shutdown and typed sanitized AUTH_REQUIRED/RATE_LIMITED/PROVIDER_UNAVAILABLE/BUDGET_EXCEEDED. Session final-only output is bounded to 256 KiB as well as streaming deltas; terminal rate/auth failures retain typed reason without raw text.

## RED → GREEN evidence

All RED commands ran the working Vitest runner against callable boundaries, not missing imports. Discovery failures below were not called TDD.

| Command | Meaningful RED | GREEN |
|---|---|---|
| ELMALI_TEST_PORT=4311 npm test -- tests/codex-transport.test.ts | Fragmented initialize expected object/userAgent; callable stub returned null. | 1/1 after line/UTF-8 transport. |
| ELMALI_TEST_PORT=4311 npm test -- tests/codex-provider.test.ts | Cancelled turn emitted completed rather than cancelled. | Terminal lock/input/deadline tests passed. |
| Same provider command, added steering regression | Cancel-during-start allowed two starts; assertion expected 1, received 2. | Starting/cancelling thread lock. Initial version of this test timed out and was corrected before counting the assertion RED. |
| ELMALI_TEST_PORT=4311 npm test -- tests/codex-provider.test.ts -t 'cancel waits for actual' | Native-start regression expected 0 interrupt requests before actual turn/started; received 1. | Bounded activation wait and actual terminal confirmation; full provider file passed. |
| ELMALI_TEST_PORT=4311 npm test -- tests/codex-integration.test.ts -t 'concurrent connect' | Concurrent connection consumers did not both fulfill. | Shared initialization; exactly one account discovery, 5/5 integration tests. |
| ELMALI_TEST_PORT=4311 npm test -- tests/codex-transport.test.ts tests/codex-provider.test.ts | Four assertions failed: AUTH_REQUIRED missing; legal 256-KiB draft + chat rejected; final-only oversized text completed; rate limit collapsed to unavailable. | All four fixed; targeted transport/provider/integration 17/17 at that checkpoint. |

Additional regressions cover wrong identities, stale answers, paused input wait, deny-by-default approvals, deadline failure/interrupt outage, malformed protocol, late timed-out response, safe config fail-closed, API-key auth refusal, process restart/resume and an actual owned descendant ignoring SIGTERM.

## Fresh final verification

    ELMALI_TEST_PORT=4311 npm test   → 5 files, 27/27 passed (20 Codex + 7 bootstrap)
    npm run typecheck              → passed
    npm run lint                   → passed, including final experiment scripts
    npm run build                  → Vite + server TypeScript passed
    git diff --check               → passed

No HTTP listener/DB/audio/browser was needed for the adapter slice. Browser E2E and Host/session/SSE composition were not exercised here; those are outside this dispatch's write ownership. No newly introduced dependency.

Real evidence (exploration, not synthetic TDD):

    ELMALI_CODEX_SMOKE=1 node scripts/codex-smoke.mjs      → exit 0
    node scripts/codex-isolation.mjs                     → exit 0, calibrated MCP marker
    ELMALI_CODEX_SMOKE=1 node scripts/codex-lifecycle.mjs  → exit 0 after three preserved failed probes

[G01 report](../experiments/G01-codex-0.162.1.md) records installed schema/login, actual subscription streaming/structured output/process-resume, runtime masks and negative write/config sentinel evidence. [G04 report](../experiments/G04-codex-threads.md) records actual distinct native thread/turn identities and two provider interrupted notifications, with the failed immediate-cancel race and fix. Final native connect after explicit endpoint pinning again confirmed ChatGPT/7 models, without a new inference turn.

## Commits and changed paths

1. f23a73d6c6db3f81acb6dbdd1a31438d20eeebf6 — fragmented stdio response/delta.
2. e7145c9b2d6fbf42d619b1b82d700c5111de49f8 — session terminal/input/deadline.
3. 8c292442e55a2bf71b633fba4f3f6dbd015be014 — native activation/terminal wait, typed failures and size boundaries.
4. 602ecb37026f3284195ef9aac9b2a352a2cfcdde — isolated official process/facade, integration and process ownership tests.
5. dc815493234afa8cc274dcd0f89dd18659b30b32 — reproducible G01/G04 scripts and durable experiment reports.

This report receives a final documentation commit; its exact SHA is sent in the worker_done receipt.

Changed only owned paths: server/codex-transport.ts, server/provider-codex.ts, server/codex-process.ts, server/codex.ts; tests/codex-{transport,provider,integration,process}.test.ts; tests/fixtures/codex/{stream.jsonl,fake-codex.mjs}; scripts/codex-{smoke,isolation,lifecycle}.mjs; docs/experiments/G01-codex-0.162.1.md, docs/experiments/G04-codex-threads.md and this report. No shared/package/lock/migrations/app/index/plan/todo edits, public push, user data fixture or credentials copied.

## Integration limits

Coordinator must compose HTTP/status/run routes and shutdown hooks, validate project-to-provider ID ownership and persist/replay application events. CLI upgrade needs renewed schema/isolation proof. G01 hook sentinel positive-control did not execute, so hook detection is not independently calibrated; verified disabled runtime flag plus absent hook marker is the measured evidence. Live quota/logout behavior and billed token count were not measured; typed auth/limit regressions used schema fixtures.

Separate-thread G04 lifecycle/cancel selection is proven; bounded retrieval, completed research/review child reports, mode policies and UI remain T13/T05/KNW work. Candidate validation/proposal application and audio validation are intentionally outside this adapter. Read-only runtime policy is not a claim about arbitrary hostile OS exploitation.
