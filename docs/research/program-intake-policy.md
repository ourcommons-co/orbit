# Newly READY task admission and finite program completion

Research for RS-MUY1I433APG6, inspected **2026-10-08** at revision **74f74f0**. The originating assessment used
eaf7a5e. Its starting references have moved: `tasksLeft` was at chain/program-model.mjs:153-156 and is at 175-179
now, `draining('program-complete')` moved from 296 to 348, `wakeProgram` (chain/program-runtime.mjs:245-262) moved
to 349-366, the brief's boundary paragraph moved from 72-75 to 89-92, and docs/PROGRAM.md:1500 and 1515 (two
Decisions rows) are at 1578 and 1593. Their substance is unchanged. Line
numbers below are 74f74f0's. This report builds on
[program-calibration.md](program-calibration.md) (RS-MUY1I472NRM5) for budget and wake timing and on
[delivery-evaluation-baseline.md](delivery-evaluation-baseline.md) for what a unit's evidence means. It restates
neither.

Labels: **observed** means read in source at 74f74f0, or shown by a fixture or the read-only probe under "Repository
claim checks". **Inferred** means reasoned from observed facts and not run. **Proposed** means nothing here ships
it. Every interface marked proposed is new.

**Finding.** The program layer already behaves as a fixed-scope program. It completes when its planned stages end.
A task that becomes READY while it runs is read but never admitted. No code path or brief rule puts it in, and
nothing reports it when the program ends. The specification's first paragraph says the opposite: it "drains the
READY backlog" (docs/PROGRAM.md:14). That sentence comes from the brainstorm note's end state, "drains the READY
set to zero" and "adapts when the backlog changes (new tasks, changed dependencies)"
(docs/research/program-brainstorm.md:11). That disagreement is the ambiguity this task was minted to settle.

**Recommendation (proposed; the operator decides).** Option A: keep the fixed scope, state it in the
specification and brief, and add an intake report to the final stage's report: admitted, deferred and excluded
tasks. A newly READY task then waits for the next program, which the operator starts. Option B is bounded intake
inside re-plans that are triggered already, under a new grant term. It is the alternative to take if the operator
wants programs to pick up work. The grant leaves scope to the operator ("The operator keeps scope and product
tolerances", batches/PROGRAM-GRANT.md:44), so B is a grant change, not a reading of the current grant. Both options keep the program finite and add no permanent manager. The operator has not decided this
choice. "Policy options" routes it rather than assuming consent.

## Questions

1. What happens today to a task that turns READY while a program runs: an external mint, a member's found work, a
   task whose dependency has just landed?
2. Does reading the backlog at a boundary admit work? Does "program-complete" mean that the planned stages ended,
   or that READY is empty?
3. What does a terminal program do when new work appears?
4. Which policy should a program follow, what would it report, and how would it be tested?

## Current guarantees

### Reading the backlog is not admitting work (observed)

- **The ledger is read at every query, and nothing admits from it.** `observations` loads all backlog records
  for `next`, `status` and `boundary` (chain/program.mjs:283). The reducer uses those records in two places only:
  - `tasksLeft` (chain/program-model.mjs:175-179) keeps a task only if it is in a unit of the stage's plans
    (`l.units.flatMap(u => u.tasks)`), not DONE, not routed, and not skipped, superseded or transferred.
  - The `metrics` escalation count (chain/program-model.mjs:217-224) reads routed tasks.

  `rebase` reads its own copy of the records (chain/program.mjs:213). It checks each planned task's ledger
  record and dependencies (chain/program-check.mjs:159-166) and hashes the ledger into `replan.inputs_sha256`
  (chain/program.mjs:275).

  No decision row draws on a task outside the snapshot's plans (docs/PROGRAM.md:592-610). `next` only ever
  starts a lane of a snapshotted plan, `first_unit` onwards (chain/program-model.mjs:354-367).
- **The snapshot fixes the scope.** `init` snapshots every lane's validated plan and its `plan_sha256`. "Even a
  plan-body change cannot alter a started stage" (docs/PROGRAM.md:267-268). `rebase` refuses any change to a
  started stage (chain/program.mjs:224). A program's task set therefore changes only through a landed `rebase`.
- **The brief reads the backlog, but only in a re-plan.** The brief surveys the whole ledger when it plans
  (chain/briefs/PROGRAM.md:9-16). It re-plans "Only at boundaries, only when `next` says replan"
  (chain/briefs/PROGRAM.md:78). It then re-reads the backlog and changes "only unstarted stages"
  (chain/briefs/PROGRAM.md:79-82). External mints "are read on the next lane boundary or wake"
  (chain/briefs/PROGRAM.md:90-91). That sentence says read, not admit, and no rule says what a read mint
  becomes.
- **Member runs never admit either.** A unit's scope is its plan's `scope.tasks`. The agent brief drops a task
  that is closed, BLOCKED, operator-owned or has a dependency not DONE (chain/briefs/AGENT.md:66-71). The start
  transaction refuses a plan task that is not TODO, is routed, has an open PR or sits in another worktree
  (chain/program-claims.mjs:11-21). It checks only plan tasks (`lane.plan_snapshot.units`, line 7).

### Completion means the planned stages ended (observed)

- Row 16 (`replan`, `tasks-left`) fires only for the stage's own plan tasks (chain/program-model.mjs:376-380,
  docs/PROGRAM.md:607). Row 17 ends the stage when none is left (chain/program-model.mjs:382). Row 19 ends the
  program once every stage has ended: `if (!stage) return draining('program-complete')`
  (chain/program-model.mjs:348, docs/PROGRAM.md:610). `program-stop` and `terminal` follow in the same call
  (chain/program-runtime.mjs:138-145).
