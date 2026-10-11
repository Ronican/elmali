# G02 — Strudel engine and terminateable evaluation

Date: 11 October 2026. Audio resource owner: T03 dispatch `ctx_ff0347a06b54`, port 4312. Base `0dcefbc36e27b2764ec8e804690288435d25d6f2`. Each Playwright case uses a fresh Chromium context; two-tab ownership shares only its disposable test context. No Codex calls or real user data.

## Reproduce

```sh
npm ci
node scripts/audio-build.mjs
npm run build
ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts
npm test -- tests/audio-bridge.test.ts tests/audio-events.test.ts
```

The browser harness is bundled from `tests/fixtures/audio/demo.ts` and served by Playwright route fulfillment. Actual runtime and WAV requests use the real built localhost server. No fake AudioContext, oscillator, pattern query or sample decoder is substituted. Generated runtime HTML is ignored and recreated from source; package build/dev wiring belongs to coordinator.

## Pin and provenance

| Component | Installed version | Provenance/license |
|---|---|---|
| Pattern engine, mini notation, transpiler | `@strudel/core`, `@strudel/mini`, `@strudel/transpiler` 1.2.6 | Official npm packages; AGPL-3.0-or-later; upstream https://codeberg.org/uzu/strudel |
| Web Audio output/synth | `@strudel/webaudio`, `superdough` 1.3.0 | Official npm packages; core 1.2.6 deduped; AGPL-3.0-or-later |
| Small real sample inventory | `elmali-cc0-kick-v1` | Original deterministic PCM16 mathematical kick; CC0-1.0; generator `scripts/audio-samples.mjs` |

Sample file: `public/audio/elmali-kick-v1.wav`, 26,504 bytes, SHA256 `7c105dd1ee3d604c6bc94ff737c90b0a6667b14c67780da2bb2958747e400efe`. Manifest includes path, exact byte count/hash, format and provenance. Trusted parent fetches only this fixed asset with `credentials: omit`, rejects HTTP/integrity failure, and transfers bytes into the opaque frame. Generated code receives neither asset paths nor app identifiers. License/engine notice included under `public/audio/`.

