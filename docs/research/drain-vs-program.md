# The drain against a program: the records, the bar and the decision

Task T-MW1M7LVN3VRQ, 2026-11-05. The task set out to run a drain and a program on matched task sets, then carry the
operator's decision on whether programs retire. **The matched comparison was not run.** The operator decided on the
records that exist, and waived what they lack (see Decision). So this report compares two unmatched runs: the figures
below describe those runs and do not show that either design is faster.

The hypothesis from the brainstorm, that programs land fewer tasks per hour because they cap parallelism, stays a
hypothesis. Nothing here settles it.

## Method

**No matched sets.** The task asked for two sets of the same kinds, points and provider, drawn by a stated rule before
either arm started. None was drawn and no arm was started for this comparison. Dispatch and program starts are the
operator's, and the operator chose to decide without them. The two runs below were already on record, and neither was
drawn by a rule:

| | Drain `t-mw31ahwt1e2y` | Program `2026-11-04-1` |
|---|---|---|
| What it was | The first real drain, over the seedling sandbox follow-ups. Its initiative T-MW31AHWT1E2Y calls it "a shakeout, not an arm of the matched comparison" | The program that built the drain's dependencies, three stages and six planned units |
| Concurrency | `--workers 2` | `limits.lanes: 1` (not equal) |
| Provider, model | Claude, Opus 5.5 | Claude, Opus 5.5 |
| Task set | 7 members, 15 points: bugfix 3, 2, 2, 1; feature 3, 3, 1 | 4 tasks reached: bugfix 3, 2; refactor 3; ops-view 5 |
| Landings reserved for the operator | 5 of 7, security changes the task reserves for the operator's personal review | 0 by plan; 1 routed when GitHub never acquired a runner |

So the comparison differs in concurrency, task mix, and what held each landing up. The definitions come from
[delivery-baseline.md](delivery-baseline.md) and the task:

| Measure | Definition | Query |
|---|---|---|
| Landed tasks per elapsed hour | Landed count over first launch to last landing | Drain: first row's `at` in `<state>/drain/<id>/attempts.jsonl`, and `landed[].pr.merged_at` in its `report.json`. Program: first `agent-launched` in `<state>/chain/<run>/log.jsonl`, and `gh pr view <n> --json mergedAt` |
| Operator intervention minutes | Interventions the run logged; for a drain, routes and operator edits in the window | Program: `grep -E '"event":"(held\|released\|intervention)"' <state>/programs/<id>/log.jsonl`. Drain: `resume` and `stop` rows in `<state>/drain/<id>/log.jsonl`, `failed` in `report.json` |
| CI wait per task | Program: `pr-opened` to merge. Drain: PR opened to merged | `grep '"event":"pr-opened"' <state>/chain/<run>/log.jsonl`; `gh pr view <n> --json createdAt,mergedAt` |
| DIRTY and BEHIND merges per task | Merges of `origin/main` on the branch | `gh pr view <n> --json commits --jq '[.commits[].messageHeadline\|select(test("^Merge .*origin/main"))]\|length'` |
| Cost per landed task | USD for Claude, tokens for Codex | Drain: `landed[].evidence[].cost_usd` and `spend_usd` in `report.json`. Program: `cost_usd` on `unit-end` in the run log, `run-ended` and `boundary-ended` in the program log |
| Kinds and points | Read from the task | `ops/backlog_cli.mjs show <id>` |

