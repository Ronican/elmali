# G04 — owned distinct Codex threads

11 October 2026; early T13.1 discovery, installed Codex 0.162.1.

## Chosen method

Backend owns separate official app-server threads, with distinct thread/turn IDs and one transport/process owner. Native multi-agent tools are disabled by G01 isolation; a directly controllable native-child lifecycle was not demonstrated under that policy. No prompt role label was counted as a child. TurnStartParams supports parentTurnId/rootTurnId; smoke exercised those attribution fields on two actual child threads.

This selects the allowed separate-thread path. Research/review task policy, budgets, source routing and durable parent/child application records remain T13 implementation work; this report proves actual thread lifecycle and bulk cancellation.

## Actual failed experiment and fix

Initial subscription smoke produced two local cancelled events but no provider-interruption trace. Stronger scripts/codex-lifecycle.mjs required actual turn/completed interrupted notifications and failed three immediate-cancel attempts. Captured error category: turn/interrupt (-32600, no active turn interrupt).

Cause: turn/start acknowledgment can precede actual turn/started activation. Interrupting during that gap fails. Adapter now locks new starts during submission/cancellation, waits at most 1 second for native activation, sends bounded turn/interrupt, and waits at most 1 second for native terminal notification. Missing activation/terminal or failed RPC retires the owned process group; local cancelled state still rejects all late deltas/completions and input answers. RPC acknowledgments have a separate bounded timeout.

Failure trace retained locally: /var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-codex-lifecycle-hue6xg/lifecycle.json. The regression command and meaningful RED/GREEN are in [T02](../reports/T02-codex.md).

## Passing actual lifecycle trace

Executed ELMALI_CODEX_SMOKE=1 node scripts/codex-lifecycle.mjs after the fix, exit 0. Two turn/start requests were issued sequentially, followed by one provider.close cancelling both active owned threads. No command/MCP/fileChange/hookPrompt item was observed.

    thread/started 01a12abf-56b6-7501-a496-16501c1b277f
    turn/started   01a12abf-56dc-7e52-9ce6-5e61449bb017 inProgress
    thread/started 01a12abf-56e1-75b0-ba3f-180ff1dc8534
    turn/started   01a12abf-56fe-7c81-bda9-075df96ecfce inProgress
    turn/completed 01a12abf-56dc-7e52-9ce6-5e61449bb017 interrupted
    turn/completed 01a12abf-56fe-7c81-bda9-075df96ecfce interrupted

These terminal notifications originate from the real provider, independently of the adapter's local cancelled events. Output: /var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-codex-lifecycle-lqGOYB/lifecycle.json. Durable trace above preserves the proof if temp artifacts expire.

Owned-process fixture also proves an actual local descendant ignoring SIGTERM is killed when its parent closes. Fixture evidence establishes cleanup mechanics, not native model inference.

## Limits

G04 early selection/lifecycle/cancel proof passes for backend-owned threads. Completed research/reviewer reports, Standard ≤2-child budgeting, deadline coordination with durable runs, UI statuses and restart/replay remain T13/T05. Do not infer provider-side billed usage or native hidden child control from these events. The adapter exposes only public assistant text and sanitized lifecycle identity/type/status; no hidden reasoning content.
