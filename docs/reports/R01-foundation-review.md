# R01 — independent foundation correctness/security review

2026-10-11. **Verdict: two Required findings; request changes for the reviewed foundation checkpoint.** Independent work may continue, but playback snapshot integrity and malformed-provider shutdown must be fixed and regression-tested before this checkpoint is approved. No Critical or Optional findings. Existing green tests alone do not cover these two failures.

## Authority and reviewed revision

- Task `task_516735cd2a3b`, dispatch `ctx_8f9c04b5af50`, worker `orca_session_id:969e99aa-a347-47e0-a2b6-6d3fd60039a9`.
- Worktree `/Users/ronican/orca/workspaces/elmali/elmali-r01-review`, branch `Ronican/elmali-r01-review`; clean launch HEAD **`f7cf4863090c91a8751adfc434215a346a44ace1`**. Coordinator confirmed this exact base in `msg_27eb06e4a4c7` and blocking ask reply; shell equality check passed before mutation/tests.
- Read AGENTS.md, SPEC.md, project-state/agent-runtime/audio-runtime/music-knowledge specs, docs/contracts.md, docs/testing-strategy.md, relevant tasks/todo.md sections, and code-review-and-quality skill. Used supervised Orca only; no nested agents. Codebase-memory tools were unavailable and no `.codegraph/` directory existed; bounded repository searches/reads supplied evidence.
- Source authors are separate workers. This review changes only this report. One authorized guard mutation was restored from a saved byte copy. Two isolated temporary reproduction tests were removed from the worktree after execution; exact contents appear below.

## Findings

### R01-1 — Required: Play can schedule a newer preparation under the selected snapshot's identity

**Location:** `src/audio/frame.ts:147`, `src/audio/frame.ts:150`, `src/audio/frame.ts:152`, **`src/audio/frame.ts:167`**. Parent consequence: `src/audio/controller.ts:215` and `src/audio/controller.ts:217`.

**Trigger:** prepare A, start Play A, complete prepare B while Play awaits `AudioContext.resume()` or `initAudio()`, then let Play finish. The frame checks A against `prepared` before the awaits but assigns `active = prepared` afterward. That variable now contains B. The reply and `activeCommand` still carry A's identity; parent sets active hash A and subsequent health attribution also uses A.

**Observed reproduction:** actual `frame.ts` executed with a deferred fake resume and mocked synthesis/clock, without starting Web Audio. A's validated event was `sine`; B's event was `square`. The `play-a` response correctly matched `transportState/playing/codeHash:A`, but the captured scheduler sent **`square`** to `superdough`. Assertion `expected 'square' to be 'sine'` failed. This proves scheduling/identity mismatch; it is not a real-device listening experiment.

**Impact:** preparation alone can change the selected playback document, without Apply. UI and validation/health identity can describe A while B is scheduled. Violates the immutable selected-snapshot rule in docs/contracts.md and AUD-03.

**Smallest complete fix:** capture the selected `Prepared` object synchronously after identity validation and use that captured object for playback after asynchronous startup. Keep later `prepare` results available for a future Play/Apply, without changing the selected active object. Add the deferred-start/concurrent-prepare regression and have the audio owner verify the actual browser path alongside its startup/Stop checks.

**Ownership:** escalated immediately in `msg_043bdc5d147e`; coordinator acknowledged transfer to audio owner in `msg_94746acb122c` and later supplied exact owner-transfer message `msg_e56f2fd180ec`. Reproducer path supplied in `msg_11202a0b9c1d`. This is separate from the already-known dropped-Play-acknowledgement cleanup defect.

### R01-2 — Required: malformed matched RPC error permanently loses its waiter

**Location:** **`server/codex-transport.ts:85`** through `server/codex-transport.ts:90`; cleanup at `server/codex-transport.ts:96` and `server/codex-transport.ts:106`. Shutdown consequence: `server/codex.ts:163` awaits the connection promise before retirement.

**Trigger:** a pending request with numeric ID 1 receives `{"id":1,"error":null}` (likewise an invalid primitive/array error). The transport clears its timer and deletes its pending entry before `record(value.error)` validates the error object. That validation throws; transport shutdown rejects only entries still in the map. The matched caller is neither resolved nor rejected and has no timeout left.

