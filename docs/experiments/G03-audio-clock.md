# G03 — early single-scheduler feasibility

11 October 2026, T03 audio worker, real Chromium on port4312. This is early T07 feasibility, not completion of T07/UI integration.

Reproduce with G02 build commands and:

```sh
ELMALI_TEST_PORT=4312 npm run test:e2e -- tests/audio-smoke.spec.ts --grep 'G03|queued snapshot'
```

## Chosen API and clock

Installed `@strudel/core` 1.2.6 exports `createClock` (source `zyklus.mjs`). Trusted runtime supplies `getTime: () => AudioContext.currentTime` and uses absolute audio deadlines. The callback interval wakes scheduling; elapsed audio time decides event/cycle position. Generated patterns are queried only in the disposable Worker. Trusted scheduler converts validated cycle onsets to audio seconds and triggers installed webaudio/superdough1.3.0. It owns one clock; Apply replaces the active data at an old-tempo bar boundary without creating another clock or resetting audio/effects.

4/4 mapping: `setcpm(30)` = 0.5 cycles/sec =120BPM; `setcpm(32)` =128BPM. Commands execute inside eval; tempo is not extracted by regex. Arbitrary dynamic tempo is unsupported and must fail explicitly. Boundary is selected against old audio-clock position with scheduling lookahead. Missed boundary defers to the next old-tempo bar. Pending queue captures the prepared object rather than referring to mutable latest preparation.

## Recorded real evidence

| Scenario | Observation |
|---|---|
| 120→128 | Old onsets 0.240635,0.740635,1.240635,…,3.740635s (0.5s quarter note); old cycle2 boundary4.240635s. New onsets4.240635,4.709385,5.178135,5.646885s (0.46875s quarter note). One applied event; no old onset at/after boundary. |
| Missed boundary | Bounded trusted scheduling stall crossed target cycle1@2.205805s. Controller reported deferred cycle2@4.205805s, exactly another old120BPM bar. New snapshot applied there; no partial-bar switch. |
| Effect tail | Old kick with native delay0.7, delaytime0.3, feedback0.5 → new silence. Boundary2.205805s, no new note scheduled afterwards; actual output peaks0.003407@2.304580s,0.022377@2.403265s,0.003418@2.507755s. Native delay tail remains >0.3s past boundary. Stop closes output and meter count stops increasing. |
| Prepare failure | Invalid syntax/missing sample/HTTP404 leave old code playing and controllable. New failed prepare does not mutate active or queued prepared objects. |
| Queued snapshot | RED expected queued128, received later prepared144. GREEN captures immutable queue snapshot: only128 plays after boundary, even after144 preparation without Apply. |

Numbers are observed command outputs from separate test runs, not averaged precision or acoustic onset measurements. Clock instrumentation records actual scheduled audio deadlines and the real output meter confirms audio graph activity. No listening quality or universal timing guarantee claimed.

## Remaining T07/T14 work

- Coordinator integrates snapshot/UI contracts and independently reruns combined tests; this worker does not edit plans/shared/UI.
- Default60/explicit30–90s horizon now derives from actual evaluated constant tempo and normalized whole bars; validation returns actual loop duration/cycles. This does not imply general unbounded JavaScript/Strudel arrangement support.
- `onApplied` currently reports scheduling commitment during pre-roll, before target audio time. T07 UI must use `targetTime` against actual AudioContext time before claiming the audible active-version change. Audio event deadlines themselves remain on the measured boundary; coordinator explicitly retained this display work for T07.
- Broad arrangement/effect coverage, calibrated pre-limiter silence/peak/clipping health, preview, long background-tab suspension and hardware/device latency remain separate work.
- Effect-tail behavior is measured for native delay only. Reverb and AudioWorklet effects are not claimed passed; worklets remain disabled in this discovery configuration.
