# Program 2026-10-21-2, stage `affected-loop`: end-stage report

Stage outcome asked for: seven units land one after another. This report reads each unit's run against the
collector's baseline cohort, restates the rolling attempts-per-PR window with this stage's units, prints the
turnaround reading against program 2026-10-20-2's baseline, and says which selection changes were live in-stage
and what waits for `orbit update`. Result: **seven of seven units accepted** in one run,
`2026-10-21-2-affected-loop-0-1`, which ended `plan-complete`. Eight CI publications for seven pull requests: one
fix round (#530), no flaky red, no rerun. No health episode, hold, re-plan, route or skip. Twelve found items from
four units were reconciled to twelve mint slots, which minted eleven tasks into intake; none was admitted.

## Units

| Unit | Id | Task | PR | Merge | CI (ci-ok) | Publications | Cycle | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | launch-wrapper-rows | BF-MVHQWA9652XJ | #527 | c3910aa | success (39583846872) | 1 | 20 min 27 s | accepted |
| 2 | docs-test-rows-and-guard | T-MVHB6MHIH3OW | #530 | 75407c1 | success (39587118998) | 2 | 26 min 3 s | accepted |
| 3 | docs-selection | BF-MVHPZWXCYKXP | #533 | 3773f2c | success (39589696543) | 1 | 19 min 27 s | accepted |
| 4 | pty-teardown-eperm | BF-MVGE7RU9ONX8 | #535 | e94d3f0 | success (39592339946) | 1 | 13 min 59 s | accepted |
| 5 | zsh-runs-tracked | BF-MVHDYJIS5B1X | #538 | 53b8d5f | success (39594439564) | 1 | 17 min 9 s | accepted |
| 6 | stubs-survive-resource | BF-MVHDYJN6V8F4 | #539 | 4be4b71 | success (39596851132) | 1 | 17 min 44 s | accepted |
| 7 | extra-map-merge-friendly | CH-MVHVEQ9A9D2D | #541 | 13215cd | success (39599762683) | 1 | 19 min 8 s | accepted |

Skipped, superseded or unfinished units: none. Every `unit-accepted` carries `ci: success`, the merge SHA above and
the `ci_attempts` in the Publications column. Every `surface-check` has `outside: []`. Each pull request body
carries the final-ci marker with the run id and head SHA above. Unit 6 ran in unit 5's agent session: unit 5 ended
with nothing found, at 11.6 % context, so the agent continued with no new launch. That makes six agent launches
for seven units.

Non-unit pull requests merged during the stage:
- **#529** and **#532** (branch `chore/program-2026-10-21-1`: the throughput plan doc and its five tasks) and
  **#536** (program 2026-10-21-3's plan), from other planning sessions.
- **#528, #531, #534, #537, #540**: this program's boundary mint PRs, backlog-only.

## CI publications per pull request, by cause

Checked against GitHub's `pull_request` runs (the collector's full publication lists) and each `unit-accepted`'s
`ci_attempts`; all agree. Cancellations: none.

