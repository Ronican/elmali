# T18 — Studio UI design

Task `task_a5d2587c70ca`, dispatch `ctx_ac76b5d3ea7e`. Exact clean base verified: `8d96a1f509afc2d27f1220d13c099583de635ae6`; branch `Ronican/elmali-studio-design`.

## Design / cleanup plan (before UI edits)

1. Capture current empty/project/proposal screens at 375/768/1440 px on port 4324 with the existing FixtureProvider and disposable SQLite. Keep playback silent. Run existing editor/bootstrap regressions before edits.
2. Preserve Elmali's charcoal surfaces and sage action accent. Establish readable 14–16 px content, a consistent spacing scale and 44 px primary controls. Give beginners a visible chat → proposal → accept → Play/Apply path; keep working and candidate editors distinct.
3. Keep transport/Stop/volume in a dedicated persistent row. Use narrow-screen tabs, meaningful empty/progress/error states and explicit proposal navigation. Fold secondary timings, provenance and history into disclosures; never hide errors or claim unrun validation passed.
4. First add failing interaction tests for suggested prompts (fill only), question choices/free text (explicit submission), narrow-screen proposal discovery and keyboard access. Preserve Record<questionId,string[]> payloads, existing state operations, save/reload/stale behavior, IME and permission denial.
5. Verify targeted and existing silent UI regressions, state/unit suite, typecheck/lint/build, contrast/focus/reduced-motion and overflow at 375/768/1440 plus smaller widths. Inspect one batched after-screen round, fix any defects together and confirm once. Record gaps; no audio/Codex calls, dependencies or cross-boundary edits.

## Skills actually used

