---
id: BF-MV6A8E55ZZS4
title: Keep member boundary directives consistent with boundary consideration
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocks: []
critical: false
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-2-0-3, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A member boundary that observes boundary-considered also returns the preceding member decision as an unread directive. A deterministic regression reproduces the interleaving behind the failure at tests/run.test.mjs:838, fails before the fix and passes afterward; retain the existing action, directive text and delivered-once assertions. Investigate the member/program log read ordering before choosing a runtime or fixture fix."
    check:
      command: "node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes without weakening assertions, including the pending-boundary case under the ordinary concurrent file scheduling used by Linux/macOS CI."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-15-1-pipeline-0-1, unit: 1, model: gpt-6.1-sol, pr: 366, cycle_minutes: 41, ci_attempts: 1, first_pass: true }
---

Found in unit 3, PR #252, under program mint slot 22. macOS job 115154041360 in CI run 38354443350 failed the
unchanged test 'member pending boundary waits only for the preceding unit, expires after fifteen minutes, and
--wait polls to consideration'. Its result's action was go, but directives[0] was undefined, causing the read of
text at tests/run.test.mjs:838 to throw. The full serial local suite passed 1675/1675, and the isolated pending-
boundary case subsequently passed 1/1. No runtime or assertion was changed in response.

Root-cause hypothesis, not yet confirmed: the CLI gate loads the member log before the parent appends its decision,
then loads the program log after boundary-considered is appended. The two observations can permit go while the
member context still lacks the decision. chain/run.mjs's gate calls loadRun before boundary's memberContext read;
tests/run.test.mjs:832-835 launches the child, sleeps 100 ms, then writes the decision and consideration separately.
A controlled interleaving of those reads and writes would confirm this hypothesis; a failure with a coherent
snapshot containing the decision would refute it. Do not hide the missing directive by removing its assertion.

This is found work outside the rename unit. It makes no blocking claim against the rename task's acceptance
criteria, which passed locally; the unit stopped under its two-failed-CI-round rule with its PR open.


Investigation (2026-10-15): the locked CLI gate reads the member log with `loadRun`, then `boundary` loads the
program log through `memberContext`. The fixture's raw `r.append` can publish the decision followed by
`boundary-considered` between those reads. Real `appendEvent` decision writers take the member lock, but the
fixture bypasses it. Hypothesis: forcing those appends just after the locked member-log read will reproduce `go`
with no ruling; reading the program context before refreshing the member log will prevent that incoherent result.
A regression that still fails with that ordering would refute the proposed fix.

Agent decision (2026-10-15, yolo): read the program context first under the existing member lock, then refresh the member and pass that program context to the boundary. Why: any observed consideration then precedes the member read that supplies directives, without adding locks or changing delivery bookkeeping. Alternatives: change only the fixture to use the locked decision writer (rejected: it would leave the two-log read ordering dependent on writer discipline); add a program lock inside the member lock (rejected: it introduces nested lock ordering and unnecessary contention).


Confirmed: `node --test --test-name-pattern='member boundary delivers the ruling' tests/run.test.mjs` failed on
the original runtime with action `go` and actual directive texts `[]` instead of `['Review complete']`. The preload
keeps real reads and writes but appends the ruling and consideration immediately after the locked member-log read;
no sleep is needed. It passes after the gate refreshes the member log after observing program context and reuses
that context. The existing pending-boundary and delivered-once assertions remain unchanged. A separate CLI case
preserves local STOP with missing program state; program loading is skipped for an observed local STOP/freeze.

Sibling search: `boundary`, `decide`, `memberStop`, `handoverReason`, handover rendering and their callers were
inspected. Only the start-of-unit CLI gate joins consideration with per-session directive delivery; end gates and
supervisor decisions do not deliver directives. No additional defect found. No template observation to capture.
