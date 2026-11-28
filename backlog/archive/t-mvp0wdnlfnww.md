---
id: T-MVP0WDNLFNWW
title: Complete Codex rollout fixture discovery before acknowledging readiness
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named controlled delayed-daemon-discovery case in the 0.159.3 Codex watcher fixture fails before the fix and passes afterwards. Readiness must cover the initial lsof and daemon ps discovery before the parent writes its rollout. Preserve the pinned terminal, working/waiting/idle sequence, original 15-second readiness and 150-by-30-ms title budgets, real watcher/command boundaries, and fixture process cleanup. Confirm or refute the ordering hypothesis with traces before choosing a fix."
    check:
      command: node --test tests/ops-codex.test.mjs tests/watcher-ready.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a177bc-e277-7ca2-8ba4-0d727d4131b2, usage: { input: 87116, cache_read: 1460864, output: 10328 } }
---

Found during BF-MVLIG1Q261YW's sibling search, on parent
`3ba41e896b1ab1eb613a713d444a0d6f57565dfa`. In `tests/ops-codex.test.mjs:116`,
the lsof shell double writes OPS_WATCHER_READY and returns no rollout. The real
watcher then invokes daemon ps discovery (`ops/tab_status.mjs`, follow loop),
but the parent already awaits that lsof marker at :167 before writing its first
rollout and starting the title wait. The shell ps double at :117 has no completion
acknowledgement. This is a source-inspected ordering gap, not a new observed hosted
failure or a completed controlled reproduction.

Hypothesis: delayed daemon ps scheduling after the lsof marker can consume the
first-title budget, as the separate ops-ui Codex fixture previously demonstrated.
Inject a bounded delay only into initial daemon discovery and trace lsof, readiness,
ps entry/return, rollout publication and external title delivery. Confirm if the
parent passes readiness and times out with no title while discovery is still pending;
refute if discovery already completes before readiness or another stage causes it.

Scope: this Codex fixture and a test-only helper if needed. Do not expand the Claude
MINT fix or change production unless the controlled experiment identifies a product
defect. Use scratch HOME/projects and clean up the watcher and all helper processes.
No retries, wider waits or skipped assertions.

Related completed tasks: BF-MV3UXFVZRZ6B introduced this lsof handshake;
BF-MV6LQO9HM6GW moved the distinct ops-ui fixture's marker past daemon discovery;
T-MVG44YUNBBCO replaced this fixture's Node title double with a shell but retained
its lsof handshake. No open duplicate was found. These are context, not dependencies.

Tests that prove it: retain a named delayed-discovery regression alongside the
0.159.3 format case and run it against the parent before fixing. Keep the existing
delayed Node-helper case and terminal/state assertions. Add a missing-discovery
completion negative control that fails with a bounded diagnostic; preserve
watcher-ready's dead-child and missing-marker rejection tests.

The AC1 command may pass before implementation: the current cases do not yet inject
daemon-discovery latency. That baseline is not acceptance evidence; the new named
regression must fail against the parent before a fix can satisfy AC1.

Agent decision (2026-10-26, yolo): capture the Codex discovery ordering gap as separate found work. Why: it has a different readiness producer and needs its own controlled reproduction. Alternatives: change the Codex fixture in the Claude task (rejected: widens scope without evidence); assume the shell-double fix covers it (rejected: shell scheduling still occurs after its readiness marker).

## Investigation

Root-cause hypothesis (before fixing): the fixture's lsof acknowledgement permits
the parent to publish a rollout and start the title budget while the watcher's
initial daemon ps discovery is still pending. Confirmation requires readiness and
rollout publication before a title timeout, with ps entered but not returned and
no external title delivered. A completed discovery before readiness, or a title
delivery failure after discovery, would refute it.

