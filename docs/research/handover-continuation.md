# Same-session continuation against relaunch from a handover

Task T-MW1M7LEIMIZ5. A chain worker that ends a unit either starts the next unit in the same session
(continuation) or writes a handover file and ends, and a fresh session starts from that file (relaunch). The drain
loop (T-MW1M7LR0RHTS) dispatches one fresh headless agent per task. This note reads every chain run log still on
disk to say what each mode cost, and what the handover protocol (chain/briefs/AGENT.md section 5, docs/BATCH.md
section 6) taught that the drain's brief should keep.

What the logs say, in short:

- A continued unit cost less than a fresh-session unit in the one program that has both: median USD 3.93 against
  5.84, and USD 2.80 against 3.32 per task point. It made half the requests, wrote under 40% of the cache tokens
  and produced 60% of the output. Its cache-read bill was the same, because each request re-read a larger context.
- That advantage is gone once the session starts a unit above about a third of a 1M-token window. The five
  continued units that started above 37% cost a median USD 4.95, and the two in the like-for-like program cost
  more than the fresh median.
- No handover in these logs was caused by a full context. All 22 followed a unit that reported found, minted or
  routed work; the highest context reading anywhere is 55.3%, under the 60% threshold every plan set.
- A handover paragraph mostly carried harness friction and what the predecessor had just changed. A specific
  instruction in it changed the successor's behaviour; a general warning did so only partly; and 7 of the 8
  paragraphs written in one program never reached a successor at all.

The sample is small (19 continued units, 12 with a cost, from six sessions) and nothing was assigned at random.
Read "What the data cannot say" before leaning on any figure.

## Method

### Sources

The run folders are under the main checkout's `.orbit/chain/` on the machine that ran the programs, read on
2026-11-05. All 23 folders present were read; they are named here by run id.

| Group | Run folders | Units started | Units ended |
|---|---|---|---|
| Program 2026-10-08-1 | `2026-10-08-1-research-0-1`, `-0-3`, `-0-4`, `-0-5`, `-0-7`, `-0-8`, `-0-9`, `-0-10` (`2026-10-08-1-research-0-6` launched an agent that started no unit) | 9 | 9 |
| Program 2026-10-27-1 | `2026-10-27-1-affected-loop-0-1`, `2026-10-27-1-chain-fixes-0-1`, `2026-10-27-1-ops-fixes-0-1`, `2026-10-27-1-test-guards-0-1`, `2026-10-27-1-test-guards-1-1` | 24 | 23 |
| Program 2026-11-04-1 | `2026-11-04-1-ci-capacity-0-1`, `2026-11-04-1-dispatch-path-0-1` | 4 | 4 |
| Standalone batch runs | `backlog-features-2026-10-05`, `backlog-review-2026-10-05`, `backlog-polish-2026-10-06`, `backlog-polish-2026-10-06-r2`, `program-plumbing-2026-10-06` | 17 | 16 |
| No unit | `2026-10-30-beam-trial` (no launch), `2026-10-30-beam-trial-2` (one Codex launch, no unit start) | 0 | 0 |

Other sources:

- The 44 `handover-<n>.md` files in those folders, 22 of them with a body an agent wrote (one per
  `handover-ready` line); the other 22 are the generated start file of a run.
- batches/2026-10-27-1/REPORT.md for the program's settled `cost_per_accepted_unit`, `cache_rate` and
  `first_pass_share`.
- The task files under `backlog/` and `backlog/archive/` for each unit's points and kind.
- The worker sessions' own transcripts (the per-session JSONL record the Claude CLI keeps on the same machine),
  matched by the `session_id` on the log lines. They survive for 30 of the 35 sessions that started a unit, 47
  units. They are used only for request counts, the input size of each request, refusals, and whether handover
  text reached the successor; every such figure is marked "(transcript)". A reader without them can recompute
  everything else.

The run folders of the earlier Codex programs (2026-10-11-2, 2026-10-11-3, 2026-10-13-1) were cleaned before this
study. docs/research/delivery-baseline.md is their record. Codex is a time-limited harness and hands over after
every unit, so they would have added no continued unit.

### Rules

- **Session and unit.** A worker session is one `agent-launched` line and every line carrying its `session_id`.
  A unit belongs to the session that logged its `unit-start`. A **fresh-session unit** is the first unit a session
  starts; a **continued unit** is any later unit of the same session. A fresh-session unit is *run-first* when it
  is the run's first unit (the start file says nothing is handed over) and *relaunched* otherwise.
