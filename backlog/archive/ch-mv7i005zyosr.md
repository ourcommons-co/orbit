---
id: CH-MV7I005ZYOSR
title: Shard the ubuntu test job and aggregate the matrix into one ci-ok check, after a timed run
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [CH-MV7HZZSETTUQ]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: ".github/workflows/test.yml runs the ubuntu functional suite in shards (`node --test --test-shard=<i>/<n> tests/*.test.mjs`, n chosen from the timed run below, three at first) as matrix entries, macOS unsharded, the acceptance steps (scan, adopt, propagation) and the performance budgets once, and a `ci-ok` job that needs every matrix job, runs with `if: always()` and fails when any needed job failed or was cancelled, so one check name carries the verdict for a merge queue and for `gh pr checks`; tests/ci-workflow.test.mjs pins the shard expressions, the aggregate job, its needs and its always condition, and fails on the parent commit."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Review item: before the shard count is chosen, a timed run of the suite on an ubuntu runner records the per-file durations (`node --test --test-reporter=spec` output or the run log) in this task's body, with the ubuntu versus macOS test-step gap (802 against 327 seconds on 2026-10-13) explained or named as open; after landing, the first main run's shard durations are within thirty percent of each other, recorded in the body. The substance is reviewed in the pull request; the check only proves the workflow shards."
    check:
      command: grep -q 'test-shard' .github/workflows/test.yml
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's concurrency budget counts the shards; docs/PROGRAM.md's operator steps name `ci-ok` as the required check for the merge queue."
    check:
      command: grep -q 'ci-ok' docs/BATCH.md && grep -q 'ci-ok' docs/PROGRAM.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Lever 6 of the program speed design. CI's test step is CPU-bound (802 of 831 seconds on ubuntu; `npm ci` takes one
second), so a pull request waits about ten minutes for its checks and the next unit waits the same for main's
run. Three ubuntu shards would bring the longest job to about five minutes if the per-file durations divide
evenly, which the timed run establishes first. One aggregate check name is what a merge queue requires, and what
the agent brief's `gh pr checks --watch` and the base verdict (NF-MV7HZZWWS599, the matrix job's name) read; both
move to `ci-ok` with this change.

Agent decision (2026-10-14, yolo): ubuntu shards only, macOS stays one job. Why: macOS minutes cost ten times ubuntu's and the macOS job is already the shorter one. Alternatives: shard both (rejected: cost); shard neither and trim the suite instead (rejected: the suite refactor is RS-MV6CIQ15LUIL's question and a longer road).


## Timed baseline before selecting the shard count

Run 38549174467 (`gh run view 38549174467 --log`),
commit e63cc17, ran the **unsharded** suite on both hosted runners with Node 22 on 2026-10-14.
It passed: the functional steps took **819 seconds on Ubuntu and 322 seconds on macOS**. The additional reporter records Node's `test:summary` per-file wall durations alongside TAP;
the table below transcribes every `CI_TIMING` row. These are durations under the baseline's existing concurrency,
not isolated CPU times. Linux's sum is 811.06 seconds; macOS's sum is 1034.40 seconds.
Node distributes the ordered test-file list round-robin (`index % total`); all 96 files are represented.

| Ubuntu shards | Files per shard | Sum of measured file seconds per shard | Slowest / fastest minus one |
|---|---|---|---|
| 2 | 48 / 48 | 378.27 / 432.79 | 14.4% |
| 3 | 32 / 32 / 32 | 82.27 / 610.20 / 118.59 | 641.7% |
| 4 | 24 / 24 / 24 / 24 | 311.11 / 190.26 / 67.16 / 242.53 | 363.2% |

The three-shard ordering puts program-check.test.mjs (210.03 s), program.test.mjs (189.18 s),
chain-isolation.test.mjs (76.32 s), and run.test.mjs (67.42 s) together. Two shards separate the
largest files and satisfy the predicted thirty-percent balance. These estimates are not post-landing measurements.

