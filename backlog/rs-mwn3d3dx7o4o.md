---
id: RS-MWN3D3DX7O4O
title: "Test whether headless Mirror can isolate Beam task tools on the pinned Mac"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [EN-MWN3FXL7WKB5]
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review the dated offline verdict below. Identify the denied operation, process that sends inference, tool executor, dummy credential inheritance and headless Microsandbox selection. A held result must name a remediation and reproducer."
    check: { command: "rg -q '^Offline verdict: (held|pass)' backlog/rs-mwn3d3dx7o4o.md && rg -q '^Process boundary:' backlog/rs-mwn3d3dx7o4o.md", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Only a fresh, capped grant and an enforceable separation permit one authenticated turn. Review the source receipt, tool-side credential and egress checks, continuation and accounting before accepting a pass."
    check: { command: "rg -q '^Native qualification: pass$' backlog/rs-mwn3d3dx7o4o.md && rg -q '^Authenticated session: [a-f0-9]{32}$' backlog/rs-mwn3d3dx7o4o.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "Final-head ci-ok passes. Record its run and SHA in the pull request."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f2d8-9e88-7173-876f-73e1b949889c, usage: { input: 108708, cache_read: 3906688, output: 18084 }, context_pct: 45.1 }
---

Own native feasibility only. Invoke `lib/mirror-adapter.mjs` on the pinned Mac with a disposable worktree and isolated Mirror state. Use a dummy key and deny external networking for diagnostics. Compare a deny-network run with a loopback-only run. Inspect the worker configuration for a supported isolated tool executor.

The [isolated executor](../docs/PROVIDERS.md#headless-isolated-executor) landed in PR #1388. The operator recorded a [one-turn Reflection grant with caps and stop conditions](t-mw1eb25zhdka.md#live-probe-grant) on 2026-11-19 UTC. On dispatch, provision a disposable VM and verify its current identity and the allowance before starting the live turn. Require a tool result consumed by the model, an observed Reflection Beam model and low-effort receipt, and independent checks from the tool process for credential inaccessibility and arbitrary outbound denial. Record usage or the unresolved reservation. Keep credentialed calls outside CI. A failed or untested boundary leaves workspace and Router implementation on hold.

## Native observations, 2026-11-19 UTC

Offline verdict: held on Mirror 0.1.1, macOS 26.6.2 (25G83), Darwin 25.6.0 arm64. The stock headless exec path could not select Mirror’s isolated file and shell executor. [Remediation EN-MWN3FXL7WKB5](en-mwn3fxl7wkb5.md) added the explicit adapter selector used in the qualification below.

Each run used the production `launchPlan` and `launch` from `lib/mirror-adapter.mjs`, the same adapter used by `ops/dispatch_headless.mjs`. The executable was wrapped in macOS `sandbox-exec`. The adapter supplied the following arguments and a stdin brief asking for the contents of a disposable fixture.

```sh
mirror --no-update --api reflection --model Beam-1.0-501B-A23B --approval-mode auto --reasoning-effort low --max-iterations 1 exec -
```

To reproduce offline, create a scratch workspace containing `fixture.txt`, an empty temporary directory and a separate HOME with Mirror consent for just that real workspace path. Supply the scratch paths, system PATH and a dummy Reflection environment credential. Limit writes to those directories and the null device. Deny network access at first, then allow only loopback TCP bind, inbound and outbound. Keep debug logging off. These profiles isolate writes and external connections for diagnosis; their read rules do not qualify a tool sandbox.

| Run | Observation |
|---|---|
| Network denied, session `d518538091d34acc9076e102774155e6` | Mirror printed a session, then failed worker startup with OS error 1, exit 1. In an independent socket control under the same policy, socket creation succeeded and binding TCP to `127.0.0.1:0` returned EPERM. This is the address requested by the worker transport. |
| Loopback only, session `9890ab494a464988b741eb4b6b24dc39` | The control bound and listened. Mirror started its bundled Rust worker, whose log recorded a model metadata failure. Inspection of only this child found the dummy key present and the sandbox field absent. Orbit cancelled the unanswered turn after the five-second observation window, exit 143. |
| Loopback with a saved sandbox handle, session `1dc0b567c6c84c4dbc5c34807440de74` | Mirror’s own `cli_store.Store.save_workspace` and `saved_workspaces` round-tripped a disposable sandbox descriptor with empty egress for the launch directory. Repeating the same adapter call still yielded a local worker with no sandbox configuration and the dummy key present. This exercised selection metadata without provisioning or starting a VM. |

Process boundary: the Python CLI receives the adapter environment. In the installed 0.1.1 package, `mirror/cli/noninteractive.py` starts `local_rpc_client.Transport` in the current directory. Its launcher inherits the environment and execs `mirror-agent`, which binds the local RPC listener, makes Reflection requests and owns the built-in tools. The native process and model-metadata log corroborate that path. File operations and shell launches use the host executor in this configuration. No model-directed tool subprocess ran in these probes, so its credential visibility and egress remain unverified. Only the dummy-presence and sandbox-presence results were retained from worker configuration inspection.

For interactive sandbox workspaces, `mirror/cli/workspace_controller.py` restores the saved descriptor and supplies `config['sandbox']` before worker startup. The 0.1.1 `exec` branch in `mirror/cli/main.py` always constructs a new local turn. It exposes no sandbox selector, and the production adapter emits none. Reflection’s fixed endpoint also excludes a configurable base URL as the isolation mechanism.

Receipt and accounting: each store contained one entry with zero recorded inference requests, zero assistant messages and no token, model or API observation. No provider credential, billed turn or reservation was used. The selected model and effort in argv are requested values. These results describe the stock exec path before the isolated executor landed.

## Authenticated isolated executor, 2026-11-19 UTC

Native qualification: pass

Authenticated session: 6fe85508f9d7426494e4bf56f145efe1

The pass covers a fixture read and its model continuation on macOS 26.6.2 (25G83), Darwin 25.6.0 arm64, with Mirror 0.1.1 and managed Microsandbox 0.7.7. Workspace write, cancellation and Router admission belong to the [bounded initiative](t-mwmz7ffu5vjk.md).

**Independent controls before authentication.** Mirror’s sandbox setup provisioned disposable VMs in a dedicated HOME from the [pinned image](../docs/PROVIDERS.md#headless-isolated-executor). All dummy-key sessions used the production adapter’s explicit executor selector. A host socket control reached `1.1.1.1:443` outside the profiles and received EPERM under each profile.

| Host policy | Observation |
|---|---|
| Deny all networking | The socket control’s loopback bind returned EPERM. Session `f0bc7f764e7a4a51909800a4bafab90d` also lost access to the VM management socket. Mirror quarantined the VM when it could not confirm that it had stopped, and exited 1 before inference. Mirror’s sandbox deletion removed that VM. |
| Allow loopback TCP and private VM socket IPC | The control bound and listened. In dummy session `52d0d81d17c942f3b7aacdbb35a0192d` the worker rejected the diagnostic read’s argument name. The repeat used `file_path`. In session `72be9c5e51fc4046aa85b8d3ef5fc7f9`, the worker attested the fresh VM, held the dummy key and advertised the seven workspace tools. Direct AgentRPC `read` returned the control fixture and ENOENT for an existing host-only file. AgentRPC `bash` reported Linux, with both provider key names absent from its own environment and all four readable process environments. Guest TCP to `1.1.1.1:443` returned ECONNREFUSED and the Reflection hostname failed to resolve. |

**VM identity.** The saved handle, running VM and worker gate matched `e795ed35-e598-4ee9-ab16-218eb74f542d@2026-11-19T08:13:29.254607+00:00`. The saved and active VM configurations denied ingress and egress with empty rule and port lists. The only mounts were the writable disposable clone and the read-only bundled guest helper. Immediately before the live launch, the adapter rechecked the identity and policy. The live worker recorded the same identity before accepting the brief. Both VMs were deleted and their removal verified.

**Grant and receipt.** The operator confirmed the free account plan on November 16. Its USD 0 bound was valid through November 23 at 00:00 UTC. Reflection’s published exhaustion response was HTTP 429 with `daily_allowance_exhausted` and `x-should-retry: false`. Orbit reserved the November 19 grant at 08:15:24 UTC, then started one fresh conversation with two iterations and a 120-second cancellation timer. The fixture contained a new random value absent from the brief. [Grant](t-mw1eb25zhdka.md#live-probe-grant) · [Provider rate limits](https://developers.reflection.ai/rate-limits)

| Native store sequence | Observation |
|---|---|
| 2–3 | The user requested the contents of `fixture.txt`. Beam requested one `read` of that file. |
| 5–6 | The successful tool record matched the call ID. Beam returned the fixture value verbatim in the same turn, and the adapter exited 0. |

Both assistant records carry API `reflection`, model `Beam-1.0-501B-A23B` and reasoning effort `low`. The two completed requests totalled 1,470 uncached input, 1,408 cache-read, zero cache-write and 130 output tokens. Mirror supplied no dollar measurement. Reservation `RS-MWN3D3DX7O4O-2026-11-19-one-turn` remains open at USD 0 with those counters. The grant is consumed. The authenticated conversation ended on its first answer, with zero retries or resumes. The [receipt](../docs/research/mirror-isolated-executor-receipt.json) contains the ordered native chat fields. The dispatch record retains the source SQLite snapshot, prelaunch reservation reference and exit result.

Agent decision (2026-11-19, yolo): Retire the quarantined deny-all VM and use a fresh VM for the independent loopback comparison and live turn. Why: the offline controls and authenticated worker can attest the same healthy incarnation. Alternatives: reuse the quarantined instance (rejected: its stop was unconfirmed); rely on the previous spike’s guest checks (rejected: they describe a different incarnation).
