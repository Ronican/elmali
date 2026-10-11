# R02 independent integrated-v1 product review

2026-10-11. **Frozen-base verdict: request changes — one P1 data-loss defect and one P2 durable-provenance defect.** Existing 447 passing tests do not cover these failures. No demonstrated credential leak or new critical isolation bypass.

## Authority and source base

- Task `task_252ba0e99006` / dispatch `ctx_c926057188bc` / worker `orca_session_id:4659a7a3-a888-40e1-830e-4462888b194a`. Coordinator `term_36b35743-00a8-4b48-a83d-4f3d9ee4939e`; supervised Orca, no native/OMX children.
- Exact coordinator-confirmed source base and clean launch HEAD: **`c82427c834594a21be062caaa8d82d4893f387e2`**. Asked and waited for confirmation before product inspection; `git rev-parse HEAD` verified equality. Production source stayed at this SHA throughout frozen-base review.
- Only durable owned path: `docs/reports/R02-product-review.md`. Temporary tests are preserved below and in `/tmp/elmali-r02-review-evidence`, then removed from checkout. No production mutation, dependency/lockfile edit, plan/shared edit, public push, user-data fixture or credential access.
- Read AGENTS.md, SPEC.md and all five SPEC-*.md modules, contracts/testing-strategy, relevant todo sections, R01 review/fix, T13, T06 foundation/integration and T15 harness/bridge reports. Applied orchestration and code-review-and-quality skills within dispatch limits; R01 mutation sensitivity was not repeated. Codebase-memory tools unavailable; no `.codegraph` directory, so bounded repository reads supplied evidence.

## Findings

### R02-1 — P1 / Required: revision restore silently discards unsaved candidate edits

**Location:** `src/project-state.ts:248` and `:254`, with candidate disposal at `:98`.

**Trigger:** edit the candidate, then click a revision's Restore button before the 400ms autosave completes. Restore only flushes the working-draft queue. Installing its result disposes the candidate queue and reconstructs it from the old persisted proposal.

**Reproduction:** actual `createProjectState`, real temporary SQLite/proposal/restore services and fake provider. Candidate editor contains `note("e3").s("sine") // unsaved candidate`; restore succeeds while durable proposal remains `note("c2").s("sawtooth")`. The local queue holding the new text is disposed. Expected edited-code assertion fails; no explicit candidate-discard action occurred.

**Impact:** user-authored candidate text is lost during an unrelated working-revision restore. Violates project-state's no-loss intent and UI-03's separately editable candidate behavior. Restore should replace working code while preserving candidate work independently.

**Smallest remedy:** flush `candidateQueue` before the first restore command and before `install` can dispose it; retain candidate/error and block restore if that save fails. Preserve same-command restore retry. Add pending, in-flight and failed candidate-save coverage.

**Disposition:** reproduced on frozen source; immediately escalated `msg_f6bbb7de55af`. Coordinator confirmed diagnosis and assigned UI repair (`msg_94b2417d267e`). Exact repro delivered `msg_30e591687a73`. Follow-up SHA review pending; no fix made here.

### R02-2 — P2 / Required: successful research retry does not persist opened-source evidence

**Location:** `server/runs.ts:302–307`, specifically `:304` excluding every existing source ID.

**Trigger:** Standard discovers a URL but opening it returns503, persisting a discovery-only candidate. Another Standard request discovers the same URL and opens it successfully. New composition uses sourced evidence, but persistence filters out its ID because the discovery already exists.

**Reproduction:** real `createResearch`, orchestration and temporary SQLite with deterministic injected HTTP responses; no network. First record is candidate. Second run's `research.sources` contains `Newly opened fixture source evidence.`, status sourced. Persisted Source retains `Discovery only; source not yet opened or checked.`, status candidate. Expected-evidence assertion fails.

**Impact:** canonical source catalog/UI provenance disagree with evidence used by the run. Correct evidence remains inside `run.composition`; this is a Source-record persistence defect, not loss of every copy. Source-summary reads/restart cannot obtain the successful-open transition from that record.

**Smallest remedy:** handle an existing same-URL discovery-only candidate's successful-open transition at the knowledge owner boundary, persisting new evidence/date and sourced state. Preserve stale/rejected quarantine and conflicting-source review; do not unconditionally promote existing IDs. Add failed-open then successful-open regression.

**Disposition:** reproduced and escalated `msg_1860f704ccb3`; independent repair/disposition pending.

## Evaluator safety and sequencing

Reviewed dual real-resource gates, offline `--plan`, lock-before-SQLite startup, fixture/database identity, command-intent checkpoints, generation/decision receipt recovery, terminal/completed no-repeat resume, accepted initial-to-edit snapshot matching, owned cancellation, fixture provenance and technical/listening summary separation. Safe default E2E composition explicitly injects FixtureProvider/offline research; inert-Codex-executable regression passed.