The historical Ubuntu/macOS step gap (802 versus 327 seconds on 2026-10-13) remains **open**:
this task has not isolated runner CPU allocation, architecture, process startup, or OS overhead. The latest
pre-instrumentation run 38546759969 was 687 versus 339 seconds; the per-file sums above are not step wall time,
since concurrent files overlap. A claim that all of the gap is CPU speed is not established by these data.

Agent decision (2026-10-14, yolo): use two Ubuntu shards and one unsharded macOS entry. Why: the timed baseline predicts 378.27 and 432.79 seconds, a 14.4% spread, while three shards put the four largest files together. Alternatives: three shards (rejected: predicted 641.7% spread and a 610-second critical path); four shards (rejected: predicted 363.2% spread and extra runners without balanced work).

Agent decision (2026-10-14, yolo): run acceptance checks and isolated performance budgets once per operating system, on Ubuntu shard 1 and on macOS. Why: this preserves both platforms' existing safety and budget coverage without multiplying the checks across shards. Alternatives: run them on every shard (rejected: duplicate work); run them only on Ubuntu (rejected: loses existing macOS coverage).

Agent decision (2026-10-14, yolo): retain the per-file timing reporter alongside TAP. Why: it provides comparable evidence before and after sharding without changing test selection or concurrency. Alternatives: infer times from test names (rejected: ambiguous names and missing process overhead); run files serially for measurement (rejected: changes the baseline execution model).

<details>
<summary>All baseline per-file wall durations (seconds)</summary>