**Observed reproduction:** request `initialize` with a 100ms timeout, inject the malformed frame, drain every fake timer. `onFailure` fired once, but `settled` remained false: assertion `expected false to be true` failed. The malformed-JSON test already in the repository passes because it throws before removing a waiter; it does not cover malformed error objects with a matching ID.

**Impact:** connection initialization can remain pending forever after a malformed provider response; provider `close()` awaits that connection and can hang too. A matched malformed turn-start response can similarly prevent launch cleanup/foreground release. This contradicts the bounded malformed-frame cleanup claim in T02. No real provider was observed emitting this malformed frame; this is a reproduced failure of the explicitly supported defensive protocol boundary.

**Smallest complete fix:** validate/construct the response error before clearing/removing the waiter, so the existing `close(error)` rejects it; alternatively explicitly reject that waiter in the parsing failure path. Add matching-ID malformed-error coverage and assert both the caller and shutdown settle. Do not retain raw provider error text.

**Ownership:** escalated in `msg_c88139349a3a`; coordinator confirmed the source finding and planned explicit transport/test ownership transfer to T13 in `msg_aa57895c1587`. Source remained unchanged. Same reproduction artifact contains the transport test.

## Five-axis coverage and evidence assessment

| Axis | Covered scope and assessment |
|---|---|
| Correctness | Read store/proposal/local-session/validation tests first, then implementations; checked exact draft/base triples, command receipts, rollback, restore, stale proposals, runtime leases, epochs, terminal results and timeout cleanup. Read Codex fixture/process/transport/session tests before adapter; inspected run-state/run-service interaction. Read audio bridge/event and relevant browser tests before controller/eval/frame. Two uncovered failures above. |
| Clarity/minimality | Existing SQLite command/transaction helpers and narrow event/validation contracts are reused. No cosmetic or speculative abstraction requests. Both remedies fit existing boundaries. |
| Module boundaries | Eval worker produces untrusted event data; trusted frame validates/reconstructs it; parent owns the control port and selected identity. Knowledge promotion/import APIs are owner-only internal calls, not authenticated browser proof merely because IDs/hashes are supplied. Pending product composition is explicitly excluded from new findings. |
| Security | Inspected Host/Origin/Fetch Metadata/session/CSRF, input sizes, query parameterization, Codex feature/MCP masks and deny-only permissions, knowledge provenance/quarantine/version checks, research URL/DNS pinning/redirect/size/deadline boundaries, event projection and eval/frame isolation. Existing deterministic security tests pass. No demonstrated credential leak, isolation bypass or data-loss exploit found in reviewed paths. This is bounded evidence, not a universal security certification. |
| Performance | Inspected bounded source requests/body/context/event counts, runtime registry and pending-job limits, worker deadline and scheduler event traversal. No additional high-confidence performance finding. No load, device-latency or long-session benchmark was run. |

Read source-owner reports T02, T03, T04, T05, T07, T10, T11, T12, T14 audio-health-preview and T14 backend-validation, plus G01–G04 experiment reports. Historical early G03/T07 pre-roll/20ms statements were interpreted with T07's explicit final superseding evidence, not reported as current bugs.

**G01 hook evidence:** effective hook/plugin flags are disabled, marker absent; enabled MCP positive control produced its marker. The enabled hook positive control did not fire, so hook detector sensitivity is uncalibrated. T02/G01/todo disclose this honestly. These observations support the disabled configuration branch but do not establish independently calibrated hook nonexecution. No bypass was demonstrated; no impossible exhaustive proof or cosmetic hardening is requested. Future CLI upgrades still require renewed isolation evidence.

## Commands actually run

Environment: Node **v22.23.1**. `npm ci --ignore-scripts`: exit 0, 245 packages installed, 246 audited, zero reported vulnerabilities; package/lock unchanged. SQLite fixtures were fresh OS-temp databases. The only real listener permitted in this review was **4317**; no real audio, authenticated Codex turn or public research request was performed.

