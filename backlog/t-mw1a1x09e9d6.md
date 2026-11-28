---
id: T-MW1A1X09E9D6
title: "Router: build the production request and context a dispatch decides from"
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit router request <task-id> --role <role> --out <file>` writes the `{request, ctx}` input `orbit plan route` takes, built from the project's live sources: the task row and its dependencies (rows, holds), the roster (chain/harnesses.mjs), the recorded qualification and exception records, the routing ledger (ops/backlog_ledger.mjs) and harness availability. A source that cannot be read is named as unknown in the output, never filled with a default. No predictor is attached, so a decision keeps the incumbent; nothing here selects, launches or writes a plan."
    check: { command: "node --test tests/router-request.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "End to end on a fixture project: `orbit router request` then `orbit plan route --out` produces a decision file a `shadow` launch records in its shadow log (lib/router/launch-site.mjs), with the recommendation and `alternative_outcome: unknown`, while the launch runs the fixed configuration unchanged."
    check: { command: "node --test tests/router-request.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md names the command, every source it reads and what it reports as unknown; docs/DURABLE-PLAN.md's dispatch application points at it as the way to produce the route input."
    check: { command: "grep -q 'orbit router request' docs/ROUTER.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.398057, session: c351c558-838f-4696-acff-119787dec5c6, usage: { input: 30, cache_creation: 234357, cache_read: 2488504, output: 51269 } }
---

Found after EN-MVZ2GQPWX1P7 (PR #1060). Dispatch (`orbit plan route`, headless `--router-decision`) and the launch
sites (EN-MW012XHL1P1N) apply a Router decision, but the Router's request and context (`route(request, ctx)` in
lib/router/controller.mjs: `rows`, `holds`, `roster`, `qualifications`, `incumbents`, `exceptions`, `ledger`,
`availability`, `approvedBounds`, `now`) are built only by tests (tests/helpers/router-fixture.mjs). Until something
assembles them from the project's real sources, `shadow` has nothing to record and `automatic` nothing to apply.

Gather facts; do not choose. The predictor, thresholds and policy stay out of scope (the design baseline,
docs/superpowers/specs/2026-11-02-model-routing-design.md); qualification records come from the gates and grants,
not from this command. Where a source has no records yet (qualifications before any gate trial), say so explicitly.

Tests that prove it: a fixture project with backlog rows, a roster and one qualification record; the command run as a
child process with a temporary HOME; an unreadable ledger and a missing qualification store reported as unknown;
the AC2 chain through the real CLIs into a shadow launch with a stub harness.

Agent decision (2026-11-04, yolo): the qualification, exception, incumbent and approved-bound records are read from one JSON list each under `.orbit/router/` in the main checkout. Why: the shadow log and the gate-record task (T-MW1A1XMWX2K8) keep Router state there, and no store existed. Alternatives: one combined records file (rejected: one bad record would make every source unknown); `.orbit/config.json` (rejected: committed project config, while these records are per-machine and carry grants).
Agent decision (2026-11-04, yolo): an unread hold scan is `holds: null`, and `handoutReasons` refuses it with `holds-unknown`. Why: `route` read a missing `holds` as no competing work, so an unknown would have passed. Alternatives: leave holds out of ctx (rejected: reads as a pass); exit 2 from the command (rejected: the criterion names an unreadable source in the output).
Agent decision (2026-11-04, yolo): the request sets `caller.authorized: true` and the `manual` boundary unless `--boundary headless`. Why: the criterion's command form takes no authority flag and must reach a decision; the command runs under the operator's account at a root boundary. Alternatives: an `--authorized` flag (rejected: the criterion's command would always refuse); deriving authority from the session (rejected: no such record exists).
Agent decision (2026-11-04, yolo): `--dispatch <file>` copies `orbit plan route`'s writer, refs, fallbacks and reason into the output. Why: the chain must reach `plan route` through the real CLIs, which needs them, and this command cannot derive them. Alternatives: a `plan route --writer` flag (rejected: changes the route input contract, and refs would still need another path); merging by hand (rejected: nothing would prove the chain).
