# T12 — provenance, recipe lifecycle and project preference foundations

2026-10-11. Task `task_de726a45bca5`, dispatch `ctx_75806c629623`; base `f3cdcfceb0e50bba8ceb0172e497294291a4089e` confirmed before edits. Orca supervision only; no new workers or ambient Codex tools. Existing knowledge JSON/FTS and decisions tables reused via `store.transaction`; no schema migration, store or shared type modification. Synthetic fixtures and independently created temp SQLite directories only; reserved port 4314.

## Knowledge lifecycle

`createKnowledge(store)` in `server/knowledge.ts` exposes `snapshot`, `upsert`, `importCurated`, `promoteSource`, `promoteItem`, `verifyRecipe`, `importReviewedRecipeEvidence`, `markSource`, `invalidateVersions` and existing retrieval.

`upsert(corpus)` is the untrusted content entry: new sources/cards/recipes become `candidate` even if model metadata says sourced/runtime_verified. New recipe validation/listening claims are discarded. Structural malformed provenance (URL/date/license/origin/excerpt/IDs) rejects before persistence. New candidates require existing T10 provenance shape; missing provenance is not fabricated to make an import succeed.

`importCurated(corpus,providedRecipes=[])` is an explicit **owner-only** import for the already-reviewed T10 source/card corpus. It does not promote imported code from self-declared validation. Recipes enter candidate state until provenance and trusted runtime evidence pass. `loadCatalog(root,providedRecipes=[])` accepts an explicit supplied recipe array; it never pretends a missing disk recipe/skill package exists. Retrieval exports its existing corpus validator for lifecycle reuse. Existing retrieval tests unchanged; baseline trust/version filtering not weakened.

`promoteSource` permits candidate/sourced records with complete validated provenance. Conflicting/withdrawn stale/rejected source cannot simply be promoted; fresh reviewed source identity is required. `promoteItem` requires every referenced source sourced. Source opening/promotion is provenance evidence, not a universal claim about editorial suggestions.

`verifyRecipe(id,evidence)` is an **audio-owner/backend internal boundary**, not an HTTP/model tool. Required evidence: `{kind:'browser-assignment',validationId,assignedRuntimeId,runtimeEpoch,codeHash,engineVersion,sampleManifestVersion,checkedAt,checks:{syntax:'passed',runtime:'passed',sample:'passed'}}`. Recipe must have reviewed sources; exact code hash plus both versions must match. Evidence is retained in recipe JSON, with passed dated validation and `runtime_verified`; listening stays independent (new imports pending). These IDs are supplied only by the future trusted runtime caller: this foundation validates binding, does not authenticate a browser or execute audio itself. All tests use explicitly synthetic evidence, never musical/runtime production proof.

`invalidateVersions` quarantines old engine/sample recipes as stale with reason. Retrieval with new versions excludes them. Changed recipe content/version requires revalidation. Duplicate imports preserve existing statuses/proof, never falsely upgrade candidate or stale records. Withdrawn/rejected source reason survives both identical and changed duplicate imports; all dependent items remain stale. Source/item/reference/FTS updates occur within one SQLite transaction; forced trigger error rolls back the whole lifecycle transition. Data survives close/reopen.

No training or model-weight change is implemented or claimed; persisted data is local knowledge/provenance/decision evidence.

## Actual durable preference contract

Coordinator supplied T05 contract in `msg_d18787fa8df2`, quoting owner `msg_280bd5b5f475`:

```text
decisions row = {id, projectId, revisionId:null|revisionId, commandId, data}
data = {action, proposalId, before:Proposal, after:Proposal, acceptedCodeHash:null|sha256}
user intent = runs.data.inputSnapshot.message, joined by before.runId and projectId
```

`loadProjectPreferences(store,projectId)` in `server/preferences.ts` reads exactly this shape and joins only same-project run/revision rows. Before/after proposal identity/version/base hash are validated. Accept/accept_all becomes applied evidence only when actual same-project revision hash equals acceptedCodeHash. Reject/reject_all/close requires null accepted hash/revision, is never applied, and cannot update current draft. Malformed/legacy/missing evidence produces explicit gap instead of guessed fields.

Preference projection is intentionally narrow: “this project's candidate for this user intent was accepted/rejected.” It does not infer that every proposed sound was preferred, that a rejected hi-hat proposal means a general dislike, or that one project's decision applies to another. Close is not a preference. It remains request-specific project evidence. Last 32 decisions/preferences are bounded, omitted count visible; over 1000 decisions requires explicit history scope rather than silent full-history processing. Projection is reload-safe because decisions remain durable; no separate preference table needed.

## Backend-owned Standard source service

