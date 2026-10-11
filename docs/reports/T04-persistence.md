# T04.1–3 — SQLite persistence and local HTTP/session boundary

Date: 2026-10-11. Outcome: succeeded for dispatched T04 foundation and explicitly transferred composition scope.
Task `task_c137b99f6235`, dispatch `ctx_9922a8339b18`, worker `orca_session_id:a93b4393-c598-4df5-8f57-f0930bc8076c`.

## Authority and paths

Before source writes, `git rev-parse HEAD` returned `0dcefbc36e27b2764ec8e804690288435d25d6f2`; coordinator explicitly confirmed this exact authorized base through Orca follow-up and ask reply. Worktree initially clean. Read AGENTS.md, SPEC.md, SPEC-project-state.md, docs/contracts.md, docs/testing-strategy.md, tasks/todo.md T04/T06/T08. No workers spawned.

Original owned changes: `server/store.ts`, `server/migrations/001.ts`, `server/store.test.ts`, `server/projects.ts`, `server/projects.test.ts`, `server/local-session.ts`, `server/local-session.test.ts`, this report. Coordinator message `msg_be6cc35d17ac` explicitly transferred `server/app.ts`, `server/index.ts`, `playwright.config.ts`, `scripts/test-server.mjs` for usable API integration. Only shared change is the authorized cherry-pick of coordinator commit `5574e8b` as local `bc44daa`; no independently authored shared/package/lock/plans changes.

Production index uses absolute `ELMALI_DATA_DIR` or `~/Library/Application Support/Elmali`, filename `elmali.sqlite`. Tests use `mkdtemp` prefixes `elmali-t04-`, `elmali-http-`, `elmali-integrated-`, `elmali-backup-`, `elmali-relative-`, `elmali-wrapper-check-` under OS temporary directory. Wrapper uses its own `elmali-e2e-` directory and overrides inherited ELMALI_DATA_DIR. All HTTP smoke/E2E requests use loopback port 4313. Temporary fixtures are closed before their own directories are removed; no user database, account tokens, Codex calls or audio experiments were used.

## Implementation and integration signatures

Existing built-in `node:sqlite`, Node v22.23.1 / SQLite 3.51.3 / FTS5; no new dependencies. Version-one TS migration is compiled with server build, records `schema_migrations` and `PRAGMA user_version=1`. Existing version-one DB reopens without rebuilding. Unknown version-zero databases containing tables and newer schema versions fail closed. Migration one initializes an empty DB; no existing application-data upgrade exists in this slice. Foreign keys, strict tables, immutable revision triggers, WAL and FULL synchronization enabled.

Tables: projects, drafts, immutable revisions, messages plus FTS5 message_search, runs/proposals JSON foundations, decisions, sequenced events and globally unique command results. SQL parameters bind values; schema SQL is static.

Exports:

```ts
createStore({ dataDir: absolutePath }): Store
restoreBackup({ backupPath: absolutePath, dataDir: absoluteNewDirectory }): Promise<Store>
registerLocalSession(app, { origin: 'http://127.0.0.1:4313' }): void
registerProjectRoutes(app, { store }): void
createApp({ dataDir?, port?, dev?, uiRoot? })
```

Store owns DB connection and exposes:

- `getProject(id): ProjectSnapshot`, `listProjects()`, `createProject({name,commandId,brief?})`.
- `writeDraft(id,{commandId,code,expectedVersion})`, `updateSettings(id,{commandId,mode,expectedSettingsVersion})`.
- `commitRevision(id,{commandId,code,expectedVersion,origin:'manual'|'proposal',decision?})`, `restoreRevision(id,{commandId,revisionId,expectedDraftVersion})`.
- `appendMessage(id,{commandId,role,content,sourceIds,runId?})`, typed `appendEvent(AppEvent without seq/at)`, `events(id,after=0)`.
- Synchronous `transaction(db => result)` with nested savepoints, `command(commandId,payload,db => result)` with canonical object-key serialization; `backupTo(absoluteNewDirectory): Promise<backupPath>`, `close()`.

`ProjectSnapshot` is exported locally as `{project,draft,revisions,messages,proposals,runs}` using shared entity shapes. Later run/proposal writers can use `transaction`/`command` and typed events; they must preserve project ownership and terminal-state constraints. T04 does not expose raw SQL through HTTP.

Successful state, revisions/optional decision, events and command result commit together. Repeated same command/payload returns saved original result before expected-version checks, including after reopen; changed payload or project with same command ID conflicts. Stale draft/settings writes return StoreError 409 VERSION_CONFLICT with currentVersion and current snapshot. Draft SHA-256 hashes exact UTF-8 code. Restore creates a new draft version and immutable revision with current active revision as parent; old revisions and events remain.