- **Cost.** `cost_usd` on `unit-end` and on `agent-usage` is cumulative for the worker session: it is the
  session's running total from `orbit chain usage`, not the unit's own cost. Per-unit cost is the delta between
  consecutive `unit-end` lines of one session, and the first unit's cost is its `unit-end` value. `usage` (input,
  cache_creation, cache_read, output) is cumulative in the same way and is differenced the same way. A unit whose
  own or previous `unit-end` has no `cost_usd` is `unknown`. The session's final `agent-usage` minus its last
  `unit-end` is the tail spent after the last unit (the handover and the exit).
- **Cache read share.** `cache_read / (input + cache_creation + cache_read)` over the unit's usage delta.
- **Times.** Work is `unit-start` to `pr-opened`; landing is `pr-opened` to `unit-end`; cycle is their sum, the
  definition docs/research/delivery-baseline.md uses. Turnaround is the previous unit's `unit-end` in the same run
  to this unit's `unit-start`: for a relaunched unit it holds the handover, the exit, the launch, the reading
  list and the start gate, and for a continued unit only the start gate.
- **Pairing a `context` reading.** A `context` line belongs to the unit in its `unit` field and the session that
  wrote it. The unit's reading is the last such line between that unit's `unit-end` and the session's next
  `unit-start`, `handover-ready` or `stop`. The reading **at handover** is the reading of the unit named in the
  `handover-ready` line that follows it. The reading **before** a continued unit is the previous unit's reading
  in the same session. Every ended unit with a reading has exactly one, logged after its `unit-end`; `pct` is
  the share of the model's window in use (the transcripts confirm it: 55.2% is a last request of 551,954 tokens
  on a 1M-token window).
- **CI attempts.** `ci_attempts` as logged on `unit-end`. Runs before 2026-10-27 did not log it.
- **Why a session handed over.** `boundary` and `handoverReason` in chain/run.mjs: a member run hands over when
  the context reading is above the plan's `handover.pct`, or the unit's `unit-end` lists `routed`, `minted` or
  `found` work, or a sibling run minted a task, or its pull request is queued. Each handover is classified by
  reading those fields on the `unit-end` before it.
- **Requests (transcript).** One request is one assistant message id with a `usage` object on the session's main
  thread. It belongs to a unit when its timestamp falls after the previous unit's `unit-end` and at or before
  its own. As a check, the transcript's summed cache_read, cache_creation and output equal the log's usage delta
  exactly for 36 of the 38 units that have both; the other two differ by about 3%.
- **Price check.** Every logged `cost_usd` is reproduced to within USD 0.005 by USD 8.00 per million
  cache-creation tokens, 0.20 per million cache-read tokens and 20.00 per million output tokens (a least-squares
  fit over the 28 fresh-session units with a cost; uncached input is under 700 tokens a unit). The cost
  decomposition below uses those three rates. It is the CLI's list-price estimate, as
  docs/research/delivery-evaluation-baseline.md notes, not an invoice.
- **Statistics.** A cell is the median, the range in brackets, and the sample size. Correlations are Spearman
  rank correlations. With these sample sizes they describe the sample and prove nothing beyond it.

The collection ran as scratch scripts (one row per unit from the logs; request counts from the transcripts; the
group statistics) on 2026-11-05. They are not committed, as this task's criteria allow research docs only. The
rules above are enough to recompute every figure.

## Findings

### F1. The sample

54 units started and 52 ended, in 35 sessions. 33 ended units are fresh-session units and 19 are continued units.
Six sessions carried more than one unit:

| Session (run, units) | Units | Context reading after each unit (%) | Requests per unit (transcript) | Per-unit cost (USD) |
|---|---|---|---|---|
| `2026-10-27-1-ops-fixes-0-1`, units 3 to 8 | 6 | 19.7, 27.6, 33.0, 37.8, 47.5, 55.2 | 89, 51, 44, 35, 59, 48 | 5.25, 3.93, 3.65, 3.50, 7.38, 6.54 |
| `2026-10-27-1-chain-fixes-0-1`, units 5 and 6 | 2 | 22.7, 31.6 | 117, 80 | 6.99, 6.08 |
| `2026-10-27-1-affected-loop-0-1`, units 2 and 3 | 2 | 17.6, 22.0 | 96, 43 | 4.73, 2.51 |
| `program-plumbing-2026-10-06`, units 1 to 8 | 8 | 6.9, 13.6, 27.1, 32.5, 39.5, 47.1, 53.1, 55.3 | 24, 32, 64, 31, 34, 39, 38, 21 | unknown, unknown, unknown, 2.90, 3.64, 4.95, 4.81, 2.70 |
| `backlog-review-2026-10-05`, units 1 to 4 | 4 | 15.9, 21.2, 29.2, 34.1 | 56, 30, 45, 26 | unknown |
| `backlog-features-2026-10-05`, units 1 to 3 | 3 | 8.4, 24.9, 36.0 | unknown | unknown |

The first unit in each row is the session's fresh-session unit. `program-plumbing-2026-10-06` first logged usage
on unit 3's `unit-end`, a cumulative USD 6.96 for units 1 to 3, so those three have no delta. The two older
standalone runs logged no usage.

Program 2026-10-27-1 is the only like-for-like comparison: one model, one CLI version, one CI regime, bugfix tasks
of 1 to 3 points, 16 fresh-session and 7 continued units. The standalone runs landed against a CI that took one
to four minutes, and program 2026-10-08-1 wrote research reports, so the all-runs column mixes kinds of work.

### F2. Per-unit measures, fresh and continued

| Measure | Program 2026-10-27-1, fresh | Program 2026-10-27-1, continued | All runs, fresh | All runs, continued |
|---|---|---|---|---|
| Cost per unit (USD) | 5.84 (3.42 to 13.81), n=15 | 3.93 (2.51 to 7.38), n=7 | 5.45 (2.55 to 13.81), n=28 | 3.79 (2.51 to 7.38), n=12 |
| Cost per task point (USD) | 3.40 (1.71 to 5.84), n=15 | 3.04 (1.75 to 3.69), n=7 | not comparable across kinds | not comparable across kinds |
| Work minutes | 22.6 (7.2 to 56.0), n=16 | 17.3 (5.8 to 21.0), n=7 | 25.2 (0.7 to 110.8), n=33 | 15.3 (5.8 to 33.1), n=19 |
| Landing minutes | 18.6 (13.5 to 30.3), n=16 | 16.3 (14.1 to 30.7), n=7 | 17.6 (1.4 to 74.4), n=33 | 9.9 (1.5 to 30.7), n=19 |
| Cycle minutes | 40.0 (25.4 to 86.0), n=16 | 33.7 (21.8 to 51.0), n=7 | 40.9 (3.6 to 137.3), n=33 | 22.8 (7.7 to 51.0), n=19 |
| Turnaround minutes | 2.0 (1.4 to 16.3), n=11 | 0.8 (0.4 to 20.4), n=7 | 2.1 (1.3 to 16.3), n=14 | 1.6 (0.4 to 20.4), n=19 |
| Cache read share (%) | 98.70 (97.85 to 99.26), n=15 | 99.60 (99.37 to 99.69), n=7 | 98.63 (95.80 to 99.26), n=28 | 99.60 (99.37 to 99.84), n=12 |
| Cache-creation tokens (thousand) | 201 (151 to 324), n=15 | 77 (44 to 96), n=7 | 189 (125 to 354), n=28 | 66 (18 to 96), n=12 |
| Output tokens (thousand) | 68 (42 to 128), n=15 | 41 (23 to 71), n=7 | 58 (34 to 142), n=28 | 30 (14 to 71), n=12 |
| Requests (transcript) | 101 (60 to 191), n=15 | 48 (35 to 80), n=7 | 93 (24 to 191), n=29 | 39 (21 to 80), n=17 |
| Mean input per request (thousand tokens, transcript) | 157 (117 to 228), n=15 | 305 (199 to 517), n=7 | 140 (52 to 228), n=29 | 305 (108 to 543), n=17 |
| Cost per request (USD, transcript) | 0.059 (0.047 to 0.072), n=15 | 0.083 (0.058 to 0.136), n=7 | 0.057 (0.047 to 0.088), n=26 | 0.104 (0.058 to 0.136), n=12 |
| `ci_attempts` (see F8) | 2 (1 to 6), n=16 | 2 (2 to 3), n=7 | 2 (1 to 6), n=19 | 2 (2 to 3), n=7 |
| Context reading at handover (%) | 22.4 (16.9 to 33.7), n=9 | 22.0, 31.6, 55.2; n=3 | 20.4 (13.8 to 33.7), n=19 | 22.0, 31.6, 55.2; n=3 |