- **UI UX Pro Max 2.15.0**, commit `7246805992a42b7bba37d4cac83b01416f0c6c44`: [official SKILL.md](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/7246805992a42b7bba37d4cac83b01416f0c6c44/.claude/skills/ui-ux-pro-max/SKILL.md). Temporary checkout `/tmp/elmali-t18-skills/ui-ux-pro-max`; actual skill `.claude/skills/ui-ux-pro-max/SKILL.md`. Read quick-reference accessibility, interaction, layout, typography, motion and forms sections; pro-rules reviewed with its native-app scope caveat. Reviewed local search script imports/file access before running it.
- **Impeccable 4.5.2**, commit `245ad82def45831dc56a21b683c7a1ff530b06cc`: [official SKILL.md](https://github.com/pbakaus/impeccable/blob/245ad82def45831dc56a21b683c7a1ff530b06cc/.agents/skills/impeccable/SKILL.md). Temporary checkout `/tmp/elmali-t18-skills/impeccable`; actual skill `.agents/skills/impeccable/SKILL.md`. Read `reference/polish.md`, `operate.md`, `craft-floor.md`. Reviewed launcher; ran `context --target src/App.tsx` once with `IMPECCABLE_HOME=/tmp/elmali-t18-skills/impeccable-cache` (engine 0.1.14; release checksum verified by launcher). Context allowed scoped refinement using incumbent implementation; no PRODUCT.md/DESIGN.md or global hooks/config installed.
- UI UX Pro Max search: `music studio editor dark --design-system -p Elmali` returned a marketing hero layout, rejected as inappropriate for this working editor. One narrowed product search found no verified match; visual direction therefore comes from existing Elmali and Impeccable Operate guidance, not a claimed palette database match. `focus not obscured --domain ux -n 2` matched focus clearance guidance. React `forms keyboard accessibility` returned none; one retry `form accessible --stack react -n 2` matched accessible test queries (adopted) and useFormStatus (not applicable to existing state operations). No generated design-system output persisted.

## Initial environment

First build could not run because this fresh worktree had no installed dependencies (`rolldown` missing). `npm ci` installed the existing lockfile unchanged: 245 packages, zero audit vulnerabilities. This environment failure is not RED behavior evidence.

## Evidence

Implementation commit: **`4aad3e141971c3e5acdc90ec37ddddbac5f0833b`**. No push.

### Result and scope

- `src/App.tsx`, `src/styles.css`: charcoal/sage studio hierarchy, readable controls, explicit mobile header rows, collapsible project creation and healthy-provider connection details, immediate retry for disconnected/auth states. Blank mobile projects begin in chat; existing code reopens in the code panel. Proposal navigation moves focus only after the user asks to review.
- `src/chat.tsx`: beginner copy and three optional editable starter prompts, including the user's **Beni şaşırt** direction. Starter selection never generates. Questions use choice buttons plus editable free text, no preselected response, whitespace-only submit disabled, explicit submit and IME protection. Payload remains exactly `Record<questionId, string[]>`; no state/API implementation changes belong to T18. Waiting questions can scroll naturally without being trapped behind the composer; unsent next messages remain in state. Metrics/task technical details are collapsed, errors and actual progress remain visible.
- `src/proposal-panel.tsx`, `src/editor.tsx`: visible accept/reject actions beside the explanation, clear accept-versus-play distinction, readable wrapping code and independent working/candidate editors. Partial decisions, stale proposals and candidate error recovery remain available. Source and history disclosures preserve original provenance and validation truth.
- `src/transport-panel.tsx`: persistent bottom row with Play, Stop, Apply, Preview and volume percentage; keyboard skip link to Stop; truthful current/queued labels and expandable loop details. A failed current validation is named in the closed summary. No playback, validation authority, autosave or transport state logic changed.
- Tests: dedicated `tests/studio-design.spec.ts`, one project-creation navigation update in `tests/editor.spec.ts`; coordinator explicitly granted the same navigation-only updates in `tests/recovery.spec.ts` and `tests/studio.spec.ts`, then one readiness fix in the latter. All existing state assertions were retained.

### Integration prerequisites (not T18 deliverables)

Coordinator authorized cherry-picking its already-owned changes for real UI validation:

| Root commit | Local equivalent | Purpose |
| --- | --- | --- |
| `a947d6c` | `dd65ac7` | T19 model-driven clarification |
| `9a59380` | `437848b` | Exact input POST payload and fresh runtime lease after reload |
| `f5291cd` | `9d823b9` | Fixture cleanup after repeated termination signals |

Coordinator should integrate **only T18 implementation/report commits**, not duplicate these prerequisites. `src/project-state.ts`, API/backend/shared/knowledge/audio/package/lock/plan/todo were not edited by this worker.

### Fresh verification

| Check | Result |
| --- | --- |
| Baseline `npm run build`; `ELMALI_TEST_PORT=4324 npm run test:e2e -- tests/bootstrap.spec.ts tests/editor.spec.ts` | Build passed; **4/4 passed**, before UI edits |
| Initial T18 RED, `tests/studio-design.spec.ts` | Four expected failures: missing fill-only starter, blank question submit enabled, mobile starts on code, 34 px transport instead of 44 px |
| Disconnection RED | Retry button hidden inside closed connection disclosure; fixed by opening it when disconnected/auth required |
| `ELMALI_TEST_PORT=4324 npm test -- --no-file-parallelism` | **551/551 passed**, 39 files, 25.54 s; fixture/unit evidence, no listening claim |
| `npm run typecheck`; `npm run lint`; `npm run build`; `git diff --check` | Passed on final implementation; build retains existing bundle-size warning |
| Silent suite: `TMPDIR=/tmp/elmali-t18-testtmp ELMALI_TEST_PORT=4324 npm run test:e2e -- tests/studio-design.spec.ts tests/bootstrap.spec.ts tests/editor.spec.ts tests/recovery.spec.ts tests/studio.spec.ts tests/clarification.spec.ts --grep-invert @audio` | Earlier **28/28 passed**; later expanded run **28/29 passed** with existing reload-readiness race below |
| Final targeted run: same TMPDIR/port, `npm run test:e2e -- tests/studio-design.spec.ts tests/studio.spec.ts --grep 'starter\|question choices\|mobile guides\|transport remains\|rendered text\|disconnected provider\|reject A, accept B'` | **9/9 passed**, 5.8 s: all eight T18 cases plus corrected existing partial-decision/reload case |
| Impeccable `detect --json` on six owned source files | One mechanical scan, **`[]`**; subsequent defects were caught visually, not treated as disproved by the detector |

The later broad failure was a test readiness race: after reload the test read the initially empty project selector and sent `GET /api/projects/`, which the trace confirms returned **400**. Moving the original ID capture before reload and awaiting that ID afterward preserves the actual draft/proposal assertions; final targeted test passed. Another intermediate test failure used the wrong `contentinfo` selector for a footer inside main; it was corrected to the existing accessible label. Keyboard focus test waits for project creation/focus and enabled controls before pressing Tab. No product assertion was removed to obtain GREEN.

At the coordinator's request, the final rerun was bounded to affected cases; coordinator owns the merged full-suite run. Logs retained at `/tmp/elmali-t18-{baseline-build,baseline-tests,red,disconnect-red,unit,typecheck,lint,build,browser,final-targeted}.log`.

### Browser and visual evidence

Own FixtureProvider server, port **4324**, disposable SQLite only. No Play or Preview invocation, no real Codex generation. Dedicated design tests install an AudioContext constructor that throws if playback is accidentally attempted. Existing silent studio test separately verifies zero AudioContext constructions and zero model starts on opening/reloading.

Before captures use base `8d96a1f`; final after captures use implementation `4aad3e1`. Local evidence is retained under `/tmp/elmali-t18-evidence/` (not committed binaries):

- `before/empty-{375,768,1440}.png`, `before/proposal-{375,768,1440}.png`.
- `after/empty-{375,768,1440}.png`, `after/starters-{375,768,1440}.png`, `after/proposal-{375,768,1440}.png`.
- `after/question-{375,768,1440}.png`, `after/error-{375,768,1440}.png` including long server error text; `capture.mjs` and `states.mjs` reproduce the local fixture captures.
- `impeccable-detect.json`: recorded one-pass mechanical result.

First batched visual review (also checked by coordinator) found the mobile project picker/status compressed into narrow columns and question content competing with the composer. One correction batch used explicit header grid rows, natural question scrolling and nonshrinking Send; confirmation showed readable header and choices. Follow-up requested by coordinator reduced starter copy/spacing; dedicated **1440×812 keyboard test** proves all three prompts remain reachable and completely visible within the scrolling history when focused.

Automated checks cover **320/375/768/1440 px** at 812 px height; existing bootstrap additionally covers 390/1024 at 900 px. Stop and volume remain within viewport with at least 44 px height. Tests assert project picker/status usable widths, no document overflow, wrapping of very long CodeMirror lines, visible Stop focus via skip link, keyboard tab navigation, IME protection, and exact explicit question response. Rendered caption/help/button/volume/Stop text pairs meet **4.5:1**; reduced-motion removes transitions. These are targeted checks, not a full screen-reader or WCAG certification.

### Cleanup and limits

All owned fixture/browser processes are stopped after capture; port 4324 is released. Final runs use isolated `/tmp/elmali-t18-testtmp` and `/tmp/elmali-t18-capturetmp`; fixture SQLite directories are removed by the corrected shutdown path (only test/compiler caches remain in testtmp). Earlier runs before root's cleanup fix used the OS temporary root; no broad deletion of directories with unproven ownership was attempted. Screenshots, logs and temporary skill checkouts remain deliberately available for coordinator review. No global hooks/config, product dependencies, auth reads, user data, 4310 app, 4318 evaluator or 4322 audio resource were touched.

Real audio/Play/Apply, audio calibration, physical mobile keyboard/browser behavior, VoiceOver and human musical listening were not tested in this lane. Existing audio-case assertions remain intact; T16/coordinator owns their execution. Screenshot paths are local temporary artifacts; retain/copy them before OS temporary cleanup if long-term storage is needed. Historical T15 acceptance gaps remain open.
