# Program 2026-10-21-1, stage `turnaround`: end-stage report

Stage outcome asked for: five units land one after another, and this report prints each unit's turnaround by phase
from the run log, the program log and GitHub against program 2026-10-20-2's 246 s baseline, beside the collector's
table. Result: **five of five units accepted**, all in the retry run `2026-10-21-1-turnaround-0-2` (ended
`plan-complete`). The first run, `2026-10-21-1-turnaround-0-1`, stopped on unit 1 with `test-failure`: a macOS-only
`kill EPERM` flake in tests/ops-ui.test.mjs's teardown that #496 introduced and #500 fixed. The playbook's one
`retry` resumed unit 1's open pull request after #500 merged. One health episode, no hold, re-plan, route or mint.

## Units

| Unit | Id | Task | PR | Merge | CI (ci-ok) | Publications | Cycle | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | turnaround-reading | EN-MVHE446NTQ2U | #499 | a876d97 | success (39538621095) | 3 | 12 min 15 s (retry run) | accepted |
| 2 | close-out-one-shell | CH-MVHE44B5PLFQ | #501 | ece5f0e | success (39540533609) | 1 | 17 min 23 s | accepted |
| 3 | unit-start-one-shell | CH-MVHE44FJD8NV | #502 | db1223b | success (39542216867) | 1 | 16 min 3 s | accepted |
| 4 | merge-poll-30s | CH-MVHE44JZ54HR | #503 | 66c2e0e | success (39543581574) | 1 | 12 min 19 s | accepted |
| 5 | boundary-in-launch | EN-MVHE44OFXYJS | #504 | 4145a39 | success (39546617604) | 2 | 34 min 3 s | accepted |

Skipped, superseded or unfinished units: none. Every `unit-accepted` carries `ci: success`, the merge SHA above and
the `ci_attempts` in the Publications column; every `surface-check` has `outside: []`, including the empty one for
the ended first run. Unit 1's first run (`-0-1`) spent 29 min on the work and two red CI attempts before stopping;
its cycle above is the retry run's alone.

Non-unit pull requests merged during the stage: **#500** (BF-MVHJ9V8FTU6P, a managing session's test-only fix,
merged 03:21:06Z). This report's pull request is the only boundary PR.

## The turnaround reading per unit, by phase

