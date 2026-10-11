# T10.1–3 — sourced coverage and real SQLite retrieval

2026-10-11. Worker task `task_08723015e118`, dispatch `ctx_d50a841461a4`. Exact authorized base `5b2ecac68154fb8dcbf9b61c3ee09afbc9e2a76c` verified against clean HEAD before edits. Supervised Orca only; no nested workers, real Codex, audio or user data. `ELMALI_TEST_PORT=4314`; all database fixtures use independently created OS temporary directories and cleanup.

## Result and coverage

Version `2026-10-11.1` contains 22 differentiated cards: 10 techno, 12 house; 17 dated provenance records including one official Strudel technical reference. Each card contains rhythm, groove, bass, timbre, harmony, arrangement, near-style distinction and TR/EN retrieval aliases (46 TR + 30 EN). Largest card is 1,047 UTF-8 bytes. Features are original, source-informed production suggestions; comparisons and arrangement choices are synthesis, not universal musical rules. Descriptive Turkish aliases are search aids, not claims of historically official Turkish naming.

| Evidence | Count/status |
|---|---|
| Sourced knowledge cards | 22 |
| Techno / house inventory | 10 / 12 |
| Runtime-verified corpus recipes | 0; all 22 genre rows pending |
| Human listening reviews | 0; all 22 genre rows pending |
| Sources | 17; links, origin, author, date and rights boundary recorded |

[Coverage](../../knowledge/coverage.json) lists every genre and its exact TR/EN query plus separate recipeIds/validationIds/listeningEvidence arrays. [Techno cards](../../knowledge/genres/techno.json), [house cards](../../knowledge/genres/house.json), and [source registry](../../knowledge/sources.json) are the machine-readable corpus. Gaps include raw/deep/hypnotic, ambient, schranz, electro/bass/future/organic/lo-fi/tribal/jackin styles and regional hybrids. No exhaustive taxonomy claim.

No copyrighted article, code collection, recording or sample was ingested. Publication dates are null when no exact publication date was verified; Futureproof shows an update date, recorded as such in evidence. The microhouse curator page timed out on direct open; its publicly returned search-index excerpt supported the recorded short evidence, explicitly labeled in the registry. Reference links are not audio/listening evidence. No source redistribution license is asserted.

## RED → GREEN evidence

Environment preparation: initial `npm test -- server/retrieval.test.ts` could not find Vitest; `npm ci --ignore-scripts` installed the existing lockfile without dependency edits. This environment failure is **not RED**.

Migration RED, `ELMALI_TEST_PORT=4314 npm test -- server/retrieval.test.ts`, 14:34:39 local: actual v1 SQLite returned `user_version=1` rather than 2; a deliberately conflicting schema did not trigger an attempted migration. An initially invalid restore fixture placed the target inside the source directory; corrected to a separate directory, not counted as behavioral RED. GREEN at 14:35:08: three real WAL-backed migration/rollback/restore tests passed.

Alias RED, same command, 14:36:38: real temporary SQLite FTS returned English source `fixture-acid` for `acid house`, but `asitli ev müziği` returned `[]`, expected `['fixture-acid']`. The initial scaffold accidentally indexed full item JSON, allowing aliases to leak into content; narrowed it to title/attributes before recording the valid missing-alias RED. GREEN at 14:38:07: normalized indexed aliases return the expected source, four tests passed. No missing import/environment error was used as RED.

Extended validation, 14:39:41: retrieval + store **45 tests passed**, typecheck/lint passed. Catalog validation, 14:45:05: **74 retrieval tests passed**, including every TR/EN alias for each of 22 genres, exact source IDs and longest-specific-alias priority.

Full validation, 14:46:12; final repeat at 14:49:27 after provenance date correction, with subsequent commands:

- `ELMALI_TEST_PORT=4314 npm test`: **119/119 tests; 5 files passed**.
- `npm run typecheck`: passed client/server TypeScript checks.
- `npm run lint`: passed with zero warnings.
- `npm run build`: passed Vite and server TypeScript build.
- `git diff --check`: passed before commits.

Synthetic recipe fixtures test trust/version/budget behavior only. Their validation evidence explicitly says synthetic; no fixture is part of the published corpus or real runtime claim.

## Retrieval API and safety boundary

