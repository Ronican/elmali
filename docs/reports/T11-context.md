# T11.1/3 — deterministic composition context foundation

2026-10-11. Task `task_de726a45bca5`, dispatch `ctx_75806c629623`, worker `orca_session_id:7692f290-b84c-4f15-b3c8-521d909a3a45`. Coordinator confirmed exact base `f3cdcfceb0e50bba8ceb0172e497294291a4089e` in `msg_fbc0ee5d4d04`; clean HEAD matched before edits. Supervised Orca only; no new workers, real Codex or audio experiments. Reserved port 4314; tests/smoke create separate synthetic OS temporary SQLite directories and remove only those directories after closing stores.

## Delivered boundary

`server/brief.ts` exports `BriefInput`, `MusicalBrief`, `buildBrief`, `boundedText`. Input carries project ID, complete request, exact draft/version/hash, messages, proposal statuses and optional caller-supplied genre aliases. Output retains explicit user musical constraints throughout history; assistant statements are never accepted decision evidence. Current draft is copied byte-for-byte, including a legal 256 KiB document, and its hash/project identity are checked. No code rewriting or execution.

Brief fields: genre influences, tempo BPM, requested duration and normalized 30–90 second duration, energy, requested layer roles, preservation clauses, ambiguities, bounded recent history and proposal statuses. Unspecified duration defaults to 60 seconds; an out-of-scope duration stays visible in `requestedDurationSeconds` and ambiguity. Historical assistant/source instructions are data. Tempo extraction recognizes numeric BPM; plain-language intentions that the deterministic parser cannot recognize remain explicit request/constraint text plus missing-field ambiguity. No universal music preference is inferred.

History carries at most 12 excerpts of 512 UTF-8 bytes, with truncation flags and omitted-message count; at most 20 proposal status summaries carry an omitted-proposal count. Explicit musical clauses use a separate 16 KiB budget and reject oversized summaries instead of silently dropping constraints. Entire request remains available up to 32 KiB. No persisted chat is deleted. Superseded/conflicting preservation clauses are retained for caller clarification; no semantic model summary is fabricated.

`server/compose.ts` exports:

- `buildCompositionContext({briefInput,retrieval,engineVersion,sampleManifest,skill,projectPreferences?,research?})`.
- `prepareComposition(input,{mode,researchEnabled?,researchQuery?,researchSources?,signal?,researchService?})` for backend-owned optional read-only research.
- `validateCompositionCandidate(unknown,context)` returning only `{code,explanation,sourceIds,samples}`.

Preparation copies request/draft/decisions/sample/skill input before awaiting network, and reuses the already-selected local inventory. A caller mutating its draft/request during research cannot mix snapshots. Retrieval query has an independent 512-byte lexical budget; full musical request stays in brief. Specific mixed genre text is preserved in retrieval ranking (`dub-techno` plus `deep-house` test).

Context selects at most six trusted cards and three recipes with matching engine/sample versions and sourced provenance. Actual selected inventory defines valid citation IDs; candidate discovery alone is excluded. Caller supplies sample manifest `{version,samples:[{name,path,license}]}` using real local `/audio/` paths, matching `public/audio/manifest.json`; traversal/external paths and duplicate names reject. Builtin synths remain skill/runtime vocabulary and may use `samples:[]`. Candidate declaration is metadata validation, not evidence that code really uses only those samples. Real syntax/runtime/sample/audio checks remain audio-owner authority.

Caller supplies versioned skill text; missing skill/recipe/source/decision input produces explicit gaps. Non-code context budget is 128 KiB. Complete current code is excluded from that summary budget and is never truncated. Source excerpts are JSON string data enclosed by `BEGIN_COMPOSITION_DATA` / `END_COMPOSITION_DATA`, with explicit priority `backend_policy > caller_skill > user_request > source_excerpts`. Injected newline/end-marker text remains escaped inside JSON; candidate schema cannot carry shell/tool/configuration/permission fields. This is a tested serialization and backend service boundary, not a claim that a real model has undergone adversarial generation testing.

## RED → GREEN evidence

All times below are local Europe/Istanbul. Existing dependencies installed with `npm ci --ignore-scripts`; package/lock files unchanged. Installation is environment preparation, not RED.

| Slice | Actual RED command/time/reason | GREEN evidence |
|---|---|---|
| First required 50-message scenario | `ELMALI_TEST_PORT=4314 npm test -- server/brief.test.ts`, 14:54:23: `preserve.some(/davulları koru/)` was false in callable recent-history scaffold | 14:55:29: 6/6 tests passed; explicit early drum constraint, exact draft and rejected proposal are separate |
| Candidate inventory | `ELMALI_TEST_PORT=4314 npm test -- server/compose.test.ts`, 15:01:14: invented source ID did not throw | 15:02:51: 7/7 context tests passed, invented sample/source/extra output fields reject |
| HTML evidence extraction | `ELMALI_TEST_PORT=4314 npm test -- server/research.test.ts -t 'article/main'`, 15:14:18: navigation text returned instead of actual main content | 15:14:30: relevant article/main content extraction included in 43/43 research/context/knowledge tests |
| Async snapshot consistency | `ELMALI_TEST_PORT=4314 npm test -- server/compose.test.ts -t 'freezes request'`, 15:15:52: returned changed caller request with original draft | 15:16:09: full 220 tests passed after copying complete input snapshot |

