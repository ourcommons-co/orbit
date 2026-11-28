# Program 2026-10-20-2, stage `ci-levers`: end-stage report

Stage outcome asked for: six units land one after another, each pull request's first run being the first
observation of its lever, and this report reads those runs against the ordinary baseline beside the collector's
table. Result: six of six units accepted in one run (`2026-10-20-2-ci-levers-0-1`, ended `plan-complete`), five
first-pass and one with a single CI fix round. No hold, health episode, re-plan, route or mint. The program log shows
no recorded operator action from `stage-start` to this report (operator attestation pending, below).

## Units

| Unit | Id | Task | PR | Merge | CI (ci-ok) | Publications | Cycle | Disposition |
|---|---|---|---|---|---|---|---|---|
| 1 | coverage-map-ci-paths | CH-MVGJES6CDW07 | #477 | fcdb508 | success | 1 | 14 min | accepted |
| 2 | scan-adopt-once | CH-MVFUHYDFAKQ8 | #478 | 5a4491c | success | 1 | 17 min | accepted |
| 3 | shard1-overhead | CH-MVFUHYHNNFCR | #479 | e6314bd | success | 1 | 17 min | accepted |
| 4 | macos-parallelism | CH-MVFUHYUBL1CI | #480 | 636803c | success | 1 | 13 min | accepted |
| 5 | split-program-test | CH-MVFUHYQ30XDT | #481 | ed71f65 | success | 1 | 22 min | accepted |
| 6 | timing-refresh | CH-MVGKI0G4ST0U | #482 | 57c209d | success | 2 | 24 min | accepted |

Skipped, superseded or unfinished units: none. Every `unit-accepted` carries `ci: success` and the merge SHA above;
every `surface-check` has `outside: []`. Boundary PRs during the stage: none (this report's PR is the only one).

## Per unit: one observation of its lever

Read from attempt 1 of each unit's first pull request run (`gh api .../actions/runs/<run>/attempts/1/jobs`; no run
had a second attempt). `ci-ok` seconds are the collector's first-attempt verdict seconds. Each row is **one
observation of the configuration that unit produced, against the 410 to 453 s ordinary baseline
(docs/research/gate-reachability.md), never a measured effect**: one shared-runner run cannot separate a lever from
runner variance.

| Unit | Run (attempt 1) | ci-ok s | vs 410–453 | Last test job, lead s | Shard 1 s | Shards 2 / 3 s | macOS s |
|---|---|---|---|---|---|---|---|
| 1 | 39416048317 | 406 | below | test-macos, 67 | 293 | 320 / 306 | 383 |
| 2 | 39418033060 | 456 | above | ubuntu 1, 46 | 437 | 305 / 333 | 388 |
| 3 | 39420621635 | 416 | inside | ubuntu 3, 25 | 352 | 363 / 398 | 369 |
| 4 | 39422631726 | 392 | below | test-macos, 20 | 316 | 298 / 352 | 369 |
| 5 | 39425672285 | 413 | inside | ubuntu 3, 12 | 352 | 379 / 390 | 343 |
| 6 | 39427993749 (red) | 394 | below | ubuntu 2, 12 | 360 | 374 / 362 | 327 |
| 6, final head | 39429333411 | 413 | inside | ubuntu 2, 10 | 378 | 388 / 310 | 304 |

- **Unit 1** changed only the coverage map, so its run is the stage's starting configuration.
- **Unit 2** is the first run with scan, adopt and propagation once per platform (named steps on Ubuntu, dropped on
  macOS). Shard 1 was the slowest job (437 s) and finished last by 46 s, as before the partition took its overhead.
- **Unit 3** is the first run with shard 1's 78 s overhead in the partition (seeded from unit 2's run 39418033060,
  job 118611813253, one observation). Shard 1 fell to 352 s and shard 3 finished last.
- **Unit 4** macOS printed `# CI_MACOS {"parallelism":5,"test_concurrency":4}` in job 118627254959 (run
  39422631726, attempt 1): five available execution units, Node's default four concurrent test files. That reading
  alone does not establish CPU saturation (the PR says the same).
- **Unit 5** is the split's first run, with the three split files on the median fallback weight. Shards 2 and 3 were
  the long jobs (379 / 390 s).
- **Unit 6's** first run is the first on the refreshed partition (its head 94a850f holds the refreshed snapshot); it
  failed on the gate study's historical-source claim check, not on timing. The partition's predicted shard totals beside
  the source run's (39425672285) observed functional steps:

| Ubuntu shard | Source predicted functional s | Source observed functional-step s | Refreshed predicted total s |
|---|---|---|---|
| 1 | 226.667 | 194 | 325.953 (247.953 + 78 overhead) |
| 2 | 304.665 | 347 | 325.955 |
| 3 | 304.665 | 368 | 325.958 |

  Predictions sum file wall durations; observed steps overlap files and include runner overhead, so the columns are
  not a performance comparison. Shard 1's observed fixed overhead in the source run was 141 s against the stored 78 s,
  a second observation of the same named-step set (scan 24, adopt 2, propagation 2, acceptance evidence 111, upload 1,
  budgets and advisory 1). Its 111 s acceptance-evidence step is the gap; the stored record was kept unchanged.

## CI publications per pull request, by cause

| PR | Publications | Runs | Causes after the first |
|---|---|---|---|
| #477 | 1 | 39416048317 success | none |
| #478 | 1 | 39418033060 success | none |
| #479 | 1 | 39420621635 success | none |
| #480 | 1 | 39422631726 success | none |
| #481 | 1 | 39425672285 success | none |
| #482 | 2 | 39427993749 failure, 39429333411 success | fix round 1 (gate study's historical-source check pinned to #438's snapshot revision 42d0c51) |

By cause over the stage: fix round 1, flaky retry 0, evidence or closure commit 0, main integration 0, provenance
rejection 0; cancellations 0. Each PR's "CI attempts" list matches GitHub's runs for its branch and the `ci_attempts`
on its `unit-end` (1, 1, 1, 1, 1, 2). Standing decision 1 never applied: no run failed on tests/ops-backlog.test.mjs
`view writes nothing`, so there is no BF-MVFC51PRDC2J note to add.

## The collector's table

`node tests/helpers/ci-evidence.mjs --last 25 --json`, run from this worktree at 13:31Z. RS-MVFUHYLZKKV2 is TODO, so
its measurement run has not been made and nothing is excluded. Nearest-rank percentiles, as the collector computes
them, over first-attempt verdict seconds (failures included).

**Baseline**, the ten ordinary runs created before the first unit's first run (11:35:33Z): complete, ten runs.

| Run | PR | Created | ci-ok s | Result | Last job, lead s |
|---|---|---|---|---|---|
| 39413520248 | #476 | 11:14:20Z | 462 | success | ubuntu 1, 45 |
| 39411424864 | #474 | 10:56:16Z | 428 | success | ubuntu 1, 0 |
| 39411043373 | #473 | 10:52:58Z | 455 | success | ubuntu 1, 33 |
| 39405967915 | #471 | 10:09:53Z | 548 | success | ubuntu 1, 117 |
| 39404915782 | #470 | 10:01:15Z | 472 | success | ubuntu 1, 66 |
| 39390406817 | #468 | 08:01:09Z | 428 | success | ubuntu 1, 35 |
| 39390016674 | #467 | 07:57:43Z | 421 | success | ubuntu 1, 27 |
| 39389801915 | #466 | 07:55:46Z | 495 | success | test-macos, 19 |
| 39389541175 | #466 | 07:53:30Z | 187 | failure (cancelled publication) | ubuntu 2, 1 |
| 39384372795 | #465 | 07:06:17Z | 541 | success | ubuntu 1, 125 |

Baseline: p50 455 s, p90 541 s; flaky reds 0; dependency-edge delays over 60 s 0; job-close delays over 60 s 0.
Shard 1 finished last in eight of the ten.

**Program**, every ordinary run of the six units' pull requests: complete, seven runs, one first attempt per unit
(rows in the per-unit table). All seven: p50 413 s, p90 456 s. The six first attempts: p50 406 s, p90 456 s.
Flaky reds 0; dependency-edge delays 0; job-close delays 0. Shard 1 finished last in one of seven.

Other ordinary runs created during the stage: none.

## The attempts-per-PR reading since EN-MV9GSKJYWB8L

Cohort: accepted implementation units whose pull request was first published after the installed copy took
EN-MV9GSKJYWB8L (2026-10-20 10:25:52 UTC), dispatched or programmed: #473 (T-MVG3L1VVIZOK, dispatched, 1
publication) and #477–#482 (this stage, 7 publications). **8 publications over 7 PRs, 1.14 per PR**, reconciled with
the collector's publication lists; cancellations 0. The cohort has **seven units, under ten, so this is a running
count, not the rule's window**; the 1.35 reversal rule is not yet evaluable on it.