1. Initial targeted baseline:

   ```sh
   npm test -- server/store.test.ts server/proposals.test.ts server/local-session.test.ts server/validations.test.ts server/knowledge.test.ts server/research.test.ts tests/codex-transport.test.ts tests/codex-provider.test.ts tests/codex-process.test.ts tests/codex-integration.test.ts tests/audio-analysis.test.ts tests/audio-bridge.test.ts tests/audio-events.test.ts
   ```

   **178/178 passed, 13 files, 1.17s**, 15:31:29 Europe/Istanbul. Codex integration uses the fake executable, not an authenticated model. Process test exercises only its owned synthetic descendant.

2. Sensitivity mutation, 15:32:36: saved `server/validations.ts` bytes; changed only `expected.codeHash !== input.codeHash` to `expected.codeHash === input.codeHash`; ran:

   ```sh
   npm test -- server/validations.test.ts -t 'accepts one exact prepare result'
   ```

   **Exit 1: one failed, 52 filtered**, `VALIDATION_IDENTITY_MISMATCH` at the valid assigned result. A `finally` restored the saved copy. SHA256 after exact byte equality check: `d366f00ff703839c4ca2b88ec409a7dccacee98c1fc678a6fdcf6d49b32793b3`. Same command after restoration: **one passed, 52 filtered**, exit 0. `git diff --exit-code -- server/validations.ts`: exit 0. This is a killed mutation, not a claim of broad mutation coverage or a newly implemented GREEN fix.

3. Isolated reproductions:

   ```sh
   npm test -- tests/r01-review.tmp.test.ts
   ```

   First audio-only run at 15:33:50: **one assertion failed** (`square` versus `sine`). Combined run at 15:34:21: **two assertions failed**, the second `settled:false` versus `true`. No import/environment failures. Source was unmodified. Tests were copied outside the worktree and removed before final checks; source owners receive the actual failures, not a green implementation claim.

4. Final broad verification at 15:34:57:

   ```sh
   ELMALI_TEST_PORT=4317 npm test -- --no-file-parallelism -t '^(?!.*(?:real isolated loopback HTTP listener|real localhost SSE disconnect/resume|real port 4316 HTTP/SSE reconnect)).*$'
   npm run typecheck
   npm run lint
   npm run build
   git diff --check
   ```

   **345 passed, 3 deliberately filtered, 26 files, 5.30s**. Typecheck, lint and build exited 0. The three excluded tests hardcode other workers' ports 4313/4311/4316; no test was excluded to hide a failure. Fastify inject tests for those boundaries still ran. This is not an unqualified full-suite pass. Build's existing >500kB chunk warning remains; SQLite's experimental warning remains. Build only bundles audio; it does not execute it. Diff whitespace check passed.

## Known gaps and handoff

T13 full mode/child/research orchestration, runtime/result/context product wiring and current UI work are explicitly pending elsewhere; they are not new review findings. The coordinator's launch message also identified dropped Play acknowledgement leaving a running realm after timeout as an existing audio-owner fix; it is not duplicated here. G02 OS heap containment, real hardware/background stress, human listening quality and G01 live quota/logout/hook-positive-control calibration remain the reports' stated limits.

Before completion, coordinator `msg_aa57895c1587` reported a separate root E2E composition failure: its default harness selected the real provider without the fixture environment, causing seven temporary-test-data calls. Coordinator assigned that correction and bounded-launch regression to the UI owner. This is coordinator-reported evidence, not a new independent R01 finding; R01 ran no E2E or authenticated Codex call. The incident is an additional existing integration gate, outside this frozen-source report's two newly reproduced defects.

No source fix was made or reviewed after this frozen base. Coordinator/source owners must fix R01-1/R01-2, preserve their regression tests and rerun the relevant merged checks; audio owner supplies actual browser evidence. Other foundation work can continue without changing the product scope. Do not mark this foundation correctness checkpoint approved until both findings are resolved or explicitly dispositioned with evidence.

Only committed path: `docs/reports/R01-foundation-review.md`. Report commit is discoverable with `git log -1 --format=%H -- docs/reports/R01-foundation-review.md`; exact SHA is sent in the completion receipt to avoid self-referential content. No dependencies, schema, user data/config, production code or source-owner worktrees changed; no public push. No simplification implementation was attempted in this review-only dispatch.

## Exact temporary reproduction test

