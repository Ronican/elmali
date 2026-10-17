# Runtime mini-notation strings — 2026-10-17

Base: `36b69c5`, branch `codex/panel-resize`.

A real Standard sample generation reached Codex but failed preparation after 87.752 s: two MISSING_SAMPLE results followed by UNSUPPORTED_CONTROL. Inspection showed valid manifest names inside single-quoted and computed rhythm strings. No user database was modified or used as a test fixture.

Root cause: the transpiler handles its double-quoted mini syntax, but the worker did not install the mini parser for runtime strings. `s('[elmali_closed_hat@5 ...]')` remained a single sound name; `n('[0@5 ...]')` remained a string control. Registering the installed package's `miniAllStrings()` after evalScope resolves both and computed strings. The existing event allowlist, isolated worker, bounds and validation identities remain enforced.

RED: isolated Chromium test expected `ok`, received `MISSING_SAMPLE` (single-quoted weighted sample rhythm).
GREEN: three original regression cases (single-quoted sample, computed sample sequence, numeric rhythm plus pure sound) passed. Broader selected audio suite: 9/9 passed, including invalid sample/HTTP, infinite evaluation timeout, opaque Worker attacks, identity/gesture checks and duration bounds. `npm test -- tests/audio-events.test.ts`: 29/29. `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: passed. Build retains existing large chunk warning.

Browser command: `ELMALI_TEST_PORT=4326 npm run test:e2e -- tests/audio-smoke.spec.ts -g 'invalid syntax|infinite evaluation|opaque Worker|validation is|explicit 30|pinned runtime|runtime mini strings'`.

Runtime assets rebuilt for the running local dev server. Reload is required for existing browser frames. No additional real model request, user project edit, permission change, or push. Full sample generation/render and human listening after the fix remain unverified.
