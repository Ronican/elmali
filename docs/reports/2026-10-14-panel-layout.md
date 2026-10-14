# Panel layout — 14 October 2026

Base: `main` at `3f7d736`. Scope: horizontal panel resizing only; the broader progressive studio design remains planned.

## Changes

- `src/panel-layout.ts`: measured workspace sizing, 280 px minimum panels, pointer capture and cancellation, keyboard arrows (Shift for larger increments), Home/End, double-click reset, safe local preference persistence. Window resizing clamps the displayed ratio without overwriting the saved desktop preference.
- `src/App.tsx`, `src/styles.css`: replace vertical range with a focusable vertical separator dragged horizontally. Existing narrow-screen tabs remain. Reset is in the existing project strip, avoiding an extra toolbar row. Existing editors stay mounted.
- `tests/panel-resize.spec.ts`: directional drag, keyboard, reload, desktop/mobile/desktop preference, reset, minimum sizes and cancellation.
- `tests/bootstrap.spec.ts`: adapt the existing keyboard resize assertion to the separator and horizontal arrow. Preserve editor, IME, overflow, tab and transport assertions.

No API, DB, dependencies, musical knowledge, RAG, product model or audio behavior changes. No design skill was required for this scoped interaction fix; the existing React/CSS and repository contracts were used. No subagents or Orca dispatches.

## RED / GREEN

First environment failures: sandbox denied test port 4326; Playwright's required Chromium was missing. These are not RED. Chromium installed with `npx playwright install chromium`.

RED on original product: `ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/panel-resize.spec.ts`: two failures because the accessible separator does not exist (visibility assertion and keyboard target timeout). Log `/tmp/elmali-panel-red.log`.

GREEN: same targeted command, 2/2 passed. Expanded regression initially found the old slider selector and reduced keyboard-scroll clearance from an added reset row. Updated the selector for the changed interaction and moved reset to the existing row; no assertion was relaxed.

Final browser command:

```
ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/panel-resize.spec.ts tests/studio-design.spec.ts tests/bootstrap.spec.ts tests/editor.spec.ts tests/recovery.spec.ts --grep-invert @audio
```

Result: **20/20 passed**, 30.3 seconds. Log `/tmp/elmali-panel-regression.log`. Fixture provider and temporary SQLite; no live generation or playback. Browser coverage includes 320/375/768/1024/1440 widths and new 800/1200 resizing scenarios. Port 4326 released after suite.

`npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: passed. Build retains its existing bundle-size warning. Current dev app was visually inspected at desktop width, then the temporary viewport override was reset.

## Limits

Physical touch devices and screen-reader interaction were not tested. Pointer handling supports touch, but that is not device certification. Real audio and musical listening were not run. Broader redesign and T15 acceptance remain open. No push.

Final unit/boundary verification: `ELMALI_TEST_PORT=4327 npm test -- --no-file-parallelism` — **578/578 passed**, 39 files, 74.41 seconds. Log `/tmp/elmali-panel-unit.log`. These are fresh fixture results, not a reuse of historical counts.
