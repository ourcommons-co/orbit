# Validation after optimisation: what it established, and the next effort

**Status: plan for BF-MVEL4ZMG9VV5, 2026-10-19.** It reads the
[measurement report](../../../research/validation-after-optimisation.md), its
[JSON](../../../research/validation-after-optimisation.json) and the
[options comparison](../../../research/validation-after-optimisation-options-comparison.md), the
[runbook](../RUNBOOK.md), the [S2 dispositions](../validation-decision/SOCRATES-S2-DISPOSITIONS.md) and final
critique, the closed tasks #1 to #15 (archived under `backlog/archive/`), and the outside options review the
comparison scores (in the configured ideas directory, SHA-256 `e8d2a703...b530d`). It then looks again at records
those documents already hold: PR heads, job timings, local attempts and task bodies. It ran no benchmark and no
extra full suite. A cross-provider Socrates critique of the draft is in [SOCRATES.md](SOCRATES.md), with each
finding's disposition in [DISPOSITIONS.md](DISPOSITIONS.md).

This plan fixes no defect. It changes no CI, gate or test, releases nothing, buys nothing and starts no program. What
it hands over is in the backlog: six tasks minted in this pull request (one split out after the critique), and one
existing task returned to agent work.

**Revised 2026-10-19 after phase 1.** A1's decision point fired, phase 1 otherwise landed, and the corpus was checked
directly. "Reassessment after phase 1" below records the results and the compound path that now leads. It
supersedes the order of phases 2 to 4 in "Chosen path", which is kept as written for the record.

## Operator decisions

- Operator decision (2026-10-19): the deliverable is the agent's call, made from what it learns: discrete minted
  tasks, a program draft or something else, whichever path it judges suitable.
- Operator decision (2026-10-19): plan through to the qualification program only if the agent is satisfied it has
  enough information; if we aren't ready, we don't force it.
- Operator decision (2026-10-19): a cross-provider Socrates critique reviews the plan before it lands.
- Operator decision (2026-10-19): the runbook's sequencing amendment applies. #14 closed as insufficient evidence,
  then #15, and qualification is deferred until selected follow-ups land and its launch plan is reviewed.
  BF-MV99IN272TUE comes before any unattended qualification run. Local-suite removal, capacity spending and macOS
  placement changes are not authorised by an insufficient result.