**26 harness tests passed** against original runner through an isolated HTTP request adapter on **4317**. Original `tests/music-evaluation.test.ts:46–49` hardcodes4318; `createHttpDriver` also fixes logical origin4318. Original4318 tests were excluded. Adapter preserved runner and assertions, changing only test app/listener and supplied HTTP transport to4317. Exact copy retained at `/tmp/elmali-r02-review-evidence/r02-harness.tmp.test.ts`; reconstruction patch appears below. This proves HTTP/SQLite fixture behavior, not browser/audio behavior.

Hardcoded port is a concrete test-isolation gap: `ELMALI_TEST_PORT=4317` alone cannot move that listener. Reported `msg_564f1418d8df`; coordinator acknowledged and assigned harness-owner repair. Temporary4318 grant arrived after adapted tests passed; released unused (`msg_d17e73ad45f1`). Coordinator reserved4318 for T15-B. Every R02 listener used4317.

Initial no-duplicate/resource-safety clearance: `msg_6c05df4c3e5d`. Coordinator subsequently added **stop-on-first-adverse** operator contract (`msg_aa63450a0550`): non-blocker generation failure or failed mandatory UI check must halt further phases. Frozen runner does not meet that new sequencing contract. Coordinator held real calls and assigned minimal harness repair. **Live40 remains held pending exact-SHA follow-up review**; earlier bounded clearance is not current permission to run live40.

## Coverage and commands

| Area | Evidence and boundary |
| --- | --- |
| Global clock / children | Existing provider/run/orchestrator tests pass. Added overlapping-question test passes: wall130000/waiting120000/active10000ms, no resume after only first answer. Reviewed tracked starts, all-settled cancellation, early completion, repair caps, terminal late-event rejection. |
| Public explanation | Field order, escapes, split input, invalid prefixes and HTTP explanation-only persistence pass. Discarded9KiB hypothesis failed its control: composition validation also caps explanations at8KiB. Not a valid-output defect or counted RED finding. |
| Snapshot / duration / restore | Existing immutable selection, same-code duration, acceptance/inheritance/restore, stale proposal, lost receipt, rollback and restart tests pass. Candidate-restore defect remains RED. |
| Sources / leases / ownership | Existing research/source refresh, runtime owner/hash/version/epoch/terminal/timeout and assigned client no-Play tests pass. Discovery-upgrade defect remains RED. Read reload/new lease,15s renewal/45s expiry, exclusive Web Lock and R01 captured frame-selection fix. Browser/hardware evidence remains source-owner evidence. |
| Harness |26 remapped tests pass with actual localhost4317/SQLite/fake provider. Original production runner unchanged. Stop-on-adverse follow-up separately pending. |

Dependencies absent initially: `npm ci --offline --ignore-scripts --no-audit --no-fund` installed245 cached packages, exit0, no package/lock diff. Setup is not RED.

1. `ELMALI_TEST_PORT=4317 npm test -- tests/r02-harness.tmp.test.ts --no-file-parallelism`: **26/26**,1file,1.06s,16:30:58 TRT.
2. `ELMALI_TEST_PORT=4317 npm test -- --no-file-parallelism --exclude tests/music-evaluation.test.ts`: **447/447**,37files,17.86s,16:32:42 TRT. Adapted26 replace original26; do not double-count or call this the original unmodified full-suite command.
3. `ELMALI_TEST_PORT=4317 npm test -- tests/r02-review.tmp.test.ts --no-file-parallelism`: **2failed/1passed**,3tests,16:35:43 and16:36:52 TRT. Failures are product assertions. Initial source-retry fixture omitted JSON content-type and had no opened source; corrected before counting that finding as RED. No GREEN implementation claim.
4. Static/build and follow-up exact-SHA evidence will be recorded below. Initial source diff empty; HEAD stayed confirmed base.

## Intentional gaps

No actual Codex call, token/auth inspection, public research request, browser/E2E run, AudioContext/playback or human listening. No broad benchmark, OS heap-containment proof or hardware/background stress. G01 hook-positive-control sensitivity remains uncalibrated as previous reports disclose; no new hook bypass demonstrated. R01 RPC fix has fresh fixture coverage; audio fix has source inspection plus historical owner evidence. Model/effort fairness, actual40 results and musical/preserved-layer judgment belong to acceptance owner. No cosmetic/dependency/scope-expanding requests.

## Harness adapter reproduction

At source base, copy `tests/music-evaluation.test.ts` to `tests/r02-harness.tmp.test.ts`; change only `createApp`/`app.listen` port4318 to4317 and replace driver creation with this existing request-seam adapter. All26 original assertions remain:

```ts
let cookie: string | undefined;
const driver = await createHttpDriver({ origin: 'http://127.0.0.1:4318', databasePath: join(directory, 'data/elmali.sqlite'), kind: 'fixture', request: async (path: string, options: RequestInit) => {
  const response = await fetch('http://127.0.0.1:4317' + path, { ...options, headers: { ...options.headers, origin: 'http://127.0.0.1:4317', ...(cookie ? { cookie } : {}) } });
  if (path === '/api/session') cookie = response.headers.get('set-cookie')?.split(';')[0];
  return { ok: response.ok, status: response.status, body: await response.json() };
} });
```

## Exact temporary product reproductions

Save block as `tests/r02-review.tmp.test.ts` at source base and run command3. Actual product code, temporary SQLite and fake provider; no browser/audio/network. Retained local copy: `/tmp/elmali-r02-review-evidence/r02-review.tmp.test.ts`.

```ts
import { afterEach, expect, test, vi } from 'vitest';
import { runsFixture, candidate } from './runs-fixture.ts';
import { createProjectState } from '../src/project-state.ts';
import { createApi, type StudioApi } from '../src/api.ts';
import { createProposals } from '../server/proposals.ts';
import { createResearch } from '../server/research.ts';

const fixtures: Awaited<ReturnType<typeof runsFixture>>[] = [];
afterEach(async () => {
  for (const fixture of fixtures.splice(0)) await fixture.close();
  vi.useRealTimers();
});
async function fixture() { const f = await runsFixture(); fixtures.push(f); return f; }
const settle = () => new Promise(resolve => setImmediate(resolve));

test('overlapping questions pause the global clock until the final answer, counting their union once', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  const f = await fixture(); const id = (await f.start()).json().runId;
  await vi.advanceTimersByTimeAsync(10_000);
  const ask = (requestId: string) => f.provider.emit({ type: 'input', request: { requestId, kind: 'question', prompt: 'tempo?' }, questions: [{ id: 'tempo', question: 'tempo?', options: [] }] });
  ask('q1'); await vi.advanceTimersByTimeAsync(20_000); ask('q2');
  await vi.advanceTimersByTimeAsync(20_000);
  f.service.input(id, { commandId: 'a1', requestId: 'q1', response: { tempo: ['120'] } });
  expect(f.service.state.get(id).status).toBe('waiting_input'); expect(f.provider.resumed).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(80_000);
  f.service.input(id, { commandId: 'a2', requestId: 'q2', response: { tempo: ['120'] } });
  expect(f.provider.resumed).toEqual(['thread']);
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await settle();
  expect(f.service.state.get(id)).toMatchObject({ status: 'completed', metrics: { wallMs: 130_000, waitingMs: 120_000, activeMs: 10_000 } });
});


test('restore preserves an unsaved candidate edit before replacing working draft', async () => {
  const f = await fixture(); await f.start();
  f.provider.emit({ type: 'finished', status: 'completed', text: candidate }); await settle();
  const proposals = createProposals(f.store);
  const before = f.store.getProject(f.projectId);
  const proposal = before.proposals[0];
  const api: StudioApi = { ...createApi(), status: async () => ({ status: { connected: true, authMethod: 'chatgpt', features: [] } }),
    knowledge: async () => f.product.summary(), events: () => () => {}, list: async () => f.store.listProjects(),
    get: async id => f.store.getProject(id), write: async (id, command) => f.store.writeDraft(id, command),
    candidate: async (id, command) => proposals.edit(id, command),
    restore: async (id, command) => f.store.restoreRevision(id, command),
  };
  const studio = createProjectState(api); await studio.initialize(f.projectId);
  try {
    const edited = 'note("e3").s("sine") // unsaved candidate';
    studio.editCandidate(edited);
    expect(studio.getState().candidateSave?.status).toBe('pending');
    await studio.restore(before.revisions[0].id);
    expect(f.store.getProject(f.projectId).proposals.find(p => p.id === proposal.id)?.candidateCode).toBe(edited);
    expect(studio.getState().candidateSave?.code).toBe(edited);
  } finally { studio.dispose(); }
});

test('a discovered source that later opens successfully persists its new evidence', async () => {
  let canOpen = false;
  const researchService = createResearch({ get: async url => {
    if (url.searchParams.get('action') === 'opensearch') return { status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(['unknown', ['Unknown style'], [], ['https://en.wikipedia.org/wiki/Unknown_style']]) };
    if (!canOpen) return { status: 503, headers: {}, body: 'fixture unavailable' };
    return { status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: { pages: { '1': { extract: 'Newly opened fixture source evidence.' } } } }) };
  } });
  const f = await runsFixture(undefined, { researchService }); fixtures.push(f);
  const first = (await f.start({ mode: 'standard', message: 'unknown style' })).json().runId;
  const discovered = f.product.knowledge.snapshot().sources.find(s => s.id.startsWith('research-'))!;
  expect(discovered.status).toBe('candidate');
  await f.service.cancel(first, { commandId: 'cancel-first' });
  canOpen = true;
  const second = (await f.start({ commandId: 'second', mode: 'standard', message: 'unknown style' })).json().runId;
  const opened = f.service.state.get(second).composition!.research!.sources[0];
  expect(opened.status).toBe('sourced'); expect(opened.evidence).toContain('Newly opened');
  const persisted = f.product.knowledge.snapshot().sources.find(s => s.id === opened.id)!;
  expect(persisted.evidence).toBe(opened.evidence);
  expect(persisted.status).toBe('sourced');
});
```