- Probe P1 (below) shows the result. A program whose only plan task is DONE goes `stage-end`, then `end`
  `program-complete`, while the ledger holds a READY task outside the plan. Its `next_wake` is null.
- **Nothing reports what was left.** The stage report lists closed, routed, transferred and found tasks
  (chain/briefs/PROGRAM.md:104-109). It never lists READY tasks the program did not take.

### The five intake paths (observed unless marked)

| Path | What code does | Admitted? | Source |
|---|---|---|---|
| **External mint**: operator or Ops tab, not a member run | nothing. No event, no boundary, no wake. A member run's handover reacts to a sibling's `task-minted` inside the program, not to the ledger | no. The brief reads it at the next boundary that happens anyway; whether a re-plan may add it is unspecified (inferred: `rebase` would accept it, see the "new stage" row) | chain/run.mjs:402-410; chain/program-runtime.mjs:130-136 |
| **Found work inside the program** (`unit-end.found`) | up to `limits.unattended_mints` slots per program (`mint-slot`, chain/program-runtime.mjs:33-47). Past the cap, row 7 returns `replan` `found-work-cap` (chain/program-model.mjs:337-343); the brief holds the rest (`found-held`) | a minted task is a new ledger row, admitted only if a re-plan moves it into a stage | docs/PROGRAM.md:598; probe P5 |
| **New dependency** on a plan task | the agent drops the task at refresh (chain/briefs/AGENT.md:66-71). What follows depends on the unit (inferred). If its unit is still accepted with the task open, the task stays TODO and row 16 returns `replan` `tasks-left` (probe P2). If the unit ends with no pull request, the brief routes it and logs `unit-skipped` (chain/briefs/PROGRAM.md:100-102). `tasksLeft` then disposes of it, and the stage ends (chain/program-model.mjs:177-178). `rebase` refuses a plan whose open dependency is not in an earlier stage or unit (chain/program-check.mjs:162-165) | the dependency itself only if a re-plan puts it in an earlier stage or unit | probe P2; source |
| **Out-of-grant work**: a stage plan or limit outside the grant | `programGrantProblems` and `rebase` refuse it. A widened limit needs a new grant landed beside the program file | never by the program | batches/PROGRAM-GRANT.md:29-48; chain/program.mjs:232 |
| **A new stage added by a re-plan** | `rebase` accepts a stage inserted after the started ones, if a recorded `replan` attempt names its logical stage and the cycle cap holds (chain/program.mjs:231-243). Each task needs a ledger record and resolved dependencies (chain/program-check.mjs:161-165). Nothing checks that a task belonged to the original program | possible in code, unspecified in the brief (inferred) | — |

