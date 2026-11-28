# Pull request pipeline audit, October to November 2026

[Documentation index](../README.md)

Investigated 2026-11-11 against `4fa11159`. The question: across every pull request Orbit has opened, what blocked
work or sent it back for another round, what did that cost on GitHub, and is there a faster way to land that takes
fewer actions, here and in a repository that has adopted Orbit?

The short answer. Median time from open to merge rose from 9 minutes in the week of 2026-10-19 to 21 minutes in the
week of 2026-11-02, the 90th percentile from 21 minutes to 183, and pull requests per week fell from 329 to 189. Three
things account for most of it, in this order: a lint of the pull request body that fails in CI and cannot be fixed
without another CI event; a landing path whose authority is set to a lander that is not running; and catch-up merges
of `main`. Review comments are not a cause: there are none.

This report changes no workflow, setting or gate. The aggregates behind every figure are in the
[JSON snapshot](pr-pipeline-audit-2026-11.json); "Method" gives the queries and "Limits" says what the figures cannot
support.

## What was read

- All 1,244 pull requests of this repository, 2026-10-05 to 2026-11-10, which is its whole history: 1,237 merged, 6
  closed unmerged, 1 open. For each: state, times, labels, comments, reviews, body, and the timeline (commits with
  their parent counts, reopen events).
- All 4,134 workflow runs, and the check runs on each pull request's commits, to name the failing job.
- The lander's journal and batch records for its one live day, 2026-11-10.
- One comparison repository that has adopted Orbit, a product repository that lands through GitHub's merge queue:
  1,931 pull requests and its CI runs for 2026-11-03 to 2026-11-11. Aggregates only.

## What the pull requests show

| Week of | Pull requests | Open to merge, p50 / p75 / p90 (min) | Pull-request runs failed | Of those, under 3 min | Merged `main` in | Closed and reopened |
|---|---:|---:|---:|---:|---:|---:|
| 2026-10-05 | 202 | 7 / 12 / 21 | 27 of 264 (10%) | 15 | 27 (13%) | 0 |
| 2026-10-12 | 212 | 12 / 15 / 34 | 19 of 287 (7%) | 3 | 31 (15%) | 0 |
| 2026-10-19 | 329 | 9 / 12 / 21 | 46 of 407 (11%) | 7 | 19 (6%) | 5 |
| 2026-10-26 | 271 | 17 / 25 / 55 | 138 of 443 (31%) | 99 | 37 (14%) | 81 |
| 2026-11-02 | 189 | 21 / 51 / 183 | 84 of 332 (25%) | 55 | 52 (28%) | 39 |
| 2026-11-09 (two days) | 41 | 34 / 67 / 199 | 12 of 65 (18%) | 8 | 5 (12%) | 8 |

A green pull-request run took 7 minutes at the median in the week of 2026-10-19 and 17 in the week of 2026-11-02, so
about 10 minutes of the rise is the run itself getting longer. The rest is extra rounds.

**Comments and reviews.** 56 comments and no review or review thread across 1,244 pull requests. 35 of the comments
are the landing hand-off of 2026-11-10 (25 pins, 9 `landed:`, 1 `red-at-landing:`). Rework is not discussed on the
pull request; it is recorded in the body. 538 bodies carry `## CI attempts`, 856 `## Agent decisions` and 712 a found
work section, and a body averages 3,640 characters.

**What a merged pull request went through**, for the 482 opened 2026-10-26 to 2026-11-09. The first three rows do not
overlap with each other; the last overlaps with all of them.

| Path | Pull requests | Open to merge, p50 / p90 (min) |
|---|---:|---:|
| No failed run and no merge of `main` | 265 (55%) | 15 / 40 |
| Failed runs, every one under 3 minutes | 126 (26%) | 19 / 83 |
| At least one failed run of 3 minutes or more | 60 (12%) | 42 / 574 |
| Merged `main` into the branch at least once | 90 (19%) | 49 / 530 |

## Process failures, largest first

### 1. The pull request body lint fails in CI, and a corrected body needs a new CI event

