# Program 2026-10-23-1, stage `project-map`: end-stage report

Stage outcome asked for: six units land on Fable in dependency order. Orbit's own project map is built as the
intake unit's acceptance run, with its size, cost and refusals recorded; it is served and refreshed on fixtures; its
pilot is pre-registered; and the chained-program design keeps the grant and the one-program lock's meaning.

Result: **four units accepted and four tasks closed, one unit skipped, one superseded**, in run
`2026-10-23-1-project-map-0-1` on `claude-fable-5-1[1m]`. It ran from 14:42:31Z on 2026-10-24 to 05:07:31Z on
2026-10-25, and ended `launch-failed` before unit 6.

| Outcome part | Result |
|---|---|
| Intake unit (NF-MV8S9J43MM98) | Closed outside the program (55d2134) before this stage, so unit 1 was skipped: the map's intake landed there, not as this stage's acceptance run |
| Serving | #686 |
| Refresh | #687 |
| Pilot | #688, measured |
| Test-reliability study | #689, docs/research/test-reliability.md |
| Chained-program design (NF-MV5XYNR84HIN, unit 6) | Superseded by the operator-directed re-plan into `project-map-2`, on Codex `gpt-6-astra` at high effort |

The stage is `clean: false`. Reasons: #686's surface mismatch (`bin/orbit`), the health episodes, and the run's
non-`plan-complete` end.

## Units

| Unit | Task | PR | Merge | Final ci-ok run, head | ci_attempts | Agent USD | Disposition |
|---|---|---|---|---|---|---|---|
| 1 | NF-MV8S9J43MM98 | none | none | none | none | 2.31 | skipped: task closed outside the program, dropped at start (lease 25) |
| 2 | NF-MV8S9JGBZ5OK | #686 | fad3ed1 | 40107710235, 9dc5ce9, success | 2 | 15.69 | accepted by the boundary (`bin/orbit` outside); task closed |
| 3 | NF-MV8S9JXFTIHN | #687 | 3009d56 | 40113355429, 11a8547, success | 2 | 21.93 | accepted, task closed |
| 4 | RS-MV8S9JQ05ZLW | #688 | 9c72381 | 40117271659, 7f197bb, success | 1 | 7.97 | accepted, task closed |
| 5 | RS-MV6CIQ15LUIL | #689 | 7ce365f | 40127214779, cea295f, success | 1 | 18.25 | accepted, task closed |
| 6 | NF-MV5XYNR84HIN | none | none | none | none | none | superseded by `project-map-2` (re-plan landed 2026-10-25) |

Agent USD is per unit. Sessions were shared: units 1-2, units 3-4, and unit 5 alone, so three launches.

## Health: the config refusal and the waiter flood