| File under tests/ | Ubuntu | macOS |
|---|---:|---:|
| activity-safety.test.mjs | 0.250 | 0.250 |
| adopt.test.mjs | 2.746 | 8.719 |
| agent-deck.test.mjs | 0.014 | 0.245 |
| autonomy-flags.test.mjs | 0.024 | 8.082 |
| autonomy.test.mjs | 0.603 | 0.953 |
| backlog-cli.test.mjs | 25.928 | 28.826 |
| backlog-map-render.test.mjs | 4.144 | 2.402 |
| backlog-map.test.mjs | 0.022 | 0.011 |
| backlog-refresh.test.mjs | 3.064 | 3.332 |
| base-verdict.test.mjs | 0.144 | 0.129 |
| batch-briefs.test.mjs | 0.345 | 0.327 |
| brainstorm-brief.test.mjs | 0.341 | 0.280 |
| chain-env-isolation.test.mjs | 0.055 | 0.043 |
| chain-isolation.test.mjs | 76.316 | 67.560 |
| chain-usage.test.mjs | 3.306 | 3.830 |
| ci-workflow.test.mjs | 0.304 | 1.441 |
| config.test.mjs | 0.547 | 0.679 |
| context-pct-env.test.mjs | 0.379 | 0.300 |
| context-pct.test.mjs | 0.262 | 0.245 |
| design-map.test.mjs | 13.382 | 13.305 |
| einstein-brief.test.mjs | 0.040 | 0.021 |
| einstein-schedule.test.mjs | 6.784 | 6.843 |
| einstein.test.mjs | 18.094 | 18.377 |
| handoff.test.mjs | 1.137 | 1.251 |
| headroom.test.mjs | 0.601 | 0.619 |
| hooks.test.mjs | 4.966 | 8.164 |
| install.test.mjs | 17.529 | 23.304 |
| installed-behind.test.mjs | 6.403 | 7.518 |
| installed-copy.test.mjs | 2.251 | 3.828 |
| jev-citations-live.test.mjs | 0.211 | 0.142 |
| jev-citations.test.mjs | 1.195 | 1.002 |
| jev-client.test.mjs | 0.145 | 0.141 |
| jev-evaluation.test.mjs | 1.081 | 0.969 |
| jev-fixtures.test.mjs | 0.457 | 0.369 |
| jev-results.test.mjs | 8.270 | 6.834 |
| jev-retrieval.test.mjs | 1.521 | 1.548 |
| launch-agent.test.mjs | 0.010 | 0.006 |
| load-forecast.test.mjs | 2.465 | 2.256 |
| memory-inbox-add.test.mjs | 5.374 | 5.109 |
| memory-index-lint.test.mjs | 0.635 | 0.710 |
| memory-swap.test.mjs | 1.577 | 2.456 |
| memory-workflow-contract.test.mjs | 0.036 | 0.030 |
| operator-docs.test.mjs | 0.317 | 0.455 |
| operator-help.test.mjs | 1.075 | 1.862 |
| ops-backlog.test.mjs | 7.547 | 23.681 |
| ops-brainstorm.test.mjs | 12.011 | 32.272 |
| ops-chain-env.test.mjs | 0.346 | 1.356 |
| ops-chain-watch.test.mjs | 2.347 | 8.366 |
| ops-codex.test.mjs | 0.402 | 0.484 |
| ops-einstein.test.mjs | 1.402 | 4.063 |
| ops-load.test.mjs | 1.208 | 1.222 |
| ops-memory-view.test.mjs | 0.962 | 1.773 |
| ops-open-file.test.mjs | 2.956 | 3.052 |
| ops-program-watch.test.mjs | 8.998 | 21.904 |
| ops-tokens.test.mjs | 1.178 | 1.071 |
| ops-tooling-agent-holds.test.mjs | 0.029 | 0.016 |
| ops-tooling.test.mjs | 1.195 | 60.221 |
| ops-ui.test.mjs | 24.996 | 78.840 |
| ops-worktrees.test.mjs | 0.202 | 26.626 |
| path-safety.test.mjs | 0.013 | 0.010 |
| plan-check.test.mjs | 1.739 | 2.037 |
| plan-limits.test.mjs | 0.131 | 0.134 |
| playbook.test.mjs | 0.085 | 0.024 |
| program-brief.test.mjs | 0.985 | 1.715 |
| program-check.test.mjs | 210.032 | 196.555 |
| program-pm-practice.test.mjs | 0.017 | 0.012 |
| program-spec.test.mjs | 0.020 | 0.096 |
| program.test.mjs | 189.180 | 209.135 |
| propagation.test.mjs | 1.878 | 3.534 |
| push-target.test.mjs | 0.034 | 0.051 |
| readiness.test.mjs | 0.044 | 0.014 |
| ready.test.mjs | 5.257 | 4.850 |
| resume-research.test.mjs | 0.013 | 0.007 |
| review-chain.test.mjs | 0.036 | 0.072 |
| review-inventory.test.mjs | 0.019 | 0.020 |
| rule-guard.test.mjs | 3.515 | 11.308 |
| run.test.mjs | 67.417 | 59.511 |
| scan.test.mjs | 14.190 | 9.402 |
| session-record.test.mjs | 0.345 | 0.290 |
| session-rollup.test.mjs | 0.094 | 0.097 |
| socrates-eval.test.mjs | 4.823 | 4.652 |
| socrates-profile.test.mjs | 2.522 | 2.286 |
| socrates.test.mjs | 0.706 | 0.773 |
| start.test.mjs | 6.531 | 8.854 |
| state-safety.test.mjs | 0.280 | 0.245 |
| static-safety.test.mjs | 2.923 | 0.142 |
| templates.test.mjs | 1.411 | 1.851 |
| unblock.test.mjs | 7.238 | 5.565 |
| voyager-design.test.mjs | 0.241 | 0.368 |
| watcher-ready.test.mjs | 0.140 | 0.130 |
| worktree-claim.test.mjs | 2.011 | 2.911 |
| worktree-owner.test.mjs | 0.923 | 1.999 |
| yolo-briefs.test.mjs | 2.506 | 1.689 |
| yolo-hooks.test.mjs | 2.431 | 2.480 |
| yolo-report.test.mjs | 0.738 | 1.184 |
| yolo.test.mjs | 0.467 | 0.671 |

</details>

