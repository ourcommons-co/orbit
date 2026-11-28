---
id: CH-MVEMUCE0J54R
title: Program tests reach init and rebase in-process, keeping the CLI refusal cases, and record the measured file and gate times
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "chain/ is unchanged. In tests/program-check.test.mjs and tests/program.test.mjs, every test that initialises or rebases a program only as setup for the behaviour it asserts calls `initProgram`/`rebaseProgram` in-process; the cases that assert the CLI's own init path still go through `chain/program.mjs init`: in program-check, the refusals that must leave no programs directory (authorisation-missing for a missing, unlanded, dirty or empty adjacent grant; a shared grant that differs from the landed one) and at least one successful CLI init per grant source; in program.test, the CLI init success/refusal case at its current line 526 and the concurrent-init case. No assertion is removed or loosened, and both files pass."
    check:
      command: "git diff --quiet origin/main -- chain/ && test \"$(grep -c \"cli('init'\" tests/program-check.test.mjs)\" -ge 3 && grep -q \"ok('init'\" tests/program-check.test.mjs && node --test tests/program-check.test.mjs tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item: the task body has a '## Measured' section with, from ordinary runs only (no extra benchmark or full suite): the per-file seconds of tests/program-check.test.mjs and tests/program.test.mjs on each Ubuntu shard and on macOS, each shard's and macOS's functional step seconds, and run-created to ci-ok, for this pull request's final hosted run and for the last main-side pull request run before it (run ids named), plus this unit's local slot suite wall time beside its predecessors'. It labels the comparison as one observation, not an effect estimate. The substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=backlog/ch-mvemuce0j54r.md; test -f $f || f=backlog/archive/ch-mvemuce0j54r.md; grep -q '^## Measured' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Option A1 of docs/research/validation-after-optimisation-options-comparison.md, selected by
docs/plans/validation-delivery/next-steps/PLAN.md as the first execution-speed change.