Confirmed on parent `3ba41e896b1ab1eb613a713d444a0d6f57565dfa` using a temporary
archive of that commit with only the instrumented test overlaid:
`node --test --test-name-pattern='delayed daemon discovery' tests/ops-codex.test.mjs`
exited 1 (one failure, no skips). The named case delayed only the initial daemon
ps double by eight seconds. At about 5.23 seconds it failed with zero titles:
`lsof-return → readiness-published → readiness-observed → rollout-published → ps-enter → title-budget-expired`.
There was no `ps-return` or `title-delivered`. The watcher and its helper process
group were killed and awaited before removing the scratch files.

The parent fixture's lsof marker at `tests/ops-codex.test.mjs:116` precedes the
synchronous daemon call in `ops/tab_status.mjs:471-472`. The production watcher
correctly waits for discovery before resolving rollout state; the fixture starts
its assertion budget too early. No production defect was identified.

Execution: retain the delayed-discovery and missing-completion controls, consult
the routed design map, move the fixture acknowledgement after initial discovery,
run affected and AC1 tests, and propose closure with AC2 conditional on PR CI.

## Resolution and validation

The acknowledgement now comes from the end of the initial empty daemon ps double,
after lsof and the controlled discovery delay. The watcher, CLI and external title
command boundaries remain real. All cases use a scratch HOME and working folder;
cleanup kills the watcher's detached process group and awaits the watcher and
fixture agent before removing their files. Production code and the shared
watcher-ready helper are unchanged.

`node --test tests/ops-codex.test.mjs tests/watcher-ready.test.mjs` passed 17/17
(no skips). The delayed case passed in about 9.22 seconds, with
`lsof-return → ps-enter → ps-return → readiness-published → readiness-observed → rollout-published → title-delivered`.
The TERM-7 working/waiting/idle assertions and delayed Node-helper case remain.
The missing-completion control first failed before the fix with `Missing expected
rejection`; afterwards it rejected at the original 15000 ms bound, reported
`lsof-return → ps-enter → ps-return`, and published no rollout or title. Existing
dead-child and missing-marker rejection tests also passed. Each title still gets
150 polls of 30 ms. AC2 remains conditional on the final PR head's ci-ok; no local
full-suite run or local suite-green mark.

Agent decision (2026-10-26, yolo): move only this fixture's acknowledgement to the end of initial daemon discovery and retain controlled regression traces. Why: the parent reproduction isolated startup work consuming the title budget. Alternatives: widen title waits (rejected: hides the ordering defect and violates AC1); change production watcher discovery (rejected: the real watcher correctly waits for discovery and no product defect was found).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries (project first, then one per routed domain; hybrid/rerank):
- project: "What broke when Codex watcher fixture readiness acknowledged lsof before daemon ps discovery?"
- testing-and-verification: "Prefer completion acknowledgements over early startup markers when testing asynchronous discovery with separate readiness and title budgets"
- code-design-and-refactoring: "Prefer a minimal fixture-only boundary fix over production changes when an integration test acknowledges discovery too early"
- reliability-and-operations: "Prefer bounded readiness diagnostics and process-group cleanup when external discovery helpers can be delayed or omit completion"
- PH748AA4E69DC74FB437CD-S1-EARLY_READINESS_CONSUMED_TITLE_BUDGET: applied: tests/ops-codex.test.mjs signals completion after initial discovery and retains delayed-discovery coverage.
- SEAG-13B-PREFER_REAL_IMPLEMENTATIONS: applied: tests/ops-codex.test.mjs retains the real watcher CLI and external-command boundaries, stubbing only machine-specific commands.
- none found (code-design-and-refactoring): no returned applies_when fit this small fixture correction; no production harness extraction or system replacement is needed.
- none found (reliability-and-operations): returned guidance concerns agent recovery, orchestrated services, actors or queue backpressure rather than this test fixture.

## Found work and lesson

Sibling search: `rg -n 'OPS_WATCHER_READY|waitForWatcherReady' tests --glob '*.mjs'`
and a search for lsof readiness/initial-discovery references found the already-fixed
ops-ui fixture (its ps double publishes readiness), this fixture, and the shared
helper's explicit failure controls. No additional occurrence or new task.

Lesson: none. The violated readiness invariant is captured by the regression tests.
