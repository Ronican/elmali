# Studio experience — 12 October 2026

User-authorized implementation extends the existing v1 without closing historical T15 gaps. Base: `4d5d433acff24d6ded1985f63acf50239184cd5d`; local branch `feature/studio-experience`. Orca Run `run_6e9b9369b377` coordinates independent child worktrees; the coordinator integrates and verifies.

## Acceptance and ownership

1. **T16 — Audible, controlled output.** Diagnose the low output ceiling/default attenuation, demonstrate the defect, and calibrate an audible master path while preserving pre-safety health measurement, clipping protection, mute/Stop and volume control. Audio worker owns audio implementation and audio tests. Real audio/browser ownership is exclusive and assigned separately.
2. **T17 — Musical knowledge and vocabulary.** Expand sourced techno/house coverage, useful original pattern examples, beginner music theory/instrument roles, and musical development guidance. Map the major official Strudel capability families to actual supported/unsupported behavior; never imply unimplemented runtime features work. Knowledge worker owns `knowledge/`, `skills/strudel/`, product context/retrieval/composition integration and their tests; reviewed hashes and source evidence travel together. Listening remains pending.
3. **T18 — Studio UI.** Use upstream UI UX Pro Max and Impeccable skills to improve hierarchy, chat/transport/editor flow, responsive layout, accessible controls, progress and empty/error states. UI worker owns UI components/styles and focused UI tests, with a short design rationale. Preserve stable API/state behavior, Turkish copy, keyboard/IME, pending edits and explicit audio actions.
4. **T19 — Beginner-friendly clarification.** Coordinator owns generation orchestration/provider fixtures and shared contracts. Allow a bounded clarification before composing when musical intent is materially ambiguous; plain Turkish choices, free text, no theory prerequisite, explicit defaults. Reuse waiting-input UI/state, preserve cancel/deadline/reload/late-event behavior and exact draft snapshot. Clear requests and targeted edits should proceed directly.
5. **Integration and evidence.** Coordinator owns plan/todo/contracts/package/shared files except the explicit product-context delegation above. Integrate small reviewed commits, run meaningful regression tests plus typecheck/lint/build and fixture Chromium. No new dependencies, user DB fixtures, auth reads, automatic playback, product model/effort/budget changes, pushes, or historical result relabeling. Any broader Strudel runtime expansion requires concrete compatibility evidence.

## Validation and resources

- Separate test SQLite directories and ports: audio 4322, knowledge 4323, UI 4324, coordinator 4325; historical evaluator port 4318 stays reserved until explicitly assigned. The user's running 4310 app is untouched.
- Normal tests use FixtureProvider. No live music generation is assigned in this run; a real generation experiment would need its own bounded scope and ownership.
- First reproduce changed behavior (RED), implement the smallest complete solution, then GREEN. UI cleanup plan precedes edits; existing regression behavior remains locked.
- Final report separates source/fixture/browser evidence from human listening and musical taste, and records every dispatch settlement and resource release.

## Open product input

User confirmed Elmali is generally quieter than other applications, supporting a master-output correction. User wants creative freedom and declined a fixed artist/style direction: no permanent taste preset; keep broad knowledge and optional Sen seç / Beni şaşırt choices.

## Completion evidence

T16–T19 implementation integrated at `825e34a22ce1ce8601fa2ea22e98e4a028688709`: 578/578 unit/boundary tests, 70/70 Chromium tests (including all 25 recipes), typecheck/lint/build pass. Separate reports preserve each RED/GREEN sequence, source/skill review and limits. Three Orca tasks/dispatches completed, all three resources released with captured transcripts; worktrees/branches retained. No push or live product generation. Details and raw logs: [validation](../validation.md), [orchestration](../orchestration.md).

Historical T15.3, Fast/Deep House performance and full-loop human listening remain open. Runtime capability-family knowledge is broad; the safe executable API and instrument inventory were not silently widened. User's running 4310 app was left intact and needs a restart to load the changed backend.
