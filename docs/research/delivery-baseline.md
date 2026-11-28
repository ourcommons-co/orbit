# Delivery baseline: the programs and batch runs of 2026-10-05 to 2026-10-13

Task RS-MV6CIPWHJBYB. Four research reports measured Orbit's delivery on one docs-only program, 2026-10-08-1, and
each ended with "capture baseline A first". This is that capture, from every record still on disk or on GitHub for
the batch runs and programs since 2026-10-05: 76 unit rows in `delivery-baseline.json`, 61 of them accepted. Every
figure below traces to a row field or a named source; where a record is absent the row says `unknown`, never 0.

Read it with its limits in mind (section "What the data cannot say"): the window holds no controlled task set,
the largest program ran on Codex whose cost is tokens rather than dollars, and the 17 rows from the older batch
runs come from GitHub alone.

## Sources and method

| Source | What it supplied | Rows it covers |
|---|---|---|
| `.orbit/chain/<run>/log.jsonl` and `run.json` on the operator's machine (23 runs of programs 2026-10-11-2, 2026-10-11-3 and 2026-10-13-1; earlier run folders were cleaned) | per unit: `agent-launched` (provider, model, cap), `unit-start` (tasks), `pr-opened`, `unit-end` (PR, merge commit, closed, found, minted, routed, `ci_attempts`, usage, cost), `handover-ready`, `agent-time-limit`, `recovery-launched`, `stop` | 59 unit launches |
| `.orbit/programs/<id>/log.jsonl` | `health` (code, response, delay), `unit-accepted` (CI reading), `boundary-*`, `held`, `run-ended`, `replan`; boundary cost from `boundary-ended.cost_usd` | the same 59, and the gaps between them |
| `node ops/backlog_cli.mjs actuals --json` | task kind, points at mint and close, origin, mint and close commits, the recorded actuals (`cycle_minutes`, `ci_attempts`, `first_pass`, model, PR) | every row with a task |
| `gh pr list --state all` and `gh run list --branch <unit branch>` (pull_request runs; cancelled runs excluded), `gh run list --branch main` | PR open and merge times, CI attempts, each run's duration and created-to-started delay, re-run attempts; main's runs for queue delay and growth | 69 merged unit PRs (52 matched to logged units, 17 older batch units known from GitHub only), 283 runs on main |
| backlog bug records (`backlog/bf-*.md`, `backlog/archive/bf-*.md`) | whether a bugfix minted on or after the unit's close names the unit's task | 50 rows with a known task |
| batches/2026-10-11-3/REPORT.md | the program's own settled metrics (`cost_per_accepted_unit`, `accepted_units`, `first_pass_share`) | one program |

Derivations, one per column family:

- **Phases**: gate = `agent-launched` to `unit-start` (reading the handover, the green-base wait for main's CI,
  `npm ci`); work = `unit-start` to `pr-opened` (coding and the local suite); landing = `pr-opened` to `unit-end`
  (branch CI and the merge); cycle = `unit-start` to `unit-end`, the definition docs/research/program-calibration.md
  uses; lead = `agent-launched` to `handover-ready`.
- **Outcome**: accepted when `unit-end` carries a merge commit; `ended-unmerged` when the agent logged `unit-end`
  without one (the boundary merged it later: three rows); `time-limit`, `stopped: <code>` and `run-ended: <reason>`
  from the run and program logs; `accepted (GitHub record only)` for the 17 rows without a run log.
- **First-pass share**, two definitions kept apart as docs/research/delivery-evaluation-baseline.md asks: the
  program metric (no `test-failure` health episode and `ci_attempts` 1 on `unit-end`, over accepted logged units)
  and by attempts (exactly one non-cancelled pull_request run on the PR, over accepted units with GitHub data).
- **CI attempts**: non-cancelled pull_request runs on the unit branch. **Queue delay**: `startedAt` minus
  `createdAt` of each run. **Flake**: a run whose latest GitHub attempt is above 1 and green, that is a red run
  re-run on the same commit with no change; a red run fixed by a new commit is a failure, not a flake.