`server/research.ts` provides optional `createResearch().run(...)`, default HTTPS transport `createPublicGet`, URL/IP guards and bounded `crossCheckClaims`. Fast always performs zero network; Standard defaults disabled. Explicit enabled Standard may use caller query/curated sources; missing/offline/blocked sources return actual gaps and trusted local context remains available through `prepareComposition`. No paid/API-key fallback, cookies, auth, browser state, user tokens or ambient Codex tools.

Budgets: at most two search requests and four source HTTP requests **including redirects**, 32 supplied source records, four discovery hits, 1 MiB streamed source ceiling, 512-byte model excerpt, at most 24 comparable review claims. Individual request deadline at most 10 seconds (default 8); total deadline six request budgets; caller cancellation propagates. Fast's validation standard is unchanged.

Documented anonymous discovery: Wikimedia Action OpenSearch with REST title-search fallback on unavailable/malformed primary. Candidate discovery is separate from opened sourced excerpts. Exact query-token title filter avoids “Techno” prefix matching unrelated “Technology”. Wikipedia extracts use documented `prop=extracts`, `exintro`, `explaintext`, `exchars`; not full article collection. Existing curated public URLs can be opened too. HTML chooses article/main text when present; heuristic is marked with an explicit shortcut comment. URL, actual access time, origin, rights/license statement and short excerpt retained. Unknown publication date stays null.

Transport permits public HTTPS/443 only and rejects credentials, loopback/private/link-local/CGNAT/multicast/documentation/transition addresses and local names. Every DNS answer must be public; a checked answer is pinned for actual connection while original hostname/TLS verification remains intact. Every redirect is revalidated and charged to four-request budget. Request is GET-only, no proxy/ambient auth/cookie jar, identity encoding; oversize or compressed stream destroyed with error handling. DNS waits and hanging transport race AbortSignal deadlines. No private-network request is permitted merely because source text requests it.

`crossCheckClaims` compares bounded explicitly comparable subject/value assertions to literal opened excerpts. Unsupported editorial synthesis remains candidate; conflicting values for same claimed subject remain stale with reason/source IDs for review. It does not infer semantic equivalence or promote uncertain synthesis into runtime/listening evidence. Full semantic factual review stays owner responsibility.

