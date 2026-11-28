---
id: T-MVG44YUNBBCO
title: Remove the Codex rollout fixture's first-title failure under helper startup delay
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocks: [{task: T-MV46V1SL0M3S, ac: AC2, evidence: "tests/ops-codex.test.mjs:142"}]
blocked_reason: null
created: 2026-10-20
origin: { by: agent, program: 2026-10-20-1, run: 2026-10-20-1-fixtures-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The 0.159.3 Codex rollout watcher fixture preserves first working, waiting and idle title transitions under controlled title-helper startup delay. The named regression fails before the fix at the recorded empty-first-title assertion and passes after it without widening title budgets, retries, skipping assertions or changing production title semantics. Preserve watcher readiness and cleanup of every fixture process."
    check:
      command: "node --test tests/ops-codex.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes at normal concurrency."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-1-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 629, cycle_minutes: 19, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found in program mint slot 5 during unit 2's single full suite at 32647b5:
2026-10-20 03:06:42.781123–03:15:59.776779 UTC, exit 1, 2504/2506 passed.
`0.159.3 format: a Codex tab follows a 0.159.3 rollout from start to question to done`
failed at tests/ops-codex.test.mjs:135/:142 with titles=[] and 0 !== 1 after
6596.786 ms. That file is unchanged by the finding unit. The previous watcher
readiness task BF-MV3UXFVZRZ6B is closed; it is not an open owner for this failure.

Confirmed controlled cause: the fixture's osascript double at :108 starts Node.
A preload that delays only that helper by 5500 ms reproduces the exact first-title
assertion after readiness, with no external load: one test, exit 1, titles=[] and
0 !== 1 at :135/:142, 5399.626 ms. ops/tab_status.mjs:237 synchronously invokes
the helper. This mechanism was already observed but left unminted in the sibling
notes of archived BF-MV6LQO9HM6GW. It does not prove the full run's precise scheduling.
No watcher source or fixture was changed in the finding unit.

Tests that prove it: a controlled helper-startup regression that exercises real
watcher/title output and cleanup, followed by the existing working/waiting/idle
and exit assertions. Keep the independent watcher-readiness handshake and all
current title waits. Search nearby Node-based doubles without widening the task.
The finding unit's evidence is in
docs/plans/validation-delivery/fixture-reliability/T-MV46V1SL0M3S.md.

Agent decision (2026-10-20, yolo): mint the title-helper timing defect separately with a claim on T-MV46V1SL0M3S AC2. Why: the existing readiness repair is complete, but this distinct helper delay reproduces the full-suite failure. Alternatives: reopen the readiness task (rejected: readiness was reached and the failing mechanism is later); treat the new task as a retroactive known-flake waiver (rejected: the red was unowned when the suite ran).

Root-cause hypothesis (unit 3): the fixture's Node-based osascript double adds
interpreter startup to the unchanged 150-by-30-ms title wait after the independent
lsof readiness marker. A helper-only 5500-ms preload should fail at the empty
first-title assertion with the working title in its invocation trace. A shell
double, following tests/ops-ui.test.mjs, should preserve the real watcher's title
transitions under that same preload. A different assertion or missing helper
trace would refute this explanation of the controlled failure.

Confirmed cause and proof (unit 3): before changing the osascript double, the
new named regression with a helper-only 5500-ms preload failed in 5332.611 ms at
the recorded empty-first-title assertion ([] and 0 !== 1). The invocation trace
included TERM-7 and the correct working title. The watcher had passed its
unchanged lsof readiness handshake. The delayed helper was gone after cleanup.

The shell double records the real command's final terminal/title arguments as
TSV, following the existing ops-ui watcher fixture. With the same controlled
preload, all 12 ops-codex tests passed; the regression took 641.286 ms. The
original working/waiting/idle and watcher-exit assertions and all 150-by-30-ms
title waits remain. The watcher and sleeping fixture agent are awaited during
cleanup; a failing assertion also kills the watcher's group, including a
synchronous helper. No production title semantics change.

Agent decision (2026-10-24, yolo): record terminal/title arguments with the existing shell/TSV fixture pattern. Why: it removes the unnecessary Node startup from the title budget while exercising the real watcher subprocess boundary. Alternatives: widen or retry title waits (rejected: masks helper scheduling and violates AC1); alter production watcher title execution (rejected: this defect belongs to the test double).

Sibling search: ops-ui's watcher already uses shell doubles and has its own
helper-delay regression. Node osascript command recorders in ops-tooling and the
ops-ui zsh launch case do not share this rollout/title-budget fixture; left
unchanged. The independent watcher-readiness failure-path tests still pass.

Local proof: affected tests (backlog lint, ops-codex, review inventory), scan and
watcher-readiness failure cases passed 31/31. Backlog CLI lint passed. Local
checks unset ORBIT_MAIN for known BF-MVKGNJKJHR6O. No local full suite run.
AC2 remains locally unmarked; proposed closure is conditional on the final PR
head's ci-ok, whose run, head SHA and result belong in the PR body.