- Operator decision (2026-10-19): after A1's decision point fired, dispatch the snapshot refresh anyway
  (CH-MVEN9TDHONJA, landed in #421), since the stale snapshot misbalances the shards whatever A1 achieved.
- Operator decision (2026-10-19): revise this plan to the compound path in "Reassessment after phase 1": make each
  stage fast and move validation to the right stage, without reducing it.
- Operator decision (2026-10-18): recorded in the outside options review, A1, A3, A4, A5, C3, C4, D and F are
  technical and delegable. B (what "validated before main" means), E (spending), macOS placement and A2's receipt
  variant are the operator's.

The first two 2026-10-19 lines above came after phase 1; the planning session itself had no further scoping
answers. The session runs under yolo, so the questions it would
have asked are answered as agent decisions (below). The calls the operator reserved are listed, with a recommendation
each, under "Decisions still the operator's".

## Proved

"Proved" here means the window's records show it directly. It does not mean the result generalises beyond these
configurations.

- **Setup fell.** The Ubuntu install step went from 104 to 106 s down to 13 to 15 s, about one setup interval off the
  critical path (PR #397, runs 38999794396 and 39000664983; report, "What changed").
- **Post-merge duplication is removed on matching trees.** Eleven main runs from #400 onward used `reuse-verified`,
  25 to 34 s from merge to main `ci-ok`, median 29 s (JSON `statistics.merge_reuse_since_C2_s`). Before that,
  #391 to #393 waited about 7.5 to 8 minutes for post-merge macOS.
- **Runner queueing is not the bottleneck.** The 36 executed test jobs in landed C3 queued 1 to 5 s, median 2 s
  (JSON `statistics.job_queue_s`).
- **No full-suite pull request met five minutes.** All 31 successful selected publications took 546 to 826 s; landed
  C3's 14 took 589 to 780 s, median 729 s (JSON `statistics`, `closeout_supplement.statistics`,
  `gates.five_minute_successes: 0`).
- **Execution dominates.** Ubuntu per-file sums track the jobs' functional time. tests/program-check.test.mjs and
  tests/program.test.mjs are 38.5 to 40.6% of serial Ubuntu time, and program-check alone took 306.3 s in run
  39100992661 (#411). The CLI `init` runs a full dry run before `initProgram` (`chain/program.mjs:622`), the
  mechanism option A1 removes from the tests (report, "Execution remains dominant").
- **The acceptance audit can bound the gate.** It added 77 s to the critical path on #404 (run 39022647769) and hid
  behind the slower shard on #405 (report, "Acceptance audit can bound the gate").
- **No merge queue is in the delivery path.** There were zero `merge_group` runs among the window's 81, and the
  effective rules list only the required check (JSON `merge_queue`).
- **Hosted CI found no defect in the latest ten accepted units.** Every one of their 17 publications succeeded (JSON
  `pr_runs`, `closeout_supplement.pr_413_publications`). Across the window, 33 of 35 hosted full-suite publications
  were green. The two reds were real platform defects fixed by code: #389 run 38859645986 and #391 run 38871265822.
- **Proofs fail closed.** #413's closing run 39174030707 passed every job, but its proof was rejected for
  `merge-tree mismatch`. A fresh run, 39175329428, verified before merge (report, closeout supplement).

## Disproved

- **That the uplift made pull request validation faster.** Landed C3's median of 729 s is 66 s (10.0%) above the
  completed program's 663 s (JSON `statistics.completed_program_PR_s`). Workloads changed, so this is not a causal
  slowdown, but it rules out any claim that PR gate time fell.
- **That a runner shortage drives the delay.** Queues were 1 to 5 s. This does not rule out faster processors
  helping CPU-heavy files; that is unmeasured.
- **That a merge queue is on the path.** The outside review's sections 2 and 6 assumed one, which made options C3
  and C4 look "needed now". Zero `merge_group` runs contradicts that (comparison, "Predictions scored").
- **Outside predictions 4 and 5.** Attempts were not near 1.2 (they were 1.70), and no post-C2 macOS timing red
  appeared. Only these two fail, so the outside report's three-failure revision rule is not triggered.
- **That hosted flakes cause the repeated validation.** In the latest ten (#397, #399, #400, #402, #404, #405, #407,
  #409, #411, #413; JSON `closeout_supplement.quality.latest_ten_prs`), the seven publications above one per pull
  request were all green. Read from each pull request's successive heads, they were:
  - four evidence or closure commits that changed only `backlog/` and `docs/plans/`: #397 `ffd55ca..e741236`,
    #400 `0281a2d..8bbc4d6`, #404 `c13ff84..04144f5`, and #411 `4425108..2553113`;
  - two integrations of a moved main: #411 `2553113..05108f9` and #413 `96f2e3e..b348baf`, the second forced by the
    rejected proof;
  - one evidence-capture test change made after a local failure: #413 `ccfddf4..96f2e3e`.

  None was a hosted fix round. The completed program's 15 pull requests used one publication each (JSON
  `baseline_PR_runs`): there, a unit closes its task in the pull request it publishes, with no evidence commit after
  CI.
- **That GitHub reruns measure repeated validation.** Every run has `run_attempt: 1`, while the latest ten used 17
  publications (JSON `quality.github_reruns: 0`).

## Not measured

- **A post-change program stage, the release gate itself.** Stage-level `ci-ok`, stalls and holds have not been
  observed (JSON `gates.post_change_complete_program_stage: false`).
- **Push-to-`ci-ok` for most publications.** Only the run-created proxy exists. Push spans exist only where a worker
  recorded the push, for example #404's 830.170 s and #413's final 723.778 s.
- **Dispatch, claim, operator response and merge-to-next-work.** None was recorded consistently, so accepted work per
  attended hour cannot be compared with the program (JSON `throughput`; report, "Throughput and baseline limits").
- **The ten-unit and twenty-unit samples.** Homogeneous C3 has five accepted units in nine publications, and the
  audited closures number twelve, below twenty (JSON `closeout_supplement.quality`, `audit_note`).
- **A1's saving.** The outside review's 13 s and 59 processes per dry run, and its roughly 240 s serial estimate, were
  not reproduced (report, "Execution remains dominant").
- **Whether faster CPUs help, and why C3 runs 66 s slower than the baseline.** Neither is attributable from this
  window.
- **What caused the retained slot holder** (BF-MVDFWPHUUV2J). The diagnostic suite passed, but that does not
  establish the cause (report, post-window update).
- **Whether the five-minute criterion is reachable at all.** The report does not state the bound, but the records
  imply one:
  - `ci-ok` needs `test-macos` on pull requests (`.github/workflows/test.yml:248`, `MACOS_ON_PR: 'true'` at :254),
    and macOS's functional step took 371 to 472 s in the C3 runs (report, delivery table).
  - tests/program-check.test.mjs took 301 to 311 s by itself on Ubuntu shard 1 in runs 39031089836, 39100992661 and
    39104053210 (JSON `per_file_samples`).
  - Each Ubuntu shard's per-file sum is within 5 s of its functional time; on #413 shard 2 they are 675 and 679 s.
    macOS's sum is 3.2 to 3.3 times its functional time.

  That fits Node's documented `--test-concurrency` default of `os.availableParallelism() - 1`: one file at a time on
  the 2-vCPU runner, whose `CI_SHARD` line prints parallelism 2 (`tests/helpers/ci-shard.mjs:41`; no concurrency flag
  in it or in package.json). This is an explanation, not a measurement. No observed configuration met five minutes,
  and every observed macOS job exceeded it on its own. These are observations across changing revisions, not an
  invariant bound. So "a stage on today's suite, runners and placement would fail it" is a hypothesis, the one
  RS-MVEMUCQO4FEG tests. Whether A1, A3 (which also shortens macOS, since macOS runs the whole suite), A4 or A5 change
  it is unknown.
- **Whether verified reuse survives overlapping pull requests.** The window was nearly sequential, so main rarely
  moved under an open pull request. #413 shows what happens when it does. The record step writes `base_sha` from the
  event payload (`.github/workflows/test.yml:45`), while the judge rebuilds the tree from that base
  (`chain/base-verdict.mjs:188`) and requires it to match (`:91`). A stale event base therefore rejects a valid proof
  (run 39174030707, base `a47d8f5` against actual first parent `681059a`). How often a program would meet this is
  unmeasured.
- **What caused each local failure.** The report keeps them but does not classify them. Read from their sources: of 25
  recorded local full suites (JSON `local_jsonl_attempts`, `local_markdown_supplement`), 16 passed and 9 failed.
  - Six failures involved a test already owned by an open task: #392 (probe timing), #411 attempt 07 (pgrep exit 3)
    and attempt 12 (install Ctrl-C), #412 attempts 08 and 11, and #413 (slot holder).
  - Three were caused only by the change under test: #395 (task metadata), #400 (static-safety), #404 (the scan, on
    an evidence document).
  - Every one of those tests also runs in hosted CI, and every hosted publication of #392, #411, #412 and #413 was
    green, although their pre-existing flakes failed locally (JSON `pr_runs`).
  - After the window, #415's suite failed only on BF-MVD9FJJZGLYK (runbook, current closeout).
  - The local Mac runs seven test files at once (`availableParallelism` 8) beside other sessions, at load averages up
    to 61. Hosted Ubuntu runs one. This is consistent with timing fixtures failing only locally; it is not proven.

## Paths compared

Each path is weighed against what the evidence says the next effort can change.

**1. Fix the report's defects and failing fixtures first.** This means dispatching the open fixture and
terminal-mode tasks one at a time, then T-MV72Z1BV9W7Q, T-MV46V1SL0M3S and BF-MV8253FXXRAX.

- *For:* pre-existing flakes caused six of the nine local failures. They complicated acceptance on #411, #412
  (an operator exception), #413 and #415 (a carve-out).
- *Against:* none of them moves the gate. They change neither the 729 s pull request time, nor the 306 s file, nor
  the macOS bound. They also do not move the 1.70, which is a protocol effect.
- *Against:* of the seven tasks minted 17 and 18 October, only BF-MVD9FJJZGLYK and BF-MVDFWPHUUV2J failed a suite.
  The other five came from source review (the three clock siblings), from analogy (T-MVCBNBORMWYQ) or from a
  controlled probe (BF-MVCBI89SXSQ7).
- *Against:* the class regenerates. This effort minted seven while fixing eight.
- *Against:* each fix needs its own green local suite, exposed to the others still open. That is how T-MV72Z1BV9W7Q
  stayed open after its fix merged.
- *Against:* done by hand, every one-point task costs an operator-supervised cycle.

**2. Discrete fixes first, the rest in a program flow.** A few discrete tasks that unblock or measure, then the
remaining fixture tasks as one unattended program.

- *For:* D (BF-MV99IN272TUE) is a hard precondition for any unattended program. It is also the largest measured
  delay: 10 h 6 min of program 2026-10-15-1's 22 h 12 min was stage-boundary holds, all from this one cause
  ([program report](../../../../batches/2026-10-15-1/REPORT.md)).
- *For:* A1 is the bounded first execution-speed experiment the report and comparison name. It is the only option
  that cuts local and hosted time at once, and it is test-only.
- *For:* a program removes routine per-task dispatch, and its ordinary pull request runs supply the post-A1
  observations without manufacturing any. Flake stops, holds and routes still need the operator, and attended effort
  was not measured, so the attention saved is an expectation.
- *Against:* A1's size is an outside estimate, and each later step rests on an assumption like it. The chain is long,
  so each step has a decision point (see "Hypotheses and decision points").
- *Against:* program units still stop on known flakes, and the boundary must rule on them.
- *Against:* a program launched before D lands repeats the hand-done holds.
- *Against:* the program cannot double as qualification while no observed configuration meets five minutes.

**3. Zoom out to further investigation first.** For example RS-MV6CIQ15LUIL's hermeticity study, or another
measurement round, before committing to any change.

- *For:* the fixture class is systemic, and the report calls its diagnosis "sufficient to propose a bounded next
  investigation".
- *Against:* the investigation the report actually bounds is A1, measured on ordinary runs.
  RS-MV6CIQ15LUIL's own method adds nine controlled full suites on the contended machine, which is the load its
  subject fails under. The report rules out manufacturing observations.
- *Against:* the two questions that decide the next spend can only be answered after a suite-shape change lands:
  how far A1 moves the floor, and whether five minutes is reachable with macOS on pull requests.
- *Against:* most of what a zoom-out could establish now, re-reading the existing records has already established.
  That is the four findings above: the 1.70's composition, the split between local and hosted failures, the observed
  floor against five minutes, and the stale event base.

**Running the qualification stage now, to get stage data**, is rejected. Every observed macOS job alone exceeded five
minutes, so the stage would be expected to fail, and the 2026-10-19 decision defers it until its preconditions hold.

## Chosen path

**Path 2, with path 3's investigation placed where the data will exist.** The reason: the cheapest changes that
alter what the gate can observe come first (A1, the snapshot refresh, the provenance fix). The precondition for
unattended work comes first too (D). The fixture backlog then runs without a hand dispatch per task, and the open
question of whether five minutes is reachable is answered from that program's own ordinary runs before anything else
is minted or bought. The smallest increment is A1 and D; every later step has a decision point that can stop the
chain (see "Hypotheses and decision points").

**Phase 1, discrete and manually dispatched:**

1. BF-MVD9FJJZGLYK, the most active local flake. It failed #412's attempt 08 and #415's suite, and every later
   unit's local suite is exposed to it. One point. It shares no file with 2 to 6.
2. CH-MVEMUCE0J54R (A1): program tests reach `init` and `rebase` in-process, keeping the CLI refusal cases, and
   record their measured file and gate times from the pull request's own runs.
3. BF-MV99IN272TUE (D), returned to agent work in this pull request: its route asked the operator to unblock program
   2026-10-15-1, which ended `program-complete` on 2026-10-16. Run it after A1 merges, since both edit
   tests/program.test.mjs.
4. CH-MVEN9TDHONJA, after A1: it refreshes the timing snapshot from a run that includes A1. The shards are balanced
   on recorded durations, and the snapshot's two heaviest files are exactly the two A1 shortens. Without the refresh,
   the shards would stay balanced on stale durations and hide part of A1's effect. It is a new configuration and is
   named as one.
5. BF-MVEMUCI6SKGA, found work: the tested-tree record takes its base from the checked-out merge. Its design gets a
   cross-provider critique first, because it touches evidence trust. It is a launch condition of the program, whose
   units will move main under open pull requests.
6. CH-MVEMUCMEA09S (F), after the refresh and not in parallel with 5, since both edit the workflow and its tests.
   It is narrowed after the critique: its failing check governs refreshes, and a non-failing advisory report with a
   documented trigger shows growth between them. It cannot fail the pull request that slows a test while the snapshot
   is unchanged. It is a guard, and nothing in this plan waits on it.
7. T-MV72Z1BV9W7Q, verified closure only. Its fix (`62074fd`, #412) is contained in three recorded green local
   suites: `d2f3ef4` (#411's integrated suite), `b9df9b7` (#413's diagnostic suite) and `d713155` (#14's
   validation). The report calls for "a separate verified closure", so it gets its own small dispatch rather than
   this pull request.

**Phase 2, program flow:** RS-MVEMUCUXKJ21 plans the fixture-reliability program once D and the refresh land. Its
draft names the launch conditions: D, the refresh and BF-MVEMUCI6SKGA DONE. The operator launches it. Its members
are BF-MVDFWPHUUV2J, T-MV46V1SL0M3S and BF-MV8253FXXRAX first, since each fired in this effort. BF-MVBQBCTS9FW7,
BF-MVC2RIQE4V7R, BF-MVC2RIVBAL7X, BF-MVCBI89SXSQ7 and T-MVCBNBORMWYQ follow, with units that share a test file one
after another. It is explicitly not the qualification stage. It records each local suite's outcome and owner,
publications by cause, and holds.

**Phase 3, the bounded zoom-out:** RS-MVEMUCQO4FEG starts once at least three ordinary full-suite pull request runs
exist on the post-refresh configuration; the program's units supply them. It measures what bounds `ci-ok`, projects
A3, A4 and A5 per platform as labelled estimates, and mints only those that can bring the bounding job under five
minutes. A3 also shortens macOS, while A4 and A5 change only the Ubuntu shards. A4 waits until the fixture program
has landed. It then puts macOS placement, option E, the gate's wording and option B to the operator with numbers.

**Phase 4:** the operator's decisions, then the changes they select. Only after those does a qualification launch
plan become writable (see readiness). EN-MV9GSKJYWB8L stays BLOCKED, and CH-MV9F0FMXJBYP stays DEFERRED.

**Hypotheses and decision points.** Each step rests on an assumption the evidence makes plausible but does not
prove. Each has a point where the result can stop or reshape the chain:

| Hypothesis | Tested by | If it fails |
|---|---|---|
| A1 shortens the two program files materially on both platforms. | CH-MVEMUCE0J54R's Measured section, from its own runs. | Stop before the refresh and RS-MVEMUCQO4FEG; route the plan back for reassessment. **Failed for program.test (2026-10-19); reassessed below.** |
| The local flakes are contention-driven, so fixing the ones that fired first removes most local reds. | The program's per-unit local outcomes, owners and recorded load. | Revisit RS-MV6CIQ15LUIL's study with those records before more one-at-a-time fixes. |
| A stale event base recurs when main moves under an open pull request. | BF-MVEMUCI6SKGA's reproduction. | If the reproduction refutes it, close the task with its evidence and drop it from the launch conditions. |
| Five minutes is out of reach with macOS on pull requests, whatever the Ubuntu shape. | RS-MVEMUCQO4FEG's measured floor and per-platform projections. | If it is in reach, qualification planning can follow the delegable options alone, without a placement decision. |

**The open work, weighed.**

| Item | Disposition | Why |
|---|---|---|
| BF-MVD9FJJZGLYK | Phase 1, first | Fired twice in the last four failing local suites. |
| BF-MVDFWPHUUV2J, T-MV46V1SL0M3S, BF-MV8253FXXRAX | Program, early units | Each failed a local suite in this effort. |
| BF-MVBQBCTS9FW7, BF-MVC2RIQE4V7R, BF-MVC2RIVBAL7X | Program, later units | Source-level clock findings, never observed failing. |
| BF-MVCBI89SXSQ7 | Program | Negative-path cleanup; matters only when a resident start fails. |
| T-MVCBNBORMWYQ | Program, after the other ops-ui units | A product defect in three Ops pickers, not a fixture; shares tests/ops-ui.test.mjs. |
| T-MV72Z1BV9W7Q | Phase 1, verified closure | Fix merged; three green local suites contain it. |
| RS-MV6CIQ15LUIL | Not selected now | Its nine controlled suites would load the machine its subject fails on; revisit after the program, using its records. |
| BF-MV99IN272TUE (D) | Phase 1, unrouted here | Precondition for unattended programs; largest measured delay. |
| EN-MV9GSKJYWB8L | Stays BLOCKED | No qualifying stage exists, and no observed configuration has met five minutes. |
| CH-MV9F0FMXJBYP | Stays DEFERRED | No attributable capacity bottleneck; queues are 1 to 5 s. |
| A1 | Minted: CH-MVEMUCE0J54R | The report's first execution-speed experiment. |
| Snapshot refresh | Minted: CH-MVEN9TDHONJA | Split from F after the critique; keeps post-A1 shards balanced for the program's and the gate measurement's runs. |
| F | Minted: CH-MVEMUCMEA09S | A guard on refreshes, with an advisory report between them; nothing waits on it. |
| A3, A4, A5 | Not minted; RS-MVEMUCQO4FEG decides | Their value depends on the post-A1 floor. A3 also shortens macOS. A4 would bring concurrency, the local flakes' condition, into CI. |
| C3/C4 (queue-aware verdict) | Not minted | No merge queue is in use; revisit if the operator enables one. |
| Stale event base | Minted: BF-MVEMUCI6SKGA | Found in #413's closeout; decides whether reuse survives overlapping pull requests. |
| B, E, macOS placement, A2 receipt | The operator's | See below; RS-MVEMUCQO4FEG brings B, E and macOS placement back with numbers. |

## Reassessment after phase 1 (2026-10-19)

### What phase 1 delivered

| Task | PR | Result |
|---|---|---|
| BF-MVD9FJJZGLYK | #419 | The PTY driver reports a shell that will not exit within its deadline. Its new negative-control case then raced on macOS CI, now T-MVERDQ0BY13U. |
| CH-MVEMUCE0J54R (A1) | #418 | program-check fell (Ubuntu 163.7 to 113.8 s, macOS 203.7 to 96.0 s). program.test did not (Ubuntu 228.6 to 223.5 s, macOS 209.2 to 225.9 s). Run-created to `ci-ok` 700 to 704 s, one observation. **The decision point fired.** |
| BF-MVEMUCI6SKGA | #420 | The tested-tree record takes base and head from the checked-out merge. |
| CH-MVEN9TDHONJA | #421 | Snapshot refreshed from run 39198651263 (105 files), dispatched by the operator after the decision point. |
| T-MVEQ1M3RUVO2 | #422 | Found by A1's run: the resident cleanup fixture no longer ends the reaper's stdin twice. |
| BF-MV99IN272TUE (D) | #423 | `program log ... --report-file`, so a yolo boundary can record its stage-end report. Installing it is the operator's `orbit update`. |

Still open from phase 1: T-MVERDQ0BY13U, T-MV72Z1BV9W7Q's verified closure, and F (CH-MVEMUCMEA09S).

### What it changed in the evidence

- **The A1 hypothesis failed for program.test.** Its time is the dry-run, `ready` and `supervise` tests that A1 keeps
  by design, and shard 2, which holds it, stayed the critical path (CH-MVEMUCE0J54R, Measured). The lever left is the
  dry run's own cost: option A2's technical half.
- **Hosted CI now has flakes.** "Hosted CI found no defect" held for the measured window, not after it. #421 needed a
  retry for T-MVEQ1M3RUVO2, and #423 one for T-MVERDQ0BY13U, which #419's own new case introduced.
- **The local slot queue is a real cost under parallel dispatch.** With three units in flight, A1's local suite
  waited 22 minutes behind two others before it started (CH-MVEMUCE0J54R, Measured).
- **The five-minute criterion with macOS on pull requests.** macOS's functional step is about 400 s on its own. A
  rebalance or extra shards cannot change that; only the macOS job's own content or placement can. This is still the
  hypothesis RS-MVEMUCQO4FEG tests, now with a sharper reason.

### What the corpus says (design map, searched 2026-10-19)

- Keep the local loop fast and focused, and run the full suite elsewhere (REF-04-KEEP_REFACTORING_TESTS_FAST,
  SEAG-23-SHIFT_FEEDBACK_LEFT, SEAG-23-DEPENDENCY_GRAPH_TEST_SELECTION).
- Presubmit should be fast and reliable. Its exception clause fits Orbit: a small repository that serialises merges
  may run everything on presubmit *if that is quick* (SEAG-23-PRESUBMIT_FAST_RELIABLE_ONLY). The corpus therefore
  points to making the full PR run quick, not to running less on it. That is why option B stays deferred.
- Heavy tests may run after merge, in their own continuous build, with rollback when they fail
  (SEAG-14-LARGE_TESTS_IN_DEVELOPER_WORKFLOW). That is the shape of moving macOS after merge.
- Flaky and slow tests destroy the suite's value; treat speed as a goal (SEAG-11-TEST_SUITE_TRUST_IS_VALUE,
  SEAG-11-TREAT_TESTS_LIKE_PRODUCTION_CODE). Write the smallest test that proves the thing
  (SEAG-11-TEST_SIZE_BY_RESOURCES). The dry-run tests start dozens of processes each.

### The compound path

Each step keeps every check. Estimates are arithmetic on recorded runs, not measurements.

| Step | Task | Quality | Expected effect |
|---|---|---|---|
| 1. Fix the hosted flake | T-MVERDQ0BY13U | None lost | No red retries (each costs a full run) |
| 2. Cheaper dry runs (A2, technical half), after a design critique | EN-MVEUZHA0NGL4 | Same decisions; fidelity question settled by the critique | Shortens program.test, the critical-path file, and macOS with it |
| 3. Three Ubuntu shards (A5) | CH-MVEUZHEKMQSH | Same tests | Ubuntu per shard about 570 to 380 s, from one run's arithmetic |
| 4. Study overlapping the local suite with CI | [RS-MVEUZHJ0KP7D: study](../../../research/overlap-local-suite.md) | Keep both runs and truthful closure; defer the briefs-only rollout | Closure starts another full PR run, erasing the simple overlap saving. #429's one observation reduces CI to 476 s from 681 s, but does not change that result. Study verified evidence reuse next (RS-MVEWYU4JVWKT). |
| 5. Measure the reshaped floor and bring the decisions | RS-MVEMUCQO4FEG | None | macOS placement, E, gate wording and B to the operator, with numbers |
| 6. Operator: macOS placement | RS-MVEMUCQO4FEG's report | Moved, not removed: macOS still runs on every change | PR `ci-ok` bounded by Ubuntu alone, if moved after merge |
| 7. Qualification, then EN-MV9GSKJYWB8L | Later | The full suite still gates every merge; local runs affected tests, guarded by the 1.35 reversal rule | About 6 minutes per change instead of 24 or more |

Order and overlaps:
- Steps 1 to 4 can run together: their files do not overlap. F (CH-MVEMUCMEA09S) edits the workflow and its tests,
  so it follows step 3 rather than running beside it. T-MV72Z1BV9W7Q's closure can go at any time.
- Step 5 starts after steps 2 and 3 land and the timing refresh CH-MVF6ODMFXRV3 follows them, with three ordinary
  runs on top (Progress after steps 1 to 3, below).

Two caveats:
- **Moving macOS after merge is not free.** Before #400 the next unit waited about 7.5 to 8 minutes for main's macOS
  run. Moving it back brings that wait back, unless the next unit's base gate accepts Linux green with macOS
  pending. RS-MVEMUCQO4FEG puts that trade to the operator.
- **The overlap idea is unreviewed.** Under yolo, auto-merge could land a change on green `ci-ok` before the local
  suite finishes, which would remove the local gate in effect. The study must design the merge hold.

The fixture-reliability program (RS-MVEMUCUXKJ21) leaves the critical path. Its tasks still matter while the local
full suite runs, and it can be planned whenever convenient: its launch conditions (D, the refresh and
BF-MVEMUCI6SKGA) are now all met.

### Progress after steps 1 to 3 (2026-10-19)

Steps 1 to 4 have landed. Every figure is one observation on shared runners, not a measured floor.

| Step | Pull request | Result |
|---|---|---|
| 1. Hosted flake | #426 (T-MVERDQ0BY13U) | Fixed in one hosted fix round. STOP/CONT orders the shell's writes but not where Linux PTY reads split them; the case now forces byte reads and collects the whole marker first. A sibling case with the same assumption is BF-MVF3QINTK7WU, found by #426 and in flight. |
| 1. Local flake | #432 (BF-MVDFWPHUUV2J) | The retained slot-holder assertion, which had failed the local suites of #426 and RS-MVEUZHJ0KP7D, is fixed. |
| 2. Cheaper dry runs | #431 (EN-MVEUZHA0NGL4) | program.test 202.4 to 108.4 s on Ubuntu and 202.5 to 115.8 s on macOS; program-check 111.9 to 22.1 s and 95.5 to 34.6 s. macOS functional 388 to 303 s. Run-created to `ci-ok` 476 to 416 s (run 39240980358 beside #429's 39217699345). |
| 3. Three shards | #429 (CH-MVEUZHEKMQSH) | `ci-ok` 681 to 476 s; shards 355, 388 and 295 s. |
| 4. Overlap study | #430 (RS-MVEUZHJ0KP7D), #433 (RS-MVEWYU4JVWKT) | Deferred, as the step 4 row says. The follow-up on reusing PR evidence across a closure-only head change also recommends keeping the serial order: none of 42 recorded PRs had a follow-up that met the strict rule, and the remaining savings need trust decisions ([study](../../../research/pr-closure-evidence-reuse.md)). It found BF-MVF5W26G1LBN: backlog-only CI skips suite tests that read task files. |

What this changes:
- **The shards need a refresh before step 5.** The partition still weighs program.test and program-check at their
  pre-#431 durations. In #431's run the shards' functional steps were 270, 265 and 374 s. F (#435) minted
  CH-MVF6ODMFXRV3 to refresh the snapshot once a run measures F's new test file. Its source run follows F, so it
  includes #431 too, and one refresh rebalances both. RS-MVEMUCQO4FEG now waits on it, as the post-A1 refresh
  preceded measurement.
- **macOS is now near the gate, not far above it.** Its functional step was 303 s against the gate's 300 s for all
  of `ci-ok`, so macOS still bounds the gate on pull requests, but by less. Whether the gate is reachable is still
  RS-MVEMUCQO4FEG's question, on the refreshed configuration.

### Overnight, 2026-10-19 to 20

Landed: #436 (BF-MVEWBSCR3A6B, a short-lived agent child no longer refuses dispatch, and a refused dispatch drops its
untouched worktree), #437 (BF-MVEX7TIP7717, an idle session's refused or by-path mention no longer blocks dispatch),
#438 (CH-MVF6ODMFXRV3, the timing refresh), #439 (T-MV72Z1BV9W7Q closed), #440 (BF-MVF5W26G1LBN, a backlog-only
change to a task file a suite test names now runs the matrix) and #441 (a diagnostic for BF-MVFC51PRDC2J).

