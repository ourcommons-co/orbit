# Program forecast and resource-limit calibration, from the first real program

Research for RS-MUY1I472NRM5, inspected **2026-10-08** at revision **ec20877** (the originating assessment used
eaf7a5e; the forecast it cited at chain/program-model.mjs:159-204 is at 181-201 now, unchanged in substance, and
line numbers below are ec20877's). It builds on
[delivery-evaluation-baseline.md](delivery-evaluation-baseline.md) (RS-MUY1I3NC2TOF, "the delivery baseline") for
what each metric means and [acceptance-evidence.md](acceptance-evidence.md) for what acceptance proves; neither is
restated.

Decision: **keep every policy value; fix two observation faults before calibrating anything.** The first real
program, 2026-10-08-1 (this one, a single lane of nine research units), is the first evidence the cost forecast,
retry caps and admission thresholds have met. Its four accepted units say the forecast's figure is in the right
range but leaves out about a quarter of each unit's real cost, and that nine samples on two kinds of work cannot
support a per-kind or per-size forecast. They say much more about the limits around the work: of 8 h 52 min of
program time, **4 h 10 min passed between units**, and most of it came from two faults in how the program observes
the machine and its own runs, not from any threshold being too tight. A CI reading that GitHub had contradicted
since about 02:57 kept admission shut until 03:34, and the start came only at 04:25. Each member run's supervisor
also ended without a `supervisor-stop`. Each such ending was detected up to an hour late, settled at the $5
allowance instead of its observed cost of about $0.40, and logged as a `launch-failed` retry. Calibrating thresholds on top of readings like these would fit the faults, not the
workload.

Nothing here changes runtime, templates, schema, grant, thresholds or model policy, adds a lane, launches anything,
makes a paid request or mints anything. Each statement is marked **observed** (a repository path at ec20877, a
local run or program record, GitHub, or a dated primary source), **inferred** (drawn from observations), or
**proposed** (nobody has built it; never shipped behaviour). Source keys resolve in [Sources](#sources). Local
records were read for event fields and figures only. No session id, path or transcript text is reproduced, and
Ops activity history was not used as telemetry.

## Questions

1. How do the forecast, the missing-cost rule, the first-pass proxy and the retry, re-plan and admission limits
   work today, and which events feed each? What can no event see?
2. How do the predictions compare with the actuals the first program produced, and when would splitting the
   forecast by kind or size be supportable? How should sequential and parallel execution be compared?
3. Which policies should be kept, which changed later and on what evidence, and what would the missing
   measurements need from the schema?

## Current model

### The forecast (observed, ec20877)

- **What it computes.** `forecast` (chain/program-model.mjs:181-201) walks every non-Codex member run's
  `unit-end` lines. For each **accepted** unit it takes the session's cumulative `cost_usd` minus that session's
  previous `unit-end` (0 for the session's first), and keeps the delta only if both figures are finite and the
  delta is non-negative. Otherwise it counts one `unknown`. [R1]
- **Overall median, minimum three, none unknown.** The median of the deltas is computed only when there are at
  least three samples **and no unknown at all** (line 198). One null cost anywhere in the program switches the
  forecast off rather than biasing it. [R1] Both rules are pinned by tests/program.test.mjs, "forecast uses
  cumulative cost deltas, requires three known accepted units and fires once per stage". [T1]
- **One pool.** There is one median for the whole program: no stratum by stage, kind, points, model or session
  shape. `forecast_usd` is that median times the open units of every non-Codex lane, current and later stages
  together, and `breach` is `forecast_usd > budget.remaining` (lines 199-200). [R1]
- **What it is compared with.** `remaining` is `limits.budget_usd` minus settled spend **and** the outstanding
  allowances of unsettled invocations (lines 71-115). [R1] So the left side is worker cost only, at observed
  deltas. The right side is net of every invocation kind (supervisors, boundary sessions, asks), mostly at caps.
  A unit in flight is counted twice: its allowance is already out of `remaining`, and it is still an open unit
  (inferred from the two definitions).
- **What a breach does.** Row 11's `start` carries `forecast_breach` once per stage. The brief logs a program
  hold effective after the stage and routes a product task (docs/PROGRAM.md:1341-1348, decision row 1593). The
  forecast never refuses a start by itself. [R6]

### Missing cost (observed, ec20877)

Accounting is per invocation (docs/PROGRAM.md:1314-1338). An invocation whose cost is unknown settles at its
allowance and sets `cost_unknown`. A supervisor settles at `supervisor-stop.cost_usd`, else at
`limits.supervisor_usd` (chain/program-model.mjs:96). An agent settles at its last `unit-end` when a terminal event
follows it, and at the `agent-usage` figure when one exists (lines 79-93). [R1, R6] The forecast reads only
`unit-end` deltas, so neither the session tail after the last `unit-end` nor any supervisor or boundary cost
enters it (inferred from lines 181-201).

### The first-pass proxy (observed, ec20877)

`first_pass_share` counts an accepted unit when no `health` event with code `test-failure` names it and a
`unit-accepted` for it has `ci: success` (chain/program-model.mjs:214). The denominator is accepted units. The
delivery baseline explains why that is "how clean were the landings", not "how often a first attempt landed".
[R1, R9] **Unobservable:** `unit-accepted.ci` is the pull request's rollup at acceptance, so a CI run re-run or
re-pushed before it went green leaves no trace in any Orbit event. Only GitHub's run list shows the attempts (G1).

### Retry, re-plan and other limits (observed, ec20877)

| Limit | Value here | Where | Feeding events |
|---|---|---|---|
| `launch-failed` and `hang` retries | 1 per episode, after 2 min | chain/playbook.mjs:42-43; docs/PROGRAM.md:1275-1276 | `run-ended`/`start-refused` reason, `health` |
| `test-failure` | 1 retry, then route and skip | chain/playbook.mjs:45; docs/PROGRAM.md:1278 | run `stop` reason, `health` |
| a spent retry cap | route, hold (skip for `test-failure`) | chain/playbook.mjs:74-80 | `health` history of the episode |
| `retries` metric | count of `health` with `response: retry` | chain/program-model.mjs:227 | `health` |
| `replan_cycles_per_stage` | 2 (grant max 2) | chain/program-model.mjs:313 | `replan` (`attempted`) |
| `replan_cooldown_units` | 1 (grant min 1) | chain/program-model.mjs:317 | `replan`, `unit-end` |
| `unattended_mints` | 3 (grant max 3) | docs/PROGRAM.md row 7; chain/program-model.mjs:337-343 | `mint-reserved`, `found-held`, `minted` |
| `budget_usd`, `wall_clock_hours` | 150, 48 | batches/2026-10-08-1/PROGRAM.md | settled spend; `program-init` time |
| untimed admission holds | rechecked 8 times at 15 min, then `held` | chain/program-model.mjs:259 | `admission`, `held` |

The episode key is `(stage, lane, first_unit, code)` (docs/PROGRAM.md:1238), so a `launch-failed` at each new
`first_unit` is a fresh episode with a fresh cap. [R4, R6, R7] Docs/PROGRAM.md decision row 1613 already calls the
retry caps and delays "policy values to calibrate from `health` events, not constants". [R6]

### Admission (observed, ec20877)

- **The gate** (docs/PROGRAM.md:727-748; chain/program-model.mjs:267-290, 352-367). It refuses on any headroom
  block or warn except `headroom-gpu` and `headroom-unknown`, on memory warn only after 60 seconds of
  persistence, when the occupied lanes reach the lane limit, or when `remaining` is below the minimum launch
  allowance (`supervisor_usd` + the plan's `budget_usd_per_agent`, line 358). [R1, R6]
- **Thresholds** (chain/headroom.mjs:46-48): Claude and Codex windows warn at 80 percent, CPU idle under 10
  percent warns, the GitHub pool under 20 percent warns, and queued plus in-progress workflow runs at 4 or more
  warn (`headroom-ci`). [R2]
- **How the program reads them.** `observations` in chain/program.mjs:281-285 calls
  `machineReaders({ main, cachedOnly: true })`. In that mode `readCi` returns whatever its cache holds, **whatever
  its age** (chain/headroom.mjs:177-181): only a non-cached read, such as the pre-flight's (chain/ready.mjs:122),
  refreshes it. The CPU is sampled for 100 ms rather than 250 ms (chain/headroom.mjs:222). The `admission` event
  stores the readings with the program's observation time `at`, not the cache's age. [R2, R3]
- **The lane limit** (chain/program-model.mjs:44-61). The limit starts at 1 and gains one per clean stage. Each
  signal kind halves it at most once per stage: a `throttled` run, a `usage-limit` ending, a `headroom-quota` or
  `headroom-ci` admission hold, or a surface mismatch. Orbit's grant pins `limits.lanes` to 1
  (batches/PROGRAM-GRANT.md), so for Orbit's programs the limit cannot move. [R1, R7]
- **Detecting a gone supervisor.** While a lane is live, `next_wake` is at most `hang_minutes` (60) ahead
  (chain/program-model.mjs:238). A run whose supervisor and worker are both gone, with no `supervisor-stop`, is
  ended with `launch-failed` for a gone supervisor by the boundary's reconciliation (chain/program-runtime.mjs:72-83). [R1, R5]
  This is the historical ending at ec20877. Current reconciliation records `supervisor-stop` with
  `<ending>: supervisor-exited` (or `<ending>; supervisor-exited` when the ending already has a detail), then
  copies it into `run-ended` after the worker exits; `launch-failed: supervisor-exited` is the fallback
  when no terminal worker event supplies an ending (docs/PROGRAM.md section 8.1).

### Each metric and what it cannot see

| Metric | Events | Unobservable here |
|---|---|---|
| forecast median | `unit-end.cost_usd` of accepted units | supervisor, boundary and ask cost; session tail; failed attempts |
| cost per accepted unit | every settled invocation | the real cost of a supervisor without `supervisor-stop.cost_usd` (an allowance stands in) |
| cycle time | `unit-start`, `unit-end` | time between units; CI queue delay; review wait |
| first-pass share | `health` (`test-failure`), `unit-accepted.ci` | CI re-runs and re-pushes before green (GitHub only) |
| retries | `health` `response: retry` | whether the retry answered a fault or a routine ending |
| headroom holds | `admission` readings and codes | reading age; whose load it was (other sessions on the machine or the repository) |
| process pressure | `admission.readings` at admission times only | anything between boundaries; per-unit or per-process-tree attribution |
| operator overhead | `held` → `released` interval only | everything else the operator does; Ops activity history is not telemetry (no session, unit or cost identity) |

## Calibration evidence

### What was inspected (observed, 2026-10-08, about 09:50Z)

- Program 2026-10-08-1's log and `program status --json` (local, uncommitted): 4 of 9 units accepted, unit 5 live.
  [L1]
- Its four member runs' logs, and the earlier batch runs' logs for comparison: only program-plumbing-2026-10-06
  has cost figures, from its unit 3 onwards (#59 landed during it). [L1, L2]
- `orbit chain usage --session` on the three ended member supervisors, the same transcript reader `unit-end` uses:
  figures only. [L3]
- GitHub Actions runs for the four unit branches and for the repository during the admission hold. [G1]

### Predictions against actuals (observed, then arithmetic)

| | Unit 1 | Unit 2 | Unit 3 | Unit 4 |
|---|---|---|---|---|
| task kind, points | docs, 5 | docs, 3 | docs, 3 | docs, 3 |
| forecast sample (`unit-end` delta), USD | 2.70 | 3.26 | 4.59 | 6.48 |
| agent settled (with tail where logged), USD | 2.70 | 3.26 | 4.91 | 6.85 |
| cycle time (`unit-start` to `unit-end`) | 40 min | 41 min | 66 min | 127 min |
| CI runs on the PR (attempts), duration | 1 (1), 10 min | 1 (1), 10 min | 1 (1), 8 min | 1 (1), 9 min |

- **The forecast as it stands.** Median of four = (3.26 + 4.59) / 2 = **$3.92**; × 5 open units = **$19.61**;
  `remaining` = 150 − 35.57 settled − 55 outstanding = **$59.43**; no breach. [L1] The program file's own prior
  was "about USD 5 per unit plus supervisors and boundary sessions" (batches/2026-10-08-1/PROGRAM.md). [R7]
- **What the units really cost.** Settled spend of $35.57 splits into agents $17.72, boundary sessions $2.85 and
  three supervisors at the **$15.00** allowance, because none logged `supervisor-stop`. The supervisors'
  transcripts give **$0.49, $0.36 and $0.38**, $1.23 together. [L1, L3] Leaving out the boundary session already
  launched for unit 5 ($0.11), the four accepted units cost about **$21.70** at observed cost, or **$5.42 per
  accepted unit**. The status metric `cost_per_accepted_unit` says **$8.89**: $3.44 of each unit's figure is the
  $13.77 by which the allowance overstates the supervisors' observed cost (arithmetic). The forecast's $3.92 is
  **28 percent below** the observed $5.42. About $1.20 of the $1.50 gap is the per-unit overhead of supervisors
  and boundary sessions (about $0.99 per unit here) plus the session tails ($0.33 and $0.38 where `agent-usage`
  recorded them). The rest is the median sitting below the mean of the deltas, $4.25, as it does when costs skew
  high (arithmetic). The tails of units 1 and 2 are unknown: their sessions predate the `agent-usage` event
  (NF-MUYXRBZOQL5H, minted in this program). [L1]
- **No decision would have changed.** At the forecast's figure, at the observed $5.42, or at the inflated $8.89,
  five more units fit inside $59.43 (inferred). The bias would matter in a program whose remaining budget lies
  between the forecast and the real cost.
- **Costs rose with unit order**, $2.70 → $6.48, and the 5-point task was the cheapest. Each later report reads
  the earlier ones (inferred from the plan's dependency order). Unit 4's local test suite took about 38 minutes
  instead of about 3, because tests/program.test.mjs read the inherited `CHAIN_PROGRAM_*` variables (its cursor,
  batches/research-reports/CURSOR.md at ec20877). That is a fault case inside the sample, not workload. [L1]

### Where the elapsed time went (observed, then arithmetic)

From unit 1's start (01:00Z) to unit 5's (09:45Z): **4 h 35 min in units and 4 h 10 min between them**. [L1]

| Gap | Length | What the events show |
|---|---|---|
| unit 1 → 2 (same run) | 16 min | `boundary-pending` (found work) and the successor's bounded 15-minute wait for `boundary-considered` (docs/PROGRAM.md:1586): by design |
| unit 2 → 3 | 109 min | supervisor gone, `run-ended` 19 s after `handover-ready`; boundary session 8 min later; then `headroom-ci`, with the reading at 0 queued + 4 running at every check from 02:48 to 03:34. GitHub agrees until about 02:57 (four or five runs in progress), then shows **at most two until 03:01 and at most one after** (G1). The 03:04 recheck would have admitted on every other reading (CPU 85–94 percent idle). After 8 rechecks the program logged `held` at 03:34; the operator released it 36 min later; `headroom-cpu` (0–7 percent idle on a 100 ms sample, with no program unit running) held another 15 min. From 03:04 to the start at 04:25 is **81 min** |
| unit 3 → 4 | 62 min | `handover-ready` 05:33Z, `run-ended` (supervisor gone) **53 min later** at the next live-lane wake; one `launch-failed` retry, 2 min |
| unit 4 → 5 | 63 min | 17 min between `unit-end` and `handover-ready` (the cause is not recorded in any event); `run-ended` **42 min** after `handover-ready`; one `launch-failed` retry |

- **The retry metric is noise here.** `retries` = 3, and all three are `launch-failed` for a gone supervisor after
  a clean `handover-ready`, not faults in the work. [L1] One supervisor's own log ends mid-wait more than two hours
  before its run ended. That fits a print-mode session ending while its background wait still ran, as
  chain/briefs/AGENT.md section 1 warns for agents (inferred; not verified). BF-MUZ3K8GI8I0Z covers the same death
  in the views; the program-side effects above are not in any open task (found work, below).
- **The CI threshold met other sessions' work.** Around 02:48 the runs in progress were other sessions' pull
  requests and a push to `main`. The program's own mint pull request ran from 02:48:22 to 02:48:44 and had
  finished before the reading of four (G1). `headroom-ci` counts the whole repository's runs by design
  (chain/headroom.mjs:22, 312-314), so it mostly measures contention the program did not cause and cannot see. That is right for admission, but it cannot be
  attributed to units (inferred).
- **Quota, memory, GitHub and throttling never bound.** Every reading had memory at level 1, the GitHub pool at
  5000/5000, Claude's 5-hour window at most 7 percent and its 7-day window at 45 to 49 percent, and `throttled`
  at 0. [L1]
- **The mint cap bound early.** By the first boundary session (after unit 2), three slots had been reserved and
  used. Each later unit's discoveries were `found-held`: 8 discoveries in 4 units, 3 minted and 5 held. [L1]
- **Unexercised.** No `replan`, `question`, `freeze`, `test-failure`, `surface-check` with `outside`, or skip.
  The re-plan caps, the cooldown, the ask allowance and the test-failure cap have **no evidence** for or against
  their values. [L1]

### Sample sufficiency and uncertainty

- **What three samples buy.** For a median from n independent samples, the interval from the smallest to the
  largest sample covers the true median with probability 1 − 2 × 0.5ⁿ: **75 percent at n = 3, 87.5 at 4, 93.8 at
  5, 96.9 at 6**. This is the distribution-free order-statistic interval, so it needs no assumption about the
  cost distribution (arithmetic). It does assume the samples are independent draws from one distribution, and
  these are not: costs rose with unit order, and program-plumbing's deltas come from one shared session. So the
  stated coverage is optimistic (inferred). Today's 4 samples put the median per unit between $2.70 and $6.48 at
  no better than 87.5 percent. That is an interval for the median, not for the total of the open units, which
  also carries each unit's own spread. The forecast reports neither the range nor the sample count beside
  `forecast_usd` except as `samples`.
- **Pooled across both runs with known deltas.** The research run's 4 deltas and program-plumbing's 5 (units 4 to
  8: $2.90, $3.64, $4.95, $4.81, $2.70; delivery baseline) give a median of **$3.64**. The 2nd to 8th order
  statistics ($2.70 to $4.95) cover it at about 96 percent (arithmetic). [L2, R9] These were not comparable
  conditions: one session doing eight feature units against one session per research unit, at different brief
  revisions.
- **When kind or size stratification becomes supportable (proposed rule).** Split the forecast by a factor only
  when (a) each stratum has **at least 5 known deltas from at least 2 runs** (the 93.8 percent interval, so one
  run's conditions do not define a kind), (b) the strata's intervals do not overlap, (c) the strata share
  model and session shape (one unit per session, or several), and (d) no stratum's costs trend with unit order,
  since the interval assumes independent draws. Today no factor meets (a). Points also fail on
  direction: the 5-point research task was the cheapest of its run, and a 1-point docs task cost what a 3-point
  feature did. Until then the pooled median, with its interval and sample count, is the honest figure. **No
  per-kind, per-point or per-lane constant should be written down from these nine samples.**
- **Counting samples for load (for NF-MUYUQUZVAGED, which waits on this report).** At 03:18–04:10Z the CPU read 0
  percent idle while the program had no unit running (L1), so machine-wide samples tagged with "the units running
  then" would charge other sessions' load to whichever unit happened to be running (inferred). A defensible
  attribution is either **per process tree** (the unit's agent pid from `agent-launched.pid` and its children) or
  machine-wide samples **only when one tracked unit runs and no untracked session is active**, with the rest
  labelled untracked. `minSamples` should count **distinct units, not polls**: polls within one unit are
  correlated, so 100 polls of one unit are one sample. Use 5 units per kind, the same order-statistic reasoning
  (proposed).

### Sequential against parallel (proposed, needs a grant Orbit does not have)

No parallel evidence exists. Orbit's grant pins one lane, and every batch run so far was one session (L1, L2). The
external benchmark (E1, E2) found that multi-agent coordination helped decomposable tasks and degraded sequential
planning by up to 70 percent. Its "agents" coordinate on one task inside one benchmark, while Orbit's lanes are
independent units on disjoint surfaces, so neither its gains nor its 87 percent selection accuracy transfer. Its
own figures also moved between versions (the blog of 2026-01-28: four benchmarks, R² 0.513; the paper's v3 of
2026-04-08: six benchmarks, cross-validated R² 0.373). The one transferable caution is structural: a chain of
dependent units, like this plan's units 2 to 5 on unit 1, gains nothing from lanes. A comparison worth running
would need:

- **Design:** alternate stages of similar, independent units (same kind, same plan template, same model and
  session shape) between 1 lane and 2 lanes, at least 5 accepted units per arm, in one week, so the account and
  runner conditions are close.
- **Measures:** accepted units per elapsed hour; cost per accepted unit at **observed** supervisor cost;
  first-pass share and CI attempts per PR (from GitHub); CI queue delay (each run's created-to-started time);
  `headroom-*` hold minutes, each with its reading's age; surface mismatches and conflicts; operator `held` to
  `released` minutes.
- **Stop conditions:** a red `main` traced to two lanes' combined change; any `throttled` or `usage-limit`; a
  surface mismatch; first-pass share below the 1-lane arm; or a stale-reading hold. Any one ends the parallel arm.
- **Overhead and faults to count, not exclude:** supervisor and boundary cost per unit, between-unit gaps, retries
  by cause, and holds caused by other sessions.

## Recommendation

**Keep every threshold, cap and grant value. Fix the two observation faults first, then re-read the next
program.** Ranked by evidence and the smallest change. All are proposed and the operator's to accept; none is
implemented here.

| # | Policy | Recommendation | Evidence | Effort, owner |
|---|---|---|---|---|
| 1 | Admission's `ci` reading | **Change (fix), first.** A program read of the CI cache older than its 60-second TTL refreshes it through the same shared observer (one `gh run list` a minute at most, as now), and `admission` records the reading's age. Reading such a cache as `unknown` instead is the weaker option: a program reads cached-only, so its cache is usually old, and admission would in effect stop checking CI, leaving only the member start's fresh pre-flight read | a reading GitHub had contradicted since about 02:57 held admission to 03:34, and the start came 81 min after the 03:04 recheck; the same hold would also halve a raised lane limit (chain/program-model.mjs:52) and keep the stage from being clean (docs/PROGRAM.md:770-772) | small; an implementation task for the operator to mint |
| 2 | Supervisor endings in member runs | **Change (fix).** (a) Settle a gone supervisor at its transcript's observed cost when it can be read (the reader exists: `orbit chain usage`). (b) Treat a run whose worker ended with `handover-ready` or `stop` as ended, not as `launch-failed`. (c) Re-check soon after a live lane's worker reaches its terminal event, rather than at the next `hang_minutes` wake. Without (c), (a) and (b) fix the figures but recover none of the time | 3 of 3 runs: the $15 allowance overstated $1.23 observed by $13.77; 3 spurious retries; 42 and 53 min detection latency (95 of the 250 between-unit minutes) | medium; implementation, beside BF-MUZ3K8GI8I0Z |
| 3 | Forecast: overall median, minimum 3, any unknown switches it off | **Retain.** Later, once fix 2 has landed and supervisor cost is observed: add the observed per-unit overhead (supervisor and boundary) to the median, stop counting an in-flight unit twice, and show the order-statistic interval and sample count beside `forecast_usd` | 28 percent under the observed cost per unit; harmless at this budget; three samples give at best a 75 percent interval | small; operator decides the breach rule (product policy) |
| 4 | Kind or size stratification | **Not now.** Apply the rule under "Sample sufficiency" when the data meets it | 9 samples, 2 kinds, points not ordered with cost | none until then |
| 5 | First-pass proxy | **Retain**, and record CI attempts: read them from GitHub at acceptance, as `unit-accepted` already reads the rollup | 4 of 4 one attempt, success; a re-run is invisible today | small; implementation, optional |
| 6 | Retry caps (`launch-failed`, `hang`, `test-failure`: 1) | **Retain.** Re-read after fix 2: today's 3 retries are noise, and no fault retry has happened yet | no real fault episode | none |
| 7 | `replan_cycles_per_stage` 2, `replan_cooldown_units` 1, `ask_usd_per_question` | **Retain**; no evidence either way | unexercised | none |
| 8 | `unattended_mints` 3 | **Retain.** Raising it is a grant change, the operator's; held discoveries remain visible | cap reached after unit 2; 5 discoveries held | none here |
| 9 | CPU warn under 10 percent idle | **Retain the value.** After fix 1, count how often a `headroom-cpu` hold clears at the next recheck. If most do, propose a persistence rule like memory's (two samples 60 s apart) | 15 min hold on a 100 ms sample while no program unit ran | none now |
| 10 | Lane limit 1, controller start 1, no Gradient2, no automatic model downgrade, no webhook observer | **Retain** (docs/PROGRAM.md decision rows 1603, 1604, 1628) | no parallel evidence; fix 1 is a precondition for any raise | none |

**Stop and quality conditions for any later change.** A change to the forecast or a threshold is accepted only if,
over the next program's units with fixes 1 and 2 in place: no rise in `test-failure`, skips or red `main`; no new
`throttled` or `usage-limit`; no hold on a reading older than its TTL; and the forecast's absolute error on the
units it predicted is no worse than today's 28 percent. If any fails, revert to the current value.

**Schema implications of the missing measurements (proposed; nothing here is shipped).**

- *Reading age:* an optional `readings.ci.at` (and the same for other cached readings) on `admission`. The
  program contract's readings field is free-form today, so this needs a reader, not a migration (observed:
  `readings: 'object'` in chain/program-events.mjs:24).
- *Supervisor cost:* `supervisor-stop.cost_usd` already exists and is optional. When the supervisor is gone,
  either the reconciliation writes the observed figure on `run-ended` (a new optional field such as
  `supervisor_cost_usd`), or it settles the invocation from `run-started.supervisor_session_id`. One field, not a
  new event.
- *CI attempts:* an optional `ci_attempts` (int) on `unit-accepted`.
- *Load attribution:* nothing in the program log. NF-MUYUQUZVAGED's local history file carries it, keyed by
  unit and process tree as above.

Old logs stay valid under all four: absent means unknown, never zero.

**Next step, bounded.** After fixes 1 and 2, the next program's end-stage report re-runs this section's tables
from its own `program status`. That needs no paid experiment and no new grant. The forecast and CPU proposals (3,
9) are decided on that data, and stratification (4) when the rule is met.

### Found work (not minted; the plan grants `mint: none`)

- Program admission reads the CI headroom from cache with no age bound, so a hold can rest on a reading tens of
  minutes old (chain/program.mjs:283, chain/headroom.mjs:181). Recommendation 1.
- A member run's supervisor ends without `supervisor-stop`, so each run settles a $5 supervisor allowance, logs a
  `launch-failed` retry, and is detected up to `hang_minutes` after its worker's `handover-ready`, idling the
  lane meanwhile.
  Recommendation 2; BF-MUZ3K8GI8I0Z covers only the views.

## Repository claim checks

These read-only checks pair the report's claims about current behaviour with their source or an existing fixture.
They establish current behaviour, not live-model effectiveness, and the local records are not re-checkable from
the repository by design (`.orbit/` is ignored). Results are from 2026-10-08 at ec20877, except the gone-supervisor
check, updated on 2026-10-15 to verify the current `supervisor-exited` contract described above. Run the last line with
every `CHAIN_*` variable removed from the environment: inside a program member session, tests/program.test.mjs
otherwise reads the inherited ones (found work above, earlier units' cursor).

```sh
# The forecast: accepted units' deltas, at least three, none unknown, one pool; breach against remaining.
grep -qF "const median = costs.length >= 3 && !unknown ?" chain/program-model.mjs &&
  grep -qF "if (r.plan.engine?.provider === 'codex') continue;" chain/program-model.mjs &&
  grep -qF "breach: median !== null && median * open_units > budget.remaining" chain/program-model.mjs
# A supervisor settles at supervisor-stop.cost_usd, else at its allowance.
grep -qF "add('supervisor', r.run_id, limits.supervisor_usd, !!stopped || !!ended, stopped?.cost_usd, stage);" chain/program-model.mjs
# First-pass needs no test-failure episode and unit-accepted ci=success.
grep -qF "e.code === 'test-failure') && ctx.entries.some(e => e.event === 'unit-accepted' && e.run_id === u.end.run_id && e.unit === u.unit && e.ci === 'success')) firstPass++;" chain/program-model.mjs
# The retries metric counts every health retry, whatever its cause.
grep -qF "retries: events.filter(e => e.event === 'health' && e.response === 'retry').length" chain/program-model.mjs
# Retry caps: launch-failed and hang once, test-failure once then skip.
grep -qF "'launch-failed': retry([2])," chain/playbook.mjs && grep -qF "  hang: retry([2])," chain/playbook.mjs &&
  grep -qF "'test-failure': retry([2], true)," chain/playbook.mjs
# The re-plan cap and the eight untimed rechecks.
grep -qF ">= p.limits.replan_cycles_per_stage) return { ...trigger, action: 'replan', reason: 'cycles-exhausted'" chain/program-model.mjs &&
  grep -qF "(e.recheck ?? 0) < 8) add(e.observed_at + 15 * 60_000);" chain/program-model.mjs
# Default thresholds: CI at 4 runs, CPU idle under 10 percent, quota warn at 80.
grep -qF "claudeWarnPct: 80, codexWarnPct: 80, processesBlockPct: 50, cpuIdleWarnPct: 10" chain/headroom.mjs &&
  grep -qF "gpuWarnPct: 90, ciWarnRuns: 4," chain/headroom.mjs
# The program reads headroom cached-only, and a cached-only CI read returns the cache whatever its age.
grep -qF "machineReaders({ main, cachedOnly: true })" chain/program.mjs &&
  grep -qF 'if (cachedOnly) return cache?.reading ?? none("CI: not read yet (the pane reads only the cache)");' chain/headroom.mjs &&
  node --input-type=module -e "
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { readCi } from './chain/headroom.mjs';
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ci-age-')), 'ci.json');
fs.writeFileSync(f, JSON.stringify({ at: 0, reading: { queued: 0, in_progress: 4 } }));
const r = await readCi({ cacheFile: f, now: Date.now(), cachedOnly: true, sh: () => { throw new Error('ran gh'); } });
process.exit(r.in_progress === 4 ? 0 : 1);"
# A live lane wakes the program at most hang_minutes ahead; current reconciliation marks a gone supervisor.
grep -qF "if (l.live.length) add(at + l.plan_snapshot.limits.hang_minutes * 60_000);" chain/program-model.mjs &&
  grep -qF "const ending = next?.action === 'end' ? next.reason : 'launch-failed';" chain/program-runtime.mjs &&
  grep -qF "supervisor-exited" chain/program-runtime.mjs
# The lane limit starts at 1; Orbit's grant refuses more than one lane.
grep -qF "let limit = 1;" chain/program-model.mjs && grep -qF '`limits.lanes` above 1' batches/PROGRAM-GRANT.md
# This program's limits.
grep -qxF '  lanes: 1' batches/2026-10-08-1/PROGRAM.md && grep -qxF '  budget_usd: 150' batches/2026-10-08-1/PROGRAM.md &&
  grep -qxF '  unattended_mints: 3' batches/2026-10-08-1/PROGRAM.md
# The settled rows this report leaves standing.
grep -qF 'growth on a clean stage rather than on a sequential-versus-parallel comparison is **deferred**' docs/PROGRAM.md &&
  grep -qF 'a webhook-driven observer is **deferred**' docs/PROGRAM.md &&
  grep -qF 'never kill, never downgrade a lane' docs/PROGRAM.md &&
  grep -qF 'are policy values to calibrate from `health` events, not constants' docs/PROGRAM.md
# The fixtures for the forecast, budget, admission, headroom readers and playbook.
node --test tests/headroom.test.mjs tests/program.test.mjs tests/playbook.test.mjs
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| The forecast is one pooled median over at least three known accepted deltas, off with any unknown, compared with `remaining` | the forecast greps; tests/program.test.mjs "forecast uses cumulative cost deltas, requires three known accepted units and fires once per stage" | hold | the fixture pins the arithmetic, not whether the figure predicts real units |
| A supervisor with no `supervisor-stop.cost_usd` settles at the allowance | the supervisor grep; "budget counts each session, terminal ordering, crashes, boundary leases, asks and supervisors" | hold | the observed $0.36–$0.49 come from local transcripts (L3), not re-checkable here |
| First-pass needs `ci: success` and no `test-failure` episode | the first-pass grep | holds | CI attempts are outside every event |
| `retries` counts every `health` retry, routine or not | the retries grep | holds | that this program's three were routine is from L1 |
| Retry caps of one; re-plan cap; eight rechecks | the playbook, re-plan and recheck greps; tests/playbook.test.mjs; "untimed admission re-arms without sessions eight times then holds" | hold | values are policy, unexercised by a real fault |
| Default thresholds | the headroom greps | hold | a project may override them in `chain.headroom`; Orbit's config does not (`orbit config get chain.headroom` printed nothing) |
| A cached-only CI read returns a cache of any age | the source greps and the inline fixture (a cache stamped at epoch 0 returns 4 running without running `gh`) | holds | the stale window (about 02:57 to 03:34) is from L1 and G1 |
| Gone-supervisor detection waits for a live-lane wake | the wake and reconciliation greps; "reconciliation: stale attempts are refused once; an orphan worker finishes before run-ended" | hold | the 42 and 53 min latencies are from L1 |
| Lane limit starts at 1, grant caps lanes at 1 | the controller and grant greps | hold | |
| The program's limits | the PROGRAM.md greps | hold | |
| The deferred and settled rows stand | the docs/PROGRAM.md greps | hold | |
| Fixture suites | `node --test tests/headroom.test.mjs tests/program.test.mjs tests/playbook.test.mjs` with `CHAIN_*` removed | pass, 297 of 297 (2026-10-08) | fixtures prove current behaviour, not live-model effectiveness |

A reviewer independent of the author, a separate agent session with read access to the same records, re-ran the
supervisor usage readings and the arithmetic, checked every cited line, and checked that each recommendation
follows from its evidence. It found that recommendation 2 recovered none of the detection latency it blamed, and
that the stale CI window was overstated. It also found that the median interval was applied to a total and to
draws that are not independent, and it raised five small figure corrections. All of these are applied above.

## Sources

- **R1** chain/program-model.mjs at ec20877: `laneLimit` 44-61, `programBudget` 71-115, `forecast` 181-201,
  `metrics` 203-228, `wakeTime` 230-262, `laneHeadroom` 267-291, `evaluateProgram` 293-386.
- **R2** chain/headroom.mjs at ec20877: `DEFAULT_THRESHOLDS` 46-48, `readCi` 177-198, `machineReaders` 217-230,
  `judgeHeadroom` 280-321.
- **R3** chain/program.mjs at ec20877: `observations` 281-285; chain/ready.mjs:122.
- **R4** chain/playbook.mjs at ec20877: the rows 4-50 and `respond` 62-81.
- **R5** chain/program-runtime.mjs at ec20877: `reconcileRuns` 51-95.
- **R6** docs/PROGRAM.md at ec20877: section 6 (719-818), section 10 (1227-1304), section 11 (1305-1416), Decisions
  (1567-1631).
- **R7** batches/PROGRAM-GRANT.md and batches/2026-10-08-1/PROGRAM.md at ec20877.
- **R8** docs/research/program-pm-practice.md:226-239, "Measurement instead of borrowed constants" (RS-MUW7E096YMB7).
- **R9** docs/research/delivery-evaluation-baseline.md, "Evidence and metrics"; docs/research/acceptance-evidence.md.
- **T1** tests/program.test.mjs, tests/headroom.test.mjs, tests/playbook.test.mjs at ec20877.
- **L1** Program 2026-10-08-1's log, `program status --json` and its member runs' logs; local, uncommitted, read
  2026-10-08 about 09:50Z (event fields and figures only).
- **L2** Batch run program-plumbing-2026-10-06's log; local, read 2026-10-08.
- **L3** `orbit chain usage --session` over the three ended member supervisors, 2026-10-08 (API-equivalent cost
  from chain/prices.json, not money spent; delivery baseline).
- **G1** GitHub Actions runs of this repository: the four unit branches and all runs created 02:20–04:30Z,
  `gh run list`, read 2026-10-08. The window filter misses a run created before 02:20Z, but every run in the
  window finished within 12 minutes.
- **E1** Yubin Kim and Xin Liu, "Towards a science of scaling agent systems: when and why agent systems work",
  Google Research blog, 2026-01-28, read 2026-10-08:
  https://research.google/blog/towards-a-science-of-scaling-agent-systems-when-and-why-agent-systems-work/
  (benchmark study).
- **E2** "Towards a Science of Scaling Agent Systems", arXiv:2512.08296, v1 2025-12-09, v3 2026-04-08, abstract
  read 2026-10-08: https://arxiv.org/abs/2512.08296 (benchmark study).
