# R02-R bounded independent follow-up

2026-10-11. **Final bounded verdict: PASS — harness, restore and source-evidence repairs are cleared.** The independently reproduced restore-retry P1 is fixed and its original reproduction now passes. No required finding remains within this dispatched follow-up; live T15 acceptance remains separate.

## Authority and source

- Task `task_fe6dd785efc2`, dispatch `ctx_3dfad9561500`, worker `orca_session_id:0f08e6d7-a22a-44c4-9a76-c448a763e435`; coordinator `term_36b35743-00a8-4b48-a83d-4f3d9ee4939e`.
- Exact authorized launch HEAD: `8264aa51722b89e35f2b8990ccdc2c154f42962f`, verified equal with `git rev-parse HEAD`; launch tree clean. Reviewed integrated harness `bda1ebc6bd8ca4a502cf6af67a3e7e1b4e346dbc` (owner `4c2af8a`) and restore `d3946404b1506c4cd482446236a2054dee0ea6e4` (owner `23081f0`).
- Exact authorized imports: F2 `318e11a857259007104b6a20f788312add5139ad` → local `349ca48179433c90a62debe0d986e05e2374538b`; F1b `31c6c6cd809904dcb3a9a1f56a16e66d2ad47ec4` → local **`8f419b5d27a925a98024072a8f04d1a64ac8d7d9`**, the final tested source HEAD. Both cherry-picks were conflict-free and the tree was clean before final report edits.
- Only authored repository file is this report. Source remains read-only; any later owner-commit import requires exact coordinator authorization. Supervised Orca; no children, public push, user data, credentials, real Codex, browser, audio or external network.
- Read AGENTS.md, SPEC.md, relevant project-state/music-knowledge contracts, docs/contracts.md, docs/testing-strategy.md, task entries, original R02 review and owner restore report. Codebase-memory tools unavailable and no `.codegraph` directory: bounded source/diff reads used. Orchestration, code-review-and-quality and git-workflow-and-versioning skills applied within dispatch ownership; source mutation testing prohibited.

## Narrow harness clearance

**PASS at authorized base.** Sent promptly as `msg_e95228af2f0e`; applies only to the harness prerequisite of separately authorized T15 live work. It neither performs nor claims real acceptance/audio evidence.

- `scripts/music-evaluate.mjs:222–226` stops product evaluation on every non-completed terminal run, including non-blocker reasons and a missing reason fallback. `:249–252` requires `passed` for syntax, runtime, sample, audioHealth, tempo and duration; missing values also stop. `:268–270` stops on product exceptions. Top-of-loop stop check precedes every next job; finalization closes the driver and persists checkpoint/package.
- Existing job enumeration still plans ten cases × two modes × initial/edit = 40. Tests preserve the first terminal/adverse record, accepted text, checks, attempts and events, reporting 39 unattempted phases. Ordinary stopped/completed resume makes no duplicate provider calls; explicit `resumeAfterStop` records history and skips previous terminal records. SQLite generation/accept receipts remain recovered.
- All six mandatory fields are tested with failed/unavailable/not_run/waiting_audio/stale/missing (36 combinations). Failed/cancelled terminal runs, inspect exceptions, cleanup, receipt recovery, incomplete summaries and fixture identity are covered. Interrupted terminal status is handled by the same inspected branch; no new claim of a separate dynamic interrupted-policy test.
- `tests/music-evaluation.test.ts:12,47–50` reads `ELMALI_TEST_PORT`; `createHttpDriver` accepts the fixture override. The original unmodified suite ran on **4317**, without the previous review's remapping adapter. Product browser origin remains reserved 4318 and was not opened.
- Product-policy tests deliberately supply synthetic `chromium_ui` checks over FixtureProvider. Their passing statuses prove evaluator policy only, **not actual browser/audio measurement**. Listening and preserve-layer judgment remain pending.

## Restore: initial fix and independently discovered retry window

Five owner regressions pass: pending edit before immediate restore, real SQLite candidate-write failure blocking restore, in-flight autosave, lost candidate/restore receipts without duplicate versions/revisions, and optimistic restore conflict. The one-line logic change reuses the existing autosave flush; no new abstraction or dependency.

**R02-R1 — P1 / Required at initial base; fixed in F1b:** editing candidate during uncertain restore lost text on retry.

Locations: `src/project-state.ts:194,248,254` and `src/proposal-panel.tsx:21`.

1. Edit candidate to `candidate before restore`; first restore flushes it, commits the revision and loses its HTTP response.
2. `pendingRestore` remains set, but both candidate state method and editor allow new text because they guard busy/pendingDecision only.
3. Type `candidate edited while restore retry pending`; immediately retry Restore before its 400ms autosave.
4. Retry skips the candidate flush because `restoreCommand` exists. The same-command receipt contains the old proposal snapshot; `install` disposes the new pending queue and replaces visible text with the old candidate.

