---
id: BF-MVBQBCTS9FW7
title: Control WORKTREES by-path hold age fixture across minute boundaries
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-17
origin: { by: operator }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Reproduce the by-path hold age assertions rejecting a correctly aged hold after a controlled minute advance, then control fixture reader time while preserving agent identity, hold reason and eligibility. Include stale identity and missing hold negative cases; do not widen age matches or timeouts.
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='one judge|wt clean keeps a landed worktree' tests/ops-worktrees.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The complete suite passes with the exact age and cleanup safety assertions retained.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
actuals: { run: 2026-10-20-1-fixtures-0-2, unit: 4, model: gpt-6.1-sol, cycle_minutes: 14 }
---

Found during BF-MV81BK42XHKS sibling search; source-level finding, not an observed failure.
`tests/ops-worktrees.test.mjs:610-624` (one judge) and
`tests/ops-tooling.test.mjs:661-681` (wt clean keeps a landed worktree) construct
by-path holds at `Math.floor(Date.now() / 1000) - 60`, launch shell readers, and
require `Kant ran commands here 1m ago`. Another minute of scheduling delay can
produce a correct 2m display rejected by those literals. `ops/clean_view.mjs`
defaults its reader clock to real time. The earlier pure render case supplies `now`
and does not share this finding. This is separate from the tracked ten-second
loader task BF-MV87FDAK0OMI.

Hypothesis: advancing only the clean-view reader clock by 61 seconds with identical
hold records reproduces both literal failures, without changing retention decisions.
Confirm before fixing in temporary HOME/worktrees. Keep production formatting intact.

Tests that prove it: named delayed-age cases next to both affected fixtures,
with the same holds, exact 2m age, agent identity, keep reasons and matching preview/
dry-run eligibility. Negative stale-agent and absent-hold cases must fail the check.
Run the full suite once at the end through the installed side-priority slot.

Agent decision (2026-10-17, yolo): record the hold-age siblings as a separate one-point bugfix. Why: they share the clock assumption but are outside the assigned live watcher panes. Alternatives: change them here (rejected: expands the assigned scope); broaden their age regex (rejected: loses exact display validation).


Implementation evidence (2026-10-20, unit 4): the recorded hypothesis was confirmed
before the fixture fix. Advancing only the clean-view reader by 61 seconds made
both original literal 1m assertions reject the correct 2m output, while agent 9,
Kant's workdir hold and the keep reasons stayed intact. The affected fixtures now
use the existing readerClock helper and a fixed hold timestamp with named 1m/2m
cases. Only clean_view.mjs sees fixture time; production formatting and shell
polling/deadlines retain their existing behavior. Real renderer runs with agent 19
and with the held worktree's HOLD removed prove the assertions reject stale
identity and absent holds. Preview/dry-run eligibility and actual clean safety
assertions remain. Sibling search found no additional uncontrolled exact by-path
age assertion; the earlier pure render case already supplies now.
Validation evidence: docs/plans/validation-delivery/fixture-reliability/BF-MVBQBCTS9FW7.md.
