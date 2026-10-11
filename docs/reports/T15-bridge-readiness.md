# T15-A2 bounded browser evaluation bridge readiness

11 October 2026. Task `task_00b841f3051a`, dispatch `ctx_44cc99841afc`, worker `orca_session_id:19c370e0-9315-4032-9624-9e17703e7fea`. Exact coordinator-authorized base and clean launch HEAD: `f9263ab7f464fc4987d3b4f1c19dc9d852273b0d`. Supervised Orca; no nested agents.

## Scope and result

Owned changes only: `scripts/music-evaluate.mjs`, `tests/music-evaluation.test.ts`, new `tests/music-evaluation-browser.spec.ts`, `src/audio/frame.ts`, `tests/audio-smoke.spec.ts`, and this report. No server/UI/shared/package/lockfile/migration/plan changes. Read project specs, validation/audio contracts, testing strategy, T15 task section, previous evaluation-harness report, App/project-state/validation-client, audio controller/frame callers and provider fixture before edits.

Production driver retains both explicit Codex/audio grants. An explicit provider-backed fixture entry shares its browser/HTTP/SQLite preparation code, carries `kind: fixture`, and uses the existing `not_run` inspection result; it never enters the product Play/health inspection branch. Fixture evidence cannot pass the existing live acceptance summary gate.

Preparation now awaits registration after reload and, on a different selected project, the matching runtime's successful PATCH request with a higher epoch. It verifies public picker value/readiness, save state and accepted editor text before returning the lease. No fixed delay, private UI global, fabricated runtime registration or backend bypass. Missing registration fails with `UI_RUNTIME_BRIDGE_UNAVAILABLE` before generation.

Frame remembers contexts created by sample decoding or trusted Play. Stop closes that existing context and never calls the creating getter. Synth-only prepare skips the unneeded sample decode; controller sends the packaged sample even for synth code, which previously created a suspended context before Play. Sample preparations still use the native decoder and actual playing Stop still closes the tracked context.

## RED → GREEN evidence

Prerequisite: this fresh worktree had no `node_modules`; `npm ci --offline --ignore-scripts --no-audit --no-fund` restored 245 packages successfully, with no package/lockfile changes. Node `v22.23.1`. Environment setup is not RED.

### Browser lease

Before behavior edits, extracted a provider-backed callable browser fixture entry from the existing production driver, retaining its POST-only observation and preparation behavior. Both entries share the same implementation; production gate remains outside it.

- **RED:** `npm run test:e2e -- --config /tmp/elmali-t15-bridge-playwright.config.mjs` → exit 1, 1 failed. Real Chromium, disposable SQLite and public HTTP/UI successfully started. SQLite held POST epoch 0 and same-runtime PATCH epoch 1; `prepare` returned epoch 0 and the old expiry instead of the exact PATCH receipt. Assertion at the lease comparison failed for the intended stale binding, not environment/import failure.
- **GREEN:** same command after response-based synchronization → exit 0, 1/1 passed, 1.7 s. Extended registration-only reload and missing-registration cases subsequently → **2/2 passed**, 7.4 s. First selected-project result equals the persisted PATCH receipt; subsequent reload uses a different runtime ID; already-selected reload returns epoch 0 without requiring a fictitious PATCH. Missing registration fails before model work. Provider starts/thread counts stay zero, project run lists remain empty, fixture audioHealth remains `not_run`.
- Browser tests start their own real app on **4318**, fresh context and owned temporary `data/elmali.sqlite`; no HTTP/UI/runtime response mocks. Driver uses browser-context request cookies and actual local-session/CSRF boundary without reading auth files. No generation is invoked, so the optional owner researchService seam was unnecessary and not imported.

Bounded runner config outside the checkout disables the usual unrelated webServer because this driver owns its server. Reproduce after dependency installation and `node scripts/audio-build.mjs`:

```sh
node --input-type=module -e 'import { writeFile } from "node:fs/promises"; const root=process.cwd(); await writeFile("/tmp/elmali-t15-bridge-playwright.config.mjs", `import { defineConfig } from ${JSON.stringify(root+"/node_modules/@playwright/test/index.mjs")}; export default defineConfig({testDir:${JSON.stringify(root+"/tests")},testMatch:"music-evaluation-browser.spec.ts",workers:1,timeout:30000,use:{trace:"retain-on-failure"}});`);'
npm run test:e2e -- --config /tmp/elmali-t15-bridge-playwright.config.mjs
```