### Idle boundaries and terminal wake (observed)

- **Boundary sessions are event-driven.** `needsSession` launches a paid boundary session only for pending
  reviews, an unconsidered `boundary-pending`, an ended run without its `surface-check`, or a non-wait action
  (chain/program-runtime.mjs:130-136). A mechanical `start` needs none (tests/program.test.mjs:896). A new
  ledger row is none of these.
- **The waiter wakes only for deadlines.** `wakeTime` collects holds, retries, acknowledgment windows, the
  `hang_minutes` check of a live lane, question deadlines and headroom resets (chain/program-model.mjs:231-262).
  A backlog change is not among them. Probe P3: with a live run and a new READY task, the decision is `wait` with
  `runs`, and `next_wake` is `hang_minutes` ahead. (The calibration report's 42 and 53 minutes measured
  something else: how late a gone supervisor's run was reconciled at that wake. Nothing has measured how long a
  new ledger row waits to be read.)
- **Terminal is final.** `next` answers `end` with the stored reason and `next_wake: null`
  (chain/program-model.mjs:302, 325; tests/program.test.mjs:58-62). `installWaiter` installs none
  (chain/program-runtime.mjs:160). A firing or operator `wake` returns `stale` (chain/program-runtime.mjs:353,
  358). `mint-slot` refuses (chain/program-runtime.mjs:38; tests/program.test.mjs:718-730). `rebase` refuses a
  terminal program (chain/program.mjs:218). `init` refuses while another program is not terminal
  (chain/program.mjs:145). New work after the end needs a new program, which the operator plans (probe P4).
- **The drain starves nothing because it admits nothing.** Budget, wall-clock and STOP end the program through
  row 3 whatever READY holds (chain/program-model.mjs:326; probe P6). Admission refuses a lane whose minimum
  launch allowance exceeds the remaining budget, without draining (chain/program-model.mjs:358;
  tests/program.test.mjs:162).

## Policy options

### The options

- **A. Fixed scope with an intake report.** The program's scope is its landed program file. A re-plan moves
  only that program's unfinished tasks and found work it minted. A newly READY task from outside is **deferred**:
  listed for the next program, never started. Change: the specification's first paragraph and the brief say so,
  and the final stage report gains an intake section (proposed format below). No code change. Optionally, one
  reducer test pins current behaviour.
- **B. Bounded intake at triggered re-plans (needs a grant change).** When `next` already returns `replan` (rows
  6, 7 or 16), the brief may also put newly READY tasks into the inserted or unstarted stage. Each must meet the
  planning rules (checks, dependencies resolved, nothing BLOCKED, operator-owned or PR-held,
  chain/briefs/PROGRAM.md:21-23). Two caps apply:
  - the program's remaining budget less the open units' `forecast_usd`, with no intake at all while the forecast
    is null (fewer than 3 cost samples or any unknown, chain/program-model.mjs:198-200);
  - a new grant term `limits.intake_tasks` (**proposed**, for example 3 per program, like `unattended_mints`).

  The grant reserves scope to the operator (batches/PROGRAM-GRANT.md:44), so B needs the operator's new grant
  term, not only code. Intake creates no re-plan trigger of its own. An admitted task becomes a plan task, though,
  so if it is left unfinished, row 16 can re-plan for it later. Each such re-plan still counts against the cycle
  cap and the cooldown, and the drain still ends the program. Change: brief text, the grant term and its
  `programGrantProblems` check, an `intake` field on `replan` (proposed), and tests.
