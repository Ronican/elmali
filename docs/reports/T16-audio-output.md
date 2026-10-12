# T16 — calibrated audio output

2026-10-12. Task `task_849f92173c56`, Dispatch `ctx_fbb61023e196`, branch `Ronican/elmali-audio-output`. Clean starting HEAD verified before edits: `8d96a1f509afc2d27f1220d13c099583de635ae6`. Implementation commit: `120e3d8b3f1b63fe3df55ece7112b9db3b102016`; this report is a subsequent documentation commit.

## Diagnosis and change

User clarification relayed by the coordinator (`msg_877fbcc749a5`): Elmali is generally quieter than other applications, confirming the shared master-path scope. The measured improvement below is a digital browser comparison; no loudness-matched human/hardware comparison against those applications was performed.

The quiet output was in the shared output path, not a missing audio context or a volume value being applied twice. `controller.ts` sends its default `0.5` to `frame.ts`; the frame fallback is also `0.5`, but only one final GainNode applies it. The old WaveShaper was `0.2 * tanh(x / 0.2)`: maximum magnitude below 0.2, below 0.1 after default volume (roughly −20 dBFS peak ceiling).

The installed renderer also attenuates ordinary synths: `superdough@1.3.0/synth.mjs:54` uses gain 0.3 for the allowed waveforms, before the event gain and ADSR (default sustain 0.6). `superdough.mjs` uses an identity gain curve, and `superdoughoutput.mjs:146` creates a unity destination GainNode. A sustained sine with event gain 0.25 therefore measures 0.075 before our output stage. Increasing just the ceiling, or just the default volume, would leave much of the low-signal problem intact.

The existing WaveShaper now uses `0.8 * tanh(3 * x / 0.8)`: fixed 3× master calibration (small-signal +9.54 dB), with a bounded 0.8 ceiling and unchanged default volume 0.5. This approximately compensates for the renderer's 0.3 waveform gain, while retaining default user attenuation and roughly 1.94 dB of digital peak headroom at maximum volume. It is a calibrated playback setting, not automatic loudness normalization or a device SPL guarantee. A ceiling-only change to 0.8 would raise the normal 0.075 fixture by only about 0.36 dB; the new measured change is 9.71 dB.

Graph remains `renderer → health meter → bounded WaveShaper → user volume → destination`, with existing pre/post analysers. No source gains, health thresholds, sample/engine versions, event validation, controller defaults, timing, scheduler, preview, Stop, ownership or trust boundaries changed. No new nodes, latency, dependency, API or settings were introduced. Non-finite/out-of-range event inputs still fail existing validation.

Primary DSP reference: W3C's [WaveShaperNode curve definition](https://www.w3.org/TR/webaudio/#dom-waveshapernode-curve) specifies linear interpolation and endpoint clamping for inputs outside −1…1. Consequently the finite curve remains bounded even when a mix exceeds full scale. The unchanged default oversampling is `none`, preserving direct sample bounds and existing latency. [GainNode](https://www.w3.org/TR/webaudio/#GainNode) multiplies every channel sample by its gain; zero volume therefore mutes the output independently of the health tap. Local installed renderer source, not an assumed upstream default, establishes the additional 0.3 attenuation above.

## RED → GREEN and calibration

Environment: macOS arm64, Node 22.23.1, Playwright 1.64.0, Chromium 156.0.8078.4, 44.1 kHz rendered audio. Test server uses FixtureProvider and its own temporary SQLite directories on assigned port **4322**. No real Codex or music inference. Headless Chromium renders native Web Audio with physical audio muted; this is signal evidence, not human listening.

1. Baseline before implementation: audio unit tests **34/34**, build passed; existing sample/synth and T14 measured-health browser cases **2/2** passed. No baseline failure was hidden.
2. RED: add quiet/normal sustained-sine output thresholds to `tests/audio-smoke.spec.ts`; both fail on actual rendered output, not infrastructure. Command: `ELMALI_TEST_PORT=4322 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'T16'`. Failures: **0.00449696 ≤ 0.012** and **0.03583569 ≤ 0.1** at default volume.
3. GREEN: change the single shared shaping curve; update the old T14 ceiling assertion from 0.201 to 0.8 to match the intentional new output contract while retaining clipping detection and mute checks. `ELMALI_TEST_PORT=4322 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'T16|T14 actual'`: **3/3 passed** (35.4 s). New cases also verify 50%→100% doubles output, live zero volume reaches exact zero, and healthy source measurement continues while muted. Final test waits for the known source plateau before comparing gain, avoiding attack transients.

Native analyser peaks at default volume, identical source code before/after:

| Fixture | Pre-safety plateau peak | Old output peak | New output peak | Change |
| --- | ---: | ---: | ---: | ---: |
| `note("a3").s("sine").gain(0.03).sustain(1)` | 0.008999996 | 0.004496960 | 0.013494870 | +9.545 dB |
| `note("a3").s("sine").gain(0.25).sustain(1)` | 0.074999966 | 0.035835691 | 0.109624535 | +9.712 dB |

Four-second pre-safety health remains independent of louder playback and user mute:

