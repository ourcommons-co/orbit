---
id: EN-MW012XHL1P1N
title: "Router: apply routed launch adapters at the BATCH and interactive launch sites"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: ["EN-MVZTVYU5937A", "EN-MVZTW0ICBCYV"]
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "When the router mode (S7) routes a BATCH unit or an interactive launch, chain/launch-agent.sh with chain/claude-agent.mjs and chain/codex-agent.mjs, and `_agent_launch` in ops/agents.zsh, apply the same adapters as headless dispatch (lib/router/launch.mjs): the Claude guard settings, assignment file and depth cap; the Codex removal contract, explicit model/effort and dedicated worker CODEX_HOME for writable units. In `fixed` mode every launch site's argv is byte-identical to today's. Tests drive each launch site with stub harness binaries and assert the routed and unrouted argv/env."
    check: { command: "node --test tests/router-launch-sites.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: docs-updated
    text: "docs/PROVIDERS.md's launch-site table and docs/ROUTER.md name which sites apply routes and that `fixed` leaves them unchanged."
    check: { command: "grep -q 'launch-sites' docs/ROUTER.md || grep -q 'launch site' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 103.328526, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1499, cache_creation: 2071677, cache_read: 372096472, output: 616491 } }
---

Found during Router S3 (EN-MVZTVYU5937A). S3 shipped the adapters, the Claude delegation guard and the dispatch-key
controller, and wired them into headless dispatch (`ops/dispatch_headless.mjs`, an optional `route` that nothing
passes yet). The BATCH unit launchers and the interactive shell wrappers still launch unrouted. They need the
S7 mode to decide when a launch is routed, so this task follows S7. BATCH's plan-level engine snapshot
(lib/router/locks.mjs) means one routed tuple per plan; the per-unit worker home applies to writable Codex units.

Agent decision (2026-11-03, yolo): trim S3 to the adapters plus headless dispatch and mint the remaining launch sites here. Why: no mode exists yet to say when BATCH or interactive launches are routed, and wiring them before S7 would add dead branches to the busiest launchers. Alternatives: wire all four sites in S3 (rejected: no caller sets a route there until S7); leave the sites undocumented (rejected: S3's scope named them).

Agent decision (2026-11-03, yolo): the decision and gate records are files the launch's caller names (the run folder's `router-decision.json` and `router-gates.json` for BATCH; `ORBIT_ROUTER_DECISION` and `ORBIT_ROUTER_GATES` for an interactive launch), and nothing in Orbit writes them yet. Why: the launch sites have no Router request or qualification context to decide from, and applying a durable plan's recorded stage assignment is the umbrella's AC2 (EN-MVZ2GQPWX1P7), which can write these files. Alternatives: build a Router request from the task at launch (rejected: no request builder exists, and it would decide again on every launch); read the durable plan's stage assignment here (rejected: duplicates the umbrella's dispatch application).

Agent decision (2026-11-03, yolo): BATCH stops a unit on any resolver failure; the interactive wrapper starts nothing only on a refusal (exit 3) and runs the fixed command on any other failure. Why: fixed is always the authorized configuration, and a broken config or decision file must not lock the operator out of their own terminal, while unit launches already stop on preflight errors. Alternatives: fail closed interactively too (rejected: blocks every `claude` in a project with a bad file); fail open for BATCH (rejected: hides a broken run folder in an unattended run).

Agent decision (2026-11-03, yolo): a dry run, a design-map study arm and an interactive launch where the operator passed `-m` or `--model` are never routed. Why: a dry run launches no model, a study arm's frozen configuration is the experiment, and an explicit operator model is an override. Alternatives: route them like any launch (rejected: confounds the study and overrides the operator); refuse them in automatic mode (rejected: stops studies and operator sessions that predate routing).