| PR | Publications | Causes (from the body's CI attempts list) | ci_attempts recorded |
|---|---|---|---|
| #527 | 1 | first 39583846872 (green) | 1 |
| #530 | 2 | first 39585905179 (red: Ubuntu shard 1 and macOS, `the prototype is manual only` in tests/jev-retrieval.test.mjs, because the unit's new extra-map rows named the jev experiment); fix round 39587118998 (green) | 2 |
| #533 | 1 | first 39589696543 (green) | 1 |
| #535 | 1 | first 39592339946 (green) | 1 |
| #538 | 1 | first 39594439564 (green) | 1 |
| #539 | 1 | first 39596851132 (green) | 1 |
| #541 | 1 | first 39599762683 (green) | 1 |

No flaky retry, evidence or closure commit, main integration or provenance rejection. **Standing decision 1 was not
invoked:** no unit reran a job, and neither BF-MVFC51PRDC2J's nor BF-MVHBIAXJUL0X's signature appeared, so neither
task gets a note.

**#530's fix round was a selection gap.** At its first head, `orbit test affected` did not select
tests/jev-retrieval.test.mjs for a change that names the experiment. That test reads every tracked file's text. A
local full suite would have caught it. It is minted as T-MVHZZWJZPAE1.

## The CI configuration check

`gh pr diff <pr> --name-only` for all seven pull requests: no path under `.github/` and not
tests/helpers/ci-shard.mjs. The program cohort is one configuration throughout.

## The collector's table

`node tests/helpers/ci-evidence.mjs --last 30 --json` from the boundary worktree at 13215cd (#523's collector):
the 30 newest ordinary runs, 2026-10-21 06:3x to 12:27Z. The first unit's first pull request run is 39583846872
(10:20:17Z). Both cohorts are complete. Listed apart, in neither cohort, are ordinary runs of other sessions'
pull requests created during the stage: **39585120670** (#529, failure) and **39586159120** (#529, success),
**39589293534** (#532, success) and **39592548111** (#536, success). The boundary mint PRs are backlog-only and
are not ordinary runs. Percentiles are the collector's nearest-rank.

### Baseline cohort: the ten ordinary runs before the first unit run

| Run | PR | Created (UTC) | First ci-ok (s) | Verdict | Last test job | Lead (s) | Attempts | Flaky red | Dependency delays >60s | Job-close delays >60s | Platforms (attempt 1) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 39577300424 | 526 | 2026-10-21T09:29:03Z | 398 | success | test (ubuntu-latest, 3) | 26 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): success |
| 39569157053 | 524 | 2026-10-21T08:25:30Z | 437 | success | test (ubuntu-latest, 2) | 38 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success |
| 39564728086 | 523 | 2026-10-21T07:49:39Z | 448 | success | test (ubuntu-latest, 2) | 48 | 1 | no | none | none | test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success; test-macos: success; test (ubuntu-latest, 3): success |
| 39562618615 | 522 | 2026-10-21T07:31:47Z | 422 | success | test (ubuntu-latest, 2) | 30 | 1 | no | none | none | test (ubuntu-latest, 3): success; test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success |
| 39561387400 | 521 | 2026-10-21T07:21:20Z | 441 | success | test (ubuntu-latest, 2) | 45 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success |
| 39561051798 | 517 | 2026-10-21T07:18:24Z | 405 | success | test-macos | 22 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success |
| 39559749671 | 517 | 2026-10-21T07:06:53Z | 410 | success | test (ubuntu-latest, 3) | 25 | 1 | no | none | none | test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success; test-macos: success |
| 39559550052 | 520 | 2026-10-21T07:05:09Z | 399 | success | test (ubuntu-latest, 1) | 15 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success |
| 39559232529 | 516 | 2026-10-21T07:02:19Z | 429 | success | test (ubuntu-latest, 2) | 28 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success |
| 39559078652 | 518 | 2026-10-21T07:00:58Z | 431 | success | test (ubuntu-latest, 2) | 16 | 1 | no | none | none | test (ubuntu-latest, 3): success; test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 2): success |

10 ordinary runs; 10 known first-attempt verdicts; nearest-rank p50 422 s; p90 441 s; flaky reds 0; dependency delays 0; job-close delays 0.

### Program cohort: every ordinary run of the seven units' pull requests

| Run | PR | Created (UTC) | First ci-ok (s) | Verdict | Last test job | Lead (s) | Attempts | Flaky red | Dependency delays >60s | Job-close delays >60s | Platforms (attempt 1) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 39599762683 | 541 | 2026-10-21T12:27:40Z | 405 | success | test-macos | 5 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 1): success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success |
| 39596851132 | 539 | 2026-10-21T12:05:27Z | 488 | success | test (ubuntu-latest, 1) | 38 | 1 | no | none | none | test (ubuntu-latest, 2): success; test-macos: success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success |
| 39594439564 | 538 | 2026-10-21T11:46:25Z | 487 | success | test (ubuntu-latest, 1) | 97 | 1 | no | none | none | test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success; test-macos: success |
| 39592339946 | 535 | 2026-10-21T11:29:34Z | 434 | success | test (ubuntu-latest, 2) | 36 | 1 | no | none | none | test (ubuntu-latest, 1): success; test (ubuntu-latest, 3): success; test-macos: success; test (ubuntu-latest, 2): success |
| 39589696543 | 533 | 2026-10-21T11:08:09Z | 448 | success | test (ubuntu-latest, 2) | 56 | 1 | no | none | none | test (ubuntu-latest, 1): success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test-macos: success |
| 39587118998 | 530 | 2026-10-21T10:47:09Z | 426 | success | test (ubuntu-latest, 2) | 51 | 1 | no | none | none | test (ubuntu-latest, 1): success; test-macos: success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success |
| 39585905179 | 530 | 2026-10-21T10:37:10Z | 445 | failure | test (ubuntu-latest, 2) | 46 | 1 | no | none | none | test-macos: failure; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): failure; test (ubuntu-latest, 3): success |
| 39583846872 | 527 | 2026-10-21T10:20:17Z | 396 | success | test (ubuntu-latest, 2) | 42 | 1 | no | none | none | test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 1): success; test-macos: success |

8 ordinary runs; 8 known first-attempt verdicts; nearest-rank p50 434 s; p90 488 s; flaky reds 0; dependency delays 0; job-close delays 0.
8 attempts / 7 PRs = 1.14 attempts/PR.

### Other ordinary runs during the stage