- **C. Intake as its own trigger** (rejected). A new decision row that re-plans whenever READY holds an
  unplanned task. At that point the program is the permanent manager the task excludes: a steady stream of
  mints keeps it from completing, bounded only by `replan_cycles_per_stage` and the wall clock.
- **D. Drain until READY is empty** (rejected). This is the brainstorm's end state taken literally: completion
  stops being a property of the agreed program.

### Scenarios and the expected intake report

Each scenario is a one-stage, one-lane program over T1 and T2, under Orbit's grant (1 lane, 3 mints, 2 re-plans
per stage). "Today" is observed through the probe or source. A and B are expected outcomes (proposed).

| # | Scenario | Today | A: report | B: report |
|---|---|---|---|---|
| S1 | The operator mints T3, READY, while T1 runs | unreported; ends `program-complete` after T2 | T3 **deferred** (not in program scope) | T3 **deferred**: no re-plan is triggered, so intake has no point at which to act |
| S2 | As S1, but the lane's run ends `plan-invalid`, so row 6 re-plans (`run-fault`, chain/playbook.mjs:8-10) | T3 not mentioned; whether the brief may add it is unspecified. (A unit skipped after a test failure does **not** re-plan: its tasks are routed and disposed of, chain/playbook.mjs:45, chain/program-model.mjs:177-178.) | T2 re-planned; T3 **deferred** | T2 re-planned, and T3 **admitted** into the inserted stage if `intake_tasks` and the forecast allow; otherwise **deferred** with the reason |
| S3 | T2 gains a dependency T4 (TODO) | the agent drops T2. If T2's unit is still accepted, row 16 returns `tasks-left` and the re-plan must put T4 first or route T2 (probe P2). If the unit has no pull request, T2 is routed and skipped, and the stage ends (inferred) | T4 **admitted** as T2's prerequisite (within scope); T2 waits on it | same as A; T4 counts against `intake_tasks`. If that cap is spent, T2 is **excluded** (routed) |
| S4 | A unit reports found work past the 3 mint slots | row 7 `found-work-cap`; the brief holds it (`found-held`) | **excluded**: held for the operator | **excluded**: held. Intake does not widen mint slots |
| S5 | The remaining budget covers T2 and no more; T3 and T5 are READY | T2 runs; the drain may end on `budget` | T3, T5 **deferred** | T3, T5 **deferred**, reason `budget` (or `no forecast` while it is null). Program completion is never starved because intake cannot exceed the forecast headroom |
| S6 | T3 is minted after `program-stop` | `next` answers `end`; `wake` is `stale` | outside the report: the next program's survey | same |
| S7 | A stream of mints, one every unit | unreported | all **deferred** | at most `intake_tasks` **admitted**, the rest **deferred**; the program still ends at its cycle cap or once its stages are done |
| S8 | T3 needs a lane outside the grant (a second lane) or a surface owned by another live run | not admitted | **excluded** (out of grant) | **excluded** (out of grant). The operator lands a new grant |

### The intake report (proposed format)

In the final stage's `report-<stage>.md`, beside the existing lists, computed by the brief from the ledger at
stage end:

```text
## Intake
admitted:  <task>  <stage>  <how: planned | prerequisite | intake>
deferred:  <task>  <why: not in scope | no triggered re-plan | intake cap | budget forecast>
excluded:  <task>  <why: BLOCKED | operator-owned | PR-held | open dependency | out of grant | held found work>
```

Only READY tasks that the program did not plan appear under `deferred`. That keeps the list short, and a program
never claims an unrelated backlog row as its own.

### Consequences

- **A** is honest about what code does today, costs a few lines of documentation and brief text, and needs no
  grant change. Newly READY work waits up to one program. The operator, or an Ops-tab BACKLOG run, can still take
  a deferred task in parallel. The start transaction keeps the two apart: it refuses a plan task claimed
  elsewhere (chain/program-claims.mjs:14-21). It cannot guard an unplanned task, but under A the program never
  takes one.