**The failure.** Unit 3's b5bbc19 added `projectMap.dir` to `.orbit/config.json`. The installed copy at the time
(older than 55d2134) did not know the key. The supervisor, the launcher and the waiter all read the config through
it, so:
- unit 6's launch failed (`launch-failed: projectMap: unknown key`);
- the waiter's wake failed and re-armed every 15 s from 2026-10-24T18:55Z to 2026-10-25T05:07Z: 2428
  `waiter-wake-failed` events (the metrics' `retries: 2429`), a program log of about 800 KB, and no boundary for ten
  hours.

**The recovery.** It came from the operator's `orbit update`, which moved the installed copy to 7ce365f; the waiter
succeeded at 05:07Z.

**The boundary's mistake.** The boundary did not see that update. It removed the config line through #690, then
restored it through #692 once it found the installed copy already validated the key. The net change to main is
none. The episode's retry was then superseded by the operator's re-plan. The waiter's unbounded retry is minted as
T-MVNDEFOWDIRF (slot 18).

## CI publications

- **This stage:** 6 publications over 4 PRs, 1.50. #686 and #687 each had one extra; #686's was the
  pinned-digest failure below.
- **Program so far:** 77 accepted units, 90 publications, 1.17.

## Cost and time against the appetite share

| Item | USD |
|---|---|
| Unit agents (Fable 5.1, three sessions) | 66.15 |
| Supervisor (in `run-ended.cost_usd` 69.46) | 3.31 |
| Boundaries during the stage (lease 25, the unit 1 skip; lease 26, the config episode with #690 and #692) | 8.95 (0.26, 8.69) |
| **Stage, known** | **78.41** |
| This stage-end boundary | unknown when written; capped at 10 |
| Appetite share (1200 × 6 / 83; project-map-2 takes 14.46 of it) | 86.75 |
| Variance, known | **−8.34 (−10 %)** against the full share; +6.12 against the 72.29 left after project-map-2's share |

The plan's Fable forecast was USD 8 to 26 per unit. The four accepted units averaged USD 15.96, inside it, at
USD 17.37 per accepted unit with overhead. The ops-features stage-end session (USD 6.05), which started this stage,
is counted there. The wall clock from `stage-start` (14:42Z) to `run-ended` (05:07Z) was 14 h 25 min, of which
about 10 h were the config episode.

## Section 11 metrics

| Metric | Value |
|---|---|
| accepted_units | 4 (skipped 1, superseded 1) |
| cost_per_accepted_unit | USD 17.37 |
| window | 2026-10-24T14:42Z to 2026-10-25T06:05Z, 15.39 h |
| **accepted_units_per_hour** | **0.260** (the ten-hour halt) |
| **boundary_usd_per_accepted_unit** | **null** (launched 3, ended 2); the ended two give USD 8.95 / 4 = 2.24 |
| first_pass_share | 1 |
| retries | 2429 (2428 waiter wakes plus the launch-failed episode) |
| surface_mismatches, conflicts | 1, 0 |
| plan_churn | attempted 1, landed 1 (the operator-directed re-plan) |
| cache_rate | 0.985 |
| usage_coverage | runs 1/1, launches 3/3 |

## The turnaround reading per unit, by phase

Command: `node chain/turnaround.mjs 2026-10-23-1-project-map-0-1 --baseline
tests/fixtures/turnaround-baseline-2026-10-20-2.json`, run from the boundary worktree at ea5b9ec. Baselines: A 107,
B 56, C 25, D 58, total 246.

| Transition | PR | A | B | C | D | total |
| --- | --- | --- | --- | --- | --- | --- |
| 2 to 3 | #686 | 67 | 40 | 36 | 44 | 187 |
| 3 to 4 | #687 | 101 | | | | 739 |
| 4 to 5 | #688 | 105 | 164 | 29 | 60 | 358 |
| Mean of 3 transitions | | 91 | 102 | 33 | 52 | 428 |

Reading:
- 3 to 4 continued in the same session (no launch), but its total of 739 s exceeds the baseline. Unit 4 was the
  pilot, so its start had more to read.
- 4 to 5's B (164 s) is the successor's launch at 17:55Z.
- The halt itself is not a transition here: it fell after the last unit.

Each phase is an observation, not a measured effect.

## Tasks

- **Closed**, re-closed at this stage end with `backlog_cli.mjs done <id> --run 2026-10-23-1-project-map-0-1 --unit
  <n>`: NF-MV8S9JGBZ5OK (2), NF-MV8S9JXFTIHN (3), RS-MV8S9JQ05ZLW (4), RS-MV6CIQ15LUIL (5).
- **Skipped:** unit 1 (NF-MV8S9J43MM98, closed outside). **Superseded:** unit 6 (NF-MV5XYNR84HIN → project-map-2).
  **Routed:** none.

## Found work and mints

Deferred unit-ends 2 and 5 were reviewed here and are `boundary-considered`.

| Slot | Task | From | Title |
|---|---|---|---|
| 18 | T-MVNDEFOWDIRF | boundary (config episode) | A failed waiter wake retries every 15 seconds forever, flooding the program log |
| 19 | T-MVNF9L6UL7WG | unit 2 | Research artifacts pin ops/design_map.mjs's digest, so any change to the module fails CI |
| 20 | T-MVNF9LEZUQLE | unit 2 | orbit test affected misses tests/design-map-dev.test.mjs for a change to ops/design_map.mjs |
| 21 | T-MVNF9LN4DL0Q | unit 5, F1 / R1 | Guard that every test child environment is built by a helper, not inherited (closes BF-MVKGNJKJHR6O) |
| 22 | T-MVNF9LUWJEBU | unit 5, F2 / R4 | Guard that no test coordinates by the wall clock |
| 23 | T-MVNF9M2SDENI | unit 5, F3 / R3 | Own and reap every process a test starts before its folder is removed |
| 24 | T-MVNF9MAJRL1D | unit 5, F4 / R5 | One tri-state process probe for tests and a rule against raw pgrep |
| 25 | T-MVNF9MICCBND | unit 5, F5 / R2 | Guard that fixture git repositories are hermetic |
| 26 | T-MVNF9MQ53O29 | unit 5, F6 | backlog lint --run-checks fails when a timed-out check's process kill returns EPERM |

The study orders its guards by records prevented: F2 (30), F1 (13), F3 (11), F4 (9), F5 (3), then F6. Its seventh
item is not a task but a machine setting for the operator: the main checkout's automatic git maintenance is on
(`git config maintenance.auto false` and `gc.auto 0` there). All are agent mints, held in intake. Lint passes, and
each AC1 check fails on today's main. Twenty-six of 50 slots are used, and no discovery is unreconciled.

## Decisions

- Agent decision (2026-10-25, yolo): mint all six of the study's F-items plus unit 2's two at this stage end. Why: the units could not mint (plan mint: none), the report specifies each guard and its evidence, and the slots allow it. Alternatives: hold them as found-held for a brainstorm (rejected: nothing about them is undecided); mint one umbrella task (rejected: each guard converts its own files and closes its own open rows).
- The config episode's decisions (#690, its correction and #692) are in the program log and in those pull requests.

## Risks and next

- The installed copy now tracks main closely (7 commits behind at this session's start), so later runtime fixes reach
  the supervisors after each `orbit update`.
- `program next` gives `stage-end`, then `stage-start` for `project-map-2` (one unit on Codex `gpt-6-astra`), then
  `aristotle` (four units, on Codex since the re-plan).
