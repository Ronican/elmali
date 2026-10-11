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

## Final verification and real smoke

Provider/HTTP/SSE/product composition slice: `e3f3305`.

Additional RED: `npm test -- tests/runs-http.test.ts -t 'malformed provider question'` expected `failed/VALIDATION_FAILED`, received `waiting_input` for oversize Unicode question. GREEN bounds entire public request, question count/IDs/options/text, rejects duplicate/prototype IDs, and preserves only public fields. Other supplemental HTTP/manual-stale/resource/secret tests were already GREEN; they are coverage, not fabricated RED evidence.

Provider question hardening and supplemental boundaries commit: `644a6c3`.

Coordinator review follow-up RED: `npm test -- tests/runs-http.test.ts -t 'preserves sanitized typed'` → 2 failures, connect/start `RATE_LIMITED` incorrectly became `PROVIDER_UNAVAILABLE`. GREEN preserves existing adapter `failureCode`/`CodexError` whitelist plus local `StoreError/VALIDATION_FAILED`; no raw message is persisted. Two tests cover connect/start × rate/budget/auth/local-context failures and foreground release/retry, all passing.

Review follow-up source/test commit: `2246532`. Final report-only checkpoint follows it; no source changes after verified151/151.

Final `npm test` → **151/151, 15 files**; `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check` passed. No package/lock changes. Existing restore and store regression callers still pass. Real localhost listener/SSE test uses assigned 4311; SQLite tests use fresh OS temp directories.

`ELMALI_CODEX_SMOKE=1 node tests/runs-codex-smoke.mjs` → **passed** through actual product HTTP + SQLite + official Codex adapter, using ChatGPT subscription and 7 available models. One actual full candidate was persisted as a proposal, draft stayed empty/version0, persisted thread resumed in a new provider process, and a second bounded turn cancelled with native confirmation. No permission/question was default-approved. Resource released to coordinator after smoke; no further real calls performed.

Sanitized evidence: `/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t05-live-yyhiUU/summary.json` (public candidate/thread ID/status only). Actual candidate:

```js
setcps(132/60/4)
note("c2 ~ c2 c2 ~ eb2 bb1 c2").s("sawtooth").lpf(650).decay(0.12).sustain(0).release(0.05).gain(0.6)
```

## API and integration handoff

- `createRunService({store,provider,inputTimeoutMs?,sampleNames?})`: `start(projectId,command)`, `cancel(runId,{commandId})`, `input(runId,{commandId,requestId,response})`, `status()`, `close()`; typed `RunProvider` is the existing official adapter subset. `AppOptions.provider` is explicit test injection; production index supplies none and never imports fixtures.
- `POST /api/projects/:id/runs` → 202 `{runId,run}`; cancel/input → `{run}`; status → `{status,models}`. Input question response is `{[questionId]:string[]}`, isolated permission responses are only `decline`/`cancel`. `Run.inputRequest` persists the current public request; additional requests are kept internally until resolved/terminal.
- Proposal PATCH → `{proposal,validationStatus:'not_run'}`; decisions → `{proposal,draft,revision?,validationStatus:'not_run'}`. Version/base conflicts are 409; strict body/ID/text bounds apply. Accept does not play audio.
- SSE `GET /api/projects/:id/events`: `Last-Event-ID` takes precedence over `after`; frames are `id: seq` and `data: AppEvent`. Replay polls persisted events every25ms, monotonically advances seq, closes slow consumers for resumable replay, and never calls provider. Atomic snapshot `lastSeq` establishes the reconnect cursor; future cursors return409 for snapshot refresh.
- Decision SQL row `{id,projectId,revisionId:null|id,commandId,data}` with data `{action,proposalId,before:Proposal,after:Proposal,acceptedCodeHash:null|sha256}`; join `before.runId` to `Run.inputSnapshot.message` for original intent. Ret-only has null revision/hash. Partial accept advances base triple to new draft atomically, preserving original generation snapshot on Run.

## Changed files / limits

Own edits: `server/run-state.ts`, `server/runs.ts`, `server/events.ts`, `server/proposals.ts`, `server/runs.test.ts`, `server/proposals.test.ts`, transferred `server/store.ts`, `server/app.ts`, `server/app.test.ts`, `tests/runs-fixture.ts`, `tests/runs-http.test.ts`, `tests/runs-codex-smoke.mjs`, `tests/fixtures/provider-output-valid.json`, this report. Shared input type change is coordinator-authored/cherry-picked, not independently edited.

Existing JSON tables, `store.command`, transaction/event/history helpers and official adapter reused; no new migrations, dependencies, provider framework, fake runtime fallback, or audio changes. Store/service shutdown order closes service/provider before DB. Recovery assumes the product's single backend process; multi-server live lease coordination is outside this dispatch.

Not checked: UI browser flow or audio execution/listening. All code safety/runtime/audio checks remain `not_run`; saved invalid merged code is not playable evidence. T11/T13 own richer context/retrieval/source filtering and full mode orchestration policy; current source IDs are deliberately empty. Native provider output transport has its existing256KiB combined response cap even though the candidate code boundary allows256KiB; oversize provider output fails safely. Supplemental cases were not falsely labeled RED. No pending implementation blockers in this dispatch.