- **Time between units**: for consecutive launches inside one program, `handover-ready` (or the unit's last
  event) to the next `agent-launched`, with the cause taken from the program events inside the gap (health
  code and response, boundary-pending, held, run-ended, replan); a gap with none of them inside one run is a
  handover.
- **Later bug cites**: bugfix records whose `created` date is on or after the task's close and whose body names
  the task id. It counts citations, which are not all causal.
- **Cost**: Claude units carry `cost_usd` from `unit-end`; Codex units carry tokens only (chain/codex.mjs's rule:
  subscription tokens have no price); overhead is the sum of `boundary-ended.cost_usd` per program, beside the
  program's own settled `cost_per_accepted_unit`.

The collection ran as three scratch scripts (collect the run and program logs, fetch GitHub into a cache, join
and compute) on 2026-10-14 against main at the commit this report lands on; they are not committed, as this task's
criteria allow research docs only. The rules above are enough to recompute every column.

## Units

76 rows in `delivery-baseline.json` (`units[]`), each with `task`, `kind`, `points`, `origin`, `program`, `plan`,
`run`, `unit`, `provider`, `model`, the five timestamps, the phase minutes, `pr`, `merge_sha`, `outcome`,
`ci_attempts_agent`, `ci_attempts_github`, `ci_run_minutes`, `ci_queue_minutes`, `ci_flake_reruns`,
`ci_failures`, `cost_usd` or `tokens`, `first_pass_attempts`, `first_pass_metrics`, `test_failure_episodes`,
`health_events`, `found`, `minted`, `routed`, `time_limit`, `recovered`, `later_bug_cites` and a `sources`
map naming where each field came from.

| Program or plan | Launches | Accepted | Elapsed | Accepted per hour | Provider and model | Boundaries |
|---|---|---|---|---|---|---|
| 2026-10-11-2 | 2 | 2 | 2.2 h | 0.91 | Claude, opus | 1, USD 0.98 |
| 2026-10-11-3 | 52 | 40 (+1 merged by a boundary) | 52.5 h | 0.76 | Codex, gpt-6.1-sol | 33, USD 96.90 |
| 2026-10-13-1 (stopped by the operator on 2026-10-14 after unit 4) | 5 | 2 (+1 merged by a boundary) | 4.7 h | 0.43 | Codex, gpt-6.1-sol | 4, USD 5.56 |
| backlog-features, backlog-polish, backlog-review, backlog-tooling, program-plumbing (batch runs, 2026-10-05 to 2026-10-10) | unknown | 17 (GitHub record only) | unknown | unknown | unknown (actuals name claude-opus where recorded) | none (batch runs) |

Outcomes of the 59 logged launches: 44 accepted; 3 ended unmerged and merged by the boundary; 7 hit the Codex
`agent_minutes` cap (4 ended there; 3 still landed after a same-unit recovery; 6 recoveries ran in all); 4
stopped at the green-base gate (`base-red`: two on a main run still in progress, one on a cancelled run, one on a red main); 2 stopped
`test-failure` after two red CI rounds; 1 run crashed twice on a Codex capacity error; 1 was live at collection.

## Measures

In the words of docs/research/program-calibration.md and docs/research/delivery-evaluation-baseline.md.

**Accepted units per elapsed hour**: 0.76 for 2026-10-11-3 (40 accepted in 52.5 h), 0.43 for the stopped
2026-10-13-1 (2 in 4.7 h), 0.91 for the two-unit 2026-10-11-2. Not computable for the batch runs.

**Cost per accepted unit at observed overhead**:

| Program | Agent cost per accepted unit | Overhead per accepted unit (boundaries, observed) | Program's own settled figure |
|---|---|---|---|
| 2026-10-11-3 | tokens: 157,951 input and 26,663 output per accepted unit (Codex, no dollar price; cache reads not counted) | USD 2.42 (96.90 over 40) | USD 2.83 (`cost_per_accepted_unit`: settled USD 115.98 over 41, supervisors at their allowance) |
| 2026-10-13-1 | tokens: 256,308 input and 48,786 output per accepted unit | USD 2.78 (5.56 over 2) | not yet recorded |
| 2026-10-11-2 | USD 0.86 and USD 4.16 (Claude, `unit-end.cost_usd`) | USD 0.49 | not recorded |

