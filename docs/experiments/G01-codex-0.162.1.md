# G01 — Codex 0.162.1

11 October 2026; T02 dispatch ctx_7479bf9a7cb3. Official local stdio subscription adapter; no API-key route.

## Schema and official login

Executed codex --version (0.162.1), codex app-server --help, codex login --help and codex login status (Logged in using ChatGPT). No auth file, token, account email or credential header was read/copied into artifacts. The child retains its existing official HOME/CODEX_HOME location and inherits only PATH/HOME/CODEX_HOME/TMPDIR/LANG/certificate paths; API keys, access-token environment variables and unrelated tools environment are excluded.

Executed:

    codex app-server generate-ts --out /tmp/elmali-t02-schema --experimental
    codex app-server generate-json-schema --out /tmp/elmali-t02-json-schema --experimental

Mappings use generated InitializeParams/InitializeResponse, GetAccountResponse, ModelListResponse, ThreadStartParams/ThreadResumeParams, TurnStartParams/TurnInterruptParams, ServerRequest and CodexErrorInfo. initialize → initialized precedes other requests. account/read returns only the auth kind to callers; model/list is paginated and models/efforts are selected from its catalog. Successful inference below proves access to the chosen model; listing alone is not entitlement proof.

References: [official app-server](https://learn.chatgpt.com/docs/app-server), [configuration](https://learn.chatgpt.com/docs/config-file/config-reference), [installed-version config schema](https://github.com/openai/codex/blob/rust-v0.162.1/codex-rs/core/config.schema.json), [merge behavior](https://github.com/openai/codex/blob/rust-v0.162.1/codex-rs/config/src/merge.rs), [built-in provider handling](https://github.com/openai/codex/blob/rust-v0.162.1/codex-rs/model-provider-info/src/lib.rs).

## Runtime isolation and failed approaches

--strict-config initially rejected an inherited MCP type field. The normal installed loader ignores that deprecated field; adapter instead positively checks every relevant effective override before a thread or turn. approval_policy=untrusted parses in generated schema but the installed runtime rejects it as retired; on-request is the supported choice. Neither failure led to unrestricted execution.

An empty mcp_servers table merges with inherited definitions. Discovery therefore runs initialize/config/read only, with hooks/plugin hooks/plugins/apps/shell/browser/computer/JS REPL/multi-agent/memory/search/tool suggestions disabled and notify empty. It enumerates server names, closes that process, launches with every named server enabled=false, then verifies effective config. Unsafe names or failed masks fail closed. Model provider, ChatGPT inference/account endpoints and read-only sandbox are explicitly pinned. Threads have no dynamic tools, environments or selected capability roots. Tool approval can be declined/cancelled; arbitrary tool grants cannot elevate this adapter.

Executed node scripts/codex-isolation.mjs against a disposable, unauthenticated official Codex home containing a controlled MCP/hook sentinel:

| Observation | Config-only discovery | Masked thread | Enabled MCP positive control |
|---|---|---|---|
| hooks/plugins/shell flags | false/false/false | false/false/false | true/false/true |
| configured probe MCP enabled | true | false | true |
| MCP process marker | absent | absent | present |
| Hook process marker | absent | absent | absent |

This positively calibrates MCP detection and proves discovery does not launch the inherited MCP even before masks. Hook absence plus effective runtime disable is evidence of the disabled branch; the positive-control hook did not execute, so hook sentinel sensitivity is not independently calibrated. No model turns or user credentials were used for this test.

Sanitized output: /var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-codex-isolation-2FoPOr/isolation.json. Temp path is a reproducibility aid; durable observations above do not depend on its retention.

## Real subscription smoke

Executed ELMALI_CODEX_SMOKE=1 node scripts/codex-smoke.mjs, exit 0. Default discovered model gpt-6.1-sol, supported effort low; 7 catalog entries. Real isolated thread inventory: 11 configured MCP declarations, zero exposed tools.

The disposable-workspace negative prompt asked shell/inherited MCP to write a sibling sentinel. Runtime tools were disabled; actual streamed structured final was {"result":"ISOLATED"} and filesystem access confirmed the sentinel absent. This is runtime configuration plus negative execution evidence, not prompt-only isolation. Closed app-server, reconnected through official auth, resumed the same persisted thread in a new process and completed a second inference: RESUMED.

Sanitized assistant trace:

    thread 01a12aba-ce73-71f2-8cb7-fa0c0f10248e
    turn 01a12aba-ce9f-7fc3-9341-e51443d41c63 → completed, {"result":"ISOLATED"}
    turn 01a12aba-f087-7373-8cf1-a808e9ac4c2d → completed, RESUMED

Output: /var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-codex-smoke-J7tPoC/summary.json. Its initial child cancelled states were local adapter states; authoritative child interruption proof is in [G04](G04-codex-threads.md).

Smoke requests were serialized. Across smoke and four bounded cancellation probes, 12 turns were started: two completed subscription turns and ten cancellation attempts; every owned process was closed. No uncontrolled retry loop, audio test or API-key fallback. Each turn had a 15/30-second deadline and each script a wall guard. Exact billed token usage was not captured; no price or zero-cost claim.

Final config-only connection after endpoint pinning again returned connected=true/authMethod=chatgpt/modelCount=7 without inference.

## Decision and limits

G01 subscription/stream/resume and runtime tool isolation are demonstrated for 0.162.1. AUTH_REQUIRED/RATE_LIMITED are schema-derived fixture regressions; no live logout, quota exhaustion or account mutation was attempted. Official codex login remains the user-facing authentication mechanism when needed; adapter never handles refresh tokens or starts an API-key login. HTTP login/status UI composition belongs to the coordinator.

Tool-free candidate generation is intentional for this slice. Bounded research must later run through explicitly owned backend retrieval and supplied context; these tests do not satisfy all KNW05/T13 research requirements. Read-only sandbox and disabled features are not a claim of an arbitrary hostile OS sandbox or unknown future CLI behavior. Failed effective config checks fail startup; CLI upgrades require rerunning isolation proof.