The `scope` job of `.github/workflows/test.yml` lints the body's `## Design map` record
(`ops/design_map_check_pr.mjs --event ... --format-only`), added on 2026-10-25. It reads the body from the event
payload. The workflow runs on `pull_request`'s default types, which leave out `edited`, and a re-run replays the old
payload, so editing the body does not clear the failure. `.github/workflows/design-map-pr.yml` does run on `edited`
with the same lint, but it is not the required check. What clears it is a close and reopen, or a new push and a whole
new run.

- Since 2026-10-26, 162 of 234 failed pull-request runs ended in under 3 minutes. On the failed heads of those weeks
  the failing job is `scope` 161 times and `design-map-pr` 37 times, against `test` 77 and `test-macos` 55.
- 128 pull requests were closed and reopened in those weeks, with 131 reopen events. In the three weeks before, 5.
- 96 failed runs were followed by a green run on the same commit: the code was never the problem.
- Of the 242 bodies whose `## CI attempts` records a failure, 109 name the record or the body as the cause. The next
  causes are macOS (47), a flake or timeout (44), a merge of `main` (37) and a cancelled or superseded run (35).
- Each one also uses one of the two fix rounds an agent has before it routes the task to the operator.
- The failure outlives the fix. `ciState` reads every `ci-ok` on a head, so an old failed run hides a later green one
  from the lander: on 2026-11-10 that kept #1233, #1239 and #1243 out of the queue, and for #1233 the old failure was
  this lint ([T-MWB6SYI2NK2T](../../backlog/t-mwb6syi2nk2t.md)).

The check runs offline: `orbit design-map check-pr --body-file <file> --format-only`, shown in
[DESIGN-MAP.md](../DESIGN-MAP.md). No brief tells an agent to run it before `gh pr create`, and no guard does.

Tracked: [T-MW2ALAIIIM2N](../../backlog/t-mw2alaiiim2n.md) (a corrected record needs no new commit; a fenced record
is named as fenced). New: [EN-MWBGD0IN4P79](../../backlog/en-mwbgd0in4p79.md) (check the body before it is published).

### 2. Landing is set to a lander that is not running

`.orbit/config.json` sets `landing.authority: lander`. Under it an agent labels its pull request `ready-to-land`, pins
the head and stops, and the guard refuses `gh pr merge`. On 2026-11-11 `orbit land status --json` read
`"running":false,"stop_requested":true`: the lander's last record ended by `stop` at 00:01 UTC, and no remote lease
exists.

- Eight pull requests handed to it were merged directly between 23:46 and 00:42 UTC around the stop. Four of them
  had been open 12 to 18 hours.
- #1242 is still open with the label and an unanswered `red-at-landing:` comment.
- A session started now is still told that the lander "lands it, so nobody waits on it". `orbit status` does not
  mention the lander. Only `orbit land status` says stopped.

New: [BF-MWBGD10V1483](../../backlog/bf-mwbgd10v1483.md) (say so when the hand-off reaches a stopped lander). Which
landing path this repository uses is the operator's decision, below.

### 3. On its one live day the lander was slower than the path it replaced

2026-11-10, from the journal (150 events) and the batch records:

| Measure | Value |
|---|---|
| Landed | 9 pull requests in 5 batches, sizes 1, 2, 2, 1, 3; the last at 10:55 UTC |
| Pin to landed | 34 to 56 minutes, median 48 |
| Of that, waiting for a batch to form | 20 to 27 minutes: 3 of the 5 went on `max-wait`, 2 as barriers, none because it was full (the one batch that filled all day, at 22:05, went red) |
| Of that, the batch's run on `land/**` | 25 to 29 minutes |
| Batch runs that landed nothing | 4 of 9: a green run thrown away when its pull request's head moved, a red batch (#1242 evicted), a hold, and a green run that finished 8 minutes after the stop |
| Paused by the spending governor | 12:10 to 22:05 UTC (9 h 55 min), reading 96% to 99% of the Actions budget. It ended when the budget rose from $200 to $250, not when spend fell: inferred from the logged percentages, since the log holds no dollar figure |
| Held on an unclassified red | from 22:39 UTC until a new batch formed at 23:46. All three Ubuntu shards failed in setup after the hosted runner image changed; the hold cleared when the fix was merged by hand |