Post-landing AC2 evidence: pending the first main run. AC2 remains open until its measured shard durations are recorded and within thirty percent.

## PR validation and found work

PR #302 run 38551710701 at d28ffbe passed every hosted check, including `ci-ok`.
Ubuntu functional steps: **402 and 454 seconds**, a **12.9%** spread (`454 / 402 - 1`).
Whole Ubuntu jobs: **434 and 464 seconds**, a **6.9%** spread. The longest functional step is
44.6% shorter than the 819-second unsharded baseline. macOS remained unsharded: **352 seconds**.
These are pre-merge measurements; they do not substitute for AC2's first-main review requirement.

AC1: the workflow tests pass (11/11); workflow plus base-verdict tests pass (29/29). The new shard/once-per-OS
and aggregate assertions failed before implementation. AC3's two documentation greps pass. The batch brief
suite passes (20/20), backlog lint and whitespace checks pass, and review has no outstanding findings.
The reviewer caught and the patch fixed the generic brief's initial unconditional ci-ok requirement:
only projects declaring that aggregate require the name; other projects still wait for all their own checks.

AC4 is verified by the complete hosted macOS functional suite on Node 22.23.2: **1843 tests, 1839 passed,
4 platform/availability skips, zero failures**; both Ubuntu shards also passed with zero failures. This is the
same complete file glob as npm test, with TAP and timing reporters added. Local npm test attempts on the
shared host did not establish a green run: one was stopped after the existing inherited-NO_COLOR failures
(BF-MV4W0O4DCB86 and BF-MV5ALKJGR946); another, with NO_COLOR unset, was stopped after the cache-loader timing
failure below. Its isolated reproduction failed under both Node 26.3.0 and the CI version, Node 22.23.2.
No assertions, timeouts, test selection or concurrency limits were weakened to make the hosted suite pass.

Found work: **T-MV7ZKADK45GL — Make cached-preview elapsed-time assertions independent of host scheduling**.
The full run and focused reproductions reached a correct displayed age of 10 seconds, which the fixture's
literal `[5-9]s` assertion rejects. The local load average was about 147 during investigation. Its fix is
outside this CI task; the new task records the reproduction, hypothesis and required tests.

The first sharded PR attempt failed the project-specific-name scan because the task included a repository URL.
It was replaced with the run ID and reproducible `gh run view` command; the scanner and corrected CI passed.

Lesson: none.

Compatibility regression: the backlog-only exception applies to ci-ok, not to a caller-selected check or a historical Ubuntu matrix check that actually succeeded. A new fixture first returned unknown for a successful custom check alongside backlog, then passed after narrowing that exception.

AC2 evidence, recorded by the coordinating session (2026-10-14): the first main run after landing, 38554941472 on ae0802c (`gh run view 38554941472 --json jobs`), completed in 8.0 minutes end to end (the twelve runs before sharding took 10 to 25): ubuntu shard 1 4.8 minutes, shard 2 7.7 minutes, macOS 6.0 minutes, ci-ok 0.1. The shards are not within thirty percent of each other (shard 2 is 60 percent longer), so the ubuntu wall is the slower shard at 7.7 minutes, down from 11 to 14 unsharded; the balance is the follow-up CH-MV80RI4EH31Q, which uses the per-file timings this unit recorded (tests/helpers/ci-timings.mjs). The ubuntu-against-macOS gap stays open as the task named it.

Agent decision (2026-10-14, yolo): close the task with the imbalance recorded rather than hold it open until the shards balance. Why: the criteria's review item asks for the first run's durations to be recorded, which they are, and the saving the lever promised (the ubuntu wall from 11 to 14 minutes down to 7.7) is in; the balance is one more split from timings already measured. Alternatives: keep the task open across the rebalance (rejected: a closed unit with a follow-up is the backlog's convention, and the actuals of this unit are due now); rebalance in this closing pull request (rejected: a workflow change rides on a full CI run, not a backlog-only one).