`server/retrieval.ts` exports `KnowledgeStatus`, `KnowledgeSource`, `GenreCard`, `Recipe`, `KnowledgeCorpus`, `RetrievalQuery`, `RetrievalResult`, `loadCatalog(root)` and `createRetrieval(store)`. Call `ingest(corpus)` then `search({query,...metadata})`. Result is `{cards,recipes,sources,sourceIds,corpusVersion}`. App wiring remains coordinator-owned.

SQL FTS5, BM25, normalized TR characters/diacritics and longest exact alias ranking are used; no vector dependency. Query is at most 512 UTF-8 bytes/32 normalized tokens; generated quoted tokens are the only input to MATCH. FTS and SQL operators stay lexical data, not executable syntax. Parameters cover family/genre/tags/BPM/version metadata. Tag filters are exact identifiers and all requested tags must match. Limits clamp to six cards and three recipes; zero disables either category. Item JSON is capped at 8 KiB/card and 16 KiB/recipe, source at 4 KiB; oversized content rejects instead of silently truncating.

Only `sourced` cards with all referenced sources `sourced` qualify. Recipes additionally require `runtime_verified`, passed dated validation metadata and **both** matching `engineVersion` and `sampleManifestVersion`; without both versions none return. Candidate/stale/rejected records remain stored but excluded. Old corpus versions are excluded after restart. Ingest is transactional and idempotent; malformed sources/items and invented source IDs reject atomically; real SQLite trigger failures roll back alias/FTS/source changes. Prompt-injection strings remain returned data; module has no execution/network/permission-changing capability.

Ingest is an internal trusted-owner API, not a promotion authority or untrusted HTTP endpoint: validation metadata must come from the audio/knowledge owner. T12 owns stronger provenance promotion/revalidation workflows; T10 does not invent runtime evidence.

## Schema ownership and persistence

Coordinator messages `msg_1d88b997d9db` / `msg_3327a3116dee` transferred sole ownership of migration002 and minimal store registration, plus backup/restore compatibility. `msg_1cf73e2be547` authorized exactly two schema assertions in existing store tests; no other store API change.

Migration002 adds knowledge item/source/reference/alias/FTS and corpus-version tables. Existing v1 is backed up with SQLite's documented [VACUUM INTO](https://sqlite.org/lang_vacuum.html), using a unique `pre-migration-v1-<UUID>.sqlite` file, before migration begins; no live-file copy or overwrite. DDL, schema_migrations and user_version change in one transaction; forced table conflict proves rollback preserves original history/version and backup. WAL fixture verifies committed revision content exists in backup. Valid older v1 backups restore into an isolated directory and migrate; future schemas reject. Backups remain present on failure and are not auto-deleted. Snapshot completes before migration locking; it is a consistent pre-migration snapshot, not a guarantee against an independent writer committing in the intervening interval.

Technical evidence: [SQLite FTS5](https://sqlite.org/fts5.html) for MATCH/tokenization/BM25; [official Strudel cycles](https://strudel.cc/understand/cycles/) for the technical registry. Neither citation demonstrates a recipe ran.

## Commits and remaining handoff

- `23bcf40`: versioned SQLite/FTS retrieval and real fixture regressions; coordinator integrated as `a077d48` and independently re-ran 45 retrieval/store tests.
- `801f7fc`: ten techno cards and source registry, original concise sourced synthesis.
- `3e1ed70`: twelve house cards, separate coverage matrix and every TR/EN alias regression.
- Final report commit is identified in the worker_done lifecycle body.

Changed paths: `server/retrieval.ts`, `server/retrieval.test.ts`, `server/migrations/002.ts`, minimal `server/store.ts`/`server/store.test.ts`, `tests/fixtures/retrieval/alias.json`, `knowledge/genres/{techno,house}.json`, `knowledge/sources.json`, `knowledge/coverage.json`, this report. No package/lock, shared types, app/index/UI or plan edits.

Pending: coordinator mounts corpus/retrieval for T11; audio owner supplies per-genre engine/sample validation and listening evidence. Browser/E2E and real audio/Codex not run for this pure retrieval slice; no claim of completed production/audio quality.

Store/store-test/migration ownership explicitly released to coordinator after final checks, via status message; no further schema changes pending in this worker.