A pull request with no failure took 15 minutes from open to merge in the two weeks before; through the lander the
fastest took 34. Two fixed costs explain it. The lander waits up to 20 minutes for a full batch (`MAX_WAIT_MS` in
`ops/land.mjs`), and above 80% of budget the governor raises the batch size from 3 to 4, so at the day's volume no
batch that landed had filled and each waited the full 20 minutes or for the batch ahead of it. Then each batch runs
the full Linux matrix and the Darwin subset, about 27 minutes, after the pull request's own pre-screen has already
passed.

What the lander bought: no catch-up merge, and 9 pull requests on the 5 runs that landed. Counting the 4 that landed
nothing it started 9 runs for 9 pull requests, so that day it saved no run over landing each alone. One day is too
little to judge it, and the day was cut short by the budget.

### 4. Catch-up merges of `main`

6% to 28% of a week's pull requests merged `main` into their branch at least once, 19% over 2026-10-26 to 2026-11-09,
and those took 49 minutes at the median against 15. The branch ruleset does not require an up-to-date branch, and
the agent brief says to merge the base only on a conflict, so most of these are either real conflicts or an agent
catching up when it need not. [T-MW3D1IG4VN7T](../../backlog/t-mw3d1ig4vn7t.md) counted 31 in five days, most sharing
`CHANGELOG.md`, `docs/REVIEW.md` or one fixture file; changelog fragments have since removed the first of those.

Tracked: [T-MW01MNX6XX1B](../../backlog/t-mw01mnx6xx1b.md) (merge queue trial). The comparison repository's numbers,
below, are evidence for it.

### 5. Actions spend is what limits throughput

Not re-derived here. [The October cost investigation](actions-cost-2026-10.md) found $1,002.98 net for the month, 60%
of it hosted macOS, and the account halted on 2026-10-30. T-MW3D1IG4VN7T records $268.88 gross in the first 4.3 days
of November. This audit adds two readings: the lander's governor read 86% of the month's budget when it started on
2026-11-10 and paused landing for nearly ten hours that day; and `vars.CI_MACOS_RUNNER`, which `test.yml` already
honours, is still unset (the repository has no Actions variables), so every macOS job runs on a hosted runner.

Each failure in section 1 that was cleared by a new push bought a whole new run. Clearing it by close and reopen
bought another `scope` job and whatever the pre-screen selected.

### 6. Real test failures are few, and they have the longest tail

60 of 482 pull requests (12%) had a failed run of 3 minutes or more; their 90th percentile is 574 minutes. Bodies
name macOS-only failures (47) and flakes or timeouts (44). Tracked: [EN-MW1S8FDF8MPS](../../backlog/en-mw1s8fdf8mps.md)
(recovery reruns should not use up repair rounds), [T-MW5LI08KRDUP](../../backlog/t-mw5li08krdup.md) (the timing
snapshot).

### 7. None of this is measured

Every figure here came from one-off queries. Orbit reports no time to merge, no failure count by failing job and no
reopen count, for itself or for an adopter. The causes of a failed CI attempt are free text in the pull request body,
in several formats. New: [NF-MWBGD08LSJCB](../../backlog/nf-mwbgd08lsjcb.md) (`orbit pr audit`).

## GitHub API and model tokens

No rate-limit hit is recorded in any pull request body, journal or log read. The API pool read 185 of 5,000 points
used when this audit began. The whole audit, both repositories, cost about 270 GraphQL points and a few dozen REST
pages. The lander polls once a minute while it runs. On this evidence the GitHub cost that matters is Actions
dollars, not API calls.

Model tokens per pull request cannot be attributed from what exists: outside BATCH runs nothing joins a session's
usage to the pull request it opened. The lander's cost report has the same gap for Actions, with `actual_usd` null
in each group read. The rework above is the proxy: each extra round is an agent turn that reads CI output, edits and
waits.

## The comparison repository

It has adopted Orbit, runs its own merge coordinator and lands through GitHub's merge queue, which it turned on in
September. Orbit adds no CI workflow, required check or label to an adopting repository; its default landing step is
a per-pull-request `gh pr checks --watch`.