- **B** shortens that wait only when a re-plan happens anyway. Under Orbit's own runs so far, that is rare: the
  calibration report records no fault episode and no `tasks-left` re-plan. It needs a grant term and a review
  rule for what "READY" means at re-plan time, which RS-MUY1I3FG2H1Y (readiness checks) is still specifying.
  Without that rule, B would admit tasks on the permissive draft lint.
- Neither option changes completion, the drain or terminal behaviour. Both keep "Everything that must hold
  without a model holds in code" (docs/PROGRAM.md:17-19). The intake report is a model-written artefact, as the
  stage report already is.

### Proposed tests

- For both options, a reducer test that an unplanned READY ledger row neither blocks nor delays
  `program-complete` and appears in no decision. Probe P1, made a fixture. It pins today's behaviour, which no
  existing test asserts: the row 16-19 test's ledger holds only the plan's task (tests/program.test.mjs:197-203).
- For B, a `programGrantProblems` test refusing `limits.intake_tasks` above the term. A `rebase` test refusing an
  inserted stage whose tasks outside the previous snapshot exceed the remaining `intake_tasks`, or whose `replan`
  attempt was not triggered by rows 6, 7 or 16. A test that `next` never returns `replan` for intake alone (S1).
- For both, a brief test (tests/program-brief.test.mjs) that the brief names the intake report's three lists.

### Operator decision and routing

**No operator decision on this policy was supplied** in the task, the plan, the run's authorisation or the
program's directives as of 2026-10-08. This report does not choose for the operator. The plan grants `mint:
none`, and closing this task is the unit's acceptance, so the choice is routed in this unit's `unit-end.found`
and the pull request body. Found work prompts the program's boundary review (chain/briefs/PROGRAM.md:89-92). Past
the mint cap, the brief holds it for the operator (batches/PROGRAM-GRANT.md:22-24). The program running this unit,
2026-10-08-1, had already reached its cap (program-calibration.md). The `found` text reads "operator decision; do
not mint an implementation task", so that even a free slot does not turn the choice into a mint this task does not
authorise. Until the operator decides, current behaviour (A without its report) stands.

Agent decision (2026-10-08, yolo): recommend A and route the A/B choice to the operator through `found`, not
decide it. Why: the task reserves product policy to the operator and asks not to invent consent. Routing this
task would leave it unclosable, and the plan forbids minting a decision task. Alternatives: route RS-MUY1I433APG6
itself as product (blocks the unit's acceptance); adopt A as decided under yolo (the task forbids it).

### Effort and ownership (proposed)

| Change | Effort | Owner |
|---|---|---|
| A: specification line 14 and brief re-plan and stage-report text; the intake section | small (docs and brief) | implementation task, once the operator picks A |
| Reducer test pinning unplanned READY rows (P1) | small | the same task; useful under A or B |
| B: grant term, `rebase` check, `replan.intake`, brief rule, tests | medium | the operator decides the term's value; then an implementation task, after RS-MUY1I3FG2H1Y |
| C, D | not recommended | — |

## Repository claim checks

These read-only checks pair the report's claims with their source, an existing fixture or the probe. They
establish current behaviour, not live-model effectiveness. Results are from 2026-10-08 at 74f74f0. Run the
fixture line with every `CHAIN_*` variable removed from the environment: inside a program member session,
tests/program.test.mjs otherwise reads the inherited ones (program-calibration.md, found work).

```sh
# tasksLeft considers only the stage's plan tasks.
grep -qF "return uniq(lanes.flatMap(l => l.units.flatMap(u => u.tasks))).filter(t => !disposed.has(t) && rows.get(t)?.status !== 'DONE' && !rows.get(t)?.route);" chain/program-model.mjs
# Completion is every stage ended; terminal answers end with no wake.
grep -qF "if (!stage) return draining('program-complete');" chain/program-model.mjs &&
  grep -qF "const next_wake = state.terminal ? null : wakeTime(" chain/program-model.mjs &&
  grep -qF "if (state.terminal) return finish({ action: 'end', reason: state.terminal.reason });" chain/program-model.mjs