| Fixture | Peak | RMS | Clipped samples / measured samples | Health |
| --- | ---: | ---: | ---: | --- |
| Silence | 0 | 0 | 0 / 179200 | Failed: source silence |
| Existing sine gain 0.25, default envelope | 0.072162516 | 0.032216262 | 0 / 358400 | Passed; same as baseline |
| Quiet sustained sine gain 0.03, output muted | 0.016989615 | 0.006383287 | 0 / 358400 | Passed |
| Normal sustained sine gain 0.25, output muted | 0.141580135 | 0.053194059 | 0 / 358400 | Passed |
| 16 overlapping square synths, gain 0.6 | 3.603652477 | 1.482549954 | 356366 / 358400 | Failed: source clipping |

Sustained-sine whole-window peaks include the next onset/release overlap; the first table measures a steady plateau. The overload fixture produced **0 output when muted**, then **0.798982978 peak at full volume**, below 0.8, while pre-safety health still reported clipping. The mathematical WaveShaper endpoint is approximately 0.7991156; actual sampled post-volume peak can be slightly lower during the existing volume ramp. Silence remains zero, not an auto-boosted noise floor. Source RMS is not final output RMS or LUFS.

## Final verification

| Command | Result |
| --- | --- |
| `ELMALI_TEST_PORT=4322 npm test -- tests/audio-analysis.test.ts tests/audio-bridge.test.ts tests/audio-events.test.ts --no-file-parallelism` | Baseline 34/34 passed |
| `ELMALI_TEST_PORT=4322 npm test -- --no-file-parallelism` | 542/542, 38 files passed; 24.48 s |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed, including final test update |
| `npm run build` | Passed; existing Vite chunk-size advisory remains |
| `ELMALI_TEST_PORT=4322 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'G03 missed boundary' --repeat-each 3` | After test precondition fix: 3/3 passed; 19.5 s |
| `ELMALI_TEST_PORT=4322 npm run test:e2e -- tests/audio-smoke.spec.ts --grep-invert 'T09'` | Final 27/27 passed; 2.0 min; Play/Stop, Apply/clock/pre-roll/tails, preview, health/mute/ceiling, locks, timeouts and isolation |
| `git diff --check` | Passed |

The first broader audio sweep passed 26/27; the existing G03 missed-boundary test failed. Rebuilding the unchanged starting `frame.ts` reproduced that failure in 2/3 focused repeats. The saved trace showed initial audioTime 0.011610, a 2444.195 ms wall-clock stall, and audioTime only 1.875011 on return, still before the intended boundary 2.205805. Thus the test had not created a missed boundary: newly resumed audio had not started advancing with the wall clock. The test now waits for audioTime >0.5 before queuing/stalling; all original next-cycle/time assertions remain. Production clock/scheduling code is unchanged. The calibrated source was restored and rebuilt before subsequent verification.

Coordinator follow-up `msg_973769e400e3` also authorized preparing the T09 harness for the expanded corpus: timeout is now 30 s setup +15 s per normal recipe/+75 s per arrangement, and recorded evidence uses `new URL(page.url()).port` rather than historical 4312. No recipe or evidence files were written here. Full expanded-corpus rendering belongs to the knowledge lane after exclusive audio handoff.

Only `src/audio/frame.ts`, `tests/audio-smoke.spec.ts`, and this report changed. Existing tests remain; the intentional ceiling assertion was recalibrated, not removed. T09 recipe-wide rendering was excluded from this worker's browser sweep. No shared/UI/provider/package/knowledge/task-plan files changed, and no public boundary change is required from the coordinator.

## Cleanup and limits

Physical cleanup verified after the final runner exited 0: no listener on 4322; runner/server/Chromium PIDs 50855/50913/50914/50957 no longer existed; browser profile `playwright_chromiumdev_profile-vM37wP` was removed. The previous sweep's PIDs 15405/15406/15438 and profile `playwright_chromiumdev_profile-0h9OfW` were also gone. The server cwd and open SQLite files established this task's ownership of `elmali-studio-e2e-cUlZt5` and `elmali-studio-e2e-ihff8p`; both directories remained after normal shutdown. After verifying no open files, only those two known task-owned directories were explicitly removed and their absence verified. These identities are cleanup evidence only, not instructions to stop reused PIDs.

Reported this existing launcher cleanup gap to the coordinator (`msg_99dd12172edb`): `scripts/test-server.mjs` / `studio-test-server.mjs` are outside this worker's write scope. Earlier transient mkdtemp paths were not individually recorded, so their removal is not claimed; no unproven directories or other workers' browser processes were deleted. Exclusive browser/audio work has stopped and 4322 is free for the coordinator's next assignment. The knowledge worker may consume the implementation commit for expanded-corpus validation after that handoff.

User application 4310 and evaluator 4318 were untouched. Build output, dependencies, temporary logs and Playwright artifacts remain ignored/untracked by Git as appropriate; no user database or auth material was read or used as a fixture. No push.

Remaining limits: increasing the digital ceiling intentionally permits louder playback; a bounded sample peak cannot establish safe acoustic SPL, true intersample peak or musical quality. The tanh stage still changes timbre for loud mixes; quiet signals are near-linear, and intrinsically near-silent compositions remain quiet. No device calibration, hardware listening, other browser validation or real-model acceptance was performed. Human listening and all historical T15 acceptance gaps remain open. Coordinator owns integration, integrated verification and any later exclusive-audio handoff.