**The merge count is wider than the task's wording.** The task counts commits named `Merge remote-tracking branch
'origin/main'`. Agents also write `Merge origin/main into <branch>`, which that string misses, so Results gives both.

Read from the records and from GitHub on 2026-11-05. The three drain pull requests still open can still gain merges.

## Results

Unmatched, as Method says. `n` is the sample each figure rests on.

| Measure | Drain `t-mw31ahwt1e2y` | Program `2026-11-04-1` |
|---|---|---|
| Landed tasks | 4 of 7 members | 4 of 6 planned units |
| Window | 5.03 h (2026-11-05 04:55:54Z to 09:57:42Z) | 12.29 h (2026-11-04 11:04:53Z to 23:22:21Z) |
| **Landed tasks per elapsed hour** | **0.80** (n=4) | **0.33** (n=4) |
| Landed points per elapsed hour | 1.59 (8 points, n=4) | 1.06 (13 points, n=4) |
| **Operator intervention minutes** | `unknown` (n=0 timed records): 2 restarts, 0 routes by the loop, 5 pull requests reserved for review | `unknown` (n=0 timed records): 2 `held`, 1 `released`, no `intervention` row |
| **CI wait minutes per task**, median | **133.4** (n=4) | **18.7** (n=4) |
| CI wait minutes per task, mean | 135.2 (n=4) | 146.0 (n=4) |
| Individual waits | 252.7, 239.5, 27.4, 21.2 | 530.1, 20.5, 17.0, 16.4 |
| **DIRTY and BEHIND merges per task**, any `origin/main` merge | **1.25** landed (5, n=4); 1.43 all (10, n=7) | **0.25** (1, n=4) |
| Same, the task's literal string only | 0.25 landed (1, n=4); 0.57 all (4, n=7) | 0.00 (0, n=4) |
| **Cost per landed task**, agent runs of landed tasks | **USD 5.02** (20.07, n=4) | **USD 4.93** (19.73, n=4) |
| Cost per landed task, all recorded spend | USD 9.22 (36.87, n=4), which includes USD 16.79 on the 3 unlanded | USD 7.03 (28.13, n=4), which includes run overhead and USD 6.30 of boundary sessions |
| Cost per landed task, Codex tokens | `unknown` (n=0, no Codex run) | `unknown` (n=0, no Codex run) |

Reading these figures:

- **Most of the long waits are not CI.** Drain pull requests #1122 and #1124 had green checks by about 06:08Z and sat
  until they merged at 09:34Z and 09:57Z, waiting for the operator's review; each also took a merge of `main` first.
  Program pull request #1100 waited 530 minutes after GitHub never acquired a hosted macOS runner, and landed after a
  routed wait. Without those, the median is 24.3 minutes for the drain (n=2) and 17.0 for the program (n=3).
- **The throughput gap tracks those holds as much as parallelism.** Up to its third landing, before the runner failure,
  the program landed 3 tasks in 1.98 h (1.51 per hour, n=3), above the drain's 0.80. That sub-window was picked after
  seeing the data, and the tasks differ, so it does not show that programs are faster. It does show how far one held
  pull request moves this measure: with samples this small, a hold can outweigh any difference between the designs.
- **Merges of `main` rose with parallel landing,** as the operator's "moving base" decision predicts: 1.25 per landed
  task at two workers against 0.25 at one lane. The same reservation for review confounds it, since a pull request held
  for hours falls behind.
- **Costs are incomplete on both sides.** The drain's report does not hold the sessions that merged `main` into #1122
  and #1124 and landed them. The program's figures do not hold the session that landed #1100. Both are `unknown`.

## Evidence

The bar Socrates set: restart, a blocked out-of-scope dependency and a fold-in must each have happened in a real drain,
not only in tests, before programs are retired. **One of the three happened. The operator waived the other two.**

### Restart: happened

Drain `t-mw31ahwt1e2y` resumed twice. `<state>/drain/t-mw31ahwt1e2y/drain.json` records both under `resumed`:
`2026-11-05T04:57:26.190Z` and `2026-11-05T06:15:02.605Z`.

The first followed a signal, in `<state>/drain/t-mw31ahwt1e2y/log.jsonl`:

```json
{"at":"2026-11-05T04:56:58.470Z","event":"stop","by":"signal","limits":[]}
{"at":"2026-11-05T04:57:00.089Z","event":"end","ended_by":"signal","complete":false}
{"at":"2026-11-05T04:57:26.191Z","event":"resume","initiative":"T-MW31AHWT1E2Y"}
```

The second has no `stop` or `end` row at all, so the loop never handled a signal. The last row before `resume` is a
`hold` at `06:08:56Z`. The records do not say what ended that process.

Neither restart launched anything twice. In `<state>/drain/t-mw31ahwt1e2y/attempts.jsonl`, the runs live across the
restarts keep `attempt: 1` and carried on to their outcomes, and the next launch came after the resume:

```json
{"n":1,"task":"BF-MW2WV1RCCLZQ","attempt":1,"at":"2026-11-05T04:55:54.213Z","outcome":"landed","exit_code":0}
{"n":2,"task":"BF-MW2WV7DAYZPC","attempt":1,"at":"2026-11-05T04:56:18.178Z","outcome":"landed","exit_code":0}
{"n":3,"task":"EN-MW2WV7LZXPG6","attempt":1,"at":"2026-11-05T06:05:24.482Z","outcome":"ended","exit_code":0}
{"n":4,"task":"BF-MW2WV7YH4M1J","attempt":1,"at":"2026-11-05T06:15:03.865Z","outcome":"landed","exit_code":0}
```

### A member blocked on an out-of-scope dependency: did not happen

No real drain has reported one. `<state>/drain/t-mw31ahwt1e2y/report.json` has three `blocked` members, and each has
the reason `open_pull_request`, not `unmet_dependencies`:

```json
{"id":"EN-MW2WV7LZXPG6","reasons":[{"code":"open_pull_request","detail":"pull request #1125 is open 183 min after its run ended: it needs the operator"}]}
{"id":"EN-MW2WV8AY6IYA","reasons":[{"code":"open_pull_request","detail":"pull request #1129 is open 90 min after its run ended: it needs the operator"}]}
{"id":"EN-MW2WV8NHSRBN","reasons":[{"code":"open_pull_request","detail":"pull request #1128 is open 111 min after its run ended: it needs the operator"}]}
```

`unmet_dependencies` appears nowhere in that drain's `report.json` or `log.jsonl`. The set could not have produced it:
its initiative records that no member depends on anything outside it. This path is proven only by
`tests/drain-scope.test.mjs`.

### A task minted by a drain agent that folded in and landed: did not happen

No real drain has folded a task in. `report.json` has `counts.folded_in: 0` and `pending: []`, and no task on `main` or
any remote branch carries `origin: { by: agent, via: drain, ... }`. The agents found work and listed it without minting:
the drain's note says "Mint only work that this initiative needs", so only a prerequisite would mint. This path too is
proven only by `tests/drain-scope.test.mjs`. It can stay unexercised for a long time, because the note filters out most
of what an agent finds.

### What else the first drain showed

- `complete: false` here means review, not failure. All three unlanded members are security changes whose tasks reserve
  the merge for the operator. `failed` is empty, and every run exited 0 on its first attempt.
- The drain held a launch for memory pressure `warn`, from `06:08:56Z` until the restart at `06:15:02Z`. `checkLoad`
  refuses at that level, while docs/DRAIN.md says `critical`. The docs follow-up below corrects it.

## Decision

Operator decision (2026-11-05): programs retire now, without the matched comparison, waiving the two retirement-bar events that have not happened in a real drain (a member blocked on an out-of-scope dependency, and a fold-in).

The operator made this choice in this task's session, knowing that neither matched arm had run and that the bar stood at
one of three. It follows the earlier line, kept here because the retirement work has to honour it:

- Operator decision (2026-11-04): replace programs with a drain loop over the backlog.
- Operator decision (2026-11-04): keep spend and time logs, along with reports and metrics, to inform Einstein, ongoing learning and meta-harness work.

**What the waiver leaves unproven.** The first real out-of-scope block and the first real fold-in will be first runs of
those paths outside fixtures, so read their report rows when they happen. A drain also has fewer guards than a program:
`--budget-usd` and `--wall-clock-hours` only warn unless `--hard` is passed, and it has no lane surface check, stage
report, re-plan or boundary session. A project that adopted Orbit needs its own `drain.grant` before `orbit drain` will
start there.

Operator decision (2026-11-06): "We can remove the commands too once all these tasks land or at another safe time."

That is CH-MW3VR7PCL575: the verbs that plan, start or change a program go once the tasks below land. The read verbs and BATCH stay.

### What changes for the tasks that assumed programs

**T-MW0M9CJ9YSMX** (its cohort is "the next program"): that cohort will not come, so the task moves to drains, under
EN-MW3FCC6X1U3C. It needs more than new wording. `orbit design-map study assign` and `enrol` take `--program` and write
`<programs>/<id>/study.json`, which only `chain/program_brief.mjs` and `chain/run.mjs` read, so a drain's agents would
never see the enrolment. The registered size of at least 50 eligible units also needs a decision, since a single drain
is rarely that large. No arm has launched, so changing the cohort is not yet a new study.

**EN-MW1E5UMS3FSL** (its join starts at `programEnded`): the trigger moves to the drain's end, keeping the schedule gate,
under EN-MW3FCCLJ9KX4. The same change covers something the task does not name: `programEnded` also starts the scheduled
project-map refresh (`refreshAfterProgram`), and without a replacement that refresh would stop firing when programs do.

**CH-MW2S3PNR0GSW** (Router S17): it depends on this task because automatic routing would change the task sets the
comparison measures. With no comparison running, closing this task releases that wait. Its other conditions are
unchanged: BF-MW3DJIGHR527, and the operator's reading of the shadow report.

### Follow-up tasks

Minted as found work and not done here. Programs keep running as they are until these land:

| Task | What it does |
|---|---|
| EN-MW3FCB8KN4CU | Retire Ops PROGRAMS: stop offering New program, keep run history and live batch tiles reachable |
| DO-MW3FCBP1DSB8 | Mark docs/PROGRAM.md retired and triage the open tasks that assume programs |
| EN-MW3FCC6X1U3C | Re-point the design-map consultation A/B cohort from the next program to drains |
| EN-MW3FCCLJ9KX4 | Start the project-map refresh and Einstein's replay when a drain ends |
| EN-MW3FCD1KVUZ4 | Keep program records readable for Einstein and add drain records to its run evidence |
| CH-MW3VR7PCL575 | Remove the `orbit chain program` write commands, keeping program records readable and BATCH unchanged |
