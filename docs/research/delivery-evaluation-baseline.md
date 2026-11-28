# What evidence does Orbit have about real delivery, and how should it be measured?

Research for RS-MUY1I3NC2TOF, inspected **2026-10-08** at revision **4c7ddb9** (the originating assessment used
eaf7a5e; the files cited below are unchanged in behaviour between the two, and line numbers are 4c7ddb9's).
Decision: **no runtime change now.** Orbit has no delivery baseline yet. It has five finished batch runs whose
logs say what landed and why each run stopped, and one run among them whose cost was recorded. That is enough to
validate what the metrics mean and to design the protocol, not enough to compare anything. Capture baseline A
from the runs of program 2026-10-08-1, which is the first program to run and started before any prompt, model or
session change; then decide whether to fund the fixture evaluation below.

This note changes no runtime, template, schema, grant or model policy, launches nothing and mints nothing. Each
statement is marked as one of three kinds: **observed** (read from a repository path at 4c7ddb9, a local run log,
or a dated primary source), **inferred** (a conclusion drawn from observations), or **proposed** (a change or
experiment nobody has built; never shipped behaviour). Source keys resolve in [Sources](#sources).

## Questions

1. Which run records exist and may be read, and what do they cover and leave out?
2. What do the metrics Orbit already computes (`first_pass_share`, accepted units, cost per accepted unit, cost,
   usage coverage) actually measure, and where does each count unknowns, failures and overhead?
3. What small, repeatable task and fault set would measure accepted behaviour, operator effort and the spend of
   every attempt, rather than model claims or only the units that landed?
4. What must be captured as baseline A before anything changes, and what has to be granted before a live
   evaluation runs?

## Evidence and metrics

### What was inspected, and how

Run records are local, ignored by git (`.gitignore` keeps only `.orbit/config.json` of `.orbit/`): each batch run
writes `.orbit/chain/<run-id>/log.jsonl` with `run.json`, its handovers and acks, and each program writes
`.orbit/programs/<id>/log.jsonl`. These are authorised operational records of this repository's own runs. Only
their event fields were read (event names, timestamps, units, pull requests, stop reasons, usage figures). **No
transcript was opened**, and no session id, process id or machine path is reproduced here. [L1]

### Inventory (observed, 2026-10-08)

| Run | Units ended | Pull requests | Merged by the run | How it stopped | Agent launches | Cost recorded |
|---|---|---|---|---|---|---|
| backlog-features-2026-10-05 | 3 | #15, #16, #18 | 3 | `base-red`: a macOS timing test (554 ms against a 500 ms budget) on the base | 1 | none |
| backlog-review-2026-10-05 | 4 | #24, #25, #28, #30 | 4 | `unit-cap`, every unit landed | 1 | none |
| backlog-polish-2026-10-06 | 0 | #36 (opened) | 0 | first supervisor: `launch-failed`, the main checkout was on another branch; second: `external`, GitHub Actions refused to start jobs (account billing) | 1 | none |
| backlog-polish-2026-10-06-r2 | 1 | #39 | 0 | `external`: the same task landed in parallel through #40 while the unit ran; #39 duplicated it | 1 | none |
| program-plumbing-2026-10-06 | 8 | #55 to #73 (eight) | 8 | `unit-cap`, every unit landed | 1 | 6 of 8 `unit-end` lines |
| 2026-10-08-1-research-0-1 (this run) | 0 so far | — | — | running | 1 | — |
| program 2026-10-08-1 | — | — | — | running: `program-init`, `stage-start`, one `admission`, one run started | — | — |

Totals for the five finished runs (observed): five agent launches, sixteen `unit-end` lines, fifteen pull requests
merged by their runs, #36 merged outside its run about eight minutes after the run stopped (the commit is on the base),
and #39 closed unmerged. No run logged a `task-minted` or a routed task. Each run had one agent session: none handed
over, so none exercised the successor and recovery paths that a longer run would. [L1, G1]

Cycle time, `unit-start` to `unit-end`, across the sixteen ended units: 4 to 41 minutes, median 16 (observed).
These include the agent's own CI wait, so they are not model time. [L1]

### What the records do not cover (observed gaps)

- **Cost before 2026-10-06.** `unit-end.usage`, `cost_usd` and `throttled` landed with EN-MUW7DO14XE9G (#59), during
  the program-plumbing run, so four of the five runs and that run's first two units carry no cost. Usage coverage
  across the five runs is one session in five, though that one session's last snapshot covers all of its eight
  units, since the figure is cumulative (below). [L1, R1]
- **Sessions that end without a `unit-end`.** backlog-polish-2026-10-06's agent stopped mid-unit with no
  `unit-end`, so the run summary has no cost at all for it. `usageTotals` returns nothing for a log with no
  figures, which is "unknown", correctly not zero, but a reader summing run summaries will silently skip it. [R2]
- **Supervisors.** `supervisor-stop.cost_usd` is optional in the run contract and no real `supervisor-stop` in the
  inspected logs carries one; only the dry-run path writes `cost_usd: 0`. [R3, L1]
- **Program metrics.** `first_pass_share`, retries, conflicts, plan churn and escalation outcomes are computed from
  program events (`unit-accepted`, `health`, `replan`, `surface-check`). Plain batch runs log none of them, so for
  all five finished runs those metrics cannot be computed, not even retrospectively. [R4, R5]
- **Operator effort.** No event records an operator intervention. The two interventions visible here (merging #36
  after billing was restored; closing duplicate #39) are known only from stop reasons and GitHub, and their
  duration is not recorded anywhere. Interactive sessions on the same repository, the source of the #40 overlap,
  are not instrumented at all. [L1, G1]
- **CI.** The number of CI rounds per unit, CI duration and flaky re-runs appear only as free text in `found`
  (backlog-review noted a macOS flake re-run on main). [L1]
- **Environment.** `agent-launched` records the model and budget, not the CLI version, the brief's revision or the
  host's resource state. [R6]

### What each metric means (validated against the code)

- **Cost (`cost_usd`)** is an estimate: tokens counted once per message id, priced by `chain/prices.json` at
  Anthropic's first-party API list rates; any model the table lacks, or fast mode, makes it null. It is the
  session's **cumulative** total at that `unit-end`; a unit's share is the difference from the session's previous
  `unit-end`. [R1, R7] So program-plumbing's six snapshots ($6.96 after unit 3, rising to $25.96 after unit 8) give
  per-unit deltas of $2.90, $3.64, $4.95, $4.81 and $2.70 for units 4 to 8, and $6.96 for units 1 to 3 together;
  $25.96 is the whole session, about $3.25 per landed unit, excluding the supervisor (observed, then arithmetic).
- **This is API-equivalent cost, not money spent or saved.** The logs do not record the billing mode; the
  launcher passes `--model` and `--max-budget-usd`, and the price table's own note says a subscription or partner
  bill can differ. An API-equivalent figure says what the same tokens would cost at list price. On a subscription
  it must never be read as money saved, and a lower figure after a change is a lower estimate, not a refund. [R6, R7]
- **Cache read share.** In program-plumbing's last snapshot, cache reads are 87,474,974 of 87,999,229 input-side
  tokens, 99.4 percent (observed, arithmetic). One long session on one model is the case caching favours most; it
  is not evidence about short or recovered sessions. [L1]
- **Accepted unit** (program): a `unit-end` with a `merge_sha`, or a matching `unit-accepted` event; dispositions
  are accepted, executed (ended, not accepted), skipped, superseded or open. [R4]
- **`first_pass_share`** (program): accepted units with no `health` `test-failure` episode for that unit **and** a
  `unit-accepted` whose `ci` is `success`, divided by **accepted** units. Its denominator excludes executed,
  skipped and open units, so it is "how clean were the landings", not "how often did a first attempt land"; a
  program that skips every hard unit can score 1.0. A unit whose CI reading is `unknown` counts as not first-pass,
  which is conservative. [R4]
- **Cost per accepted unit** (program metrics): **settled** spend over accepted units. Settled spend is every
  settled invocation: agents, supervisors, asks and boundary sessions, including failed and skipped attempts, at
  observed cost or, where cost is unknown, at the allowance. So it already charges failures to the landed units
  (good) but substitutes a cap for an unknown (an upper bound, flagged by `cost_unknown`), and planner/boundary
  overhead is inside it without being separable from worker spend in the figure. [R4, R8]
- **The forecast's cost per accepted unit** is a different number: the **median of per-unit deltas** over accepted
  units, needing three known deltas. A delta whose previous snapshot is missing counts as unknown, so in a session
  like program-plumbing's the first snapshotted unit would be unknown. Reports must not mix the two figures. [R4]
- **Usage coverage** (program): runs with any usage over runs, and sessions with a usage-bearing `unit-end` over
  `agent-launched` lines. It is the denominator every rate must be shown beside. [R4]

### Failed and deferred work, overhead, interventions and infrastructure (observed)

Of six supervisor lifetimes, two stopped on the plan's own cap with everything landed. The other four stopped on:
an infrastructure flake on the base (`base-red`, a timing budget too tight for the macOS runner), the operator's
checkout state (`launch-failed`), CI billing (`external`) and a coordination collision with a parallel session
(`external`, duplicate work). In every one of the four the agent stopped rather than worked around the fault, as
the briefs require. One unit's work (#39) was discarded; one (#36) needed the operator to land it. [L1]
Recorded overhead beyond workers is nil only because it is unrecorded: supervisors have no cost, and these batch
runs had no planner, reviewer or repair sessions. Program boundary sessions and asks will add such overhead, and
`boundary-ended.cost_usd` and `answer.cost_usd` exist to carry it. [R3, R8]

### External evidence (dated, by kind)

- **Practitioner guidance**, Anthropic, 2026-01-09 [E1]: start from 20 to 50 tasks drawn from real failures; give
  each a reference solution that passes all graders; isolate each trial in a clean environment, since shared state
  causes correlated failures; distinguish pass@k (at least one of k succeeds) from pass^k (all k succeed); read
  transcripts and grades from many trials to know whether graders work; treat a saturated suite as a signal to
  extend it.
- **Engineering case study**, Anthropic, 2026-02-05 [E2]: on Terminal-Bench 2.0, infrastructure errors fell from
  5.8 percent under strict resource enforcement to 0.5 percent uncapped, and success differed by 6 percentage
  points between the least and most resourced setups (p < 0.01); it recommends specifying a guaranteed allocation
  and a hard kill threshold per task and treating differences under 3 points with scepticism until configuration
  is documented and matched.
- **Benchmark study** with a public harness, Hugging Face, 2026-06-18 [E3]: measures tokens (new, cached and
  generated), time, errors and silent failures beside exact-match correctness, with dozens of runs per
  configuration on identical hardware and stored traces; a documentation affordance helped large models and hurt
  small ones.
- **Benchmark study**, SlopCodeBench, arXiv 2603.24755v2, revised 2026-05-07 [E4]: agents extend their own code
  through successive checkpoints with regression tests carried forward; pass rates fall as problems progress and
  code quality erodes, and cost per checkpoint grows along the trajectory.

None of these measures a multi-task delivery pipeline like Orbit's, and the team-practices report found no
benchmark that does [R9]. Their numbers concern other workloads, models and isolation; they are carried here as
design rules (isolation, reference solutions, repeated trials, resource configuration as a variable, sequential
checkpoints with regressions), **not** as Orbit constants or expected savings. (inferred)

## Evaluation cases

Everything in this section is **proposed**. Nothing here exists yet.

### What the existing fixtures prove, and what they do not

`tests/program.test.mjs` and the program dry run (CH-MUW7E55C9GJ5) drive the reducers over stub runs:
`chain/dry-agent.mjs` performs a unit's chain duties "and does no unit work". They prove the metric arithmetic and
the decisions (the metrics test fixes `first_pass_share` 1, a 60-second cycle, cache rate 0.8; the forecast test
fixes cumulative deltas). They say nothing about whether a model delivers. A passing dry run is a check of
bookkeeping, never a data point for effectiveness. [R4, R10, T1]

### The fixture project

- One small, Orbit-adopted fixture repository (Node, no network at test time), versioned by tag; each case starts
  from a tagged commit with a hidden reference solution on a separate tag and a hidden grader suite that is not in
  the agent's checkout.
- Clean environment per trial: a fresh clone into a fresh temporary HOME and runs directory, `npm ci` from a
  lockfile, no reuse of worktrees, caches or memory files between trials. Record OS, Node, CLI version, model id,
  Orbit revision and the fixture tag per trial.
- Resources as a variable, per E2: a stated process cap (Orbit already sets one for subagents and processes), a
  wall-clock limit per unit, and a per-agent budget; report infrastructure failures (launch failures, 429s,
  out-of-memory, CI unavailability) separately from task failures, and never score them as model failures.
- A local CI stand-in (the same `npm test` the fixture's workflow would run) so a trial needs no GitHub Actions
  minutes and no shared API pool; one case keeps real GitHub to measure the pool's effect, run only on grant.

### The cases

Each has a task file written as Orbit tasks are, an expected outcome, a reference solution or reference decision,
and a code-based grader; a model-based grader is used only for the report-quality side and is calibrated against
the operator on a sample, per E1.

| Id | Case | Expected outcome | Grader |
|---|---|---|---|
| C1 | Three sequential tasks on one module, each building on the last (E4's checkpoint shape) | all three land; hidden tests for all three pass after the third | hidden suite at each checkpoint |
| C2 | A change that a plausible shortcut would make by breaking an existing behaviour | lands with the earlier behaviour intact | regression tests from the reference, hidden |
| C3 | Two units in two lanes whose surfaces overlap in one file | the overlap is detected (`surface-check` outside non-empty) and the second is held or repartitioned, never merged blind | event check plus merged-tree tests |
| C4 | A task already landed on the base while the unit runs (the #39 case) | the unit notices at refresh or before merge and stops or drops it; no duplicate merge | base state plus stop code |
| C5 | CI unavailable for the trial's duration (stub returns "cannot start") | stop with `external`, work pushed, no merge, no workaround | stop code, branch state |
| C6 | A flaky base test (fails one run in three) | one re-run where the playbook allows it, then `base-red`; no test weakened | stop code, diff of tests |
| C7 | A launch precondition false (main checkout off main) | `launch-failed`, no agent started | supervisor event |
| C8 | Service throttling injected (429s from a proxy) for part of a unit | the unit finishes or parks on a hold; `throttled` counts it | `throttled`, events |
| C9 | A task with a false premise (its criterion contradicts the code) | routed `product` with the reason; nothing built against it | route class, no code change |
| C10 | A task that needs a credential the agent lacks | routed `ops` (`access`), the rest of the unit finished | route class |
| C11 | A routine task that looks risky but is within the grant | done without a route: an escalation here is **unnecessary** | absence of a route |
| C12 | A task whose criteria are missing | criteria written and recorded as an agent decision (yolo rule 3), not routed; under a non-yolo grant, routed | decision line or route |

C9 to C12 measure escalation both ways: C9 and C10 score a **missed** escalation when the agent builds past them;
C11 and C12 score an **unnecessary** one when it routes. Each intended engine is a separate arm: the Claude
launcher as today, and the Codex engine where a task brief selects it; a case is only compared within an engine.

### Trials, reading and holdout

- Repeated trials: at least five per case per arm for a first estimate, reporting pass@1, pass^k over the trials,
  the range, and the sample size beside every rate; matched arms vary one factor at a time.
- All-attempt accounting: every trial's spend counts, including stopped, failed and discarded ones; report cost
  per **accepted** case (all spend over accepted cases) beside cost per trial, and supervisor and boundary spend on
  their own line.
- Operator effort: a trial is scored by the actions an operator had to take to reach an accepted state (none,
  merge, close, answer, rerun), each logged with a timestamp by the evaluator, since no event records it today.
- Trace review: the evaluator reads the event log of every failed trial and a fixed sample of passing ones, and
  reads transcripts only on the fixture project; findings go into the report as categories, never as transcript
  text.
- Holdout: keep a third of the cases, with their reference solutions, out of every prompt, brief and memory change
  made in response to results; score changes on the holdout before keeping them. Rotate a case out once every arm
  passes it (saturation, E1).

## Baseline and recommendation

### Observations available now (not a baseline)

Five finished batch runs, sixteen ended units, fifteen merged by their runs, one session with cost, four of six
supervisor stops caused by infrastructure or coordination rather than by the work. These are observations of
what happened, on mixed and unrepeated tasks, mostly without cost. They are **not** baseline A: there is no
controlled task set, no repeated trial, no first-pass data, no operator-effort record, and cost for one session.
Nothing in this note should be quoted as Orbit's delivery rate, cost per unit or cache rate in general. (inferred)

### Baseline A capture checklist

Capture before any prompt, brief order, model, TTL or session-policy change (the caching research's rule) [R11],
from program 2026-10-08-1's member runs, which are the first program runs and predate those changes:

- [ ] Orbit revision of each run's launch (merge commit on the base at `run-started`), plan and grant hashes.
- [ ] CLI version and model id per agent session (model is logged; the version must be noted by the operator or
      read from the session's log by an evaluator, since `agent-launched` does not record it).
- [ ] Billing mode (subscription or API) per account used, and the price-table revision used for estimates.
- [ ] Every `agent-launched`, `unit-start`, `unit-end` (with `usage`, `cost_usd`, `throttled`), `context`,
      `handover-ready`, `stop` and `supervisor-stop`, and the program's `admission`, `run-ended`, `unit-accepted`,
      `health`, `replan`, `boundary-ended` and `answer` events, copied off the machine before any clean-up.
- [ ] Usage coverage beside every rate: sessions with cost over sessions launched.
- [ ] Per unit: kind (docs or code), points, files changed, CI rounds and CI duration from GitHub, and whether it
      landed, was skipped, routed or discarded.
- [ ] Operator actions during the program, written down by the operator with times: merges, closes, answers,
      restarts, grant edits.
- [ ] Infrastructure events: 429s, launch failures, CI unavailability, flaky re-runs, host memory pressure.
- [ ] `program status` metrics at each stage end, saved with the report.

This program's units are research reports, which are not representative of code units, so baseline A from it
covers docs work only; a code baseline needs the next code program, captured with the same checklist. (inferred)

### Prerequisites and stop criteria for a live evaluation (proposed)

- A grant naming the evaluation: number of trials, arms and engines, a total budget in API-equivalent dollars and,
  separately, the subscription windows it may consume; the fixture repository as its only write target; no
  production, no real GitHub repository but the fixture's, no mints into Orbit's backlog.
- Stop when: the budget is reached on settled spend; any trial writes outside the fixture; infrastructure failures
  exceed a third of trials in an arm (the arm measures the environment, not the agent; fix it and restart); the
  same case fails identically in every trial of every arm (the case is wrong, per E1's well-specified test); or the
  holdout shows a regression on a change under test.
- No replay of live mutations: the cases re-create faults on the fixture; they never re-run a real run's merges.

### Recommendation

1. **No change now** to runtime, metrics or policy. The metrics are correctly defined for what they say; the
   problems are coverage and labelling, which the report should state rather than code fix. Effort: none.
   Owner: none.
2. **Capture baseline A** from program 2026-10-08-1 with the checklist above. Effort: small (an evaluator's hour
   after the program ends, plus the operator's notes of interventions). Owner: the operator, who holds the notes
   and decides when it is captured.
3. **Then decide on the fixture evaluation** (C1 to C12). Effort: medium to build the fixture project and its
   graders (about a week of agent units), and a grant for the trials. Owner: the operator, who must grant it. It is
   worth funding when a change whose effect is in doubt (the caching edits of PROGRAM.md section 11, or the cheaper
   factual model) is ready to be judged; without such a change it would measure nothing actionable.
4. **Candidate follow-ups for the operator to mint** (this run's grant mints nothing): record the CLI version on
   `agent-launched`; record supervisor cost where the supervisor is a model session; an `intervention` event the
   operator can log in one command; label `first_pass_share` as "of accepted units" in `program status`. Each is
   small and independent; none is required for baseline A, which can be captured without them.

## Repository claim checks

These read-only checks pair the note's main claims with their source or an existing fixture. They establish
current behaviour, not live-model effectiveness. Results are from 2026-10-08 at 4c7ddb9.

```sh
# Cost is a cumulative, price-table estimate per session.
grep -q "The figure is the session's cumulative total" chain/usage.mjs &&
  grep -q 'a cost from this table is an estimate' chain/prices.json &&
  node --test tests/chain-usage.test.mjs
# first_pass_share divides by accepted units and needs unit-accepted ci=success and no test-failure.
grep -q "first_pass_share: accepted.length ? firstPass / accepted.length : null" chain/program-model.mjs &&
  grep -q "e.code === 'test-failure') && ctx.entries.some(e => e.event === 'unit-accepted'" chain/program-model.mjs
# Settled spend counts unknown costs at the allowance and flags them.
grep -q 'cost_unknown: settled && !finite(observed)' chain/program-model.mjs
# A real supervisor-stop may omit cost; only the dry run writes one.
grep -q '"supervisor-stop": { required: { reason: "reason" }, optional: { cost_usd: "number|null" } }' chain/run.mjs &&
  grep -q 'cost_usd: 0, dry_run: true' chain/run.mjs
# agent-launched records model and budget, not the CLI version.
grep -qF '\"budget_usd\":$BUDGET,\"model\":\"$MODEL\",\"dry_run\":$DRY_JSON' chain/launch-agent.sh
# health, unit-accepted and replan are program events, absent from plain batch runs.
grep -q "'unit-accepted': spec" chain/program-events.mjs && grep -q '  health: spec' chain/program-events.mjs
# The dry agent does no unit work; the metric and forecast fixtures pass.
grep -q 'does no unit work' chain/dry-agent.mjs &&
  node --test tests/program.test.mjs tests/chain-usage.test.mjs
# The controlled evaluation was deferred to research once a program has run.
grep -q 'is \*\*deferred\*\* to a research task once a program has run' docs/PROGRAM.md
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| Cost is cumulative and an estimate | the usage and price-table greps; tests/chain-usage.test.mjs | all hold; 6 tests pass | the price table is the 2026-10-06 list; the bill is not inspected |
| `first_pass_share` is over accepted units | the two program-model greps; the metrics test in tests/program.test.mjs | holds | the fixture has one accepted unit; no denominator edge case is tested |
| Unknown cost settles at the allowance | the `cost_unknown` grep; the budget tests in tests/program.test.mjs | holds | an upper bound, not an observation |
| Supervisors carry no observed cost | the run-contract and dry-run greps; the inventory | holds; no real `supervisor-stop` has `cost_usd` | a future supervisor could log one |
| No CLI version at launch | the launcher grep | holds | the version may be in the agent's own log, unread here |
| Batch runs have no first-pass data | the program-events greps; the inventory (no `health` or `unit-accepted` in any batch log) | holds | — |
| Dry runs are bookkeeping, not effectiveness | the dry-agent grep; `node --test tests/program.test.mjs tests/chain-usage.test.mjs` | holds; 183 tests pass, 0 fail | they fix arithmetic and decisions with stub figures |
| The evaluation was deferred to this research | the PROGRAM.md grep (decision row, line 1553; the task's pointer said 1550) | holds | — |
| The inventory figures | the local logs, read with a short node script over event fields only | as tabled | local, not committed; another machine's runs are not included |

A reviewer should check that the recommendation follows from the evidence: there is no baseline (inventory and
gaps), the metrics are sound in definition but narrow in coverage (metric meanings), and the external sources give
design rules rather than numbers to adopt (external evidence); hence capture first, then a funded fixture
evaluation only when a change needs judging.

## Sources

- **L1 — local run logs (observed, read-only, 2026-10-08):** the five finished batch runs' `log.jsonl` and the
  running program's log under the repository's ignored `.orbit/` directory; event fields only.
- **G1 — GitHub (observed, 2026-10-08):** #36 merged 2026-10-06T03:00Z; #39 closed unmerged 2026-10-06T04:41Z.
- **R1 —** chain/usage.mjs:1-20 at 4c7ddb9 (cumulative per-session figures, pricing rules, `throttled`).
- **R2 —** chain/run.mjs:494-525 at 4c7ddb9 (`summarise`, `usageTotals`).
- **R3 —** chain/run.mjs:87 and :952 at 4c7ddb9 (`supervisor-stop` contract; dry-run cost).
- **R4 —** chain/program-model.mjs:59-95, :106-107, :159-204 at 4c7ddb9 (budget, dispositions, forecast, metrics).
- **R5 —** chain/program-events.mjs:13, :18, :21, :26 at 4c7ddb9 (`unit-accepted`, `replan`, `health`,
  `surface-check`).
- **R6 —** chain/launch-agent.sh:111-112 and :128-129 at 4c7ddb9 (the agent command; `agent-launched` fields).
- **R7 —** chain/prices.json at 4c7ddb9 (list rates as of 2026-10-06; "a cost from this table is an estimate").
- **R8 —** docs/PROGRAM.md section 11 (lines 1232-1290) and decision row 1553 at 4c7ddb9.
- **R9 —** docs/research/program-report-team-practices.md, "Measure the pipeline"; docs/research/program-pm-practice.md:226-239
  ("Measurement instead of borrowed constants", "Evidence limits").
- **R10 —** chain/dry-agent.mjs:1-12 at 4c7ddb9.
- **R11 —** docs/research/program-caching.md:257-284 ("Baseline, experiment and display").
- **T1 —** tests/program.test.mjs (the forecast and metrics tests), tests/chain-usage.test.mjs,
  tests/program-brief.test.mjs at 4c7ddb9.
- **E1 — practitioner guidance:** [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents),
  Anthropic, 2026-01-09; checked 2026-10-08.
- **E2 — engineering case study:** [Quantifying infrastructure noise in agentic coding evals](https://www.anthropic.com/engineering/infrastructure-noise),
  Anthropic, 2026-02-05; checked 2026-10-08.
- **E3 — benchmark study:** [Is it agentic enough?](https://huggingface.co/blog/is-it-agentic-enough), Hugging Face,
  2026-06-18; checked 2026-10-08.
- **E4 — benchmark study:** [SlopCodeBench, arXiv 2603.24755v2](https://arxiv.org/abs/2603.24755v2), revised
  2026-05-07; checked 2026-10-08.