# Terminal: no waiter, stale wake, mint refused, rebase refused.
grep -qF "if (at && !ctx.state.terminal) {" chain/program-runtime.mjs &&
  grep -qF "if (state.terminal || state.waiter?.generation !== fire) return { action: 'stale' };" chain/program-runtime.mjs &&
  grep -qF "throw new Error('program is stopping or terminal');" chain/program-runtime.mjs &&
  grep -qF "throw new Error('cannot rebase a stopping or terminal program');" chain/program.mjs
# A started stage is frozen; a new stage may follow started ones under a recorded attempt.
grep -qF "started stage is frozen" chain/program.mjs && grep -qF "cannot insert before a started stage" chain/program.mjs &&
  grep -qF "rebase needs a recorded replan attempt" chain/program.mjs
# A rebased task needs a ledger record and its open dependencies earlier.
grep -qF "missing ledger record" chain/program-check.mjs && grep -qF "is not in an earlier stage or earlier unit of its plan" chain/program-check.mjs
# Start claims check plan tasks only.
grep -qF "const tasks = [...new Set(lane.plan_snapshot.units.slice(firstUnit - 1).flatMap(u => u.scope.tasks ?? []))];" chain/program-claims.mjs
# The brief: re-plan only when next says so; external mints are read, not admitted.
grep -qF "Only at boundaries, only when \`next\` says replan" chain/briefs/PROGRAM.md &&
  grep -qF "mints are read on the next lane boundary or wake." chain/briefs/PROGRAM.md