HTTP mounts GET/POST `/api/projects`, GET/PATCH `/api/projects/:id`, PATCH `/api/projects/:id/draft`, POST `/api/projects/:id/restore`. Typed sanitized errors preserve 400/404/409 and parser size/media errors. Creation returns 201. Strict mutation fields, bounded opaque IDs, safe integer versions, name/chat/code UTF-8 bounds are checked; arbitrary file paths are not accepted. Draft endpoint accepts a larger JSON envelope to support escaped 256 KiB code while enforcing the code byte limit itself.

Local session hook is registered before API/static/Vite handling, replacing the shell-only guard for persistent apps. Same exact canonical Host and Origin; explicit null/foreign origins, cross-site/same-site Fetch Metadata rejected. API requires random session cookie, HttpOnly / SameSite=Strict / Path=/; mutating API also requires session-bound x-csrf-token. GET `/api/session` bootstrap reuses valid cookie, returns csrfToken, sets no-store; bootstrap never grants cookie to hostile requests. Same-origin requests may omit Origin, with Host/cookie/CSRF still required. Sessions expire after 12 hours, are bounded to 1024 entries and cleared on app close/restart. No CORS grant. Health/static assets do not require cookie. Factory without dataDir remains bootstrap health/static-only; real index always enables persistence and listens on 127.0.0.1. App close owns store shutdown.

Backup/restore uses SQLite's backup API, never a random copy of the live WAL database. Source backup must pass integrity/schema checks; target must be a new absolute directory disjoint from source, canonical parent paths checked, symlink source/targets rejected, existing target never overwritten. Failures may leave only the newly created target for diagnosis; no existing source or directory is deleted. Application source directory is not used by relative backup paths.

## Actual RED → GREEN evidence

Environment bootstrap: `npm ci` exited 0; 230 packages installed, audit reported zero vulnerabilities. Environment/import failures were not called RED.

| Slice | Exact command | RED result | GREEN result |
|---|---|---|---|
| First stale-write boundary, actual temporary SQLite file | `ELMALI_TEST_PORT=4313 npm test -- server/store.test.ts` | Callable implementation ignored expectedVersion; assertion expected 409 VERSION_CONFLICT/currentVersion=1 but got undefined, 1 failed | Version-check transaction implementation: 1 passed; subsequently expanded rollback/history/idempotency/reopen/FTS/backup fixtures: 15 passed |
| API session boundary | `ELMALI_TEST_PORT=4313 npm test -- server/local-session.test.ts` | Registered callable bootstrap without auth hook; private read returned 200 instead of 401, 1 failed | Session hook: 1 passed; expanded hostile/bootstrap/CSRF tests found Unicode same-character-length token returned 500 instead of 403; compare UTF-8 byte lengths before timingSafeEqual: 8 passed |
| HTTP stale draft | `ELMALI_TEST_PORT=4313 npm test -- server/projects.test.ts` | Callable draft route returned persisted draft without version check, 200 instead of 409, 1 failed | Actual store mutation + typed HTTP errors: 1 passed, then 12 passed after schema/host/CSRF/path/history/network cases |
| App composition | `ELMALI_TEST_PORT=4313 npm test -- server/projects.test.ts -t 'composes persistent'` | Existing app ignored dataDir; GET session returned 404 instead of 200, 1 failed / 12 filtered out | Persistent mounting: 1 passed / 12 filtered out; create/read/401 guard/restart cookie invalidation/reopen original snapshot asserted |
| Backup path boundary | `ELMALI_TEST_PORT=4313 npm test -- server/store.test.ts -t 'rejects relative backup'` | Relative destination unexpectedly resolved and created a fixture backup instead of 400; 1 failed / 16 filtered out | Absolute-path validation added, test destination relocated under independently owned temp parent; final full suite 45 passed |

The single relative-path RED initially created only worker-generated fixture `relative-backup/elmali.sqlite` inside this checkout; this fixture was immediately removed, and regression now uses a relative spelling of a disposable OS-temp path. No user data was involved.

Expanded tests are verification of the same slices, not claims of separate fabricated RED cycles. Rollback is forced using a real SQLite abort trigger on decisions after draft/revision/event writes; every previous snapshot/event and absent command/decision row asserted, then same command succeeds after trigger removal. Two real spawned Node processes race expectedVersion zero: exactly one saved, one VERSION_CONFLICT, version remains one. Independent connections also reproduce two-tab stale writes. Lost-response retry survives a separately reopened DB and yields exactly one decision/revision/event set. Backup includes WAL commits, restore is independent of later live draft updates; existing destinations and overlapping source/target are rejected.

A TypeScript handler typing error (`error` unknown) was encountered during intermediate typecheck and corrected with an Error/statusCode guard; this was not counted as RED. Final checks below pass.