The overhead figure is observed boundary spend only; supervisors on Codex settled at USD 0 (token-only) and the
program's settled figure charges them at the allowance, which is why its USD 2.83 sits above the observed USD 2.42.

**First-pass share of accepted units**: 0.82 by the program metric (36 of 44 logged accepted units had no
`test-failure` episode and one CI attempt) and 0.80 by attempts (49 of 61 accepted units' PRs had exactly one
non-cancelled run). The two definitions differ on the three boundary-merged units and the GitHub-only rows.

**CI attempts per pull request and queue delay**: 1.20 attempts on average over 61 merged unit PRs (12 needed a
second or third run); a branch run takes 9.3 minutes at the median with no queue (median and 90th percentile
0.0 minutes). On main, 283 runs in the window: median 9.6 minutes, 13 red, only 2 queued more than two
minutes. The duration is the moving part: main's median run was 1.2 minutes on 2026-10-05, 2.3 on 10-06, 3.2 on
10-07, 9.7 on 10-08, 11.2 on 10-11, 12.4 on 10-12 and 14.4 on 10-13; the last ten runs of the window took 14.75
minutes at the median. The suite grew roughly twelvefold in eight days, and every unit pays it two to four times
(locally, on the branch, and at the next unit's gate on main).

**Time in units and between units, by cause** (59 logged launches, 56 gaps):

| Where | Minutes | Share |
|---|---|---|
| In units (launch to handover) | 2,687 (44.8 h) | 83% |
| Between units | 539 (9.0 h) | 17% |

Inside an accepted unit, the medians are: gate 10.5 min, work 29.5, landing 13.6; cycle 43.5 (quartiles 30.8 and
55.7, range 19.8 to 75.1); lead 56.8. The gate and the landing, 24 of the 57 minutes, are waits on main's CI and
the branch's CI; the work phase holds the local full suite (8.5 to 9.5 minutes per run under the box's load, run
two or three times per unit by the briefs) beside the coding.