Retained local copy: `/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-r01-repros-lnEG92/r01-review.tmp.test.ts`. To reproduce against the reviewed source, save this block as `tests/r01-review.tmp.test.ts` and run the command above. All hardware APIs are mocks; the frame control handler, event validation, scheduler emission and transport parser are real source. This block keeps the proof available after the temporary directory expires.

```ts
import { afterEach, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ context: null as any, clockCallback: null as any, synth: vi.fn(async () => {}) }));
vi.mock('@strudel/core', () => ({ createClock: (_now: unknown, callback: unknown) => {
  mock.clockCallback = callback;
  return { start() {}, stop() {}, getPhase: () => 0.3 };
} }));
vi.mock('@strudel/webaudio', () => ({ getAudioContext: () => mock.context, initAudio: async () => {},
  registerSynthSounds() {}, registerSound() {}, getSound: () => undefined, superdough: mock.synth,
  getSuperdoughAudioController: () => ({ output: { destinationGain: node() } }),
}));
function node() { return { connect() { return this; }, disconnect() {}, gain: { value: 0 } }; }
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it('R01 Play keeps the selected prepared snapshot across await resume', async () => {
  vi.useFakeTimers();
  let resume!: () => void;
  const resumed = new Promise<void>(resolve => { resume = resolve; });
  mock.context = { state: 'running', currentTime: 0, resume: () => resumed,
    createWaveShaper: node, createGain: node, createAnalyser: () => ({ ...node(), fftSize: 8 }),
    audioWorklet: { addModule: async () => {} },
  };
  let connect!: (event: unknown) => void;
  vi.stubGlobal('window', { addEventListener: (_type: string, listener: typeof connect) => { connect = listener; } });
  vi.stubGlobal('parent', {});
  vi.stubGlobal('ELMALI_EVAL_SOURCE', ''); vi.stubGlobal('ELMALI_HEALTH_SOURCE', '');
  vi.stubGlobal('AudioWorkletNode', class { port = {}; connect() { return node(); } });
  vi.stubGlobal('Worker', class {
    onmessage?: (event: unknown) => void;
    constructor() { queueMicrotask(() => this.onmessage?.({ data: { ready: true } })); }
    postMessage(data: { code: string }) { queueMicrotask(() => this.onmessage?.({ data: {
      bpm: 120, loopCycles: 30, events: [{ begin: 0, end: 0.25, value: { s: data.code === 'A' ? 'sine' : 'square' } }],
    } })); }
    terminate() {}
  });
  await import('../src/audio/frame.ts');
  const replies: any[] = [];
  const port = { onmessage: null as any, postMessage: (data: unknown) => replies.push(data) };
  connect({ source: parent, data: { type: 'elmali-audio-connect', runtimeEpoch: 0 }, ports: [port] });
  const identity = { runtimeEpoch: 0, engineVersion: 'fixture', sampleManifestVersion: 'fixture', durationSeconds: 60 };
  const send = (data: object) => port.onmessage({ data: { ...identity, ...data } });
  await send({ type: 'prepare', requestId: 'prepare-a', codeHash: 'A', code: 'A' });
  const playing = send({ type: 'play', requestId: 'play-a', codeHash: 'A' });
  await send({ type: 'prepare', requestId: 'prepare-b', codeHash: 'B', code: 'B' });
  resume(); await playing;
  mock.clockCallback(0, 0.3);
  expect(replies.find(reply => reply.requestId === 'play-a')).toMatchObject({ type: 'transportState', state: 'playing', codeHash: 'A' });
  expect(mock.synth.mock.calls[0][0].s).toBe('sine');
});

it('R01 malformed error response settles the matched RPC instead of orphaning it', async () => {
  vi.useFakeTimers();
  const { CodexTransport } = await import('../server/codex-transport.ts');
  const failure = vi.fn();
  const rpc = new CodexTransport(() => {}, () => {}, 100, failure);
  let settled = false;
  void rpc.request('initialize', {}).then(() => { settled = true; }, () => { settled = true; });
  rpc.receive(Buffer.from('{"id":1,"error":null}\n'));
  await vi.runAllTimersAsync();
  expect(failure).toHaveBeenCalledOnce();
  expect(settled).toBe(true);
});
```