Read-only in-memory Node TypeScript loading with actual `createProjectState`, temporary SQLite, run-state and proposal service reproduced **exit 1** at the unchanged authorized base. No source or test file was created. Output:

```json
{
  "pendingEditBeforeRetry": "candidate edited while restore retry pending",
  "statusBeforeRetry": "pending",
  "visibleAfterRetry": "candidate before restore",
  "durableAfterRetry": "candidate before restore",
  "restoreAttempts": 2
}
```

Escalated as `msg_287f007294ee`. Existing receipt regression has no edit between failed response and retry, so its passing result does not cover this window. Smallest safe owner remedy: also block candidate editing while pendingRestore at both state and editor boundaries, or explicitly preserve/reconcile candidate state across replay of the old restore receipt. Merely flushing on retry is insufficient if installation still uses an older receipt snapshot.

**Closure:** coordinator `msg_a008aeb0afcf` authorized exact F1b source `31c6c6cd809904dcb3a9a1f56a16e66d2ad47ec4`. Its two production guard changes add pendingRestore to `editCandidate` and the candidate editor's disabled state. The new sixth restore regression checks that interleaved input does not alter candidate state, retry uses exactly the original command, revision/proposal counts do not duplicate, and candidate editing/saving works after recovery. The browser regression's public `aria-readonly` and post-reload assertions were inspected, not executed here; owner reports are not relabeled as independent browser evidence.

Re-executing the **same** report-preserved Node/SQLite reproduction at `8f419b5` now exits **0**:

```json
{
  "pendingEditBeforeRetry": "candidate before restore",
  "statusBeforeRetry": "saved",
  "visibleAfterRetry": "candidate before restore",
  "durableAfterRetry": "candidate before restore",
  "restoreAttempts": 2
}
```

Input is refused while the candidate is visibly read-only, then normal editing returns after receipt recovery. No replacement snapshot or receipt mutation was introduced.

## Source-evidence follow-up

**PASS, no remaining required issue in this bounded source review.** Coordinator `msg_ad88ab4033a7` authorized exact owner commit `318e11a857259007104b6a20f788312add5139ad`; imported without conflict as `349ca48179433c90a62debe0d986e05e2374538b`. This was an owner-commit import, not reviewer source authoring. Clearance sent as `msg_aacc621858f6`.

- `server/runs.ts:309–314` now identifies a previously stored discovery-only candidate with the same ID/URL and passes successful-open evidence to the knowledge owner. New-ID insertion retains its previous path.
- `server/knowledge.ts:118–132` extends the existing promotion boundary, validates the complete supplied provenance and atomically copies the opened record only onto a matching discovery candidate. Existing sourced/divergent/stale/rejected records remain protected; ordinary promotion and general upsert behavior remain unchanged. This does not grant runtime or listening verification.
- Independent real temporary SQLite tests pass the original failed-open → successful-open regression, a separate SQLite reopen, eight direct rejection boundaries, five run-level preservation cases and rollback of both evidence/status on a triggered SQLite write failure. Injected research transport and FixtureProvider keep network and model use absent.
- No new dependency, migration or trust-reset abstraction. The source's accessedAt/evidence/status come from the successful-open record; scoped source updates do not overwrite unrelated quarantine or trusted evidence.

## Fresh verification

| Command | Result |
| --- | --- |
| `ELMALI_TEST_PORT=4317 npm test -- --no-file-parallelism tests/restore-candidate.test.ts tests/music-evaluation.test.ts` (first attempt) | Exit 127: Vitest absent; environment setup failure, not RED. |
| `npm ci --offline --ignore-scripts --no-audit --no-fund` | Exit 0; 245 locked cached packages; no package/lock change or network. |
| Same original targeted test command | **71/71**, 2 files: 66 harness + 5 restore; 16:43:39 TRT, 3.79s, exit 0. |
| `npm run typecheck` | Exit 0. |
| `npm run lint` | Exit 0. |
| Read-only `node --input-type=module` candidate/restore-retry reproduction | Exit 1: actual visible/durable candidate mismatch shown above; temporary DB closed and removed. |
| `ELMALI_TEST_PORT=4317 npm test -- --no-file-parallelism server/orchestrator.test.ts server/knowledge.test.ts server/research.test.ts server/source-refresh.test.ts` at `349ca48` | **56/56**, 3 files, 16:50:45 TRT, 880ms, exit 0. The extra `server/source-refresh.test.ts` filter matches no file and is not counted as coverage; the three existing named suites ran. |
| `ELMALI_TEST_PORT=4317 npm test -- --no-file-parallelism tests/restore-candidate.test.ts tests/music-evaluation.test.ts server/orchestrator.test.ts server/knowledge.test.ts server/research.test.ts` at `8f419b5` | **128/128**, 5 files: 66 harness + 6 restore + 56 source/research tests; 16:55:41 TRT, 5.49s, exit 0. |
| Original report-preserved Node/SQLite reproduction at `8f419b5` | Exit 0; exact output above. Script extracted from this report and executed with `spawnSync(process.execPath, ['--input-type=module'], { input: script })`; no source/test-file mutation. |
| `npm run typecheck`, `npm run lint`, `git diff --check` at final tested source | Each exit 0. |