`node chain/turnaround.mjs 2026-10-21-1-turnaround-0-2 --baseline tests/fixtures/turnaround-baseline-2026-10-20-2.json`
from the boundary worktree at 4145a39 (unit 1's command landed, so nothing was computed by hand). The first run,
`-0-1`, has no `unit-end` and so no transition row (`Mean of 0 transitions`). Each row is **one observation of the
loop that unit ran on, never a measured effect**.

Turnaround for 2026-10-21-1-turnaround-0-2 (seconds; means exclude unknown values and the last row).

A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start.

| Transition | PR | ci_ok | unit_end | agent_launched | agent_start | unit_start | A | A baseline | A difference | B | B baseline | B difference | C | C baseline | C difference | D | D baseline | D difference | total | total baseline | total difference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #499 | 2026-10-21T03:33:29Z | 2026-10-21T03:35:40Z | 2026-10-21T03:36:37Z | 2026-10-21T03:37:00Z | 2026-10-21T03:38:04Z | 131 | 107 | 24 | 57 | 56 | 1 | 23 | 25 | -2 | 64 | 58 | 6 | 275 | 246 | 29 |
| 2 to 3 | #501 | 2026-10-21T03:53:56Z | 2026-10-21T03:55:27Z | 2026-10-21T03:56:44Z | 2026-10-21T03:57:09Z | 2026-10-21T03:58:09Z | 91 | 107 | -16 | 77 | 56 | 21 | 25 | 25 | 0 | 60 | 58 | 2 | 253 | 246 | 7 |
| 3 to 4 | #502 | 2026-10-21T04:13:25Z | 2026-10-21T04:14:12Z | 2026-10-21T04:14:55Z | 2026-10-21T04:15:21Z | 2026-10-21T04:16:03Z | 47 | 107 | -60 | 43 | 56 | -13 | 26 | 25 | 1 | 42 | 58 | -16 | 158 | 246 | -88 |
| 4 to 5 | #503 | 2026-10-21T04:28:03Z | 2026-10-21T04:28:22Z | 2026-10-21T04:29:01Z | 2026-10-21T04:29:26Z | 2026-10-21T04:30:04Z | 19 | 107 | -88 | 39 | 56 | -17 | 25 | 25 | 0 | 38 | 58 | -20 | 121 | 246 | -125 |
| 5, last | #504 | 2026-10-21T05:02:49Z | 2026-10-21T05:04:07Z | unknown | unknown | unknown | 78 | 107 | -29 | unknown | 56 | unknown | unknown | 25 | unknown | unknown | 58 | unknown | unknown | 246 | unknown |
| Mean of 4 transitions |  |  |  |  |  |  | 72 | 107 | -35 | 54 | 56 | -2 | 25 | 25 | 0 | 51 | 58 | -7 | 202 | 246 | -44 |

| Transition | PR | handover_ready | agent_usage | unit_accepted | handover_complete | backlog_refreshed | run_ended | end_to_handover | end_to_handover baseline | end_to_handover difference | handover_to_usage | handover_to_usage baseline | handover_to_usage difference | usage_to_accepted | usage_to_accepted baseline | usage_to_accepted difference | accepted_to_launch | accepted_to_launch baseline | accepted_to_launch difference | start_to_ack | start_to_ack baseline | start_to_ack difference | ack_to_backlog | ack_to_backlog baseline | ack_to_backlog difference | backlog_to_unit | backlog_to_unit baseline | backlog_to_unit difference | end_to_run_ended | end_to_run_ended baseline | end_to_run_ended difference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #499 | 2026-10-21T03:36:04Z | 2026-10-21T03:36:09Z | 2026-10-21T03:36:21.972Z | 2026-10-21T03:37:03Z | 2026-10-21T03:38:04Z | unknown | 24 | 23 | 1 | 5 | 11 | -6 | 12 | 9 | 3 | 16 | 13 | 3 | 3 | 5 | -2 | 61 | 53 | 8 | 0 | 0 | 0 | unknown | 57 | unknown |
| 2 to 3 | #501 | 2026-10-21T03:56:11Z | 2026-10-21T03:56:17Z | 2026-10-21T03:56:28.877Z | 2026-10-21T03:57:15Z | 2026-10-21T03:58:08Z | unknown | 44 | 23 | 21 | 6 | 11 | -5 | 11 | 9 | 2 | 16 | 13 | 3 | 6 | 5 | 1 | 53 | 53 | 0 | 1 | 0 | 1 | unknown | 57 | unknown |
| 3 to 4 | #502 | 2026-10-21T04:14:13Z | 2026-10-21T04:14:27Z | 2026-10-21T04:14:37.585Z | 2026-10-21T04:15:26Z | 2026-10-21T04:16:03Z | unknown | 1 | 23 | -22 | 14 | 11 | 3 | 10 | 9 | 1 | 18 | 13 | 5 | 5 | 5 | 0 | 37 | 53 | -16 | 0 | 0 | 0 | unknown | 57 | unknown |
| 4 to 5 | #503 | 2026-10-21T04:28:23Z | 2026-10-21T04:28:37Z | 2026-10-21T04:28:44.822Z | 2026-10-21T04:29:32Z | 2026-10-21T04:30:04Z | unknown | 1 | 23 | -22 | 14 | 11 | 3 | 7 | 9 | -2 | 17 | 13 | 4 | 6 | 5 | 1 | 32 | 53 | -21 | 0 | 0 | 0 | unknown | 57 | unknown |
| 5, last | #504 | unknown | 2026-10-21T05:04:43Z | 2026-10-21T05:04:59.394Z | unknown | unknown | 2026-10-21T05:04:59.394Z | unknown | 23 | unknown | unknown | 11 | unknown | 16 | 9 | 7 | unknown | 13 | unknown | unknown | 5 | unknown | unknown | 53 | unknown | unknown | 0 | unknown | 52 | 57 | -5 |
| Mean of 4 transitions |  |  |  |  |  |  |  | 18 | 23 | -5 | 10 | 11 | -1 | 10 | 9 | 1 | 17 | 13 | 4 | 5 | 5 | 0 | 46 | 53 | -7 | 0 | 0 | 0 | 52 | 57 | -5 |

end_to_run_ended has its own last-row mean. Each phase is an observation, not a measured effect.

1 to 2: end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

2 to 3: end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

3 to 4: end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

4 to 5: end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

5, last: B: missing, invalid or out-of-order unit_end/agent_launched; C: missing, invalid or out-of-order agent_launched/agent_start; D: missing, invalid or out-of-order agent_start/unit_start; total: missing, invalid or out-of-order ci_ok/unit_start; end_to_handover: missing, invalid or out-of-order unit_end/handover_ready; handover_to_usage: missing, invalid or out-of-order handover_ready/agent_usage; accepted_to_launch: missing, invalid or out-of-order unit_accepted/agent_launched; start_to_ack: missing, invalid or out-of-order agent_start/handover_complete; ack_to_backlog: missing, invalid or out-of-order handover_complete/backlog_refreshed; backlog_to_unit: missing, invalid or out-of-order backlog_refreshed/unit_start.

### Which brief each agent read at launch

Briefs are read from the fast-forwarded main checkout at launch; merge times from GitHub.

| Agent | Launched | Briefs landed before launch | Phases it owns |
|---|---|---|---|
| unit 1 (retry) | 03:21:46Z | none | A, B-agent of 1→2 |
| unit 2 | 03:36:37Z | none (#501 merged 03:54:12Z) | C, D of 1→2; A, B-agent of 2→3 |
| unit 3 | 03:56:44Z | unit 2 (close-out) | C, D of 2→3; A, B-agent of 3→4 |
| unit 4 | 04:14:55Z | units 2, 3 (#502 merged 04:13:44Z) | C, D of 3→4; A, B-agent of 4→5 |
| unit 5 | 04:29:01Z | units 2, 3, 4 (#503 merged 04:28:16Z) | C, D of 4→5; A of 5, last |

Unit 5 changes the runtime (chain/run.mjs, launch-agent.sh) and SUPERVISOR.md; the running supervisor and the
installed copy kept the old launch, so no row of this stage reads it.

### Per phase, against the expected shape (stated in PROGRAM.md, never claimed)

- **1→2 (275 s) and 2→3 (253 s)** ran entirely on the old loop for the phases they own (2→3's C and D were read by
  unit 3 on unit 2's close-out brief, which does not change the start). Both sit above the 246 s mean; 1→2's A
  (131 s, final green `ci-ok` 03:33:29Z to `unit-end` 03:35:40Z) is the largest of the stage.
- **Unit 2 (close-out in one shell)**, observed in three close-outs: 3→4 A 47 s, B 43 s; 4→5 A 19 s, B 39 s; 5-last
  A 78 s. The agent's part of B (`unit-end` to `handover-ready`) fell from 23 s at baseline (24 s and 44 s in the two
  pre-change rows) to **1 s in both post-change transitions**: the handover turns are gone, as expected. B landed at
  39 to 43 s against the expected about 35 (the supervisor's turn stays until unit 5 is installed).
- **Unit 3 (unit start in one shell)**, observed in two starts: D 42 s (3→4) and 38 s (4→5) against 58 s baseline,
  and against the expected about 25. The sub-mark `ack_to_backlog` fell from 53 s to 37 s and 32 s; `backlog_to_unit`
  stayed 0.
- **Unit 4 (30-second merge poll)**, observed in one close-out without a successor: unit 5's A was 78 s against 107 s
  baseline and the expected about 25. 4→5's A of 19 s was read by unit 4 on unit 2's brief only (unit 4 launched before
  #503 merged), so the poll change itself has one observation, 78 s, and it did not reach the expected shape.
- **C** stayed 23 to 26 s throughout, as expected.
- **Totals:** 158 s (3→4) and 121 s (4→5) against 246 s, and against the expected about 110 s in-stage. Mean of the
  four transitions 202 s (A 72, B 54, C 25, D 51).
- **Unit 1's command:** observable, yes, in this report. **Unit 5:** no; the next program's report reads it, with
  this stage's rows as its baseline.

## CI publications per pull request, by cause

Checked against GitHub's `pull_request` runs (the collector's full publication lists) and each `unit-accepted`'s
`ci_attempts`; all agree. Cancellations: none.

| PR | Publications | Causes | ci_attempts recorded |
|---|---|---|---|
| #499 | 3 | first publication 39536084521 attempt 1 (red: macOS `kill EPERM`); flaky retry, attempt 2 of the same run (red again; the agent counted it as CI failure round 1, since standing decision 1 covers only the `ENOTEMPTY` signature); main integration 39538621095 merging #500 by boundary ruling (green) | 3 |
| #501 | 1 | first publication | 1 |
| #502 | 1 | first publication | 1 |
| #503 | 1 | first publication | 1 |
| #504 | 2 | first publication 39545500290 (red: tests/program-dry-launch.test.mjs process-count assertion on macOS and Ubuntu shard 1, a real defect in the new boundary subprocess); fix round 1, 39546617604 (green) | 2 |

No evidence-only or closure-only commit, and no provenance rejection. Standing decision 1 was not invoked by any unit:
the only flake seen had a signature it did not cover.

## The collector's table

`node tests/helpers/ci-evidence.mjs --last 25 --json` from the worktree (25 newest ordinary runs, 2026-10-20 12:52Z to
2026-10-21 04:54Z). The first unit's first pull request run is 39536084521 (02:59:39Z). Both cohorts are complete:
ten baseline runs created before it, seven program runs, all present with first-attempt verdicts. Listed apart, in
neither cohort: **39537382935** (#500, the managing session's fix, 412 s, success). Older runs in the window
(39425672285 to 39512761773) are outside both cohorts. Percentiles are the collector's nearest-rank.

### Baseline cohort: the ten ordinary runs before the first unit run

| Run | PR | Created (UTC) | First ci-ok (s) | Verdict | Last test job | Lead (s) | Attempts | Flaky red | Dependency delays >60s | Job-close delays >60s | Platforms (attempt 1) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 39524869401 | 498 | 2026-10-21T01:01:41Z | 423 | success | test (ubuntu-latest, 3) | 55 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): success |
| 39523272757 | 496 | 2026-10-21T00:45:50Z | 449 | success | test (ubuntu-latest, 1) | 52 | 1 | no | none | none | test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test-macos: success; test (ubuntu-latest, 1): success |
| 39523199586 | 495 | 2026-10-21T00:45:07Z | 367 | success | test (ubuntu-latest, 1) | 52 | 1 | no | none | none | test (ubuntu-latest, 3): success; test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success |
| 39521036010 | 494 | 2026-10-21T00:23:35Z | 389 | success | test-macos | 9 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): success |
| 39520316521 | 494 | 2026-10-21T00:16:26Z | 376 | failure | test-macos | 33 | 1 | republication | none | none | test-macos: failure; test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): failure; test (ubuntu-latest, 2): success |
| 39516302165 | 491 | 2026-10-20T23:38:08Z | 390 | success | test (ubuntu-latest, 2) | 12 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success |
| 39515663557 | 490 | 2026-10-20T23:32:18Z | 385 | success | test (ubuntu-latest, 2) | 13 | 1 | no | none | none | test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): success; test-macos: success |
| 39514873109 | 490 | 2026-10-20T23:25:04Z | 384 | failure | test (ubuntu-latest, 2) | 10 | 1 | republication | none | none | test (ubuntu-latest, 3): success; test-macos: failure; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success |
| 39514135637 | 489 | 2026-10-20T23:18:26Z | 406 | success | test-macos | 26 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success |
| 39514046687 | 488 | 2026-10-20T23:17:41Z | 382 | success | test-macos | 22 | 1 | no | none | none | test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success; test-macos: success |

10 ordinary runs; 10 known first-attempt verdicts; nearest-rank p50 385s; p90 423s; flaky reds 2; dependency delays 0; job-close delays 0.

Full PR publications (all pull_request runs, including skipped/cancelled runs outside the window):
PR #498: 39524869401 (1 attempts: 1; success); total 1 attempts.
PR #496: 39523272757 (1 attempts: 1; success); total 1 attempts.
PR #495: 39523199586 (1 attempts: 1; success); total 1 attempts.
PR #494: 39520316521 (1 attempts: 1; failure); 39521036010 (1 attempts: 1; success); total 2 attempts.
PR #491: 39516302165 (1 attempts: 1; success); total 1 attempts.
PR #490: 39514873109 (1 attempts: 1; failure); 39515663557 (1 attempts: 1; success); total 2 attempts.
PR #489: 39514135637 (1 attempts: 1; success); total 1 attempts.
PR #488: 39514046687 (1 attempts: 1; success); total 1 attempts.
10 attempts / 8 PRs = 1.25 attempts/PR (selected PRs, not a consecutive-PR release window).

### Program cohort: every ordinary run of the five units' pull requests

| Run | PR | Created (UTC) | First ci-ok (s) | Verdict | Last test job | Lead (s) | Attempts | Flaky red | Dependency delays >60s | Job-close delays >60s | Platforms (attempt 1) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 39546617604 | 504 | 2026-10-21T04:54:47Z | 482 | success | test (ubuntu-latest, 1) | 94 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 3): success |
| 39545500290 | 504 | 2026-10-21T04:42:22Z | 427 | failure | test (ubuntu-latest, 3) | 48 | 1 | no | none | none | test-macos: failure; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): failure; test (ubuntu-latest, 3): success |
| 39543581574 | 503 | 2026-10-21T04:21:26Z | 397 | success | test (ubuntu-latest, 2) | 25 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success |
| 39542216867 | 502 | 2026-10-21T04:06:37Z | 408 | success | test (ubuntu-latest, 2) | 26 | 1 | no | none | none | test (ubuntu-latest, 1): success; test (ubuntu-latest, 3): success; test-macos: success; test (ubuntu-latest, 2): success |
| 39540533609 | 501 | 2026-10-21T03:47:47Z | 369 | success | test-macos | 8 | 1 | no | none | none | test (ubuntu-latest, 2): success; test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 3): success |
| 39538621095 | 499 | 2026-10-21T03:26:54Z | 395 | success | test (ubuntu-latest, 2) | 22 | 1 | no | none | none | test (ubuntu-latest, 1): success; test-macos: success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success |
| 39536084521 | 499 | 2026-10-21T02:59:39Z | 410 | failure | test (ubuntu-latest, 2) | 7 | 2 | no | none | none | test-macos: failure; test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success |