| Run | PR | Created (UTC) | First ci-ok (s) | Verdict | Last test job | Lead (s) | Attempts | Flaky red | Dependency delays >60s | Job-close delays >60s | Platforms (attempt 1) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 39592548111 | 536 | 2026-10-21T11:31:11Z | 449 | success | test (ubuntu-latest, 2) | 62 | 1 | no | none | none | test-macos: success; test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): success |
| 39589293534 | 532 | 2026-10-21T11:04:56Z | 411 | success | test (ubuntu-latest, 3) | 30 | 1 | no | none | none | test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test (ubuntu-latest, 1): success; test-macos: success |
| 39586159120 | 529 | 2026-10-21T10:39:17Z | 431 | success | test (ubuntu-latest, 2) | 44 | 1 | no | none | none | test (ubuntu-latest, 3): success; test (ubuntu-latest, 2): success; test-macos: success; test (ubuntu-latest, 1): success |
| 39585120670 | 529 | 2026-10-21T10:30:44Z | 428 | failure | test (ubuntu-latest, 2) | 34 | 1 | no | none | none | test (ubuntu-latest, 2): success; test (ubuntu-latest, 3): failure; test-macos: failure; test (ubuntu-latest, 1): success |

The #529 red (39585120670, Ubuntu shard 3 and macOS) is another session's and outside both cohorts.

Reading: the program cohort's first-attempt `ci-ok` p50 is 434 s and p90 488 s, against the baseline's 422 s and
441 s. There is no flaky red, unverified republication, or dependency-edge or job-close delay over 60 s in either
cohort. The p90 is #539's 488 s and #538's 487 s, both with a long last Ubuntu shard 1 (lead 38 s and 97 s); units
5 and 6 added fixture work to tests/ops-ui.test.mjs. Eight runs is a small sample.

## The rolling attempts-per-PR window

The window is the ten most recently accepted implementation units, dispatched or programmed, in merge order, with
publications from GitHub's `pull_request` runs. Cancellations: none.

| PR | Unit | Publications |
|---|---|---|
| #522 | EN-MVHOHDKWVPVD, managing session | 1 |
| #523 | BF-MVHEM41UU9V4, managing session | 1 |
| #524 | RS-MVHOHDPSJ53A, managing session | 1 |
| #527, #530, #533, #535, #538, #539, #541 | this stage, units 1 to 7 | 1, 2, 1, 1, 1, 1, 1 |

- **Window with this stage in it: 11 publications over 10 units, 1.10 raw.** The one extra publication is #530's
  fix round, a gap in the affected-test loop (above). There are no flake publications, so the count without them
  is also 11 over 10, 1.10. **The 1.35 rule does not read reversed on either count.**
- **The planning figure was stale.** The program file's "15 over 10 (1.50) at planning" restates program
  2026-10-21-1's window (#489 to #504). Fourteen implementation units (#511 to #524) merged after that and before
  planning. The window at planning was #515 to #524: 12 publications over 10, 1.20. The two extras are #516's and
  #517's second publications. Both followed a green first run and state no cause, so neither is a fix round or a
  flake. The comparison that holds is **1.20 at planning, 1.10 now**.