| Month | Pull requests | Open to merge, p50 / p90 (min) | Merged the base in | Went through the queue |
|---|---:|---:|---:|---:|
| 2026-08 | 346 | 21 / 123 | 144 (42%) | 0 |
| 2026-09 | 432 | 40 / 242 | 181 (42%) | 117 |
| 2026-10 | 717 | 23 / 131 | 107 (15%) | 693 |
| 2026-11 (to the 11th) | 151 | 34 / 178 | 27 (18%) | 142 |

- Queue removals: 948 merged, 35 for failed checks (3.5%), 6 for a merge conflict, 1 for an invalid merge commit.
- CI, 2026-11-03 to 2026-11-11: merge-group runs 129, 4 failed, green in 9 minutes at the median. Pull-request runs
  269, 68 failed (25%) and 37 cancelled, green in 21 minutes at the median. Its failures were not broken down by
  cause.
- Its three scheduled runs in that window all failed.

Read this way: with the queue on, catch-up merges fell from 42% of pull requests to 15% while volume doubled, and the
queue ejected about one pull request in 28. Its open-to-merge time did not fall. A quarter of its pull-request runs
fail before the queue is reached, so its delay is in the pull request's own CI, where Orbit gives an adopter nothing.

## Options

| | Change | What it removes | Task |
|---|---|---|---|
| A | Check the body's design-map record before it is published (guard and brief), and make a corrected body need no new commit | The largest cause of red runs: 126 of 482 pull requests, 128 reopen cycles | EN-MWBGD0IN4P79 (new), T-MW2ALAIIIM2N |
| B | Choose one landing path and make config, rules and a running process agree | Hand-offs to nothing; the unanswered pull request | Operator decision; BF-MWBGD10V1483 (new) makes the mismatch visible |
| C | Take hosted macOS off the landing path: an owned runner through `CI_MACOS_RUNNER`, or macOS on the schedule only | About 60% of October's spend, and with it the governor's pauses | CH-MWBIV9JIE0RZ (schedule only), CH-MWBIV9V2KUIT and CH-MWBIVADHBFA5 (owned runner); T-MW3D1IG4VN7T |
| D | One command that reports these numbers for any repository | The blind spot; lets A to C be judged before and after | NF-MWBGD08LSJCB (new) |
| E | For adopters: the same pre-publication check as a project setting, and the audit command | A quarter of pull-request runs failing, unmeasured | EN-MWBGD0IN4P79 (the setting), NF-MWBGD08LSJCB |

Not proposed: a fleet-wide GitHub API usage log. No evidence of pressure on the pool was found; the audit command
reports its own API cost instead.

### B, the landing decision

Three paths exist in the code today. The audit's numbers for each:

| Path | Open to merge | Full runs per landed pull request | Catch-up merges | Needs |
|---|---|---|---|---|
| Agents merge on a green `ci-ok` (`landing.authority: agents`) | 15 min at the median when nothing fails | One pre-screen on the pull request, one run on `main` unless reuse is proven | 19% of pull requests | Nothing running |
| The lander (`lander`) | 34 to 56 min on its one day | A pre-screen each, then 5 runs for 9 pull requests where batches landed; 9 for 9 counting the runs that landed nothing | None | A lander process running; budget headroom, or the governor pauses it |
| GitHub's merge queue | Not measured here; the comparison repository's merge-group run takes 9 min | A pre-screen each, then one run per queued pull request: the queue does not combine builds | 15% in the comparison repository | A repository setting only the operator can change |

A correction to an earlier draft of this audit, which recommended the merge queue "with a group of 3 to 5" as if it
tested pull requests together. It does not: GitHub's queue runs the checks once per queued pull request, as
T-MW3D1IG4VN7T already records. So the queue removes the catch-up rounds and the polling process but costs a full run
per pull request, and only the lander can lower runs per landing, which on its one day it did not. Under a budget
that is already the limit, that makes the choice a trade between latency and spend, and it is the operator's:

1. **Keep the lander and tune it.** Lower the 20-minute wait, or let a batch go when the queue has been quiet for a
   few minutes; that is most of the 33 minutes it adds. Needs a lander kept running, and C so the governor stops
   pausing it.