7 ordinary runs; 7 known first-attempt verdicts; nearest-rank p50 408s; p90 482s; flaky reds 0; dependency delays 0; job-close delays 0.

Full PR publications (all pull_request runs, including skipped/cancelled runs outside the window):
PR #504: 39545500290 (1 attempts: 1; failure); 39546617604 (1 attempts: 1; success); total 2 attempts.
PR #503: 39543581574 (1 attempts: 1; success); total 1 attempts.
PR #502: 39542216867 (1 attempts: 1; success); total 1 attempts.
PR #501: 39540533609 (1 attempts: 1; success); total 1 attempts.
PR #499: 39536084521 (2 attempts: 1,2; failure); 39538621095 (1 attempts: 1; success); total 3 attempts.
8 attempts / 5 PRs = 1.60 attempts/PR (selected PRs, not a consecutive-PR release window).

Reading: the program cohort's first-attempt `ci-ok` p50 is 408 s and p90 482 s against the baseline's 385 s and
423 s, with no flaky red as the collector defines it (the #499 reds were rerun, not republished, and both attempts
failed, so the collector does not mark them) and no dependency-edge or job-close delay over 60 s in either cohort.
Seven runs is a small sample; unit 5's 482 s first green run is the p90.

## The attempts-per-PR reading since EN-MV9GSKJYWB8L