### Silent Stop/dispose and actual playing Stop

- Initial **RED:** after `npm run build`, `ELMALI_TEST_PORT=4318 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'Stop and dispose after synth'` → exit 1. Native AudioContext constructor observation counted **1**, expected **0**, immediately after synth-only prepare. Found unused sample decoding in addition to the reported Stop getter bug.
- Strengthened regression includes initial Stop before any prepare. Rebuilt the exact base frame via `git show f9263ab:src/audio/frame.ts` while preserving/restoring the owned fixed source in `finally`. **RED:** full `npm run build` then the same silent test → exit 1, expected 0/received 1 **after initial Stop**, before prepare. A preliminary replay that rebuilt only `public/audio` used the previously fixed `dist/client` and passed; this stale-build attempt is not RED evidence. Full build corrected the served artifact and reproduced the actual base bug.
- **GREEN:** restored fix, `npm run build`, then same silent test → **1/1 passed**, 1.2 s. Initial Stop, successful synth prepare, Stop, another successful prepare and dispose all leave native constructor count **zero**. Constructor instrumentation delegates to the real native constructor; successful validation and Stop acknowledgments are awaited. No Play occurs.
- Coordinator grant `msg_f8d54739e575` at **13:18:43 UTC** allowed the existing actual-playing sample/synth Stop regression on 4318 and prohibited real Codex. `ELMALI_TEST_PORT=4318 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'Stop and dispose after synth|known sample and synth'` → **2/2 passed**, 8.8 s; actual-playing test 7.7 s. Native output observed: sample pre-safety peak **0.1421033**, synth peak **0.04499998**; Stop and repeated synth playback/Stop cycles succeeded across fresh runtime realms. This is the existing actual-playing regression, not complete audio acceptance or human listening.

## Other checks and commits

- `npm test -- tests/music-evaluation.test.ts src/validation-client.test.ts src/transport.test.ts src/audio/bridge.test.ts` → **33/33 passed**, 3 actual files, 1.18 s. The last selector has no matching file; the three executed files are the harness (26), validation client (2) and transport (5). Gate regression verifies neither/both-one grant combinations are denied before resource initialization, and fixture entry requires an explicit provider.
- Fresh `npm run typecheck`, `npm run lint`, `node --check scripts/music-evaluate.mjs`, `git diff --check` → exit 0 after final browser-test additions. `npm run build` → exit 0 with existing client chunk-size warning.
- Bridge source: `d53588bc47d9d4ed704ed668349db4c9383cf2d5` — `fix: wait for current browser evaluation lease after project switch`.
- Audio source: `9cc530d4677e02f872713772eab88b5d1e281b04` — `fix: stop only existing audio contexts and skip unused sample decoding`.
- Report-only commit SHA is supplied in the completion payload to avoid self-referential report hashing. No public push.

## Resource release and remaining limits

Each fixture cleanup awaited driver Stop/context/browser/app shutdown and removed only its own temporary directory. Playwright's default test-server wrapper also closes its child and removes its owned DB directory. Port4318 listener check (`lsof -nP -iTCP:4318 -sTCP:LISTEN`) returned no listener. Temporary runner config is removed before completion. Audio release sent exactly in status `msg_72ed97abd13d`; coordinator acknowledged at **13:21:15 UTC** in `msg_1ac0e8fcbcd9`, reclaiming exclusive audio and prohibiting further worker Play. All later browser activity was silent.

Real Codex calls: **zero**. No token/auth file read or copy, user fixture, new dependency, or private production state bypass. Full suite/final root audio rerun belongs to coordinator; bounded tests/type/lint/build are this worker's evidence. Existing Vite public-manifest import warnings appeared in dev-browser fixture; SQLite experimental and Vite bundle-size warnings remain. No unrelated owner edits were made.

Actual **40** product evaluations, Codex model/effort fairness, all measured tempo/duration/health evidence, preserved-layer comparison and human genre/listening judgment remain pending. This fixture preflight proves current bridge readiness and the bounded Stop fix, not production musical acceptance.
