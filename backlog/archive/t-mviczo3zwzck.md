---
id: T-MVICZO3ZWZCK
title: actualsOf clears first_pass for the unit a test-failure health line was about, not only its restart unit
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-3, run: 2026-10-21-3-routing-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For a member run whose program log has a `health` line with `code: test-failure`, `run_id` the run and `first_unit` naming a later restart unit than the unit open at the run's ending (as 2026-10-20-1-fixtures-0-1 logs `first_unit: 3` for a failure at unit 2), `actualsOf({ run, unit: 2 })` returns `first_pass: false` even when that unit's `ci_attempts` is 1; the unit the line names as restart unit, which had no failure, is not marked by it. The failed unit is matched the way the outcome rule beside it already matches health lines (the run's own `run_id`, and the line's restart unit or the last unit the run started), not by `first_unit === unit` and lane alone. A named case in tests/program-state.test.mjs (beside the existing actualsOf cases) builds that log and fails on the code before the fix."
    check:
      command: node --test tests/program-state.test.mjs tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A test-failure health line of another run in the same stage and lane (an earlier attempt of the lane) does not clear first_pass for this run's units, and a unit with no health line keeps first_pass from its ci_attempts as before. Named cases in the same file."
    check:
      command: node --test tests/program-state.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-program-runtime-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 642, cycle_minutes: 22, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

ops/backlog_cli.mjs `actualsOf` sets `first_pass: false` when a program `health` line with `code: test-failure`
matches the lane (`stage`, `lane`) and `e.first_unit === unit` (backlog_cli.mjs:497), or when `ci_attempts` is above 1.
A health line's `first_unit` is the lane's restart unit, the first open unit when the playbook responds, which is
not always the unit that failed: 2026-10-20-1-fixtures-0-1 logs `first_unit: 3` for a test-failure at unit 2. Such
a unit keeps `first_pass: true` unless its `ci_attempts` happens to be above 1. The `outcome` rule a few lines below
(`atUnit`, backlog_cli.mjs:507) already matches health lines by `run_id` and "the restart unit, or the last unit the
run started"; the first_pass rule should agree with it, scoped to the run rather than the whole lane.

Why it matters: NF-MVHPYZ7FAHYF's routing ledger and model evaluation gate report a first-pass share over committed
actuals, so this defect overstates it for every such unit. Confirm the mapping from health line to failed unit on
the real log above (and any other program log with a test-failure line) before choosing the rule, and record the
evidence in this task.

Found by unit 1 of run 2026-10-21-3-routing-0-1 (EN-MVHPYYXR8AG7, PR #552), recorded in its unit-end `found`
list (not minted there: authorisation.mint none); minted at the program 2026-10-21-3 boundary under mint slot 6.

## Investigation (unit 4)

Root-cause hypothesis: first_pass uses the lane and restart position instead of the health line's run and the
unit open when that run ended. Reusing the existing outcome/refusal health predicate should clear first_pass
for the failed unit while leaving the next run's restart unit and other runs on the lane alone. A fixture with
unit 2 ending after one CI attempt and health naming restart 3 should fail before the fix; another run's health
must not change this run's first_pass.

Observed logs: program 2026-10-20-1 log.jsonl:31 records test-failure for run
2026-10-20-1-fixtures-0-1 at 2026-10-20T03:34:45.418Z, first_unit 3. That run's log.jsonl:20 last
starts unit 2, :27 ends unit 2, and :30 stops with test-failure; unit 3 never starts in that run.
Program 2026-10-13-1 log.jsonl:23 independently records test-failure for
2026-10-13-1-fixtures-0-1, first_unit 3, whose last unit-start is unit 2 at 2026-10-13T19:00:18Z.

Confirmed: `node --test --test-name-pattern='actualsOf first_pass:|unit acceptance fills'
tests/program-state.test.mjs` failed on parent 756efff in three named cases: failed unit before the restart
position (true instead of false), restart unit in the successor run had no failure (false instead of true),
and earlier run on the same lane does not clear first pass (false instead of true). After reusing atUnit for
first_pass, all nine selected tests pass; their complete actuals objects also preserve unrelated fields.
The existing earlier-run fixture now names run-b for its intentional failure, preserving its expected
actuals while removing the old assumption that another run's failure belongs to it.

Sibling search found the separate program metrics rule at chain/program-model.mjs:312; a controlled fixture
reports first_pass_share 1 for two accepted units when unit 2 failed and the health line names restart 3
(expected 0.5). Minted BF-MVLD6IKXOC7C under program slot 10, outside this unit's implementation scope.