Cohort: accepted implementation units first published after the installed copy took EN-MV9GSKJYWB8L
(2026-10-20 10:25:52 UTC), dispatched or programmed, in merge order, with publications from GitHub's `pull_request`
runs (non-cancelled; cancellations 0):

| PR | Unit | Publications |
|---|---|---|
| #473 | T-MVG3L1VVIZOK, dispatched | 1 |
| #477–#482 | program 2026-10-20-2, units 1–6 | 1, 1, 1, 1, 1, 2 |
| #488 | BF-MVGR2SPCLPEO, dispatched | 1 |
| #489 | BF-MVGE7S0GG0PX, dispatched | 1 |
| #490 | BF-MVGQ727RULME, dispatched | 2 (first red a flake answered by republication, per the collector) |
| #494 | BF-MVGL13KIYLQA, dispatched | 2 (first red a flake answered by republication, per the collector) |
| #495 | BF-MVHCTCNLBYCZ, dispatched | 1 |
| #496 | BF-MVHBIAXJUL0X, dispatched | 1 |
| #499, #501–#504 | this stage, units 1–5 | 3, 1, 1, 1, 2 |

- At this program's minting: 12 publications over 10 units, 1.20 (#473, #477–#482, #488–#490), reproduced here.
  #494–#496 merged after that count was taken (00:30Z to 00:54Z) and before this stage; they belong to the cohort.