## Disposition and limits

All requested fixes and the bounded F1b follow-up are assessed and cleared. The exact reproduction was delivered to T15-B dispatch `ctx_fd5282b86dce` as `msg_1d6c51ab4438`; its owner supplied the fix. Final report is this file only; earlier report checkpoints are `2bdee7c08ebc716a2578b9ee6c69d5254cafe81d` and `5183d31`.

No build/browser/audio/Codex/external-network run here; final evidence is focused fixture/static verification. Existing G01 hook-positive-control, heap containment, hardware/background stress and human-listening limitations remain unchanged. Technical/synthetic policy results do not establish musical quality or actual audio. No broad audit, unrelated cleanup or model/effort override; no new dependency or reviewer-authored production changes. Root integration, separately authorized live T15 and human listening remain outside this review's clearance.

## Exact read-only residual reproduction

Run from this checkout with installed locked dependencies. TypeScript transpilation is in memory; the only data writes are to the created temporary fixture DB, which is removed in `finally`. No HTTP listener or provider is started. On a pendingRestore edit lock, `beforeRetry.code` remains the earlier candidate and this same self-check passes.

```sh
node --input-type=module <<'NODE'
import { registerHooks } from 'node:module';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) { if (specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier)) return next(`${specifier}.ts`, context); throw error; }
  },
  load(url, context, next) {
    if (!url.endsWith('.ts')) return next(url, context);
    return { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).outputText };
  },
});
const { createProjectState } = await import('./src/project-state.ts');
const { createStore } = await import('./server/store.ts');
const { createRunState } = await import('./server/run-state.ts');
const { createProposals } = await import('./server/proposals.ts');
const dataDir = mkdtempSync(join(tmpdir(), 'elmali-r02-followup-'));
const store = createStore({ dataDir });
let studio;
try {
  const initial = store.createProject({ commandId: 'project', name: 'retry candidate fixture' });
  const projectId = initial.project.id;
  const draft = store.writeDraft(projectId, { commandId: 'draft', code: 'a\nb', expectedVersion: 0 });
  const runs = createRunState(store);
  const run = runs.start(projectId, { commandId: 'run', message: 'Change A+B', mode: 'fast', expectedDraftVersion: 1 });
  runs.save({ ...run, status: 'completed', foregroundHeld: false });
  const proposal = { id: 'proposal', runId: run.id, baseCode: draft.code, baseCodeHash: draft.codeHash, baseDraftVersion: draft.version, candidateCode: 'A\nB', version: 0, status: 'pending' };
  store.transaction(db => db.prepare('INSERT INTO proposals VALUES (?,?,?)').run(proposal.id, run.id, JSON.stringify(proposal)));
  let attempts = 0;
  studio = createProjectState({
    status: async () => ({ status: { connected: true, authMethod: 'chatgpt', features: [] } }),
    knowledge: async () => ({ corpusVersion: null, sources: [], coverage: [], gaps: [] }),
    events: () => () => {}, list: async () => store.listProjects(), get: async id => store.getProject(id),
    write: async (id, command) => store.writeDraft(id, command),
    candidate: async (id, command) => createProposals(store).edit(id, command),
    restore: async (id, command) => { const result = store.restoreRevision(id, command); if (++attempts === 1) throw new Error('restore response lost'); return result; },
  });
  await studio.initialize(projectId);
  studio.editCandidate('candidate before restore');
  await studio.restore(initial.revisions[0].id).catch(error => { if (error.message !== 'restore response lost') throw error; });
  studio.editCandidate('candidate edited while restore retry pending');
  const beforeRetry = studio.getState().candidateSave;
  await studio.restore(initial.revisions[0].id);
  const afterRetry = studio.getState().candidateSave;
  const durable = store.getProject(projectId).proposals[0];
  console.log(JSON.stringify({ pendingEditBeforeRetry: beforeRetry.code, statusBeforeRetry: beforeRetry.status, visibleAfterRetry: afterRetry.code, durableAfterRetry: durable.candidateCode, restoreAttempts: attempts }, null, 2));
  if (afterRetry.code !== beforeRetry.code || durable.candidateCode !== beforeRetry.code) process.exitCode = 1;
} finally { studio?.dispose(); store.close(); rmSync(dataDir, { recursive: true, force: true }); }
NODE
```