| Cause of a gap between units | Gaps | Minutes | Median |
|---|---|---|---|
| base-red retry delay (the playbook's 30 minutes after a gate stop) | 4 | 128.0 | 31.4 |
| time cap: route and run restart | 4 | 125.2 | 22.9 |
| test-failure retry (a new run after two red CI rounds) | 4 | 110.3 | 17.2 |
| re-plan | 3 | 64.4 | 15.2 |
| boundary pending (found or routed work; the successor's wait is inside its gate, not the gap) | 17 | 63.6 | 0.6 |
| launch-failed or hang retry | 2 | 22.4 | 11.2 |
| headroom or operator hold | 1 | 7.8 | 7.8 |
| run restart, other | 2 | 4.9 | 2.5 |
| handover inside a run | 19 | 12.4 | 0.5 |

**Flake share**: 2 of 73 non-cancelled runs on unit branches were red runs re-run green on the same commit (2.7%
of runs, 2 of the 9 red runs, 22%); on main, 1 of the 13 red runs was re-run green. A red run fixed by a new
commit is counted as a failure here, so this is the floor of the flake rate, not its ceiling; the fixtures stage of
program 2026-10-13-1 holds ten tasks for fixtures that fail under a loaded box and pass in isolation.

**By task kind** (accepted units):

| Kind | Accepted | Median cycle | CI attempts | First-pass by attempts | Median output tokens |
|---|---|---|---|---|---|
| feature | 20 | 45.6 | 1.20 | 0.80 | 34,780 |
| bugfix | 7 | 41.8 | 1.14 | 0.86 | 31,574 |
| ops-view | 7 | 50.6 | 1.14 | 0.86 | 7,043 |
| docs | 5 | 30.8 | 1.00 | 1.00 | 28,476 |
| no kind recorded | 5 | 22.6 | 1.20 | 0.80 | 12,357 |
| unknown (GitHub-only rows) | 17 | unknown | 1.29 | 0.71 | unknown |

**By origin**: 57 of the 61 accepted units' tasks carry no origin (the field arrived with the 2026-10-13 mints),
3 are agent-minted found work (median cycle 55.7, first-pass 0.67) and 1 is operator-minted (29.7, 1.0). The
split is not yet informative.

**Found work and later bugs**: the 59 logged launches recorded 38 found items (0.64 per unit), 12 minted and 6
routed. Of the 50 rows with a known task, 12 are named by a bugfix minted on or after their close (7 of the 40
accepted logged units); by kind, 6 feature, 4 bugfix, 1 ops-view, 1 without a kind. A citation is not a cause.

## Against 2026-10-08-1

docs/research/program-calibration.md:149-152 measured four docs units on Claude: USD 2.70 to 6.48 per unit, cycle
times of 40 to 127 minutes, one CI attempt of 8 to 10 minutes each, and 4 h 10 min between units out of 8 h 52.

| Figure | 2026-10-08-1 | This window |
|---|---|---|
| Agent cost per accepted unit | USD 2.70 to 6.48 (Claude) | Claude: USD 0.86 and 4.16 (two units); Codex: tokens only |
| Cycle time | 40 to 127 min | median 43.5, quartiles 30.8 to 55.7, max 75.1 |
| CI attempts and run time | 1 attempt, 8 to 10 min | 1.20 attempts, 9.3 min on a branch, 14.4 min on main by the end |
| Between units | 47% of elapsed time (supervisor gone, headroom holds) | 17% (retry delays, time-cap restarts, re-plans) |
| First-pass share | 1.0 (four units) | 0.82 |

What changed: the between-unit share fell by two thirds once the supervisor-gone and stale-headroom faults were
fixed, so the elapsed time is now mostly inside units, and inside a unit it is mostly waiting on test runs: the
gate and the landing are 24 of 57 minutes, and the local suite is run two or three times inside the work phase.
The suite itself grew from about one minute to fourteen over the window. The tail is now made of the playbook's
30-minute base-red delay (four times, on main runs that were still going), the Codex time cap reached while a
green PR waited for CI (four endings), and re-plans.

## What the data cannot say

- **No controlled task set.** Units differ in task, kind, points and provider; no figure here is a treatment
  effect. The next capture on the same method can show direction, not cause.
- **Codex cost is tokens only.** Agent cost per accepted unit is a dollar figure for two Claude units and a token
  figure for 57 Codex units; the program's `cost_per_accepted_unit` counts overhead at allowances. EN-MV6CIQJHURDS
  (Codex token usage in the session log) would make the token figure repeatable from one source.
- **Interventions are unrecorded.** The operator's merges, holds and worktree repairs leave no event;
  EN-MV6CIQAEFI1F (an operator intervention event) would record them.
- **CLI versions are unrecorded.** Two Codex CLI versions ran in the window (the 0.159.3 rollout format arrived
  mid-program); EN-MV6CIQ5VHRPR (the CLI version on `agent-launched`) would split the rows.
- **Supervisor and boundary overhead is not in the forecast.** EN-MV6CIQEYYNCM would carry it; here it is the
  boundary sum per program beside the settled figure.
- **Origin is unknown for 57 of 61 accepted units**, so the by-origin split waits for a window of tasks minted
  after 2026-10-13.
- **The 17 GitHub-only rows** have no start, no phases and no health history; their cycle time is `unknown` unless
  the task's close recorded it.
- **Flakes are undercounted**: only same-commit re-runs are visible; a fixture that fails under load and passes in
  isolation, which the window's bug records describe five times, does not appear unless the agent re-ran it.
  RS-MV6CIQ15LUIL defines the flake class and the suite's clean wall time.
- **Operator review minutes** are not recorded anywhere.

## Recommendation

1. **Capture the next program with the same method, unchanged**, so the first comparison on these rows is
   like-for-like. Effort: an hour after the program ends. Owner: the operator or the agent that ends it.
2. **The parked experiments, against their own gates.**
   - prefix-stability's C (a controlled handover comparison on cost per accepted unit, 15 percent target): still
     blocked. The observational comparison it asked for first is now possible on tokens per accepted unit
     (157,951 input per unit in 2026-10-11-3), not on dollars.
   - bounded-routing's D (route eligible questions to a cheaper model): still blocked, for the reason its report
     gives: no question of the eligible kind was asked (2026-10-11-3 logged 0 questions).
   - acceptance-evidence's audit R and its placement A: its gate is m1 ≥ 1 or m3 ≥ 1 in 20 units; m3
     (integration misses, red main runs whose failing test passes on both parents) is still unmeasured here. The
     13 red runs on main are the population to measure it on. Its merge-queue rule (m3 ≥ 1, or stale shared-file
     merges above 10 percent) is likewise undecided on evidence, but the gate-wait figures above give a second
     reason to ask the operator for the queue: every unit waits for main's run on the previous merge, 10.5
     minutes at the median.
   - delivery-baseline's fixture cases C1 to C12: still blocked, they need a fixture project and a grant.
   - the design-map pilot NF-MV66KDY2QYDS's Q&A probe: permitted. Its "Against the baseline" section can name the
     figures a better first-round question would move: the 12 units later named by a bug, the 0.64 found items
     per unit, and the cycle minutes of the units those bugs cost.
3. **The figures name the speed levers** without choosing among them: the gate (10.5 min) and the landing
   (13.6 min) are waits on CI runs of a suite that grew twelvefold; the 30-minute base-red delay and the
   time cap reached during a CI wait cost 253 minutes in 2026-10-11-3; the local suite is run two or three times
   per unit. Any change to them should be measured on this method, with first-pass share and CI attempts as the
   quality guard (0.82 and 1.20 here).

## Repository claim checks

These read-only checks pair the report's claims about current behaviour with their source. They establish current
behaviour, not the measured effects; the local records (`.orbit/`) are ignored by git and not re-checkable from the
repository by design. Results are from 2026-10-14 at the commit this report lands on.

```sh
# First-pass needs no test-failure episode and unit-accepted ci=success (the program metric used above).
grep -qF "e.code === 'test-failure') && ctx.entries.some(e => e.event === 'unit-accepted' && e.run_id === u.end.run_id && e.unit === u.unit && e.ci === 'success')) firstPass++;" chain/program-model.mjs
# The playbook's base-red delay is one 30-minute retry.
grep -qF "'base-red': retry([30])," chain/playbook.mjs
# The agent's green-base gate waits up to 20 minutes for a run still going on main.
grep -q "up to 20 minutes" chain/briefs/AGENT.md
# Codex units are ended at agent_minutes by the agent monitor; Claude has no time cap.
grep -q "agent-time-limit" chain/codex-agent.mjs && ! grep -q "agent-time-limit" chain/claude-agent.mjs
# Main's CI runs share one concurrency group per ref and are not cancelled by a newer push.
grep -qF 'group: ${{ github.workflow }}-${{ github.ref }}' .github/workflows/test.yml && grep -qF "github.ref != 'refs/heads/main'" .github/workflows/test.yml
# The backlog-only skip applies to pull requests only; a push to main runs the full matrix.
grep -qF 'if [ "$EVENT" = pull_request ]; then' .github/workflows/test.yml
# The full suite is one node --test over every test file.
grep -qF '"test": "node --test tests/*.test.mjs"' package.json
# The briefs ask for the full test command at the end of a unit and in the verify step.
grep -q "full test command" chain/briefs/AGENT.md && grep -q "full test command" chain/briefs/BACKLOG-UNIT.md
# Codex cost is tokens, never a dollar price.
grep -qi "token" chain/codex.mjs
```