Official API references: [pattern queries](https://strudel.cc/technical-manual/patterns/), [scheduler model](https://strudel.cc/technical-manual/repl/), [registerSound](https://strudel.cc/technical-manual/sounds/). Installed package source is the version-specific authority: core `evaluate.mjs`, `cyclist.mjs`, `zyklus.mjs`; webaudio `webaudio.mjs`; superdough `superdough.mjs`, `audioContext.mjs`, `nodePools.mjs`. Bundling uses installed Rolldown 1.2.13 [programmatic API](https://rolldown.rs/reference/Function.rolldown), already supplied by Vite; no new bundler dependency.

## Selected isolation

1. Trusted parent owns snapshot hashing, validation assignment, explicit native input gesture, exclusive `elmali-audio` Web Lock and a private MessagePort.
2. Trusted runtime is an iframe with **only** `sandbox="allow-scripts"`, no same-origin capability. Its complete trusted script has an exact CSP SHA256. `default-src 'none'; connect-src 'none'; script-src <exact hash> 'unsafe-eval'; worker-src blob:; base-uri 'none'; form-action 'none'`. The Blob Worker inherits this policy and opaque origin. Eval needs unsafe-eval only within that restricted realm; main UI/backend never evaluates candidate code.
3. Generated JavaScript and `Pattern.queryArc` run in a disposable Worker. `evalScope(core, mini)` and the installed transpiler evaluate actual Strudel. Executed `setcpm`/`setcps` determine transport; no arbitrary-JS tempo regex. A 1.5-second deadline or Stop terminates Worker. The Worker never receives the trusted port, request identity, sample bytes or application secrets.
4. Worker output is **untrusted musical data**, not validation/transport authority. Trusted runtime validates exact batch/event shapes, finite time/tempo, event/payload budgets, fixed sound inventory and bounded numeric controls, then reconstructs fresh sound values. Callback/URL/engine-control values fail. Validated data alone reaches trusted synthesis. Worker postMessage/Worker/SharedWorker/BroadcastChannel globals are hidden; even inherited native-postMessage forgery is tested and rejected by the data boundary.
5. Trusted controller emits hash/engine/sample/epoch-bound results over its private port. Main bridge admits only the assigned request/type/full identity and correct port; duplicates, stale epochs, wrong ports and unknown schema fields fail. Stop cancels work/queues, advances epoch, awaits audio close and creates a fresh runtime realm, avoiding retained upstream node pools. Reload never starts audio.

Iframe supplies origin/CSP isolation; **Worker termination supplies CPU recovery**. Iframe existence alone is not claimed as CPU evidence.

## Real observations

Final full suite: `ELMALI_TEST_PORT=4312 npm run test:e2e` → **14/14 pass, 35.4s** (13 audio cases plus existing shell case). `ELMALI_TEST_PORT=4312 npm test` → **39/39 pass** (32 audio, 7 bootstrap). Typecheck/lint/build and `git diff --check` pass. Final native infinite-loop Stop latency **56ms**. Final generated Worker/frame bundles 428,060/737,353 bytes, trusted script CSP SHA256 `/386PresobaYdke19EzoGlqUvKJJNi+wf2gSG572mAE=`. Final verified behavior source commit `78d69f872efb6f82fbfadd6b77a92ebb6440323c` follows bridge `e39c662` and isolated-runtime `6d4016c`.

Compilation accepts optional `AudioSnapshot.durationSeconds` (default60, supported30–90). Actual evaluated constant BPM determines a normalized whole-bar horizon, returned as validation `bpm`, `loopCycles`, `durationSeconds`; this normalized value is visible, never an unreported truncation. Verified120BPM30/60/90s →15/30/45cycles; pattern `.cps(128/240)`90s →48cycles. Non-whole-bar durations round to the nearest allowed whole bar and report actual duration. Invalid duration returns `UNSUPPORTED_DURATION`, excessive event count `EVENT_LIMIT`, changing `.cps` `DYNAMIC_TEMPO_UNSUPPORTED`, conflicting setter/control `AMBIGUOUS_TEMPO`. Installed `.cpm` is a pattern rate transformation, not transport metadata; it is not misread as a global tempo command.

Known sample: `setcpm(30); s("elmali_kick*4").gain(0.3)`; synth: `setcps(0.5); note("c3 e3 g3").s("sine").gain(0.25)`. After a real Playwright native click, sample peaks 0.009–0.052 and synth around 0.045 were observed from actual engine output; repeated Play/Stop succeeds. Peaks vary with which waveform interval is sampled. No hearing/musical-quality judgment made.

Play without trusted input Event fails `USER_GESTURE_REQUIRED`; caller wrong codeHash/engine/sample version fails `STALE_VALIDATION`. Validation reports audioHealth **not_run**, not passed. Initially testing activation alone exposed automatic playback during transient activation. Requiring trusted native click/pointerup/keydown plus active activation fixed the behavior; no autoplay flag override used. React caller passes `event.nativeEvent`.

Invalid syntax `s(`, missing sound `s("missing_sample")` and an intercepted sample HTTP404 report errors while old playback remains playing and Stop remains usable. Infinite `while(true){}` during evaluate and infinite `.fmap` during query leave the UI tick counter progressing; Stop measured 29–70ms in recorded runs, query timeout reports `EVALUATION_TIMEOUT`, a subsequent valid prepare succeeds.

Attack cases: app API fetch; external fetch; WebSocket; importScripts; dynamic import; document.cookie; localStorage; indexedDB; nested Blob Worker; direct forged validationResult/applied; inherited-native forged validationResult/applied; excessive events. Fourteen cases fail and produce **zero observed attack network requests**. The bridge unit additionally supplies matching trusted identity to a wrong eval-port response and rejects it.

Two tabs: first native Play obtains exclusive lock; second receives `AUDIO_OWNED_BY_ANOTHER_TAB`. Stop releases after audio closure. Losing tab stays stopped until its own new Play.

## Failed paths and remaining scope

- Initial fixture script ran before BODY: browser setup failure, fixed; not recorded as TDD RED.
- Old global audio controller/node pools caused silent replay and later cross-context onended errors. Keeping globals after closing a context was insufficient. Whole-realm replacement after Stop fixes replay; browser errors now fail tests.
- Finite event compilation is an intentional, visible supported-arrangement boundary. Full general Strudel ecosystem, MIDI/OSC, arbitrary custom sounds/remote samples and AudioWorklet-only effects are unsupported; controls fail explicitly. Worklets are disabled for this bounded native synth/sample experiment.
- Worker deadline bounds CPU time; this is not an OS heap quota. Extreme allocation/structured-clone memory exhaustion is not proven contained. Separate supervised runtime process remains the fallback if that threat must be covered; do not broaden eval privileges.
- Meter proves actual nonzero engine output, not calibrated T14 audio-health, clipping safety or listening quality. Preview remains T14. Product UI integration and independent coordinator rerun remain separate gates.
