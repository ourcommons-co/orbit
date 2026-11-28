---
id: EN-MVI04P87CVFC
title: Program metrics carry accepted units per hour and boundary cost per accepted unit, with a coverage object and the benefit gate's comparison set
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`metrics()` (chain/program-model.mjs) returns `accepted_units_per_hour` per stage (accepted units over the hours from that stage's `stage-start` to its `stage-end`, or to now while it runs) and for the program (from `program-init` to `program-stop`, or now), and `boundary_usd_per_accepted_unit` (settled `boundary-ended.cost_usd` over accepted units in the same window) with a coverage object `{ launched, ended, cost_unknown }` counted from `boundary-launched` and `boundary-ended`. `orbit chain program status --json` carries both, per stage and for the program. A named test in tests/program-state.test.mjs computes both over a fixture log."
    check:
      command: "grep -q 'boundary_usd_per_accepted_unit' tests/program-state.test.mjs && node --test tests/program-state.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`boundary_usd_per_accepted_unit` is null, never zero, when any boundary in the window has `cost_usd: null` or has a `boundary-launched` with no matching `boundary-ended` (a dead session), and the coverage object says which; both metrics are null when no unit is accepted. Named fixture cases in tests/program-state.test.mjs prove each null, and fail if the code returns 0."
    check:
      command: "grep -q 'cost_unknown' tests/program-state.test.mjs && node --test tests/program-state.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md section 11's metrics paragraph names both metrics, their windows, the null-with-coverage rule and the benefit gate (below); chain/briefs/PROGRAM.md's stage-end report line lists both beside the section 11 metrics, and tests/program-brief.test.mjs pins that line."
    check:
      command: "grep -q 'accepted_units_per_hour' docs/PROGRAM.md && grep -q 'boundary_usd_per_accepted_unit' docs/PROGRAM.md && grep -q 'boundary_usd_per_accepted_unit' chain/briefs/PROGRAM.md && node --test tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "Review item: the pull request body tabulates both metrics, with coverage, as the new code computes them from the operator-local logs of programs 2026-10-11-3, 2026-10-15-1, 2026-10-20-1, 2026-10-20-2 and 2026-10-21-1 (`orbit chain program status <id> --json`): the benefit gate's comparison set. Its substance is reviewed in the pull request; no committed test reads those logs."
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-throughput-0-1, unit: 1, model: "claude-fable-5-1[1m]", pr: 543, cost_usd: 11.72, cycle_minutes: 37, ci_attempts: 2, first_pass: false }
---

Change 4 of docs/plans/program-throughput/PLAN.md, its step 1: measure before changing. The plan's later steps
(EN-MVI04PCHPZOI, boundary sessions per stage or exception; EN-MVI04POXB495, a second lane) are kept or reversed on
these two numbers, so they land first.

**Why.** The metrics today (`metrics()`, chain/program-model.mjs:260) count accepted units, cycle time, first-pass
share, retries, conflicts, plan churn and `cost_per_accepted_unit`, but nothing says how much a program delivers per
hour or what its boundary sessions cost per unit. The program logs show the second is the overhead that scales: 33
boundary sessions for 41 accepted units in 2026-10-11-3 (USD 2.36 a unit), 2 to 6 per program since (USD 0.47 to
1.28). Goodput, not raw throughput, is the number to optimise (AIE-09A-GOODPUT_OVER_THROUGHPUT); the team-practices
note's seven numbers include cost per merged PR and plan versions.

**Windows.** Hours run to `stage-end` and `program-stop`, not to the last `unit-accepted`, because
EN-MVI04PCHPZOI moves discovery review into the stage-end session: a window that stopped at the last acceptance
would let goodput improve while completion time worsened (the Socrates critique's finding 8;
MSAD-07B-MEASURE_TOUCH_TIME_VS_ELAPSED).