# The specification's claim this report contradicts.
grep -qF "that drains the READY backlog" docs/PROGRAM.md
# The fixtures for rows 1-19, the drain, mint slots, waiters, rebase and the brief.
node --test tests/program.test.mjs tests/program-brief.test.mjs
```

| Claim | Check | Result | Limitation |
|---|---|---|---|
| Reading the ledger admits nothing; only plan tasks count toward completion | `tasksLeft` grep; probe P1, P2 | hold: P1a `stage-end`, P1b `end program-complete` with T-NEW READY; P2 `tasks-left` lists T-1 only | the probe is a synthetic context, as the fixtures are |
| Terminal ends without a wake, refuses mints and rebases | the terminal greps; tests/program.test.mjs:58 and 718; probe P4 | hold: P4 `end program-complete`, `next_wake: null` | an operator `wake` on a terminal program is checked by source only |
| A live lane waits to its hang check; a new row wakes nothing | `wakeTime` source; probe P3 | hold: P3 `wait`, `runs: ["r1"]`, `next_wake` 45 min ahead | — |
| Found work past the cap re-plans | probe P5; tests/program.test.mjs:103 | hold: P5 `replan found-work-cap` | — |
| The drain ends on budget whatever READY holds | probe P6; the row 3 tests | hold: P6 `end budget` | — |
| `rebase` could take an inserted stage of new tasks | rebase and program-check greps; tests/program.test.mjs:396-459 | holds in source; no test inserts a task from outside the snapshot | inferred, not run: Option B's tests would cover it |
| Existing fixtures pass | `node --test tests/program.test.mjs tests/program-brief.test.mjs` | 228 tests, 228 pass, 0 fail (about 178 s) | they establish current behaviour only |

**The probe.** These lines, saved as a file in the repository root and run with `node`, call the pure reducer
with the fixture's healthy readings. They print the decisions quoted above:

<details><summary>intake probe (read-only; not committed as a test)</summary>

```js
import { evaluateProgram } from './chain/program-model.mjs';
const at = Date.parse('2026-10-07T10:00:00Z'), t = m => new Date(at + m * 60_000).toISOString();
const ev = (event, f = {}, m = -10) => ({ ts: t(m), event, session_id: null, ...f });
const healthy = { at, memory: { level: 1 }, cpu_idle_pct: 90, gpu: { utilization_pct: 20 }, processes: { count: 10, limit: 1000 }, github: { remaining: 90, limit: 100 }, claude: { windows: [] }, codex: { windows: [] }, ci: { queued: 0, in_progress: 0 } };
function ctx(tasks) {
  const plan = { limits: { budget_usd_per_agent: 1, ack_timeout_minutes: 10, hang_minutes: 45 }, engine: { model: 'm' }, units: tasks.map((x, i) => ({ id: `u${i + 1}`, scope: { tasks: [x], paths: [] } })) };
  const snapshot = { program_version: 1, program: 'p', title: 'P', limits: { lanes: 1, budget_usd: 100, wall_clock_hours: 2, replan_cycles_per_stage: 2, replan_cooldown_units: 1, unattended_mints: 0, ask_usd_per_question: 0.5, supervisor_usd: 1, boundary_usd: 1 }, stages: [{ id: 's0', title: 'S', lanes: [{ plan: 'plans/a/PLAN.md', surfaces: ['a/**'], plan_snapshot: plan }] }] };
  return { state: { snapshot, created_at: t(-30), terminal: null, stopping: null }, entries: [], runs: [], records: [], authorised: true, stopFile: false, hold: null };
}
function endedRun(c, units, live = false) {
  const r = { run_id: 'r1', stage: 's0', lane: 0, plan: c.state.snapshot.stages[0].lanes[0].plan_snapshot, entries: [] };
  c.entries.push(ev('run-starting', { stage: 's0', lane: 0, run_id: 'r1', attempt: 'a1', first_unit: 1 }, -5));
  c.entries.push(ev('run-started', { stage: 's0', lane: 0, run_id: 'r1', attempt: 'a1', first_unit: 1, supervisor_pid: live ? 123 : 999, supervisor_session_id: 's' }, -5));
  r.entries.push(ev('supervisor-start', { run_id: 'r1', first_unit: 1, session_id: 's' }, -5));
  units.forEach((u, i) => r.entries.push(ev('unit-end', { unit: i + 1, session_id: 'g', pr: 10 + i, merge_sha: 'm', closed: [], routed: [], found: [], ...u }, -4)));
  if (!live) {
    r.entries.push(ev('supervisor-stop', { reason: 'plan-complete', cost_usd: 0.1 }, -3));
    c.entries.push(ev('run-ended', { stage: 's0', lane: 0, run_id: 'r1', reason: 'plan-complete', units_done: units.map((_, i) => i + 1), cost_usd: 0.1, cost_unknown: false, uncovered_launches: 0, throttled: 0 }, -3));
  }
  c.runs.push(r);
}
const next = c => evaluateProgram(c, { at, isAlive: p => p === 123, readings: healthy }).decision;
const show = (n, d) => console.log(n, JSON.stringify({ action: d.action, reason: d.reason, tasks: d.tasks, discoveries: d.discoveries, runs: d.runs, next_wake: d.next_wake }));
let c;
c = ctx(['T-1']); c.entries.push(ev('stage-start', { stage: 's0' })); endedRun(c, [{}]);   // P1
c.records = [{ id: 'T-1', status: 'DONE' }, { id: 'T-NEW', status: 'TODO', depends_on: [] }];
show('P1a', next(c)); c.entries.push(ev('stage-end', { stage: 's0', clean: true })); show('P1b', next(c));
c = ctx(['T-1']); c.entries.push(ev('stage-start', { stage: 's0' })); endedRun(c, [{}]);   // P2
c.records = [{ id: 'T-1', status: 'TODO', depends_on: ['T-DEP'] }, { id: 'T-DEP', status: 'TODO' }, { id: 'T-NEW', status: 'TODO' }];
show('P2', next(c));
c = ctx(['T-1', 'T-2']); c.entries.push(ev('stage-start', { stage: 's0' })); endedRun(c, [{}], true);   // P3
c.records = [{ id: 'T-NEW', status: 'TODO' }]; show('P3', next(c));
c = ctx(['T-1']); c.state.terminal = { reason: 'program-complete' }; c.records = [{ id: 'T-NEW', status: 'TODO' }];   // P4
show('P4', next(c));
c = ctx(['T-1']); c.entries.push(ev('stage-start', { stage: 's0' })); endedRun(c, [{ found: ['an unrelated bug'] }]);   // P5
c.records = [{ id: 'T-1', status: 'DONE' }]; show('P5', next(c));
c = ctx(['T-1']); c.state.snapshot.limits.budget_usd = 0.05; c.entries.push(ev('stage-start', { stage: 's0' })); endedRun(c, [{}]);   // P6
c.records = [{ id: 'T-1', status: 'DONE' }, { id: 'T-NEW', status: 'TODO' }]; show('P6', next(c));
```

</details>

Output at 74f74f0: P1a `stage-end`; P1b `end` `program-complete`; P2 `replan` `tasks-left` `["T-1"]`; P3 `wait`
`runs ["r1"]` `next_wake 2026-10-07T10:45:00.000Z`; P4 `end` `program-complete`; P5 `replan` `found-work-cap`
`["an unrelated bug"]`; P6 `end` `budget`. Every `next_wake` except P3's is null.

**Does the recommendation follow from the evidence?** The independent review below checks this. The evidence for
A is that it describes what code already guarantees: every row above holds. It changes no code path, so its risk
is limited to documentation. B's benefit depends on how often re-plans are triggered, and the calibration report
found none in the first program. Its readiness rule depends on an open task. Neither benefit can be shown before
that data exists. Recommending A, and B only on the operator's word, follows from that. It is not a measured
effectiveness claim.

## Review

AC3 asks a reviewer to check that the recommendation follows from the cited evidence. An independent subagent
reviewed the draft against the sources at 74f74f0, re-ran the probe and confirmed every cited line it opened.
It found one error, now corrected. S2 had used a unit skipped after a test failure as a re-plan trigger. A
skipped unit's tasks are disposed of, so the stage ends instead (it checked this with a probe variant). S2 now
uses row 6. Six more findings were applied:
- the S3 outcome is labelled inferred;
- B has a fallback while the forecast is null;
- B is named a grant change (batches/PROGRAM-GRANT.md:44);
- the calibration latency figures are described as what they measured;
- the routing paragraph has corrected citations and wording against minting;
- the list of moved starting references is complete.

Four nits were also applied. The reviewer judged the recommendation to follow from the evidence and found no
proposed interface presented as shipped.

## Sources

- **R1** chain/program-model.mjs at 74f74f0: `tasksLeft` 175-179, `metrics` 203-228, `wakeTime` 231-262,
  `evaluateProgram` 293-386.
- **R2** chain/program-runtime.mjs at 74f74f0: `mintSlot` 33-47, `needsSession` 130-136, `stopIfDrained`
  138-145, `installWaiter` 155-166, `wakeProgram` 349-366.
- **R3** chain/program.mjs at 74f74f0: `init` 145, `rebaseProgram` 206-279, `observations` 281-285;
  chain/program-check.mjs:140-166; chain/program-claims.mjs:6-21; chain/run.mjs:402-410; chain/playbook.mjs:8-10, 45.
- **R4** chain/briefs/PROGRAM.md:9-23, 78-82, 89-92, 104-109 and chain/briefs/AGENT.md:66-71 at 74f74f0.
- **R5** docs/PROGRAM.md at 74f74f0: line 14, the decision table 592-610, 267-270, the Decisions rows 1578
  and 1593.
- **R6** batches/PROGRAM-GRANT.md at 74f74f0 (22-24, 29-48); docs/research/program-brainstorm.md:11.
- **R7** docs/research/program-calibration.md (RS-MUY1I472NRM5): wake latency, no fault or `tasks-left`
  re-plan in program 2026-10-08-1.
- **T1** tests/program.test.mjs and tests/program-brief.test.mjs at 74f74f0, run 2026-10-08.
- No external source is used. The question is about Orbit's own contract, so no benchmark, case study or
  emulation applies.