## Exact final RED output

Vitest exited1; later output-display command exited0 and does not change that outcome.

```text

> elmali@0.1.0 test
> vitest run tests/r02-review.tmp.test.ts --no-file-parallelism


 RUN  v5.0.3 /Users/ronican/orca/workspaces/elmali/elmali-r02-review

(node:9527) ExperimentalWarning: SQLite is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
 ❯ tests/r02-review.tmp.test.ts (3 tests | 2 failed) 188ms
   × restore preserves an unsaved candidate edit before replacing working draft 44ms
   × a discovered source that later opens successfully persists its new evidence 49ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/r02-review.tmp.test.ts > restore preserves an unsaved candidate edit before replacing working draft
AssertionError: expected 'note("c2").s("sawtooth")' to be 'note("e3").s("sine") // unsaved candi…' // Object.is equality

Expected: "note("e3").s("sine") // unsaved candidate"
Received: "note("c2").s("sawtooth")"

 ❯ tests/r02-review.tmp.test.ts:51:102
     49|     expect(studio.getState().candidateSave?.status).toBe('pending');
     50|     await studio.restore(before.revisions[0].id);
     51|     expect(f.store.getProject(f.projectId).proposals.find(p => p.id ==…
       |                                                                                                      ^
     52|     expect(studio.getState().candidateSave?.code).toBe(edited);
     53|   } finally { studio.dispose(); }

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯

 FAIL  tests/r02-review.tmp.test.ts > a discovered source that later opens successfully persists its new evidence
AssertionError: expected 'Discovery only; source not yet opened…' to be 'Newly opened fixture source evidence.' // Object.is equality

Expected: "Newly opened fixture source evidence."
Received: "Discovery only; source not yet opened or checked."

 ❯ tests/r02-review.tmp.test.ts:73:30
     71|   expect(opened.status).toBe('sourced'); expect(opened.evidence).toCon…
     72|   const persisted = f.product.knowledge.snapshot().sources.find(s => s…
     73|   expect(persisted.evidence).toBe(opened.evidence);
       |                              ^
     74|   expect(persisted.status).toBe('sourced');
     75| });

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯


 Test Files  1 failed (1)
      Tests  2 failed | 1 passed (3)
   Start at  16:36:52
   Duration  378ms (tests 58%, transform 29%, import 13%)

```

## Final disposition and delivery

Coordinator `msg_83970651fad2` assigned both repairs to task `task_05e1ab53a176` / dispatch `ctx_44ba535a66ec`, with separate restore and source-evidence commits. It explicitly permits R02 to finish with unresolved Required findings; follow-up exact-SHA review is a separate narrow pass. No claim of repaired product or final release approval is made here. Stop-on-first-adverse harness work also remains its owner's separate gate.

After removing both generated test files from checkout and preserving exact source/output above:

- `npm run typecheck`: exit0, client/server.
- `npm run lint`: exit0, zero warnings.
- `npm run build`: exit0; existing705.60kB application chunk / >500kB warning retained. Bundling does not execute audio.
- `git diff --check`: exit0. Final staged whitespace/ownership check and commit recorded through Git/completion receipt.

447 existing/remapped tests passed; independent added reproductions still have **two unresolved product failures** and one passing union-clock case. Tests were removed only because dispatch permits temporary repro files and report-only ownership, not to relabel these failures as fixed. `/tmp/elmali-r02-review-evidence` retains both exact test files and RED log for repair owner. Temporary databases/listeners were closed by test cleanup; no4318 listener was started by R02.

Only changed/committed path: `docs/reports/R02-product-review.md`. No production simplification was attempted; both remedies reuse existing save/trust boundaries. Report SHA is supplied in `worker_done` and obtainable with `git log -1 --format=%H -- docs/reports/R02-product-review.md`, avoiding a self-referential report hash. Coordinator owns integration, fix acceptance, live evaluation and authoritative product completion.