Where n is below the group size the measure is `unknown` for the rest: one fresh unit of program 2026-10-27-1
(`2026-10-27-1-test-guards-1-1` unit 1, whose `unit-end` the program session logged without usage), four
fresh-session and seven continued units of the standalone runs with no logged cost, 26 units with no logged
`ci_attempts` (25 that predate it and one that did not land), and the units of the five sessions with no
transcript. The context row holds only units followed
by `handover-ready`; a session that ended on `stop` has a reading but no handover (F5).

Mean cost in program 2026-10-27-1 is USD 6.64 fresh (n=15) and 4.80 continued (n=7). The continued units were
slightly smaller tasks (12 points over 7 units against 30 over 15), so per point the pooled cost is USD 3.32 fresh
and 2.80 continued: 16% less, not the 28% the raw means suggest.

At session level the same holds. The twelve single-unit sessions of that program cost USD 7.13 a unit on their
final `agent-usage` (85.54 over 12), and the three multi-unit sessions USD 5.11 a unit (51.10 over 10). The
program's own report agrees in direction: the stage with the six-unit session, ops-fixes, settled at USD 6.14
per accepted unit and a `cache_rate` of 0.992, against USD 7.81 and 0.991 for chain-fixes, which had one
continued unit of eight.

### F3. Where the difference comes from

Mean cost per unit in program 2026-10-27-1, split by the three rates of the price check:

| | Cache creation | Cache read | Output | Total |
|---|---|---|---|---|
| Fresh, n=15 | 1.67 | 3.53 | 1.45 | 6.64 |
| Continued, n=7 | 0.56 | 3.42 | 0.82 | 4.80 |

A fresh session rebuilds its context: it writes about 200 thousand tokens to the cache where a continued unit
writes about 77 thousand, and it makes about twice the requests. Its first request is 35 thousand tokens (30.9
to 36.8, n=26, transcript) and it spends a median of 9.5 requests and USD 0.53 (0.41 to 1.96, n=26, transcript)
between launch and `unit-start`, on the reading list and the start gate. The session tail after the last
`unit-end`, which holds writing the handover, costs a median USD 0.20 (0.10 to 0.44, n=19 sessions that handed
over). The startup explains about USD 0.5 of the USD 1.8 mean difference in F2; the tail, which per-unit figures leave
out, adds USD 0.2 at session level. The rest is the extra requests during the work itself. The logs do not say
what those requests were; F7 shows a few of them were
commands the harness refused.

The cache-read bill does not fall, because a continued unit's requests each re-read a context about twice as
large. Cache read share is near its ceiling in both modes (98.7% and 99.6%) and tells the two apart less well
than the absolute cache-creation count does.

### F4. Context fullness and the next unit

For continued units, the context reading before the unit against that unit's measures:

| Against the context reading before the unit | All continued units | Program 2026-10-27-1 |
|---|---|---|
| Mean input per request (transcript) | rho 0.99, n=17 | rho 1.00, n=7 |
| Cost per request (transcript) | rho 0.97, n=12 | rho 0.96, n=7 |
| Requests (transcript) | rho -0.15, n=17 | rho 0.07, n=7 |
| Cost per unit | rho 0.28, n=12 | rho 0.64, n=7 |
| Work minutes | rho -0.09, n=19 | rho 0.71, n=7 |
| `ci_attempts` | rho -0.16, n=7 | rho -0.16, n=7 |

Fullness sets the price of each request and nothing else that the logs can show. Each request re-reads the whole
context, so cost per request rises in step with it: USD 0.077 at 19.7% before the unit, 0.100 at 33.0%, 0.125 at
37.8%, 0.136 at 47.5% in `2026-10-27-1-ops-fixes-0-1`, and 0.094 at 27.1%, 0.107 at 32.5%, 0.127 at 39.5%, 0.129
at 53.1% in `program-plumbing-2026-10-06`. The number of requests a unit needs does not move with fullness, so
the unit's cost follows fullness only loosely.

A continued unit makes about half the requests of a fresh one, so it stays cheaper while a request costs less
than about twice the fresh median of USD 0.059. That line is crossed between 33% and 38%:

| Continued units by the context reading before the unit | Per-unit cost (USD) | Cost per request (USD, transcript) |
|---|---|---|
| 33% or below (17.6 to 33.0), n=7 | 3.64 (2.51 to 6.08) | 0.083 |
| Above 33% (37.8 to 53.1), n=5 | 4.95 (2.70 to 7.38) | 0.127 |
| Fresh-session units, program 2026-10-27-1, n=15 | 5.84 (3.42 to 13.81) | 0.059 |

The two units of `2026-10-27-1-ops-fixes-0-1` that started above 37% cost USD 7.38 and 6.54, more than the fresh
median. `ci_attempts` shows no relation to fullness, but it took only the values 2 and 3 across the seven units
and carries the caveat in F8.

For relaunched units the predecessor's reading at handover should not matter, since the successor starts at 35
thousand tokens. It still correlates with the successor's cost (rho 0.58, n=14) and not with its `ci_attempts`
(rho 0.15, n=13). The likely reading is that harder stretches of a plan fill the predecessor's context and cost
the successor more alike; the logs cannot separate that from chance.

### F5. What triggered a handover, and what never did

| Handover or session end | Count | Context reading (%) |
|---|---|---|
| `handover-ready` after a `unit-end` that listed `found`, `minted` or `routed` work | 22 of 22 | 13.8 to 55.2, median 21.0 |
| `handover-ready` after a reading above the plan's `handover.pct` of 60 | 0 of 22 | none |
| Continued units whose predecessor's `unit-end` listed no such work (program 2026-10-27-1) | 7 of 7 | 17.6 to 47.5 before the unit |
| Sessions that ended without a handover (plan complete, unit cap) and have a reading | 8 | 16.2 to 55.3 |

Every plan read set `handover.pct: 60` and `limits.budget_usd_per_agent: 50`. Neither was reached: the highest
context reading is 55.3% (`program-plumbing-2026-10-06` unit 8, ended on its unit cap) and the highest session
total is USD 30.39 (`2026-10-27-1-ops-fixes-0-1`, units 3 to 8). So these logs hold no case of a context window
filling and being worked around, and say nothing about a session above 55%: `unknown`.

In a member run, whether a unit was continued was decided by whether the unit before it reported a discovery,
not by context and not by anything about the unit itself. That is close to an accident of ordering, which helps
the comparison in F2, though it is not random assignment.

In the standalone runs the discovery rule does not apply, and all three sessions ran to their plan's end or
unit cap in one session.

### F6. What a handover file carried

The 22 agent-written bodies, read in full, against what a dispatch brief (ops/task_brief.mjs: objective,
acceptance criteria with checks, tests for the kind, design-map steps, where to work, found work, how to finish)
already gives a fresh agent:

| Content | Handovers carrying it | In a dispatch brief? |
|---|---|---|
| The previous unit's landing state (pull request, merge commit, task state) | 22 of 22 | no; git and the backlog hold it |
| An open pull request the successor had to finish | 0 of 22 (one named a queued pull request as not the successor's to finish) | no |
| Harness friction learnt in the session: a guard's refusals and the way round, how to wait on CI, which variables to strip before a local test run, how long a test file takes | 20 of 22 | no |
| What the predecessor changed or produced that the successor builds on: functions renamed in the file the next unit edits, a report to cite instead of re-deriving | 18 of 22 | no; git holds the change, not the warning |
| A pointer to the cursor ("keep its Found lines", "the cursor has the rest") | 22 of 22 | no; a dispatched task has no cursor |
| A discovery made after the cursor was committed, held back to save a CI run | 2 of 22 | no |

Two friction notes recur across runs and programs. That `gh pr merge --auto` is refused until the required check
has reported, so the unit watches `ci-ok` and merges directly, is in 8 handovers of four runs, from 2026-10-27
to 2026-11-04 (T-MW2ALA3B5DYA now tracks the guard
itself). That the session's worktree isolation refuses commands whose program or git target is computed at
runtime is in 9. Both are stable facts about the repository's harness, not about a unit.

The unit's own lesson step did not catch them: 21 of the 23 `unit-end` lines of program 2026-10-27-1 record
`lesson: none`, while 10 of that program's 12 handovers carry a friction note.

### F7. Which of it the next unit used

| Check | Told by its handover | Not told |
|---|---|---|
| Sessions that tried `gh pr merge --auto` and were refused by the rule-bypass guard (transcript) | 1 of 8 (six never tried it) | 9 of 9 |
| Worktree-isolation refusals in the session's first unit (transcript) | median 4 (1 to 5), n=9 | median 5.5 (3 to 9), n=8 |
| Worktree-isolation refusals in a continued unit (transcript) | not applicable | median 0 (0 to 2), n=7; six of seven had none |

Sessions are the 17 fresh sessions of programs 2026-10-27-1 and 2026-11-04-1 with a transcript. "Told" means the
handover the session started from names that refusal.

A specific instruction transferred: told to watch the checks and merge once `ci-ok` passed, six of eight
sessions never tried `--auto` and one more tried it without a refusal, while every session that was not told
tried it and was refused. A description of a
guard's grammar transferred only in part: told sessions still hit a median of four isolation refusals. Only the
session that had already met the guard stopped hitting it. The relay was also lossy: in
`2026-10-27-1-chain-fixes-0-1` the `--auto` note was in the handover to unit 3, left out of the handovers to
units 4 and 5, and both of those sessions were refused again.

In program 2026-10-08-1 the handover paragraph mostly did not arrive. That program started a new run folder for
each unit after unit 2, and a new run starts from a generated file that lists the tasks left out and has no
context paragraph. 7 of the 8 paragraphs agents wrote there were never the first message of any session
(transcript: all seven successors started from the generated file). The same warning, to strip the run's
environment variables before a local test run, was rewritten in six consecutive handovers; it reached the
successors only through the committed cursor, which carried it from unit 3 on (unit 4's transcript shows the
cursor line).

### F8. CI attempts

`ci_attempts` is logged only from program 2026-10-27-1 on, so every figure here is for pull requests above #727.
Since #727 a unit's `ci_attempts` sums every non-cancelled run on the branch, with no workflow filter and no stop
at the first green `ci-ok`, rather than the contract's definition of executed attempts of the `test` workflow
through the first success (T-MW1G3UHXXI25). A run started by the brief's own pull-request body edit is counted,
so a logged 2 can be one test run. Read with that caveat:

| | Fresh-session units | Continued units |
|---|---|---|
| Program 2026-10-27-1 | median 2, mean 2.9, n=16; four at 1 | median 2, mean 2.3, n=7; none at 1 |
| Program 2026-11-04-1 | 1, 1, 1; n=3 | no continued unit |
| Earlier runs | unknown, n=0 | unknown, n=0 |

Fresh-session units have the six highest counts (4 to 6); continued units are all 2 or 3. Whether continuation
changes the number of real fix rounds is `unknown` until T-MW1G3UHXXI25 recomputes these rows. The program's
settled `first_pass_share` (0.913 over 23 accepted units; 0.889 for ops-fixes, 0.875 for chain-fixes, 1 for
affected-loop) uses a different definition, a unit with no test-failure episode and a green reading at
acceptance, and is not broken down by session mode.

## Recommendations

Each names the Findings row it rests on. **proposed** marks what the data cannot settle, with the experiment
that would.

### For the drain loop (T-MW1M7LR0RHTS)

| # | Recommendation | Rests on | Status |
|---|---|---|---|
| D1 | Keep one fresh headless agent per task as the default. Relaunching costs about USD 1 to 2 a task and about a minute of turnaround, and it buys restart safety, parallel workers and no handover to lose. A drain worker should not continue its session into the next task by default. | F2, F3 | supported |
| D2 | Do not write or read a handover file between a drain's tasks. No handover in the logs left the successor a pull request to finish, and the previous task's landing state is in git and the backlog, which the loop reads fresh each tick. | F6 | supported |
| D3 | Put the recurring friction in the drain's brief as specific instructions, since nothing relays it between parallel fresh agents: wait for `ci-ok` and merge directly while `gh pr merge --auto` is refused (until T-MW2ALA3B5DYA lands); run git and node as plain, separate commands with literal paths, and write scripts and pull-request bodies with the file-writing tool. Write each as an instruction, not as a description of the guard. | F6, F7 | supported for the `--auto` line; **proposed** for the isolation lines: compare isolation refusals per session, from the transcripts, over ten drain tasks before and after the brief carries them |
| D4 | When a drain task's dependency landed in the same drain, name the dependency's pull request in that task's brief, so the agent reads the change it builds on instead of rediscovering it. | F6 (18 of 22 handovers carried it) | **proposed**: the logs show handovers carrying it, not what it saved. Record requests and cost for dependent tasks with and without the line over one drain |
| D5 | A task that is retried after its run ended without landing should relaunch in its worktree from a short note holding only what git and the task file cannot: what was tried, what refused, where CI stood. Keep it in the drain's state folder, which survives a restart, not in the run folder. | F7 (a handover in a replaced run folder never arrived) | **proposed**: these logs hold no crash recovery. Record, for each retry, whether the note existed and the retry's cost against the first attempt's |
| D6 | If a later cut lets a worker take a second task in one session, allow it only for a task that depends on the one just landed, and only while the context reading is at or below a third of the window. | F4, F7 (continued units stopped hitting refusals) | **proposed**: an opt-in flag on one drain, comparing cost per point and `ci_attempts` (by the corrected definition) of continued dependent tasks against fresh ones |
| D7 | Record, per task, the session's final cost and usage and one context reading at the end, in the drain's evidence. Keep budget and wall-clock limits warn-only by default: no cap fired in any surviving log, so they neither protected nor disrupted anything here. | F5 | supported for recording; the caps question stays open |

### For chain briefs and plans

| # | Recommendation | Rests on | Status |
|---|---|---|---|
| C1 | Continue into the next unit while the context reading is at or below about a third of the window, and relaunch from a handover above it. Every plan sets `handover.pct: 60`, which no session reached; cost parity with a fresh session arrives between 33% and 38%. | F4, F5 | **proposed**: five continued units above 33%, from two sessions. Run two plans of same-kind tasks, one at `handover.pct: 35` and one at 60, and compare cost per point, work minutes and corrected `ci_attempts` |
| C2 | Let a unit that only reported `found` work continue when its context is under the threshold. The discovery rule ended every continued run in these logs, at readings as low as 13.8%, and the start-of-unit gate already waits on a pending boundary. | F5 | **proposed**: the logs show what the rule cost, not what the boundary's review of a live session would miss. Trial it on one lane and count boundary reviews that changed the next unit |
| C3 | In section 5 of chain/briefs/AGENT.md, say that anything the successor must have goes into the committed cursor, and the handover body holds only an open pull request and what the cursor cannot yet hold. A handover file does not survive a replaced run; the cursor does. | F7 (7 of 8 paragraphs lost in program 2026-10-08-1) | supported |
| C4 | Move the two recurring friction notes out of handovers and into the agent brief as instructions, as D3 does for the drain. | F6, F7 | supported for the `--auto` line; **proposed** for the isolation lines, by the experiment in D3 |
| C5 | At handover, treat a friction note in the context paragraph as the unit's lesson candidate, and run it through the capture step (a stable repository fact goes to docs or the brief). | F6 (21 of 23 units recorded no lesson; 10 of 12 handovers carried one) | **proposed**: count captured lessons and repeated handover notes over one program before and after |

C1 and C4 each change one section of a brief or one plan value, so each can be attributed by
`orbit chain briefs-report` if it is made in its own pull request, as AGENTS.md asks.

## What the data cannot say

- **Nothing was assigned.** Continued units are the ones that followed a unit with no discovery. Within program
  2026-10-27-1 that is close to an accident of plan order, but the continued units were slightly smaller tasks
  and all 12 costed continued units come from four sessions.
- **Quality.** Whether a fuller context makes worse changes is not in these logs. `ci_attempts` is miscounted
  since #727 (F8), the two units that ended unmerged were fresh-session units stopped by outside causes, and
  later bug citations were not collected.
- **Above 55% of the window, and windows of another size.** No session went higher. Every percentage here is of
  a 1M-token window; on a smaller window the same token counts are a larger share, and the third-of-the-window
  line in C1 is better read as about 350 thousand tokens.
- **Other harnesses.** Every unit here ran on one Claude model. Codex and Mirror units hand over after every
  unit by rule, and their cost is not in dollars.
- **Prices.** The costs are the CLI's list-price estimate. The balance between cache writes and cache reads in F3
  moves with those rates.
- **What the extra requests of a fresh session were.** The logs give their count and size, and the transcripts
  give the refused ones; a breakdown of the rest was not made.