**Why.** Execution dominates validation: in the landed-C3 runs, tests/program-check.test.mjs and
tests/program.test.mjs take 38.5 to 40.6% of serial Ubuntu time, and in run 39100992661 (#411) program-check alone
takes 306.3 s on Ubuntu shard 1, more than the five-minute gate by itself
(docs/research/validation-after-optimisation.md, "Execution remains dominant"; JSON `per_file_samples`). On macOS
the two files take 426 to 538 s of the job's per-file sum in the same runs. The mechanism is in the code: the CLI's
`init` runs a full stub-agent dry run before `initProgram` (chain/program.mjs:621-624), whereas `initProgram`
checks and initialises directly (chain/program.mjs:143), and `rebase` runs no dry run. program-check reaches most of
its grant and widening cases through the CLI `init` (one per `LIMITS` key alone), so each pays a dry run it does not
test. The outside report's 13 s and 59 node processes per dry run, and its roughly 240 s saving, are outside
evidence, not reproduced; this task's own runs are the measurement.

**What changes.** Only the two test files: setup-only initialisations and rebases go in-process (program.test
already does this at its current lines 553 and 634-659). The dry run itself keeps its own tests (the `supervise
--dry-run`, `ready` and timeout cases), and the CLI keeps the refusal cases that prove a refused init leaves no
programs directory (program-check's current lines 318-338). No product code, workflow, shard count, concurrency or
timing snapshot changes here: the snapshot refresh is CH-MVEN9TDHONJA, the ceiling CH-MVEMUCMEA09S, and whether
the gate is then reachable RS-MVEMUCQO4FEG.

**Order.** BF-MV99IN272TUE also edits tests/program.test.mjs (two new stage-end tests). Do not run the two in
parallel: whichever lands second integrates the other's merge first.

**Decision point.** The plan's later steps (the snapshot refresh CH-MVEN9TDHONJA, then RS-MVEMUCQO4FEG) assume A1
shortens the two files materially. If the Measured section shows it did not, say so in the pull request and route
the plan back for reassessment rather than continuing the chain.

## Tests that prove it

- The existing assertions of both files, unchanged in substance; say in the pull request which tests moved from the
  CLI to in-process and that no assertion was removed.
- A source pin (AC1's grep) that the CLI init refusal cases stay on the CLI path, so a later change cannot quietly
  move them in-process and lose the "refusal leaves nothing behind" proof.
- The measurement in AC2 comes from this pull request's ordinary hosted run and local suite, never from an extra
  run made to measure.

Agent decision (2026-10-19, yolo): keep the dry-run gate in `init` and change only how the tests reach `init`. Why: option A1 is test-only and delegable, while making `init` itself cheaper or trusting `ready`'s receipt (A2) changes the product and, for the receipt, documented behaviour the operator reserved. Alternatives: A2's in-process stub (rejected: runtime change with its own dry-run semantics to preserve, not needed to measure the suite's floor); a switch that skips the dry run under test (rejected: a test-only path in the product that the CLI refusal cases would no longer exercise).

Agent decision (2026-10-19, yolo): move setup-only inits and replan logs in-process, and the nine per-key widening rebases of program-check, while the init refusals, one successful CLI init per grant source, the unlanded/dirty lane-plan init and rebase refusals and the three revalidation rebase refusals stay on the CLI. Why: a refused CLI init still pays the whole dry run before refusing, so those cases cost what they cost; the per-key loop repeats one grant rule nine times with five rebase process starts each, and the CLI rebase refusal path keeps its own cases. Alternatives: keep the per-key rebases on the CLI (rejected: about half of each case's time is process starts that test no CLI behaviour the revalidation cases do not); move every asserted rebase in-process (rejected: no test would then assert that a refused CLI rebase leaves state untouched).
Agent decision (2026-10-19, yolo): of the three successful program-check init cases, keep one CLI init per grant source (shared and adjacent) and run the second adjacent-source case in-process, and add a source pin test beside the refusals. Why: AC1 asks for one successful CLI init per source, and a pin in the suite fails on every run, not only when AC1's check is run. Alternatives: keep all three on the CLI (rejected: a third dry run that tests no new source); rely on AC1's grep alone (rejected: it runs only when the criterion is checked).

## Measured

One observation, not an effect estimate: one hosted run on each side, on shared GitHub runners whose speed varies
between runs (shard 1's files that this change does not touch were 10 to 50% slower in the second run), and local
slot suites that ran while other sessions loaded the machine. Seconds are from the jobs' `CI_TIMING` rows
(per file) and the Actions API (steps, run creation, `ci-ok` completion); no extra benchmark or suite was run.

| | before: run 39192326206 (#417, head 3e18dfc, last main-side PR run) | after: run 39196077979 (#418, head 24f7a23) |
|---|---|---|
| program-check, Ubuntu shard 1 | 163.7 s | 113.8 s |
| program.test, Ubuntu shard 2 | 228.6 s | 223.5 s |
| program-check, macOS | 203.7 s | 96.0 s |
| program.test, macOS | 209.2 s | 225.9 s |
| functional step, Ubuntu shard 1 | 411 s | 487 s |
| functional step, Ubuntu shard 2 | 655 s | 662 s |
| functional step, macOS | 383 s | 399 s |
| per-file sum, shard 1 / shard 2 / macOS | 407.9 / 650.5 / 1255.9 s | 482.3 / 656.7 / 1178.8 s |
| run created to `ci-ok` | 700 s (success) | 704 s (failure: design-map.test on shard 1, see T-MVEQ1M3RUVO2) |

Run 39196077979 is the hosted run of the code change. The commit that closes this task changes only backlog files,
and its run's figures are in PR #418's body. In the after run, shard 1's other files took 74 s more than before
(run.test +26.1 s, ops-tooling +14.9 s, design-map +12.2 s, scan +10.8 s), which hides program-check's 49.9 s drop
in the step time.

Local slot suite (`orbit load run --priority side -- npm test`, slot hold from acquired to released in
~/.cache/orbit/load-slot/events.jsonl; those events name no unit): this unit 661.8 s (2394/2394 passed, acquired
2026-10-19 04:04:34 UTC after 22 min queued behind two other sessions' suites). The preceding holds: 726.9 s
(03:52:27), 764.6 s (03:39:42, while this unit's own program-check and program.test runs loaded the machine),
678.5 s (02:44:36), 705.1 s (00:15:03), 685.6 s (2026-10-18 23:48:14).

**Decision point.** A1 shortened program-check on both platforms, but not program.test, and run-created to `ci-ok`
did not move. Shard 2 holds program.test and is the critical path. program.test's time is in the tests A1 keeps by
design: locally the `ready` yolo case (71 s), the plain-stdout case (65 s), the init CLI case (44 s) and about a
dozen `supervise --dry-run` cases (10 s each). Only two of its CLI inits were setup. PLAN.md's A1 row ("shortens the
two program files materially on both platforms") therefore fails for program.test, so CH-MVEN9TDHONJA is routed
back to the operator (product, premise) and the chain stops before the refresh and RS-MVEMUCQO4FEG for the plan's
reassessment.