**Unknown is not zero.** `boundary-ended.cost_usd` is `number|null` (chain/program-events.mjs), and a boundary that
dies has no ending record. Reporting either as zero would make a saving look larger, so the metric is null with
its coverage object, the same rule section 11 applies to `cost_unknown` (REF-09-SPECIAL_CASE_VARIANTS;
DDIA-09A-NO_RESPONSE_IS_AMBIGUOUS; the critique's finding 2).

**The benefit gate**, written into section 11 by AC3: after two programs on the runtime with EN-MVI04PCHPZOI, and
after the first two-lane stage, the planning session states both numbers beside the comparison set (AC4) in its
PROGRAM.md, and keeps the change only if boundary cost per accepted unit fell and accepted units per hour did not
fall; otherwise it records the reversal as a decision. Four of the five baseline programs ran Codex units: the
engine difference is named beside the comparison, not corrected for (LLMF-01B-VALIDATE_LLM_WORKFLOW_GAINS;
EFE-S010-REFOCUS_ON_BUSINESS_EACH_ITERATION).

**Out of scope.** Any change to `cost_per_accepted_unit` or the forecast; the Ops PROGRAMS view (it may render the
new fields later).

## Tests that prove it

- tests/program-state.test.mjs, beside the existing `evaluateProgram` metrics cases: one fixture log with two
  stages, timed `stage-start`, `unit-accepted`, `boundary-launched`/`boundary-ended` and `stage-end` events,
  asserting both metrics per stage and for the program.
- Failure modes as named cases: a boundary with `cost_usd: null`; a `boundary-launched` with no `boundary-ended`;
  no accepted unit. Each asserts null and the coverage object, red if the code sums to 0.
- `program status --json` over the same fixture through the CLI entry (tests/program-state.test.mjs already drives
  it), carrying both fields; no real HOME or `.orbit/programs` (`withoutOrbitEnv`).

## Agent decisions

Agent decision (2026-10-21, yolo): the two metrics sit flat beside the existing ones in `metrics.program` and `metrics.stages[id]`, with `window {start,end,hours}` and `boundary_coverage {launched,ended,cost_unknown}`; a boundary belongs to a window by its `boundary-launched` timestamp. Why: the report renderer and Ops PROGRAMS list flat metric keys, and stage-end boundaries carry `run_id: null`, so timestamps are the only attribution every boundary has. Alternatives: attribute boundaries by their `run_id`'s stage (rejected: stage-end and program-level boundaries have no run); a nested `goodput` object (rejected: the existing metrics are flat and their readers walk flat keys).
Agent decision (2026-10-21, yolo): kept the brief's 16000-character content pin by compacting five phrases in chain/briefs/PROGRAM.md (an aside, a restated flag, a redundant word, two longer spellings) while adding both metric names to the stage-end report line. Why: the plan says the pin is kept by compacting wording, never by dropping an instruction. Alternatives: raise the pin (rejected: the plan forbids it); leave the report line unchanged (rejected: AC3 requires both names there).
Agent decision (2026-10-21, yolo): the report-preservation test compares the live program's window with its `end`, `hours` and `accepted_units_per_hour` normalised, and asserts the fixed parts separately. Why: that test reads status twice before settlement, and an unstopped program's window ends at each reading by AC1's rule. Alternatives: log `program-stop` in that test (rejected: it is explicitly a before-settlement check); omit the window from status (rejected: AC1 names the windows and the review needs them).
Agent decision (2026-10-21, yolo): after the brief's start script left the unit worktree unclaimed (run from a file, its command text named neither the path nor "worktree", so the claim hook skipped it and the rule-bypass guard refused edits), the unit entered a temporary EnterWorktree worktree and then the plan worktree by path, which the claim hook locks. Why: EnterWorktree by path is the claim route the guard itself names, and it refuses only the current directory. Alternatives: remove and recreate the worktree with an inline command (rejected: the guard refuses removing an unlocked worktree in yolo); stop the run and route (rejected: loses the unit to a tooling gap the documented route covers).