Official documentation checked before implementation: [OpenSearch](https://www.mediawiki.org/wiki/API:Opensearch), [REST title search](https://www.mediawiki.org/wiki/API:REST_API/Reference), [TextExtracts](https://www.mediawiki.org/wiki/Extension:TextExtracts#API), [Wikimedia User-Agent policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy/en), [Wikimedia terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use). Default identifies this bounded local bot; deployments should supply a real descriptive contact User-Agent if required by host policy. No contact/browser identity is invented.

## RED/GREEN, SQLite and security evidence

| Behavior | Actual failing command/time (local) | Result after implementation |
|---|---|---|
| Candidate trust | `ELMALI_TEST_PORT=4314 npm test -- server/knowledge.test.ts`, 14:56:31: callable raw-ingest scaffold returned `sourced`, expected `candidate` | 14:57:35: knowledge plus unchanged retrieval 75/75 passed |
| Reload/project rejection evidence | `ELMALI_TEST_PORT=4314 npm test -- server/preferences.test.ts`, 14:59:32: no projected durable rejection, expected project-scoped record | 15:00:11: preference/knowledge 13/13 passed |
| Backend source budget | `ELMALI_TEST_PORT=4314 npm test -- server/research.test.ts`, 15:03:48: seven opens, expected at most four | 15:05:26: enforced four-open budget passed; final suite covers broader boundaries |

Final targeted command (five owned test files) passed **55/55** at 15:17:21; full `ELMALI_TEST_PORT=4314 npm test` passed **221/221 across sixteen files** at 15:17:33. `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check` passed after final code/test changes. Intermediate TypeScript errors in title parsing were corrected and are not counted as behavioral RED or hidden by weaker checks.

Real temporary SQLite proves close/reopen status/withdrawal/preference preservation, cross-project isolation, exact T05 decision/run/revision joins and whole-transaction rollback on actual failing SQLite trigger. Network unit tests are deterministic: mocked public transport + default HTTPS wire boundary exercise GET/headers, DNS pinning/mixed-address rejection, private redirects, counted redirect loops, chunked/header oversize, compressed response errors, AbortSignal timeout/cancellation, offline discovery, documented fallback, candidate-vs-opened inventory and contradiction reasons. Fake network/runtime metadata is clearly synthetic.

Actual public smoke at 12:11:25.918Z–12:11:26.836Z used one real Wikimedia search and two real source requests (Strudel cycles/Wikipedia Techno) through composition preparation + isolated SQLite. [T11 report](T11-context.md) records source URL/time/license/origin/byte count, first-run relevance issue and reproduction script. Runtime `not_run`, skill/recipe gaps remained visible. No mocked network success substituted for real smoke.

Direct five-axis review corrected lost withdrawal reason and async snapshot mixing. Inverted selected-inventory membership was caught by regression suite; original file restored byte-for-byte and fresh green checks completed. No new worker/OMX workflow launched.

## Commits and remaining integration

`c22c27d` brief foundation; `54f546a` knowledge/preference lifecycle; `d6d0885` changed duplicate withdrawal fix; `dab9ccd` bounded research; `c2ecb84` composition/source/sample validation and explicit public smoke. Final report commit is identified by worker_done/HEAD.

Owned changes: `server/knowledge.ts`, `server/knowledge.test.ts`, `server/preferences.ts`, `server/preferences.test.ts`, `server/research.ts`, `server/research.test.ts`, importer/validator exports only in `server/retrieval.ts`, `tests/fixtures/knowledge/corpus.json`, `tests/fixtures/knowledge/public-smoke.mjs`, this report. Brief/composition files listed in T11 report. No retrieval baseline test changes, migrations, store/store tests, app/index, UI/shared, package/lock/config or plan/SPEC edits; no dependencies added.

Pending: coordinator mounts backend APIs after T05/T09 and supplies final committed audio evidence/recipe corpus/versioned skill through the explicit trusted importer below. Actual production decision service calls were not wired here; SQL fixtures use owner-supplied exact durable contract, not guessed production APIs. Real Codex/audio/browser/E2E/listening not run. No production composition, semantic musical quality, exhaustive genre coverage, trained model or universal preference claim.

## Final inbox follow-up: reviewed packaged experiment proof

Coordinator `msg_7ad25738b030` clarified that actual T09 isolated browser experiments have no production backend assignment IDs. Follow-up arrived before worker_done; no settlement was sent prematurely. Read actual owner artifact at `/Users/ronican/orca/workspaces/elmali/elmali-t07-audio-controls/knowledge/strudel/evidence/elmali-techno-drum.json` only; observed `id,checkedAt,codeHash,engineVersion,sampleManifestVersion,runtimeEpoch,bpm,loopCycles,durationSeconds,checks,health,scheduled,listening,method`. Owner is still re-running stronger evidence, so current bytes/hash are not treated as committed production proof. Tests use own deterministic representative fixture, not copied owner/user data or another audio experiment.

Minimal final loader seam:

```ts
knowledge.importCurated(reviewedMergedCorpus); // recipes remain candidate
knowledge.importReviewedRecipeEvidence({
  recipeId,
  artifactPath: `knowledge/strudel/evidence/${recipeId}.json`,
  artifactHash, // trusted loader's reviewed final packaged SHA256
  artifactText, // exact UTF-8 JSON bytes from that reviewed artifact
});
```

This **owner-only** method reads no arbitrary path itself, exposes no HTTP/model tool, and accepts only the exact recipe-bound package-relative path and matching 64-hex SHA256. Loader must use reviewed final package bytes; a client computing a checksum of its own text does not establish authority. Parsed proof requires recipe ID, exact code hash/engine/sample binding, date/epoch, all four canonical checks passed, measurable health with matching identity/no clipping/passed health, nonempty bounded scheduler evidence and consistent 30–90 second duration using four beats per cycle. Method text must exist; it is retained as data. Raw proof capped at 256 KiB, scheduler records at 4096; only compact proof identity/check metadata stored in recipe JSON.

Stored proof is explicitly `kind:'curated-experiment'` with `recipeId,artifactPath,artifactHash,codeHash,engineVersion,sampleManifestVersion,runtimeEpoch,checkedAt,checks,method`. It has **no** fabricated `validationId` or `assignedRuntimeId`; `verifyRecipe` accepts only `kind:'browser-assignment'` and its actual IDs. Curated import can promote candidate code only with all sources already sourced plus owner-reviewed bound evidence. Untrusted `upsert` discards either proof kind/self-declared success. Reload, duplicate imports, source withdrawal and version invalidation remain unchanged; listening is not inferred from runtime success.

RED: `ELMALI_TEST_PORT=4314 npm test -- server/knowledge.test.ts -t 'owner-reviewed'`, **15:23:36**, callable importer scaffold left recipe `candidate`, expected `runtime_verified`. GREEN at **15:24:58**, 11/11 knowledge tests; extended mismatch/source/reload/version tests at **15:26:21**, 14/14. Final five-file command at **15:26:52** passed **59/59**; full suite at **15:26:52** passed **225/225 across sixteen files**, then typecheck/lint/build/diff checks passed. Prior 55/221 totals above are retained historical evidence, not the final totals.

Coordinator must merge duplicate `strudel-cycles` metadata canonically using reviewed registry source identity: differing content under same ID is conservatively stale with reason. Do not silently upgrade a withdrawn/conflicting duplicate. Explicit prerequisite `d6d0885` was highlighted in `msg_20c82c0c5b44`; curated importer does not replace that lifecycle fix. Final follow-up commit is included in worker_done/HEAD.