The first scaffold functions were callable, so RED failures were assertion/product behavior, not missing imports. Fifty synthetic messages use fixed time and fixture code; no user data copied. Rejected candidate `s("hh*16")` never becomes current draft. Real T05 decisions are projected separately; see [T12 report](T12-knowledge.md).

Initial foundation validation (superseded by the additional curated-proof checks below):

- `ELMALI_TEST_PORT=4314 npm test -- server/brief.test.ts server/compose.test.ts server/knowledge.test.ts server/preferences.test.ts server/research.test.ts`, 15:17:21: **55/55 tests, five files passed**.
- `ELMALI_TEST_PORT=4314 npm test`, 15:17:33: **221/221 tests, sixteen files passed**.
- `npm run typecheck`, `npm run lint`, `npm run build`: passed after final implementation. Build compiles audio assets but is not an audio experiment or listening test.
- `git diff --check`: passed.
- Direct five-axis review; membership-condition mutation caught by invented-source test; original `server/compose.ts` restored byte-for-byte, then fresh target/full tests passed. No native review workers launched.

## Actual public source smoke

Reproduction: `ELMALI_TEST_PORT=4314 node tests/fixtures/knowledge/public-smoke.mjs`. Explicit script is excluded from automatic/offline suite; fails if no real source opens, always closes/removes its isolated synthetic SQLite directory. It calls the same `prepareComposition` / default HTTPS service, not a mocked transport.

First run at `2026-10-11T12:09:24.018Z` used one search/four source requests; inspection found prefix-only irrelevant titles. Query-token relevance filter added and tested. Repeat at `2026-10-11T12:11:25.918Z`–`12:11:26.836Z` used **one discovery request, two source requests**, six trusted local cards and unchanged draft:

| Opened source | URL | Actual access UTC | Origin / license | Excerpt bytes |
|---|---|---|---|---|
| `strudel-cycles` | https://strudel.cc/understand/cycles/ | 12:11:26.481Z | official-docs; no redistribution grant established, short excerpt/link only | 512 |
| `research-6c187bf099d0c0e10de3c4c0` | https://en.wikipedia.org/wiki/Techno | 12:11:26.834Z | editorial; Wikipedia CC BY-SA 4.0 attribution/terms | 507 |

Smoke explicitly reported missing version-matched recipe and caller skill; runtime `not_run`. Editorial opening proves provenance/network integration, not musical truth, code validity or listening. Final article/main extraction and frozen snapshot changes were verified offline after this real smoke; no additional external requests needed for those deterministic behaviors.

## Commits, files and handoff

- `c22c27d`: explicit musical constraints and exact draft, first six regression tests.
- `54f546a`: provenance lifecycle and actual durable project-decision projection.
- `d6d0885`: withdrawal reason preserved on changed duplicate records.
- `dab9ccd`: bounded backend-only public discovery/HTTPS service and security tests.
- `c2ecb84`: inventory-bound candidate/context API, frozen async snapshot, explicit smoke script.

Owned changed paths: `server/brief.ts`, `server/brief.test.ts`, `server/compose.ts`, `server/compose.test.ts`, `tests/fixtures/compose/history.json`, `tests/fixtures/knowledge/public-smoke.mjs`, this report. Shared knowledge/research changes are enumerated in T12 report. Report commit is identified by final lifecycle receipt/HEAD, avoiding a self-referential SHA.

Production run/mode/provider/audio integration remains pending after T05/T09 settlement. No app/index, store/store tests/migrations, shared types, UI, package/lock/config, SPEC or plans changed. No real Codex, browser/E2E, real audio/listening or user preference quality evaluation run. Coordinator owns mounting APIs, atomic run snapshots and actual audio-owner evidence; **T11.2 production composition is not claimed complete**.

Final inbox follow-up `msg_7ad25738b030` requested an explicit trusted curated-experiment proof route before settlement; worker_done had not been sent. Actual T09 shape read only from audio-owner `elmali-t07-audio-controls/knowledge/strudel/evidence/elmali-techno-drum.json`; owner files unchanged and active artifacts not treated as final committed hashes. `importReviewedRecipeEvidence` now supports reviewed packaged path/hash/recipe identity, without invented production validation/runtime IDs; browser assignment proof is separately discriminated. See T12 addendum. Fresh final command at **15:26:52** passed **59/59 targeted tests**; full run at **15:26:52** passed **225/225 across sixteen files**, followed by successful typecheck/lint/build/diff checks. No additional public requests or audio execution were used for this follow-up.