- **Step 5 is unblocked.** Every dependency of RS-MVEMUCQO4FEG has landed. The refreshed partition
  (`post-F-timings-39255978401`) predicted 284.7 s per Ubuntu shard. Three ordinary runs have used it, one of them
  #438's own run before it landed. Each figure is one observation on shared runners:

  | Run | PR | Ubuntu functional s (1 / 2 / 3) | macOS functional s | Flaky retry |
  |---|---|---|---|---|
  | 39263466039 | #438 | 281 / 323 / 296 (shard 3 red) | 338 | one, green |
  | 39268647848 | #440 | 271 (red; 325 on retry) / 331 / 216 | 352 | one, green |
  | 39272705714 | #441 | 263 / 276 / 303 | 377 | none |

  macOS now bounds `ci-ok` on every run (#441: 453 s from run created to the run's end). Whether five minutes is
  reachable is RS-MVEMUCQO4FEG's question; it counts runs after its dependencies landed, so #440 and #441 count, and
  one more ordinary run completes its three.
- **Hosted flakes are now the binding readiness gap.** Two of those three runs needed one retry each, in untouched
  tests: BF-MVFC51PRDC2J (tests/ops-backlog.test.mjs "view writes nothing"; #441 makes it name the changed path) and
  BF-MVFD49CS3MT6 (tests/ops-ui.test.mjs, a mint title race). Both arrived with the refreshed partition, which moved
  files onto new shards, so new neighbours may be exposing timing sensitivity. This bears on readiness item 7 and on
  A4, which waits for ten ordinary runs without a flaky red.
- **Backlog-only runs changed (#440).** A change to a task file that a suite test names (5 of 69 open files today)
  now runs the matrix. RS-MVEMUCQO4FEG's split of publications by cause should count such runs as full runs.

### Step 5 result (RS-MVEMUCQO4FEG, 2026-10-20)

[docs/research/gate-reachability.md](../../../research/gate-reachability.md), from runs 39268647848, 39272705714 and
39275670375: **five minutes is not reachable in the current configuration, in either macOS placement.** `ci-ok` came
427 to 444 s after run creation on first attempts; macOS finished last every time (functional 352 to 377 s, whole job
396 to 418 s). Without macOS on the pull request path, the slowest Ubuntu shard would still bound `ci-ok` at about 350
to 406 s. By estimate only, a fourth Ubuntu shard with macOS after merge might reach it at the better end; A3
cannot alone, and A4's effect is unknown until measured; no A3 or A4 option was minted. The study also found that
main's verified reuse failed on four merges on 2026-10-19 ("proof exceeds transport limit"), each rerunning a
7-minute matrix: BF-MVFEMGJCLAEA, fixed in #444. Step 6 (the operator's macOS call) and the gate's wording now have
their numbers; the study's recommendations are in "Decisions still the operator's" below.

**After a cross-model review** ([critique](../../../research/gate-reachability.critique-fable.md),
[dispositions](../../../research/gate-reachability.dispositions.md)), verified against the Actions API:

- Seven ordinary runs on this partition reached `ci-ok` in 410 to 656 s. macOS bounded six; Ubuntu shard 1 the
  seventh, and shard 1 was next every time, because it alone carries the named scan, adopt, propagation, acceptance
  and budget steps while the partition gives it an equal functional share.
- CI is now faster than the local full suite (ordinary `ci-ok` 410 to 453 s against 532 to 555 s locally tonight),
  which removes EN-MV9GSKJYWB8L's stated reason for keeping the local run while the hosted gate is above five minutes.
- Flakes (2 flaky reds in 8 runs since the refresh, about 1.9 minutes per PR expected) cost more than any CI lever.
- **Recommended reordering, for the operator:** fix the hosted flakes (BF-MVFC51PRDC2J, BF-MVFD49CS3MT6) first; then
  qualify on the restated gate (Decisions, "The gate's wording"); then remove the local full run (EN-MV9GSKJYWB8L);
  then shave CI with the zero-risk levers minted from the review: CH-MVFUHYDFAKQ8, CH-MVFUHYHNNFCR, CH-MVFUHYQ30XDT,
  CH-MVFUHYUBL1CI. RS-MVFUHYLZKKV2 (measure A4 on one unmerged run) was approved on 2026-10-20 for one run after
  EN-MV9GSKJYWB8L lands, outside any program.
- **The first step cannot finish on demand.** BF-MVFD49CS3MT6 can be worked now, but BF-MVFC51PRDC2J waits for its
  flake to recur, now that its assertion names the changed path (#441). The restated gate does not wait on it:
  criterion (b) counts flaky reds in the last ten ordinary runs, which hold two (#438's and #440's), so one more clean
  run meets it and two more clear the window.

### Steps 6 and 7: the sequence (2026-10-20)

The operator approved the manager's plan for the rest of the compound path on 2026-10-20, after an independent design
review of it. The constraint is the local full suite (9 to 15 minutes plus the slot queue), not the 7-minute CI run,
so the order directs effort there first and polishes CI last, measured on the new loop:

1. **Now, individual dispatch, two in flight at most:** BF-MVFD49CS3MT6 (the workable hosted flake; it must merge
   before the program starts, since three program members edit tests/ops-ui.test.mjs) and RS-MVEMUCUXKJ21 (the
   fixture-reliability program's plan, with the manager notes in its task file).
2. **The fixture-reliability program, one lane, overnight: the qualifying stage.** Its first unit is the CI evidence
   collector CH-MVFXPHQSKJDS; its members are the fixture tasks, fired-locally first, ops-ui last; the CI configuration
   is frozen for the stage. Qualification reads the ten most recent ordinary first-attempt runs from any source; the
   program is their expected supplier, not the sole one.
3. **The operator reviews the collector's table against the restated gate and releases EN-MV9GSKJYWB8L**, which is
   dispatched as one unit; then `orbit update` at an idle point. The 1.35 attempts-per-PR window counts from that
   update forward across every accepted unit, dispatched or programmed.
4. **The first post-EN program: five CI-lever units** (CH-MVFUHYDFAKQ8 → CH-MVFUHYHNNFCR → CH-MVFUHYUBL1CI,
   CH-MVFUHYQ30XDT, then a timing refresh sourced from the split's own run), not padded to ten. RS-MVFUHYLZKKV2's one
   run happens beside it, with CI idle. A4, a fourth shard and larger runners are decided after that on measured data.

**Result (2026-10-20).** Steps 1 to 4 have run. Program 2026-10-20-1 (fixtures) accepted eight of nine units; the
operator released EN-MV9GSKJYWB8L (#467) and it landed (#470). Program 2026-10-20-2 (CI levers, the first on the
affected-test loop) accepted six of six units in 2 h 1 min, 13 to 24 min each, with 7 publications over 6 pull
requests and no flaky red (batches/2026-10-20-2, report-ci-levers.md); the attempts-per-PR count since EN stands at 8
over 7 (1.14), below ten units, so the 1.35 rule is not yet evaluable. It ran unattended from `stage-start` to
`program-stop`, by the log and by the operator's attestation (2026-10-21). RS-MVFUHYLZKKV2's run (39433878931) measured A4 at 1.50 to 1.71 times on the
Ubuntu shards' functional time; macOS now bounds `ci-ok` (docs/research/gate-reachability.md, "A4 measured").
Where the six units' time went, phase by phase, is in unit-cycle-2026-10-20-2.md: CI 43 %, agent work 38 %, and
20 % in the turnaround from `ci-ok` to the next unit's start, which is Orbit's own and the recommended next target.
The macOS options, with a recommendation, are in macos-options.md.

Program against dispatch, the rule applied: dispatch when units are few, share files, change the configuration the
next stage measures, or need an operator decision between them; run a program when units are many, small, on one
configuration, and a stage record is wanted. Orbit's program runs one lane (the grant pins `limits.lanes`), so its
value is removing per-task attention and producing the record, not parallelism.

## Qualification readiness: not ready

Against the report's three preconditions:

1. **Selected improvements.** A1 (partial), the refresh and the stale-base fix have landed, and so have the
   reassessment's steps 1 to 3 (#426, #431, #429), and the refresh after them (CH-MVF6ODMFXRV3, #438).
2. **BF-MV99IN272TUE.** Done (#423). The operator's `orbit update` installs it.
3. **A reviewed finite launch plan.** None exists, and none should be written yet. Its members, finite limits and
   reading of the gate depend on 1 and the operator's macOS decision (compound path, step 6).

Evidence still missing beyond those three:

4. **Whether five minutes is reachable at all**, on the current runners, with macOS on pull requests
   (RS-MVEMUCQO4FEG). Every observed macOS job, and the slowest single file, exceeded it. After A1 it still does:
   macOS functional was 383 s before A1 and 399 s after, in CH-MVEMUCE0J54R's measurement. After steps 2 and 3,
   one observation (#431, run 39240980358): macOS functional 303 s, `ci-ok` 416 s. On the refreshed partition,
   three runs: macOS functional 338 to 377 s, above every Ubuntu shard (Overnight, above). **Answered** by
   RS-MVEMUCQO4FEG: not reachable in the current configuration with macOS on pull requests or after merge; by
   estimate only, with macOS after merge plus A4 or a fourth shard.
5. **Verified reuse with main moving under open pull requests.** The writer is fixed (BF-MVEMUCI6SKGA, #420); a
   recorded case of a moved base verifying in ordinary use is still missing. Main-side reuse failed before that:
   four merges on 2026-10-19 lost it to the proof's transport limit, each rerunning a 7-minute matrix. Fixed by
   BF-MVFEMGJCLAEA (#444): the raw facts go to the scope log and a compact proof travels; #441's real 110,535-byte
   proof travels as 1,312 bytes. #444's own main push (run 39289063280) reused in 31 s, the first live case. A moved
   base verifying is still to be observed.
6. **A measurement protocol that splits publications by cause:** hosted fix round, flaky retry, evidence or closure,
   main integration, provenance rejection. Without it, a stage's attempts figure measures the protocol, as the latest
   ten's did. RS-MVEMUCQO4FEG records it.
7. **A hosted flake rate.** Hosted CI now has flakes (#421 and #423 each needed a retry). The stage's no-stall
   criterion needs T-MVERDQ0BY13U fixed (done, #426) and a run of ordinary green publications behind it. Its sibling
   BF-MVF3QINTK7WU is done (#446). Of the eleven ordinary runs on the refreshed partition through #449, two needed a
   flaky retry (BF-MVFC51PRDC2J, BF-MVFD49CS3MT6); the nine since #440 (#441 to #449) passed first time, so the
   ten-run count A4 waits on stands at 9, and the restated gate's flaky-red criterion is met (one red, #440's, in the
   last ten).

So this plan does not sequence the qualification program. It becomes plannable when the compound path's steps 1 to
6 have landed and items 4 to 7 have answers. Its launch plan then states finite limits inside the grants, takes its own cross-provider
critique, and keeps local suites, platform proof and the slot throughout.

## Decisions still the operator's

Each has a recommendation. None is decided here.

- **macOS placement (decided 2026-10-20 with the manager's plan).** Keep macOS on pull requests (RS-MVEMUCQO4FEG).
  Moving it after merge saves 12 to 92 s per run but leaves `ci-ok` at about 350 to 412 s, and with verified reuse
  working it would turn main's 30 s run into about seven minutes on every merge while `REQUIRED_JOBS` demands
  `test-macos`. Revisit only if the base gate is to accept Linux green with macOS pending.
- **E (larger hosted runners).** No purchase yet (RS-MVEMUCQO4FEG). The cheapest unmeasured lever is A4 on the
  existing runners, which waits on the flake rate; E becomes the question if A4 stays blocked after the flake fixes.
  **Measured 2026-10-20 (RS-MVFUHYLZKKV2): recommendation, no E-Ubuntu and no fourth shard.** A4 took the slowest
  Ubuntu job to 248 s, about 100 s under macOS (343 s), so more Ubuntu capacity would not move `ci-ok`. The next
  `ci-ok` lever is macOS: its placement, E-macOS, or shortening tests/program.test.mjs and tests/ops-ui.test.mjs
  there. A4 itself saves no `ci-ok` time while macOS bounds the run; its ten-run precondition now reads as met.
  The options, costed, with the trial's S2 review due: macos-options.md (2026-10-21). Recommendation there: keep
  macOS on pull requests, spend nothing on it now, and take the unit turnaround first.
- **B (affected tests on the pull request, full suite in a queue).** Stay deferred. It needs a merge queue, which is
  not in use, and suite-shape work comes first.
- **A2's receipt variant.** Keep `init`'s dry-run gate. A1 removes the suite's cost of it without changing
  documented behaviour.
- **The gate's wording (decided 2026-10-20 with the manager's plan; the release itself stays the operator's).** Keep
  five minutes as the compound path's target, but qualify EN-MV9GSKJYWB8L on what its goal depends on, over the ten
  most recent ordinary pull request runs from any source: (a) first-attempt `ci-ok` p50 at most 8 minutes and p90 at
  most 12 (met on the eleven so far, #443's 656 s included); (b) at most one flaky red (met as of #449); (c) every run
  reaching a `ci-ok` verdict within 20 minutes of creation, with each dependency-edge delay over 60 s recorded and
  classified, ours or GitHub's (met: #443's 227 s delay was GitHub-side and its verdict came at 656 s); (d) Linux and
  macOS evidence before merge (met); plus one unattended program stage on the configuration (the fixture-reliability
  program, step 2 above). The 1.35 reversal rule stays the guard. The design review changed (c) from "no stall in
  ten": at the observed 1-in-8 GitHub-side rate, ten clean runs happen about 26 % of the time whatever the work does.
  The earlier recommendation below remains the alternative.
- **The gate's wording, earlier recommendation.** RS-MVEMUCQO4FEG shows macOS bounds `ci-ok` above five minutes, and Ubuntu would too.
  Recommendation: keep the wording and record it as not reachable on the current runners, so qualification stays not
  ready. The alternative, naming a platform (for example Ubuntu `ci-ok` under five minutes, macOS verified after
  merge), makes it reachable sooner but changes what the gate promises.
- **Who may raise F's ceiling.** CH-MVEMUCMEA09S defaults to a reviewed diff with a recorded reason. The operator can
  tighten that with a decision line before it is dispatched.
- **Reusing PR evidence across a closure commit.** Keep the serial order (RS-MVEWYU4JVWKT, #433). Its six trust
  questions, starting with what "validated before main" means for a pull request head, arise only if reuse is wanted
  later.
- **Enabling a merge queue.** Unchanged, and the operator's setting. Options C3 and C4 wait on it.

## Agent decisions

- Agent decision (2026-10-19, yolo): adopt RS-MVEUZHJ0KP7D's recommendation to defer the briefs-only overlap rollout and study verified closure-head evidence reuse in RS-MVEWYU4JVWKT. Why: honest post-suite closure starts another full PR matrix; #429's one 476 s observation shortens that wait but leaves the extra run and publication. Alternatives: reorder the briefs now (rejected: no wall-time saving under the current closure/audit protocol); discard the reuse lead (rejected: it could also reduce existing serial closure reruns, subject to its own evidence-trust review).
- Agent decision (2026-10-19, yolo): hand over discrete minted tasks plus one planning task for a later program, not a program draft now. Why: a program draft written before D and the snapshot refresh land would plan against a configuration and backlog that will change, and its finite limits belong to its own reviewed launch. Alternatives: draft the fixture program under batches/ now (rejected: it could not run until D lands and would need re-planning); mint every option at once (rejected: A3 to A5's value depends on the post-A1 floor).
- Agent decision (2026-10-19, yolo): qualification readiness is "not ready". Why: none of the report's three preconditions holds, no observed configuration met five minutes, and every observed macOS job alone exceeded it. Alternatives: plan the qualification stage conditionally now (rejected: the operator asked not to force it, and its content depends on decisions not yet made); call it ready after phase 1 (rejected: phase 1 does not establish that five minutes is reachable).
- Agent decision (2026-10-19, yolo): put the most active local flake first and the rest in a program. Why: BF-MVD9FJJZGLYK failed two of the last four failing local suites, and every later unit's suite is exposed to it, while three of the remaining fixture tasks have never been seen failing. Alternatives: fix all fixtures first (rejected: no effect on speed, the gate or the 1.70); defer every fixture to the program (rejected: phase 1's own suites would keep meeting the most active one).
- Agent decision (2026-10-19, yolo): return BF-MV99IN272TUE to agent work in this pull request. Why: its ops route asked the operator to unblock a program that has since ended, and its body names the fix as agent work once unrouted. Alternatives: leave it routed (rejected: no agent picks up a needs_operator row); close it (rejected: every yolo program's stage-end still meets the refusal).
- Agent decision (2026-10-19, yolo): leave T-MV72Z1BV9W7Q's closure to its own dispatch. Why: the report asks for a separate verified closure, and this task's earlier hosted-evidence closure was reverted, so its acceptance should be reviewed on its own. Alternatives: close it here from the three green local suites (rejected: mixes another task's acceptance into a planning pull request); leave it unsequenced (rejected: it is a few minutes of verified work).
- Agent decision (2026-10-19, yolo): after the Socrates critique, split the timing-snapshot refresh (CH-MVEN9TDHONJA) out of F and make the program and the gate measurement wait on the refresh, not on F. Why: the critique showed F's ceiling cannot police the pull request that slows a test, so it should not hold up the chain, while the refresh is what keeps the post-A1 shards balanced. Alternatives: keep the refresh inside F (rejected: the chain would wait on an open design question); drop F (rejected: nothing else makes suite growth visible at all).
- Agent decision (2026-10-19, yolo): after the critique, name BF-MVEMUCI6SKGA as a launch condition of the fixture program rather than a dependency of its planning task. Why: planning can proceed while the provenance fix is in review, and the launch is where overlapping pull requests start to depend on it. Alternatives: make it a planning dependency (rejected: lengthens the chain for work that does not need it yet); leave it in prose only (rejected: the critique found the prose and the task's dependencies disagreed).
- Agent decision (2026-10-19, yolo): after A1's decision point, mint A2's technical half (EN-MVEUZHA0NGL4) and three Ubuntu shards (CH-MVEUZHEKMQSH) directly instead of waiting for RS-MVEMUCQO4FEG to choose among options. Why: A1's measurement already showed the critical path is program.test's dry runs and the shard count, and both changes keep every test. Alternatives: let RS-MVEMUCQO4FEG choose first (rejected: it would measure a floor these two are about to move); A4's concurrency instead of a third shard (rejected: hosted CI now flakes, and concurrency is the condition the flakes fail under).
- Agent decision (2026-10-19, yolo): study overlapping the local suite with PR CI (RS-MVEUZHJ0KP7D) before any brief changes. Why: it is the only saving found that removes no validation, but it is unreviewed and auto-merge could otherwise land a change before its local suite finishes. Alternatives: change the unit briefs directly (rejected: an unreviewed change to every unit's acceptance flow); leave it out (rejected: the slot queue made the serial wait 22 minutes longer under parallel dispatch).
- Agent decision (2026-10-19, yolo): take the fixture-reliability program off the critical path rather than retire it. Why: speed now depends on the suite's shape and the macOS decision, while those tasks still reduce local reds as long as the local full suite runs. Alternatives: keep it as phase 2 (rejected: it no longer gates any measurement); close its planning task (rejected: its members are real open defects).

- Agent decision (2026-10-19, yolo): after #431, make RS-MVEMUCQO4FEG wait on F's refresh task CH-MVF6ODMFXRV3, and mint no second refresh. Why: #431 halved program.test, which the partition still weighs at its old duration, and F's refresh draws on a run after F, which includes #431. Alternatives: measure the floor now and project a rebalance (rejected: the plan refreshed before measuring after A1, and a projection is weaker than runs); keep a separate post-#431 refresh task (rejected: two tasks editing one fixture for the same run, a duplicate of F's).

- Agent decision (2026-10-20, yolo): accept the cross-model review's correction of decision 3 and recommend qualifying the release gate on CI p50, flakes, stalls and platform evidence instead of holding it on five minutes. Why: verified that ordinary `ci-ok` (410 to 453 s) now beats the local full suite (532 to 555 s), so holding the gate keeps the largest term in a change's wall time for a two-minute CI difference reachable only by moving macOS. Alternatives: keep the wording and stay not ready (rejected: it weighs no cost, and stays recorded as the alternative); restate the gate per platform (rejected: weakens what is verified before merge).

- Agent decision (2026-10-20, yolo): the restated gate's delay criterion is "every run reaches a ci-ok verdict within 20 minutes, each dependency-edge delay over 60 s recorded and classified", with p90 at most 12 minutes added to (a), rather than "no stall over 60 s in ten runs". Why: the one observed stall was GitHub-side (#443), and a zero-tolerance criterion over ten draws at that rate passes about 26 % of the time regardless of the work, which would make qualification luck. Alternatives: keep zero tolerance (rejected: the program cannot influence GitHub's scheduling); drop the stall criterion (rejected: a run that hangs or never reaches a verdict is exactly the failure the gate's "no stalled runs" meant).
- Agent decision (2026-10-20, yolo): the fixture-reliability program is the qualifying stage, and qualification reads the ten most recent ordinary first-attempt runs from any source with the program as their expected supplier. Why: the "explicitly not" rested on five minutes; the program is the only planned one whose launch conditions are met, and it is the first live run of the program loop since 2026-10-16 and the last chance to collect the per-unit local-suite record before EN-MV9GSKJYWB8L lands. Alternatives: release EN-MV9GSKJYWB8L today on the 1.35 rule alone (rejected: legitimate, but it forfeits the loop shakedown and the record for one night's gain); qualify on the program's runs alone (rejected: a boundary hold would sink evidence the ten runs already hold).
- Agent decision (2026-10-20, yolo): the CI levers come after EN-MV9GSKJYWB8L, as a five-unit program, not before it and not padded to ten units. Why: they move a 7-minute term by about a minute while the local suite is 9 to 15; each re-partitions the shards, the neighbour-change condition under which both hosted flakes appeared, so landing them first would restart the clean-run count; and the 1.35 rule is over ten accepted units, not one stage. Alternatives: levers first (rejected: polishes the non-constraint and perturbs the qualification window); fold them into the fixture program (rejected: the stage must hold its CI configuration fixed).

## Repository claim checks

Each claim above about code or configuration, paired with the check that finds it:

```sh
grep -n 'needs: \[scope, backlog, reuse-verified, prescreen, test, test-macos\]' .github/workflows/test.yml   # ci-ok waits on macOS
grep -n "MACOS_ON_PR: 'true'" .github/workflows/test.yml                                           # macOS on pull requests
grep -nF 'BASE_SHA: ${{ github.event.pull_request.base.sha }}' .github/workflows/test.yml          # record step's base
grep -nF "'merge-tree', '--write-tree', record.base_sha, record.head_sha" chain/base-verdict.mjs     # judge rebuilds from it
grep -nF "'merge-tree mismatch'" chain/base-verdict.mjs                                             # and rejects a mismatch
grep -nF 'const dry = await superviseProgramDryRun(id);' chain/program.mjs                          # CLI init dry-runs first
grep -nF 'parallelism: availableParallelism()' tests/helpers/ci-shard.mjs                          # the printed parallelism
! grep -n 'test-concurrency' tests/helpers/ci-shard.mjs package.json                                # no concurrency flag
grep -o '"latest_ten_ratio": 1.7' docs/research/validation-after-optimisation.json                 # 17/10 at closeout
grep -o '"merge_group_runs": 0' docs/research/validation-after-optimisation.json                   # no queue runs
grep -o '"five_minute_successes": 0' docs/research/validation-after-optimisation.json              # none under 300 s
```