2. **Go back to agents merging** until C lands, and return to the lander then. Fastest today, costs the most runs.
3. **Trial the merge queue** as T-MW01MNX6XX1B sets out, with its thresholds fixed first.

Whichever is chosen, the setting should stop saying `lander` while no lander runs.

## Follow-up, 2026-11-11: the operator's answer and what was measured next

The operator approved A and C, and every landing option rather than one of the three: split landing by the kind of
change, batch only when a queue forms, fix the lander's wasted runs, evaluate a third-party batching queue, make the
required check cheaper, and open fewer, larger pull requests. The plan is
[docs/plans/pr-pipeline.md](../plans/pr-pipeline.md), tracked by
[EN-MWBIJKL3KCMK](../../backlog/en-mwbijkl3kcmk.md). Six further readings were taken the same day to say which of
those can be built now. All were reads: no setting, variable or run was changed. Dollar figures are estimated from
job minutes at list prices, not taken from a bill.

### The fast failures are one check

30 failed `scope` jobs were sampled from the 162 fast failures and their logs read: 29 failed in the step that lints
the design-map record, 18 from Codex sessions and 11 from Claude Code; the thirtieth was a billing refusal. Seven
record shapes were seen. Four are harmless and the lint rejects them anyway; the largest, the queries written as a
labelled list over several lines, is 15 of the 29 and every one came from Codex, which the plugin's guard does not
reach. The lint prints the same sentence for every shape, naming the line and not the fault. So the check is fixed first
([BF-MWBIW8OHJFBQ](../../backlog/bf-mwbiw8ohjfbq.md)), then made cheap to correct (T-MW2ALAIIIM2N), then run before
the body is published (EN-MWBGD0IN4P79). This turns the inference in section 1 into a reading of the logs.

### Hosted macOS: what it costs and what it catches

From the `test` workflow's runs, 2026-11-06 12:21 UTC to 2026-11-11 00:42 UTC, at that pace for a month:

| macOS work | A month | Notes |
|---|---:|---|
| The Darwin subset on landing | $157 | $138 on pushes to `main`, $19 on `land/**`. 77 jobs, none failed |
| The scheduled full run | $52 | 7 of 9 slots started, 4 to 8.5 hours late |
| Full runs requested by hand or by an agent | $89 | 11 runs, 3 red |
| All hosted macOS | $298 | |

The subset caught nothing in 77 jobs, and it is the largest part. Moving macOS off landing, onto the scheduled full
run that already gates a version, needs no machine and no setting
([CH-MWBIV9JIE0RZ](../../backlog/ch-mwbiv9jie0rz.md)). An owned runner then takes the remaining $141 and makes a
requested run free, but it needs a Mac the operator provides, and a self-hosted runner must never run a pull
request's code: [CH-MWBIV9V2KUIT](../../backlog/ch-mwbiv9v2kuit.md) builds that restriction and a check of the
machine, and [CH-MWBIVADHBFA5](../../backlog/ch-mwbivadhbfa5.md) is the operator's switch.

### The lander's day, replayed

The nine batch runs of 2026-11-10 were each traced to their records, journal lines and run jobs:

| Batch runs | Count | Why |
|---|---:|---|
| Landed pull requests | 5 | 9 pull requests |
| Green, could not land: a member's head moved 21 seconds after its label | 1 | The lander takes a pull request the tick it is pinned and does not look at heads while the run is going |
| Red, one pull request evicted | 1 | The lander was right: two pull requests, each green alone, broke a citation together |
| Held as unclassified | 1 | Every shard died in a setup step after the hosted runner image changed; the lander had no class for a failure before the tests, and told nobody |
| Green after `orbit land stop` | 1 | The stop abandoned a run 8 minutes from its verdict; its members were merged by hand and its record still says `testing` |

Pull requests became ready at 0.8 an hour against a run of 27 minutes. A batch saves a run only when more than one
arrives per run, about 2.2 an hour. The day's 18 pinned pull requests were replayed under four policies, with the
real arrival times and a 27-minute run:

| Policy | Runs | Pin to landed, median / p90 (min) |
|---|---:|---:|
| Today's rule: wait up to 20 minutes for a batch of 3 | 11 to 12 | 43 / 52 |
| Release when the lander is idle, batch what queues behind a run | 16 | 33 / 54 |
| Each pull request alone, one run at a time | 18 | 40 / 74 |
| What happened: the 9 the lander landed | 9 | 48 / 56 |
| What happened: the 8 merged by hand | | 459 at the median |

Dropping the wait takes about ten minutes off the median and costs four or five more runs a day at this volume.
The larger loss was not the wait: half the day's pull requests never went through the lander at all, because of the
spending pause, a superseded failed check (T-MWB6SYI2NK2T) and the stop. Hence the order of the lander's tasks:
stop it testing what it cannot land ([T-MWBJ84XK43LQ](../../backlog/t-mwbj84xk43lq.md)), give task files a cheap
batch ([T-MWBJ858KUJXC](../../backlog/t-mwbj858kujxc.md)), land a lone pull request at once
([T-MWBJ85R4J7EA](../../backlog/t-mwbj85r4j7ea.md)), make a hold say what it needs
([T-MWBJ865HC7E2](../../backlog/t-mwbj865hc7e2.md)), and make a stop and a pause do less damage
([T-MWBJ86O7B52P](../../backlog/t-mwbj86o7b52p.md)).

### Pull requests by what they change

495 pull requests merged 2026-10-26 to 2026-11-10, classed by their changed paths:

| Class | Pull requests | Had a failed run | Broke `main` | Cost of its runs |
|---|---:|---:|---:|---:|
| Task files only | 89 (18%) | 6% | 0 | about $0.07 |
| Tests and documentation, no runtime file | 108 | 57% | 1 (#915) | as runtime |
| Runtime | 273 | 41% | 23 red push runs, not diagnosed | $0.82 to $0.90 |

- CI already has a cheap path for a pull request of task files alone (lint and scan, about 4 minutes). The lander
  has none: a push that creates a `land/` branch is never classified, so five of the nine pull requests it landed
  that day were task files that waited for, and paid for, the whole matrix. That is T-MWBJ858KUJXC.
- Tests and documentation do not behave like a cheap class: they fail as often as runtime changes, and the one that
  broke `main` did it through a repository-wide scanner. No lane is built for them; the evidence goes to
  [T-MW3D1IG4VN7T](../../backlog/t-mw3d1ig4vn7t.md).
- Half the runtime pull requests (138 of 273) change `docs/REVIEW.md` or `tests/fixtures/review-coverage.json`, which
  the lander treats as barriers: each lands alone with its own run. This limits batching more than the wait does,
  and the next section measures whether the rule is needed.
- Fewer, larger pull requests: 32 of the 89 were a single minted task. Grouping those opened within an hour makes
  89 into 55 and saves about $2 in 16 days. The found-work rule already folds a mint into its finder's pull request;
  nothing more is built.

### The review inventory as a barrier

The lander sends a pull request that changes `CHANGELOG.md`, `docs/REVIEW.md` or
`tests/fixtures/review-coverage.json` alone, "since most landings would fight over those files". All 95 pull requests
that touched the last two in the window were read, and their merges redone:

| Measure | `docs/REVIEW.md` | The coverage map | `CHANGELOG.md` |
|---|---:|---:|---:|
| Pull requests that touched it, of 496 landings | 92 | 85 | 79 (none since #1167) |
| Conflicted when a catch-up merge in history is redone, of those where both sides changed it | 3 of 28 | 6 of 27 | 40 of 48 |
| Conflicted when two pull requests open at once are merged as a batch would | 2 of 52 pairs | 2 of 45 pairs | |

- The edits are insertions: the map gained 186 rows and none was changed or moved. Every conflict was two insertions
  at one point, most often two rows appended at the end of the map.
- Of 54 pairs sharing either file, 3 conflict in one of the two and 13 in some other file, which caused the
  conflict more often (5 pairs) than these two did (3). The 28 pairs that merged cleanly were checked: the merged
  tree passed the inventory test's rule in all 28. The test asserts presence, with no count and no order.
- The rule does not prevent the conflict. A batch of one is merged onto the tip the same way, so the second of two
  conflicting pull requests is handed back either way.
- Since #1167, 32 of 78 landings carry the flag, all from these two files.

So the two files leave the barrier list ([T-MWBJSKG0V1O2](../../backlog/t-mwbjskg0v1o2.md)), after the wait is
gone, since a barrier is also the one kind of pull request that never waits. Tried and set aside: `merge=union`
left a map that does not parse in 5 of 10 conflicted cases, and a sorted map collides more often than the real one.
One file per area, as `changelog.d/` works, is the next step if hand-backs prove frequent. The pairs are pull
requests open at the same time, not ready at the same time, and only pairs were replayed.

### Batching queues

GitHub's merge queue does not combine builds: its group size limits merges, and each entry gets its own run. Of the
third-party queues read, two batch and bisect and have a free tier that fits (their comparison is in
[T-MW01MNX6XX1B](../../backlog/t-mw01mnx6xx1b.md)). None lands the tested commit, so exact-SHA reuse on `main` would
not apply, and none has a spending governor. At 0.8 pull requests an hour no queue has anything to batch. The plan
trials none now and names the order to try them if the fixed lander still falls short.

### What is still not known

- Whether the pre-screen misses failures the full run on `main` catches: 30 push runs on `main` were red in 16
  days and none was diagnosed. This decides the cheaper required check and whether landing at once stays on; it is
  the first question in T-MW3D1IG4VN7T.
- Every rate above comes from a CI regime four days old (pre-screen on pull requests, reuse on `main`) and a lander
  that ran one day. NF-MWBGD08LSJCB makes them repeatable.

## Method

All reads, no writes. One GraphQL query per page, results cached outside the repository, aggregates computed with one
jq program whose output is the JSON snapshot.

| Data | Query | Notes |
|---|---|---|
| Pull requests | GraphQL `repository.pullRequests(first: 50, orderBy: CREATED_AT)` with `comments`, `reviews`, `reviewThreads`, `labels` and `timelineItems` (commits, reopen events, merge-queue events) | 25 a page with fewer fields for the comparison repository, after a timeout at 50 |
| Bodies | GraphQL `pullRequests { number body headRefOid mergeCommit { oid } }` | |
| Workflow runs | REST `actions/runs?created=<from>..<to>&per_page=100`, paged | A window returns at most 1,000 runs. 2026-10-25 to 10-29 holds 1,042 and was read as two windows |
| Failing jobs | GraphQL `pullRequests { commits { commit { statusCheckRollup { contexts } } } }` | Check runs of `pull_request` events, `ci-ok` left out |
| Lander | `.orbit/land/log.jsonl` and `b-*.json` in the main checkout, and `orbit land status --json` | |

Definitions:

- **Open to merge**: `mergedAt` minus `createdAt`, merged pull requests only.
- **Pull-request run**: a run of the `test` workflow on a `pull_request` event. Failed means `conclusion: failure`.
  Duration is `updated_at` minus `run_started_at`.
- **Merged `main` in**: the pull request's timeline holds a commit with more than one parent.
- **Reopened**: the timeline holds a reopen event.
- **Failed heads by job**: per commit of a pull request, the distinct check-run names that failed or timed out,
  shard suffixes removed.
- **Body mentions**: a regular expression over the `## CI attempts` section of bodies that record a failure; the
  patterns are in the snapshot's field names and the categories overlap.
- **Week**: ISO week of `createdAt`, UTC.

## Limits

- The run list shows only a run's latest attempt, so a failure cleared by re-running the same run is not counted.
  The failure counts are a floor.
- "Failed the body lint" is inferred from three signals that agree: a failed run under 3 minutes, the failing job on
  the head, and what the body says. No job log was read. The 3-minute line will include a few other fast failures.
- Runs are joined to pull requests by branch name for the path table. A reused branch name would attach another
  pull request's runs; runs per pull request is not quoted for that reason.
- Open to merge includes time nobody was working: a pull request left overnight counts in the tail. The medians are
  the sturdier figures.
- The lander has one day of data, cut short by the budget.
- The comparison repository is one adopter with its own coordinator. Its numbers show what a merge queue did there,
  not what Orbit's defaults do in an adopter.
- Dollar figures are quoted from the documents named, not read from billing again.