- **Whole cohort: 18 units, 24 publications, 1.33 per PR.**
- **Rolling window, the last ten accepted units (#489, #490, #494, #495, #496, #499, #501–#504): 15 publications,
  1.50 per PR raw**, above the 1.35 reversal threshold (docs/BATCH.md).
- Reconciled with each PR's causes: of the five publications beyond one per PR in that window, four answer flakes
  (#490 and #494 republications; #499's rerun and its main integration, both caused by the EPERM teardown flake that
  #496 introduced and #500 fixed) and one is a real fix round (#504). Without the flake publications the window
  reads 11 over 10, 1.10. `test-failure` stops in the window: one (unit 1's first run, the same flake).

Agent decision (2026-10-21, yolo): the stage-end session does not apply the 1.35 reversal rule on the raw 1.50
reading, and records the reading and its causes for the next program and the operator. Why: the rule's own text
says the raw ratio does not apply it automatically and asks for reconciliation with each PR's causes; four of the
five extra publications answer CI-side flakes that a local full suite would not have prevented (the EPERM
teardown failed only on the macOS runner, intermittently, and main passed it twice), and the one real fix round,
#504, was a defect in the unit's own change in tests/program-dry-launch.test.mjs, a file `orbit test affected`
selects for that change (the PR names it), so a local full suite adds no coverage there that the affected run lacks. Alternatives: restore the local full-suite
requirement in the unit and dispatch briefs now (rejected: that is unit work outside a boundary's role, and the
evidence says it would not have prevented any of the five); route the reading to the operator as a product question
(rejected: yolo decisions do not route to the operator, and the reading with its causes is recorded here and in the
pull request for review).

## Whether the stage ran unattended

From `stage-start` (02:44:41Z) to this report, the program log holds no `held`, `wake`, `released` or `intervention`
event. Its `boundary-*` events are boundaries 1 (stage start), 2 (the `test-failure` retry) and 3 (this stage-end),
each launched by the program. It holds one `health` event (retry, `test-failure`, 03:18:04Z), handled by boundary 2
without the operator. GitHub shows, in the interval, one non-unit pull request: **#500**, opened 03:13:24Z and
merged 03:21:06Z by a managing session (its body records that as an agent decision, not an operator action), and one
rerun, `gh run rerun 39536084521 --failed`, made by unit 1's agent. Boundary 2 waited for #500 to merge before
starting the retry and told the retry to integrate it.

**Criterion: no recorded operator action, operator attestation pending.** The record cannot show whether the
operator directed #500's managing session. It is met only when the operator confirms at review that they took no
other action in the interval (docs/PROGRAM.md, section 11), and the review should say whether #500, a managing
session's merge mid-stage, counts against it.

## Operator attestation (2026-10-21, recorded by the managing session)

Asked whether they took any Orbit action (merge, `wake`, lock removal, `orbit update` or manual git repair) between
`stage-start` (02:44:41Z) and `program-stop` (05:22:57Z), the operator answered: "I didn't take any action." #500 was
the managing session's own merge, made without the operator's direction, and recorded as such in its body. **The
unattended criterion is met:** no operator action in the interval, recorded or otherwise.

## Managing session's review (2026-10-21)

Two corrections to the attempts reading above, checked against the pull requests and their heads:

- **#494's second publication was a fix round, not a flake.** Its first head wrapped two `Agent decision` lines in
  the archived task file and failed the backlog lint (tests/backlog-cli.test.mjs, "Orbit's backlog is well formed")
  on Ubuntu shard 1 and macOS; the second head joined them. The collector's `republication` label for it is the
  misclassification BF-MVHEM41UU9V4 records (a backlog-only republication that is itself the fix).
- **#504's failing test was not selected at the head that failed.** At d213e5c the files the unit changed
  (chain/run.mjs, chain/dry-agent.mjs, chain/launch-agent.sh) mapped only to tests/run.test.mjs, and the extra map
  held no row for them; tests/program-dry-launch.test.mjs was selected only at the final head, because the fix round
  added chain/launch.mjs with its own row. Minted as BF-MVHO4JI2DONL.

**Corrected reconciliation of the rolling ten-unit window (15 publications, 1.50 raw):** of the five publications
beyond one per pull request, three answer flakes (#490's republication; #499's rerun and main integration, both the
EPERM teardown #496 introduced) and two are real fix rounds (#494, the backlog lint; #504, test selection), both of
which a local full suite would have caught and both gaps in the affected-test loop with tasks (BF-MVHEJBKQ2JWQ,
BF-MVHO4JI2DONL). Without the flake publications the window reads 12 over 10, **1.20**, not 1.10. The first ten
accepted units after the installed copy took EN-MV9GSKJYWB8L, the window the release named, read 1.20 and passed.
The decision not to reverse stands, for these reasons rather than the boundary's: the two fix rounds cost about ten
minutes each against nine to fifteen minutes of local full suite on every unit, and both gaps are closable.

## Boundary holds and their cause

- **Admission hold, 02:44:42Z to 02:44:54Z (12 s):** `headroom-cpu` (CPU 5 % idle at the first reading, 82 % at the
  recheck). This makes the stage not `clean` under docs/PROGRAM.md section 8.2.
- **The retry wait, 03:15:58Z to 03:21:46Z (about 6 min):** run `-0-1` ended `test-failure`; boundary 2 verified the
  cause (#499 does not touch tests/ops-ui.test.mjs; `endGroups` from #496 rethrows EPERM), logged the playbook's
  `retry`, logged a run `decision` ruling that the retry merges origin/main with #500 as a main integration, not a fix
  round, waited for #500 to merge (03:21:06Z) and started `-0-2`.
- No `held` event, freeze, route or skip.
- **BF-MVHBIAXJUL0X / EPERM note:** BF-MVHBIAXJUL0X is closed (#496). The EPERM signature (run 39536084521, jobs
  119013000666 and 119015311379, `tests/ops-ui.test.mjs:212` `signal` via `endGroups` line 215, teardown line 226,
  cases at lines 983, 1293 and 2271) is recorded in #500 and BF-MVHJ9V8FTU6P, which is closed. No note is added to an
  open task: BF-MVGE7RU9ONX8 is a different defect (PTY PID reuse). BF-MVFC51PRDC2J: no occurrence this stage.

## Tasks

- Closed by accepted units, actuals filled at stage-end with `ops/backlog_cli.mjs done <id> --run
  2026-10-21-1-turnaround-0-2 --unit <n>`: EN-MVHE446NTQ2U (1), CH-MVHE44B5PLFQ (2), CH-MVHE44FJD8NV (3),
  CH-MVHE44JZ54HR (4), EN-MVHE44OFXYJS (5).
- Routed, transferred, found or minted by the program: none.

## Cost and time against appetite

- Appetite share: budget_usd 60 × 5 stage units / 5 program units = USD 60.
- Recorded cost: supervisors USD 1.53 (0.49 + 1.04); boundaries 1 and 2 USD 1.20 (0.56 + 0.64); this stage-end
  boundary about USD 2 at the time of writing (its final figure is in REPORT.md). Units ran on Codex `gpt-6.1-sol`,
  token-only (`cost_usd` null): 6 launches, 993,385 input, 55,952,640 cache-read and 201,364 output tokens. Known
  spend is about USD 4.7, 8 % of the share; the agents' dollar cost is unknown, so the variance is stated in tokens,
  not dollars.
- Time: `stage-start` 02:44:41Z to the last `run-ended` 05:04:59Z, 2 h 20 min against `wall_clock_hours` 24. Of it,
  about 31 min went to the first run's stop and the retry wait.

## Metrics (section 11)

`orbit chain program status 2026-10-21-1 --json`, stage `turnaround`: accepted units 5; first-pass share 0.8; retries
1; skipped units 0; surface mismatches 0; conflicts 0; escalations none; plan churn 0 attempted; interventions
recorded 0; messages 0; cache rate 0.98; usage coverage 2 of 2 runs, 5 of 6 launches (run `-0-1`'s agent recorded
tokens without a `unit-end`); cycle times 735, 1043, 963, 739 and 2043 s; cost per accepted unit USD 0.31 (known
costs only).

## Decisions and rejected alternatives

- Boundary 2 (2026-10-21): the retry waits for #500 and merges origin/main as a main integration rather than taking a
  rerun or a fix round, and later units treat the same EPERM red the same way. Alternatives: start the retry at once
  and let the agent rerun (rejected: the flake was intermittent, so a green rerun would leave the defect in the head
  and spend another attempt); extend standing decision 1 to EPERM (rejected: a program never widens its standing
  decisions).
- The attempts-per-PR decision above.
- `clean: false` recorded on `stage-end` for the admission hold, though it lasted 12 s.

## Open risks and questions

- **Unit 4's poll** has one observation (78 s, unit 5's A), well above the expected about 25 s. The next program's
  report is the second reading; if it stays high, the 30-second poll is not what bounds phase A.
- **Unit 3's start** came in at 38 to 42 s, not the expected about 25 s; `ack_to_backlog` is still 32 to 37 s.
- **The rolling attempts-per-PR window is at 1.50 raw.** Another flake-driven publication in the next ten units keeps
  it above 1.35; the reconciliation above should be repeated, not assumed.
- **Unit 5 is unobserved** until the operator runs `orbit update` at an idle point (installed copy 11 commits behind
  origin/main at this boundary's launch).

## Dependencies changed

None in the backlog map. AGENT.md was changed in turn by units 2, 3 and 4, each from the merged base; no conflict.

## Next

The stage was the program's only one. After this report lands: `orbit chain program report`, then settle. Operator
update point: `orbit update` at an idle point, so the next program's boundaries and supervisors read unit 5 and the
turnaround brief line.

## Intake

- critical: none.
- minted-not-admitted: none.
- found-held: none.
- operator-minted: **BF-MVHJ9V8FTU6P** (tests/ops-ui.test.mjs zshFixture teardown throws EPERM on macOS while a
  killed process group is being reaped), origin operator, minted and closed in #500 by a managing session; not
  admitted to the program.
- claimed-blocking-but-rejected: none.

## Intake

### critical

- none

### minted-not-admitted

- none

### found-held

- none

### operator-minted

- BF-MVHJ9V8FTU6P — tests/ops-ui.test.mjs zshFixture teardown throws EPERM on macOS while a killed process group is being reaped

### claimed-blocking-but-rejected

- none
