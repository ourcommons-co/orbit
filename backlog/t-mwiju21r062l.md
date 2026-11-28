---
id: T-MWIJU21R062L
title: Log why the Router skipped an interactive launch (manual-unrouted)
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Under a router policy, an interactive launch carrying a task that the policy leaves on the operator's configuration is logged with outcome kept-default and reason code `manual-unrouted`; an interactive launch with the operator's own -m/--model keeps `operator-model` and does not get `manual-unrouted`. A policy variant of AC1 in tests/router-launch-log.test.mjs and a policy-plus-interactive case in tests/router-launch-sites.test.mjs (none exists today) assert both, and fail before the change."
    check: { command: "node --test tests/router-launch-log.test.mjs tests/router-launch-sites.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "BACKLOG's Claude row under a policy still runs through `_task_route_dispatch` with the bridge's empty `decision=` (its worktree reservation, guard and launch, as tests/router-dispatch-decision.test.mjs already pins), and its launch record now carries kept-default with `manual-unrouted`; the policy case of 'BACKLOG automatic launches claude in a fresh reserved worktree' asserts it."
    check: { command: "node --test tests/router-dispatch-decision.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit router report --json` counts each outcome by reason code, so kept-default launches split into manual-unrouted, operator-model and unexplained; `manual-unrouted` is not listed among problems. tests/router-report.test.mjs asserts the split over a fixture log."
    check: { command: "node --test tests/router-report.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md's 'What is not routed' and launch telemetry paragraphs name `manual-unrouted` and say an interactive launch under a policy keeps the operator's configuration by design."
    check: { command: "grep -q 'manual-unrouted' docs/ROUTER.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/launch-site.mjs }
    - { kind: path, ref: lib/router/launch-log.mjs }
  outputs:
    - { kind: path, ref: lib/router/launch-site.mjs, ac: [AC1] }
    - { kind: path, ref: lib/router/dispatch.mjs, ac: [AC2] }
    - { kind: path, ref: lib/router/report.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC4] }
  effects:
    writes: [lib/router/launch-site.mjs, lib/router/dispatch.mjs, lib/router/report.mjs, docs/ROUTER.md, tests/router-launch-log.test.mjs, tests/router-launch-sites.test.mjs, tests/router-dispatch-decision.test.mjs, tests/router-report.test.mjs]
  consequence: high
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 15.028233, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 379, cache_creation: 555057, cache_read: 39172905, output: 137584 }, context_pct: 35.6 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md), the Router remediation initiative.

Orbit-dev has run `router.mode: automatic` since 2026-11-09. Its main checkout's `.orbit/router/launches.jsonl`
(read 2026-11-16) holds 50 automatic launches: 4 routed, 1 refused, and 45 `kept-default`, 22 of them interactive
launches carrying a task, every one with an empty `reasons` list. They are not failures: the 2026-11-09 amendment in
docs/superpowers/specs/2026-11-02-model-routing-design.md ("Interactive selection does not change") keeps interactive
launches off the Router, and lib/router/launch-site.mjs:113 returns early for `policy && site === 'interactive'`
before any reason is pushed, so `launchRecord` (lib/router/launch-log.mjs:79-80) records `kept-default` with nothing.
lib/router/dispatch.mjs:57 skips the same case and :101-103 still prints an empty `decision=` line.

Push `manual-unrouted` into the warnings at that early return (not for an own-model launch, which keeps
`operator-model`), print nothing from dispatch.mjs's CLI for that case, and let the report count outcomes by reason
so the split is visible. This makes every later member of the initiative measurable.

`consequence: high` because lib/router/** is on `router.severity.high` in .orbit/config.json.

Agent decision (2026-11-16, yolo): keep dispatch.mjs's empty `decision=` for a policy's manual boundary and log the reason at the launch site instead. Why: the empty line is what sends BACKLOG's row through `_task_route_dispatch`'s reservation, guard and launch, and three existing tests pin that flow; printing nothing made `_task_route_dispatch` return 1 and skip it. Alternatives: print nothing as first written (rejected: breaks the reserved-worktree launch the tests pin); add a separate reason line to the bridge (rejected: the launch site already logs the record the report reads)

The background ledger test 'AC3 cold reports return immediately…' in tests/router-report.test.mjs fails on this machine on unchanged main too (ledger-rows.json not published); it is not touched here, and CI is the evidence for it.