Left out: #471 (first published 10:09:53Z, before the install), #474 (a manager session's docs PR, not a unit), #476
(RS-MVGJYZIKS0QZ's plan, not an implementation unit), #472 and #475 (backlog-only, no functional run).

## Whether the stage ran unattended

From `stage-start` (11:27:45Z) to this report, the program log holds no `held`, `health`, `wake`, `released` or
`intervention` event. Its `boundary-*` events are boundary 1 (the stage start, launched and ended by the program)
and boundary 2 (this stage-end session, launched by the program at 13:28:42Z on `run-ended`). GitHub shows no
operator pull request, merge or rerun in the interval: the only PRs merged were #477–#482, each by its unit, and every
run has one attempt. **Criterion: no recorded operator action, operator attestation pending.** It is met only when
the operator confirms at review that they took no other action in the interval (docs/PROGRAM.md, section 11: zero
recorded interventions is not zero operator actions); until then it is unproved.

**Operator attestation (2026-10-21, recorded by the managing session):** asked whether they took any Orbit action
(merge, lock removal, `wake`, `orbit update` or manual git repair) between 11:27:45Z and 13:43:43Z on 2026-10-20,
the operator answered: "I didnt take any action, I've just returned to my device and its done". **The unattended
criterion is met:** the stage ran from `stage-start` through `program-stop` with no operator action, recorded or
otherwise.

## Boundary holds and their cause

None. No BF-MVFC51PRDC2J notes.

## Tasks

- Closed by accepted units and marked DONE here with their actuals (`backlog_cli.mjs done --run --unit`):
  CH-MVGJES6CDW07, CH-MVFUHYDFAKQ8, CH-MVFUHYHNNFCR, CH-MVFUHYUBL1CI, CH-MVFUHYQ30XDT, CH-MVGKI0G4ST0U.
- Routed: none. Transferred: none. Found: none (every unit-end lists `found: []`, and the run's mint was `none`).

## Cost and time against appetite

- Appetite: one stage, so its share is the whole `budget_usd` 60 (60 × 6 / 6).
- USD: supervisor 1.06, boundary 1 0.59, this boundary about 1.55 at the `stage-end` log (its final cost is in the
  PR body), USD 3.2 in all at that log, about 5% of the appetite (variance about −56.8), below the USD 4 to 14
  forecast. `program status` books
  this boundary at its USD 8 cap, cost unknown, until it settles. Agent sessions ran on Codex (gpt-6.1-sol) and are
  token-only, so their USD is unknown, not zero; usage covers 6 of 6 launches.
- Time: `stage-start` 11:27:45Z to the last acceptance 13:28:42Z, 2 h 1 min, against the plan's 1.5 to 3 hours.
  Unit cycles 13 to 24 min (795 to 1442 s, median about 17 min), inside the plan's 15 to 30 min; none near
  `agent_minutes` 60.

## Metrics (section 11)

- Accepted units 6; skipped 0; superseded 0; retries 0.
- First-pass share: `program status` reports 1.0 (no run retry); by CI publications it is 5 of 6, since unit 6's
  actuals record `first_pass: false` for its one fix round.
- Cost per accepted unit USD 0.18 (supervisor and boundary only; agent USD unknown).
- Surface mismatches 0; conflicts 0. Escalations 0; questions 0; interventions recorded 0; plan churn 0.
- Cache rate 0.98. Forecast overhead USD 0.28 per unit, no breach.

## Decisions and rejected alternatives

Agent decision (2026-10-20, yolo): the attempts-per-PR cohort is #473 plus #477–#482. Why: these are the accepted implementation units whose first publication followed the 10:25:52Z install, as docs/BATCH.md selects it. Alternatives: the six programmed units only, 7/6 = 1.17 (rejected: the rule counts dispatched units too); adding #476's plan PR, 9/8 = 1.13 (rejected: a plan is not an implementation unit).

Agent decision (2026-10-20, yolo): unit 6's per-unit row reads its first pull request run 39427993749, though it failed, and adds the final-head run beside it. Why: the program asks for attempt 1 of the unit's first run, and that head already held the refreshed partition. Alternatives: the green final-head run only (rejected: not the first observation); leave unit 6 out as red (rejected: the red was a docs claim check, and its job timings are a complete observation).

## Open risks and questions

- Shard 1's stored overhead (78 s) and the source run's observed 141 s differ by the acceptance-evidence step. The
  refreshed partition predicts about 326 s per shard; whether shard 1 stays balanced needs more ordinary runs.
- The program cohort's p50 (413 s) is below the baseline's (455 s), but these are seven configurations, one run
  each, so the stage gives no measured effect. A4, a fourth shard and larger runners remain decisions for later,
  on more data (RS-MVFUHYLZKKV2's measurement run is still to be made).
- The gate study's historical claim check now reads a pinned snapshot revision (#482); a later refresh that moves
  that file again will not break it.

## Dependencies changed

None. No plan dependency changed and there was no re-plan.

## Next

Stage `ci-levers` is the program's only stage, so the program ends after this report lands. The operator's review
settles the unattended criterion by attestation. The installed copy is behind `origin/main`; the operator's
`orbit update` at an idle point picks up this stage's workflow changes for local tools (CI already reads them from
`main`).

## Intake

### critical

- none

### minted-not-admitted

- none

### found-held

- none

### operator-minted

- none

### claimed-blocking-but-rejected

- none

## Intake

### critical

- none

### minted-not-admitted

- none

### found-held

- none

### operator-minted

- none

### claimed-blocking-but-rejected

- none