## Final commands and results

```text
ELMALI_TEST_PORT=4313 npm test -- --no-file-parallelism
  exit 0: 4 test files, 45 tests passed (17 store, 13 HTTP/integration, 8 session, 7 bootstrap).
npm run typecheck
  exit 0: browser and server TypeScript checks.
npm run lint
  exit 0: eslint . --max-warnings 0.
npm run build
  exit 0: Vite built 16 modules; server TypeScript emitted migration and API.
git diff --check
  exit 0.
npm run check:sqlite
  exit 0: Node v22.23.1; SQLite 3.51.3; FTS5 MATCH passed; backup API available.
ELMALI_TEST_PORT=4313 npm run test:e2e
  exit 0: 1 Chromium shell test passed, isolated wrapper, no browser errors.
```

The sqlite probe says backup API "not exercised" within that probe; actual backup/restore was exercised by T04 store tests. Full Vitest suite uses no-file-parallelism because bootstrap and T04 real-listener fixtures share assigned 4313 when ELMALI_TEST_PORT=4313. Normal bootstrap port 4310 differs from T04's fixed 4313; coordinator may alternatively keep serial invocation.

Wrapper self-check was run via `node --input-type=module` stdin using assert, child_process.spawn, fs/promises, net.createServer and temporary parent directory. Exact assertions: create caller-data/untouched sentinel; spawn scripts/test-server.mjs with TMPDIR pointing to owned parent, ELMALI_DATA_DIR pointing to caller sentinel, ELMALI_TEST_PORT=4313; await healthy `/api/session`; assert exactly one elmali-e2e temp directory; send SIGTERM; assert exit 0, no child temp directory and unchanged sentinel. Occupy 4313 with own net server; spawn wrapper again; assert exit 1 on bind failure, no child temp directory; close own server. Output: `Wrapper self-check passed: SIGTERM cleanup, bind-failure cleanup, caller directory preserved, port 4313 free.` Parent fixture removed after both child exits.

## Commits and coordinator application order

`bc44daa` is only the cherry-pick of coordinator `5574e8b`, so coordinator should not reapply it. Apply these worker source commits in order:

1. `919d099` — versioned SQLite project persistence, immutable history, atomic foundation and real fixtures.
2. `fa86015` — session/CSRF and reusable typed project routes; includes composition RED test which is made GREEN by next commit.
3. `afd341f` — persistent app/index integration, disposable test-server and Playwright wiring, two-process writer test.
4. `668db91` — absolute backup/restore path boundary.

Final report commit follows these. No public push, data migration on user database or todo/plan completion edits.

## Remaining scope and risks

T05 run lifecycle/SSE streaming/replay transport, T06 proposal decision/rebase/validation semantics, T08 browser autosave and restart interruption behavior remain their owners' work. Decisions table/commitRevision foundation is atomic but does not claim complete proposal-accept orchestration. Existing run/proposal snapshots become available when those writers persist their data; initial production snapshots contain empty lists. No real Codex/audio or browser diff/autosave flow was exercised. Chromium smoke covers the shell; HTTP/session persistence is covered with real loopback and Fastify/SQLite tests.

Built-in SQLite is experimental in pinned Node 22.23.1; tests emit that runtime warning. Synchronous DB operations and up to 1s writer busy timeout can occupy event loop under contention; single-user local workload is intended. Session cookie/token is intentionally process-local: restart needs bootstrap again. No backup HTTP endpoint, automatic history deletion or future migration upgrade was added. Future migration must take a consistent backup before changing existing application data. SIGKILL cannot run the wrapper's graceful cleanup, so an OS-temp fixture may remain after forced process termination.

`npm run check:lifecycle` was not run here because existing coordinator-owned script hardcodes port 4310; assigned worker port is 4313. Equivalent wrapper SIGTERM/failure cleanup and full network/E2E on 4313 passed; coordinator can run lifecycle in its reserved integration port.

References checked before unfamiliar API use: [Node 22.23.1 SQLite API](https://nodejs.org/download/release/v22.23.1/docs/api/sqlite.html) and [Fastify hooks](https://fastify.dev/docs/latest/Reference/Hooks/). Public API facts were additionally checked against installed @types/node and executing real SQLite/HTTP fixtures.

## Coordinator integration confirmation

Orca message `msg_c42a4244b966` independently confirmed source integration as `cf0eda8` / `403b654` / `626b778` / `136079a`. Coordinator default parallel `npm test` passed 45/45, typecheck/lint/build passed, isolated Chromium passed 1/1. Coordinator reviewed transaction/session/route boundaries and requested no additional fix. Report source commit is `8fb1640`; this final documentation update records that confirmation. Integration-file ownership returns to coordinator on settlement.