- Taking the three pre-stage units from dispatched branches only (#518, #516, #520; the `manager-*` PRs left out)
  gives 12 over 10, 1.20. Either way the window is under 1.35.
- The fix-round term: this stage had one fix round (#530, the jev-retrieval selection gap), against two in
  2026-10-21-1's window (#494, #504). That is what the record shows, not a measured effect of units 1 to 3. Nothing
  is attributed to units 4 to 6.
- `test-failure` stops in the window: none.

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-21-2-affected-loop-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at 13215cd.

Each row is one observation of the loop the installed copy ran: the five p9-turnaround changes, together for the
first time, here on a Claude engine. The baseline is a Codex run. Nothing is attributed to the engine or the
changes beyond the per-phase numbers.

Turnaround for 2026-10-21-2-affected-loop-0-1 (seconds; means exclude unknown values and the last row).

A: ci-ok → unit-end; B: unit-end → successor launch; C: launch → agent-start; D: agent-start → unit-start.

| Transition | PR | ci_ok | unit_end | agent_launched | agent_start | unit_start | A | A baseline | A difference | B | B baseline | B difference | C | C baseline | C difference | D | D baseline | D difference | total | total baseline | total difference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #527 | 2026-10-21T10:26:53Z | 2026-10-21T10:27:43Z | 2026-10-21T10:28:15Z | 2026-10-21T10:28:30Z | 2026-10-21T10:29:41Z | 50 | 107 | -57 | 32 | 56 | -24 | 15 | 25 | -10 | 71 | 58 | 13 | 168 | 246 | -78 |
| 2 to 3 | #530 | 2026-10-21T10:54:15Z | 2026-10-21T10:55:44Z | 2026-10-21T10:56:21Z | 2026-10-21T10:56:35Z | 2026-10-21T10:57:36Z | 89 | 107 | -18 | 37 | 56 | -19 | 14 | 25 | -11 | 61 | 58 | 3 | 201 | 246 | -45 |
| 3 to 4 | #533 | 2026-10-21T11:15:37Z | 2026-10-21T11:17:03Z | 2026-10-21T11:21:36Z | 2026-10-21T11:21:49Z | 2026-10-21T11:24:01Z | 86 | 107 | -21 | 273 | 56 | 217 | 13 | 25 | -12 | 132 | 58 | 74 | 504 | 246 | 258 |
| 4 to 5 | #535 | 2026-10-21T11:36:48Z | 2026-10-21T11:38:00Z | 2026-10-21T11:38:31Z | 2026-10-21T11:38:50Z | 2026-10-21T11:39:21Z | 72 | 107 | -35 | 31 | 56 | -25 | 19 | 25 | -6 | 31 | 58 | -27 | 153 | 246 | -93 |
| 5 to 6 | #538 | 2026-10-21T11:54:32Z | 2026-10-21T11:56:30Z | unknown | unknown | 2026-10-21T11:56:55Z | 118 | 107 | 11 | unknown | 56 | unknown | unknown | 25 | unknown | unknown | 58 | unknown | 143 | 246 | -103 |
| 6 to 7 | #539 | 2026-10-21T12:13:35Z | 2026-10-21T12:14:39Z | 2026-10-21T12:15:19Z | 2026-10-21T12:15:43Z | 2026-10-21T12:16:14Z | 64 | 107 | -43 | 40 | 56 | -16 | 24 | 25 | -1 | 31 | 58 | -27 | 159 | 246 | -87 |
| 7, last | #541 | 2026-10-21T12:34:25Z | 2026-10-21T12:35:22Z | unknown | unknown | unknown | 57 | 107 | -50 | unknown | 56 | unknown | unknown | 25 | unknown | unknown | 58 | unknown | unknown | 246 | unknown |
| Mean of 6 transitions |  |  |  |  |  |  | 80 | 107 | -27 | 83 | 56 | 27 | 17 | 25 | -8 | 65 | 58 | 7 | 221 | 246 | -25 |

| Transition | PR | handover_ready | agent_usage | unit_accepted | handover_complete | backlog_refreshed | run_ended | end_to_handover | end_to_handover baseline | end_to_handover difference | handover_to_usage | handover_to_usage baseline | handover_to_usage difference | usage_to_accepted | usage_to_accepted baseline | usage_to_accepted difference | accepted_to_launch | accepted_to_launch baseline | accepted_to_launch difference | start_to_ack | start_to_ack baseline | start_to_ack difference | ack_to_backlog | ack_to_backlog baseline | ack_to_backlog difference | backlog_to_unit | backlog_to_unit baseline | backlog_to_unit difference | end_to_run_ended | end_to_run_ended baseline | end_to_run_ended difference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 to 2 | #527 | 2026-10-21T10:27:44Z | 2026-10-21T10:27:55Z | 2026-10-21T10:28:10.063Z | 2026-10-21T10:29:23Z | 2026-10-21T10:29:40Z | unknown | 1 | 23 | -22 | 11 | 11 | 0 | 15 | 9 | 6 | 5 | 13 | -8 | 53 | 5 | 48 | 17 | 53 | -36 | 1 | 0 | 1 | unknown | 57 | unknown |
| 2 to 3 | #530 | 2026-10-21T10:55:45Z | 2026-10-21T10:56:01Z | 2026-10-21T10:56:16.507Z | 2026-10-21T10:57:29Z | 2026-10-21T10:57:36Z | unknown | 1 | 23 | -22 | 16 | 11 | 5 | 15 | 9 | 6 | 5 | 13 | -8 | 54 | 5 | 49 | 7 | 53 | -46 | 0 | 0 | 0 | unknown | 57 | unknown |
| 3 to 4 | #533 | 2026-10-21T11:17:04Z | 2026-10-21T11:17:17Z | 2026-10-21T11:21:30.786Z | 2026-10-21T11:22:41Z | 2026-10-21T11:24:01Z | unknown | 1 | 23 | -22 | 13 | 11 | 2 | 253 | 9 | 244 | 6 | 13 | -7 | 52 | 5 | 47 | 80 | 53 | 27 | 0 | 0 | 0 | unknown | 57 | unknown |
| 4 to 5 | #535 | 2026-10-21T11:38:01Z | 2026-10-21T11:38:09Z | 2026-10-21T11:38:26.006Z | 2026-10-21T11:39:36Z | 2026-10-21T11:39:21Z | unknown | 1 | 23 | -22 | 8 | 11 | -3 | 17 | 9 | 8 | 5 | 13 | -8 | 46 | 5 | 41 | unknown | 53 | unknown | 0 | 0 | 0 | unknown | 57 | unknown |
| 5 to 6 | #538 | unknown | 2026-10-21T12:14:53Z | 2026-10-21T12:15:10.673Z | unknown | 2026-10-21T11:56:55Z | unknown | unknown | 23 | unknown | unknown | 11 | unknown | 17 | 9 | 8 | unknown | 13 | unknown | unknown | 5 | unknown | unknown | 53 | unknown | 0 | 0 | 0 | unknown | 57 | unknown |
| 6 to 7 | #539 | 2026-10-21T12:14:40Z | 2026-10-21T12:14:53Z | 2026-10-21T12:15:10.673Z | 2026-10-21T12:16:25Z | 2026-10-21T12:16:14Z | unknown | 1 | 23 | -22 | 13 | 11 | 2 | 17 | 9 | 8 | 9 | 13 | -4 | 42 | 5 | 37 | unknown | 53 | unknown | 0 | 0 | 0 | unknown | 57 | unknown |
| 7, last | #541 | unknown | unknown | 2026-10-21T12:35:43.769Z | unknown | unknown | 2026-10-21T12:35:43.769Z | unknown | 23 | unknown | unknown | 11 | unknown | unknown | 9 | unknown | unknown | 13 | unknown | unknown | 5 | unknown | unknown | 53 | unknown | unknown | 0 | unknown | 21 | 57 | -36 |
| Mean of 6 transitions |  |  |  |  |  |  |  | 1 | 23 | -22 | 12 | 11 | 1 | 56 | 9 | 47 | 6 | 13 | -7 | 49 | 5 | 44 | 35 | 53 | -18 | 0 | 0 | 0 | 21 | 57 | -36 |

end_to_run_ended has its own last-row mean. Each phase is an observation, not a measured effect.

1 to 2: end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

2 to 3: end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

3 to 4: end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

4 to 5: ack_to_backlog: missing, invalid or out-of-order handover_complete/backlog_refreshed; end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

5 to 6: B: missing, invalid or out-of-order unit_end/agent_launched; C: missing, invalid or out-of-order agent_launched/agent_start; D: missing, invalid or out-of-order agent_start/unit_start; end_to_handover: missing, invalid or out-of-order unit_end/handover_ready; handover_to_usage: missing, invalid or out-of-order handover_ready/agent_usage; accepted_to_launch: missing, invalid or out-of-order unit_accepted/agent_launched; start_to_ack: missing, invalid or out-of-order agent_start/handover_complete; ack_to_backlog: missing, invalid or out-of-order handover_complete/backlog_refreshed; end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

6 to 7: ack_to_backlog: missing, invalid or out-of-order handover_complete/backlog_refreshed; end_to_run_ended: missing, invalid or out-of-order unit_end/run_ended.

7, last: B: missing, invalid or out-of-order unit_end/agent_launched; C: missing, invalid or out-of-order agent_launched/agent_start; D: missing, invalid or out-of-order agent_start/unit_start; total: missing, invalid or out-of-order ci_ok/unit_start; end_to_handover: missing, invalid or out-of-order unit_end/handover_ready; handover_to_usage: missing, invalid or out-of-order handover_ready/agent_usage; usage_to_accepted: missing, invalid or out-of-order agent_usage/unit_accepted; accepted_to_launch: missing, invalid or out-of-order unit_accepted/agent_launched; start_to_ack: missing, invalid or out-of-order agent_start/handover_complete; ack_to_backlog: missing, invalid or out-of-order handover_complete/backlog_refreshed; backlog_to_unit: missing, invalid or out-of-order backlog_refreshed/unit_start.

### Reading the rows

- **The installed copy.** It fast-forwarded from cc922c5 to 8d3ec8a (#526) at 10:04:39Z, 69 s before
  `stage-start`. #526 changed only backlog/ and batches/, so the runtime was the planned one throughout. No
  `orbit update` ran during the stage.
- **A (ci-ok → unit-end):** 50, 89, 86, 72, 118, 64 and 57 s, mean 80 s over six transitions against 107 s
  baseline. These are the second and later readings of unit 4's 30-second poll from program 2026-10-21-1, which
  read 78 s once. Six of the seven are at or under 89 s; 5→6's 118 s is the outlier. None reaches the expected
  shape of about 25 s, so the poll does not bound phase A.
- **B (unit-end → successor launch):** 32, 37, 40 and 31 s in the four ordinary transitions. The agent's part
  (`end_to_handover`) is 1 s in every one: the one-shell close-out held.
  - **3→4 B is 273 s.** After `agent-usage` (11:17:17Z), acceptance and launch waited until 11:21:30Z. The
    supervisor's report records a load hold before unit 4: the forecast flagged a CPU crossing from a short-lived
    `ccusage statusline` process. Once it exited, `orbit load check` passed and the supervisor launched. This is
    not a program `held` event.
  - **5→6 B, C and D are unknown by design:** the same agent continued in-session, so there is no launch.
- **C (launch → agent-start):** 13 to 24 s, mean 17 s against 25 s.
- **D (agent-start → unit-start):** 71, 61, 132, 31 and 31 s, mean 65 s against 58 s.
  - `start_to_ack` is 42 to 54 s against 5 s at baseline. On a Claude engine the agent spends its first turn reading
    the brief before the ack.
  - `ack_to_backlog` fell to 17 and 7 s in 1→2 and 2→3. It was 80 s in 3→4, with the load check.
  - In 4→5 and 6→7 the agent refreshed the backlog before it acked, so those rows read unknown.
  - Unit 3's one-shell start from 2026-10-21-1, which read 38 to 42 s there, reads 31 s twice here.
- **Totals:** 168, 201, 504, 153, 143 and 159 s. The mean of six is 221 s against 246 s; without the 3→4 load hold
  it is 165 s.
- **The boundary inside the launch (#504):** observed for the first time, in five discovery boundaries. Each
  logged `boundary-considered` 17 to 68 s after its `boundary-pending`. Each successor's first gate waited for it,
  and every successor started (unit_start rows above).

## Which selection changes were live in-stage

From the pull request bodies' first paragraphs:

- **Unit 1 (#527):** live from its merge. It added rows in the current single-file form, and nothing under ops/
  changed. The installed `orbit test affected` on a `chain/launch.mjs` edit selected chain-isolation, chain-usage,
  design-map-study, program-dry-launch, program, ready and run.
- **Unit 2 (#530):** live from its merge. It added rows in the current form plus a test-side guard; no reader
  change.
- **Unit 3 (#533):** live from its merge, from rows alone (57 doc and brief rows). Nothing under ops/ changed, so
  no part of the docs selection waits for `orbit update`. The installed reader selected eight tests for a
  docs/BATCH.md change, where main had selected none.
- **Unit 7 (#541):** changed the form and ops/test_affected.mjs. The installed reader at 8d3ec8a keeps selecting
  every extra row, because the single file is kept frozen beside the new `tests/fixtures/review-coverage-extra/`
  directory: 126 rows, 0 mismatches. The unit proved this with the installed `orbit test affected` from its
  worktree.
- **Update point:** a row added to the directory after #541 reaches an agent's `orbit test affected` only after
  the operator's `orbit update`. Until then the installed reader sees only the frozen file. The operator should
  update at an idle point after this program. The frozen file's removal waits for that update on every machine
  (T-MVI3JWIGDX6E, BLOCKED).
- **Unit 6 (#539):** its ops/agents.zsh change is live for the fixture's own `ops`, and inert in the operator's
  shell until the same update.

## Whether the stage ran unattended

From `stage-start` (10:05:48Z) to this report, the program log has:
- **No** `held`, `released`, `wake`, `health`, `intervention`, `start-refused` or `replan` event.
- Three `admission` events, all `admit`.
- Six `boundary-launched` events, each started by the program for a `boundary-pending` or this stage-end:
  leases 1 to 5 for found work after units 1, 2, 3, 4 and 6, and lease 6 for this report.

All five discovery boundaries ran in this session without the operator. Each minted into intake through a
backlog-only PR it merged itself, under yolo rule 4.

GitHub shows three non-unit pull requests from other sessions merged in the interval: #529, #532 and #536. These
are planning work for the next programs, not this program's. Nothing in the record says the operator merged
anything in this interval. No rerun was made by anyone.

**Criterion: no recorded operator action, operator attestation pending.** It is met only when the operator
confirms at review that they took no Orbit action between `stage-start` and `program-stop` (docs/PROGRAM.md,
section 11). The review should also say whether the other sessions' #529, #532 and #536 count against it.

## Boundary holds and their cause

- **No program `held` event, freeze, route or skip.** All seven units were accepted mechanically, with the merge SHA
  and CI verdict.
- **The supervisor's load wait before unit 4, about 4 min 13 s (11:17:17Z to 11:21:30Z):** a CPU crossing from a
  short-lived `ccusage statusline` process. It cleared on recheck with no intervention.
- **The five discovery boundaries:** each logged `boundary-considered` within 17 to 68 s and froze nothing. The
  successor gate waited for that ruling, not for the mint pull requests.
- **BF-MVFC51PRDC2J / BF-MVHBIAXJUL0X:** no occurrence this stage, no note.

## Tasks

- **Closed by accepted units.** Actuals were filled at stage-end with `ops/backlog_cli.mjs done <id> --run
  2026-10-21-2-affected-loop-0-1 --unit <n>`, in this pull request: BF-MVHQWA9652XJ (1), T-MVHB6MHIH3OW (2),
  BF-MVHPZWXCYKXP (3), BF-MVGE7RU9ONX8 (4), BF-MVHDYJIS5B1X (5), BF-MVHDYJN6V8F4 (6), CH-MVHVEQ9A9D2D (7).
- Routed or transferred: none.
- **Found and minted, intake only, not admitted:**
  - Slot 1: T-MVHYZZDWNKQQ (unit 1), #528. Slot 2 reconciles unit 2's carried copy of the same item to it.
  - Slots 3 to 6: T-MVHZZVVCI9F5, T-MVHZZW3LYFCV, T-MVHZZWBQU840, T-MVHZZWJZPAE1 (unit 2), #531.
  - Slots 7 and 8: T-MVI0VH8PMW1S, T-MVI0VHGSIXUN (unit 3), #534.
  - Slot 9: T-MVI1H7UM0BMM (unit 4), #537.
  - Slot 10: T-MVI2SJI3UX20 (unit 6), #540.
  - Slots 11 and 12: T-MVI3JWIGDX6E (BLOCKED until every installed copy is past #541) and T-MVI3JWQZ7FET (unit 7),
    in this pull request.
- Slot 13: **T-MVI3YB5ZDS78**, this stage-end session's own find, in this pull request. `orbit chain program report`
  writes the boundary's absolute worktree path into REPORT.md, which failed this PR's first CI run on
  tests/scan.test.mjs (run 39601963815). It was redacted by hand to `<worktrees>/...`, as program 2026-10-21-1's
  stage-end did. The CLI stamps its origin `{ by: operator }` because a boundary mint has no member run or unit, so
  Intake lists it under operator-minted. The `minted` event for slot 13 is the program's record of it. The report
  also copies this stage report from the program state directory, so edits made here after `stage-end` are
  overwritten each time it runs.
- **Six of the eleven tasks are gaps in the affected-test loop** of the kind this stage closed: T-MVHYZZDWNKQQ,
  T-MVHZZVVCI9F5, T-MVHZZW3LYFCV, T-MVHZZWJZPAE1, T-MVI0VH8PMW1S, T-MVI0VHGSIXUN. A seventh, T-MVI3JWQZ7FET, is the
  same class. Several want one shared mechanism: a prefix or rule selection in ops/test_affected.mjs. They are a
  coherent next program or dispatch batch.

## Cost and time against appetite

- **Appetite share:** budget_usd 100 × 7 stage units / 7 program units = USD 100.
- **Recorded cost:**
  - Six agent launches: USD 23.37 (2.35, 5.09, 5.17, 2.02, 4.37 and 4.38; unit 6 ran in unit 5's launch).
  - Supervisor: USD 1.08.
  - Boundaries 1 to 5: USD 3.47 (1.13, 0.96, 0.47, 0.47 and 0.45).
  - This stage-end boundary: about USD 2.5 at the time of writing; its final figure is in REPORT.md.
- **Total:** about USD 30.4, 30 % of the share, inside the plan's expected USD 11 to 40. Cost per accepted unit is
  USD 3.34 for agents alone, inside the forecast's USD 1 to 4.5. The forecast never breached.
- **Time:** `stage-start` 10:05:48Z to `run-ended` 12:35:43Z, 2 h 30 min, against 24 h and the plan's 2 to 3.5 h.

## Metrics (section 11)

From `orbit chain program status 2026-10-21-2 --json`, stage `affected-loop`:

| Metric | Value |
|---|---|
| Accepted units | 7 |
| First-pass share | 1 |
| Retries, skipped units, surface mismatches, conflicts | 0 each |
| Escalations | none |
| Plan churn | 0 attempted |
| Interventions recorded | 0 |
| Messages | 0 |
| Cache rate | 0.98 |
| Usage coverage | 1 of 1 runs, 6 of 6 launches |
| Cycle times | 1227, 1563, 1167, 839, 1029, 1064 and 1148 s |
| Cost per accepted unit | USD 3.49, as status computes it with the supervisor and boundaries |

## Decisions and rejected alternatives

- **Rulings on found work (boundaries 1 to 5): mint into intake, freeze nothing.** Each decision is in its mint
  PR's body.
  - Alternatives: freeze the lane until the found work lands (rejected: holds planned work for intake items); fold
    the items into a later unit's scope (rejected: agent mints are never admitted mid-program).
- **Unit 2's carried launch-lock item got its own slot (2), reconciled to T-MVHYZZDWNKQQ.** Discoveries match by
  exact text, and the carried copy had a suffix.
  - Alternatives: found-held (rejected: means past the cap); a second mint (rejected: a duplicate).
- **Boundary 4 logged `minted` slot 9 with PR 536 before the PR number returned, then logged the correction (537).**
  The report keys mints by task and keeps the last entry.
- **Agent decision (2026-10-21, yolo): unit 7's two found items are reconciled at this stage-end** (slots 11 and
  12, minted in this report's pull request). Why: the run ended `plan-complete`, so no `boundary-pending` was
  logged for unit 7. Its unit-end still carries the found list, and an unreconciled discovery would hold
  settlement's row 7 open.
  - Alternatives: found-held for /unblock (rejected: slots remain, 12 of 50, and both items are scoped); leave
    them for the next program's survey (rejected: the brief reconciles every unit-end's found list at the
    boundary).
- **T-MVI3JWIGDX6E is minted BLOCKED**, with `unblock: { kind: external, effort: easy }`. Why: its precondition
  is the operator's `orbit update` on every machine.
  - Alternatives: TODO with the precondition in the body (rejected: `list --actionable` would offer a task that
    breaks the installed reader); not minting until after the update (rejected: the discovery would be lost with
    the run).
- **The rolling window is restated from GitHub's runs, not the planning figure.** See the window section.

## Open risks and questions

- **Phase A stays at 50 to 118 s,** never near the expected 25 s. The 30-second merge poll is not what bounds it;
  `ci_ok` to `unit-end` includes the agent's own close-out turn.
- **`start_to_ack` is 42 to 54 s on Claude, against 5 s on the Codex baseline.** That is an engine-specific first
  turn, observed, not attributed.
- **Seven open selection-gap tasks.** Until they land, a change to a walked doc, a chain module, a test file
  another test reads, or a new extra-map file can still pass `orbit test affected` and fail first in CI.
- **The installed copy is 32 commits behind origin/main** (8d3ec8a against 13215cd at this report). Unit 7's
  directory rows are invisible to agents until `orbit update`.
- **`ops/backlog_cli.mjs ready` passes a BLOCKED task** (T-MVI3JWIGDX6E): it checks the task's shape, not its
  status. `list --actionable` excludes it, so dispatch is safe, but a planner relying on `ready` alone would see
  it as dispatchable.

## Dependencies changed

None in the backlog map. tests/ops-ui.test.mjs was changed by units 4, 5 and 6 in turn, and the extra map by units
1, 2, 3 and 7, each from the merged base, with no conflict and no main-integration publication.

## Next

This stage was the program's only one. After this report lands: `orbit chain program report`, then settle.

**Operator update point:** `orbit update` at an idle point after `program-stop`. It makes the extra-map directory
and unit 6's zsh change live for agents and unblocks T-MVI3JWIGDX6E.

The eleven minted tasks are intake for the next program or dispatch. The seven selection gaps are the natural
batch.

## Intake

### critical

- none

### minted-not-admitted

- T-MVHYZZDWNKQQ — orbit test affected misses the tests that execute plugin/lib/launch-lock.mjs through chain/launch.mjs
- T-MVHZZVVCI9F5 — orbit test affected misses tests/operator-docs.test.mjs for a change to a test file whose text it asserts
- T-MVHZZW3LYFCV — orbit test affected misses tests/operator-docs.test.mjs for a chain module its readdirSync walk reads
- T-MVHZZWBQU840 — worktree-claim does not lock the worktree AGENT.md's one-shell start creates
- T-MVHZZWJZPAE1 — orbit test affected misses tests/jev-retrieval.test.mjs for a change that names the jev experiment
- T-MVI0VH8PMW1S — orbit test affected misses tests/operator-docs.test.mjs for a doc its docs/ link walk reads
- T-MVI0VHGSIXUN — orbit test affected misses tests/review-inventory.test.mjs for a test-file change its R16 doc guard checks
- T-MVI1H7UM0BMM — PTY teardown probe counts a PID or group id reused by the same user's process as the surviving session
- T-MVI2SJI3UX20 — zshFixture does not stub \_agent\_holds, so ops tests run the real agent\_holds.mjs
- T-MVI3JWIGDX6E — Remove the frozen tests/fixtures/review-coverage-extra.json once every installed copy reads the extra-map directory
- T-MVI3JWQZ7FET — orbit test affected misses the extra-map readers for a new file in tests/fixtures/review-coverage-extra/
- T-MVI3YB5ZDS78 — orbit chain program report writes the boundary's absolute worktree path into REPORT.md

### found-held

- none

### operator-minted

- DO-MVI04PGQ559M — The planning brief plans every stage the appetite covers in one program and re-plans only on trigger
- DO-MVI04PKUHINR — The planning brief cuts a two-lane stage from the dependency graph, with a pair-merge rehearsal and named review owners
- EN-MVI04P87CVFC — Program metrics carry accepted units per hour and boundary cost per accepted unit, with a coverage object and the benefit gate's comparison set
- EN-MVI04PCHPZOI — Found-only discoveries wait for the stage-end boundary instead of launching a session per unit end, and a blocks claim freezes its target's lane atomically
- EN-MVI04POXB495 — Lane ceiling 2 in Orbit's program grant, earned by the controller: a conflict signal halves it and admission holds a second lane at five live Claude sessions

### claimed-blocking-but-rejected

- none
