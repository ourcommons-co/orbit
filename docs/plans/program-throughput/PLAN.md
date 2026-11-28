# Program throughput: more units per planning session, fewer boundary sessions, a second lane earned on evidence

**Status: plan, 2026-10-21, written by program 2026-10-21-2's planning session at the operator's request.** It reads
the design map (entry codes below are `orbit design-map search` hits, each checked in its entry file), the two
program research notes ([team practices](../../research/program-report-team-practices.md),
[resource limits](../../research/program-report-resource-limits.md)), docs/PROGRAM.md sections 5, 6, 8 and 11,
the chain runtime (chain/program-model.mjs, chain/program-runtime.mjs, chain/playbook.mjs) and the logs of every
program under the main checkout's `.orbit/programs/`. A cross-provider Socrates critique of the draft is in
[SOCRATES.md](SOCRATES.md) (Codex, the account's default model `gpt-6-astra`, architect profile, one turn at
10:24 UTC), with each finding's disposition in [DISPOSITIONS.md](DISPOSITIONS.md). All eight findings were
verified against the code they cite and accepted; the sections below are the revised text.

The operator's goal: a program should achieve more in less time, and signing up to more work should not mean
re-planning or resetting more often. This plan changes no live program. It hands over five changes, cut as tasks
for the next planning session to mint and program, in the order below.

## What the record shows

Per program, from `log.jsonl` (read 2026-10-21 09:40Z; the live program 2026-10-21-2 left out):

| Program | Stages | Runs | Accepted / skipped | Boundary sessions (USD) | Supervisors (USD) | Re-plans | Health | Hours | Boundary USD per accepted unit |
|---|---|---|---|---|---|---|---|---|---|
| 2026-10-11-3 | 7 | 24 | 41 / 10 | 33 (96.90) | 26.68 | 6 | 18 | 53.1 | 2.36 |
| 2026-10-15-1 | 3 | 3 | 15 / 0 | 8 (11.86) | 4.43 | 0 | 0 | 22.2 | 0.79 |
| 2026-10-20-1 | 1 | 3 | 8 / 1 | 6 (10.24) | 2.48 | 0 | 2 | 6.1 | 1.28 |
| 2026-10-20-2 | 1 | 1 | 6 / 0 | 2 (2.81) | 1.06 | 0 | 0 | 2.3 | 0.47 |
| 2026-10-21-1 | 1 | 2 | 5 / 0 | 3 (3.90) | 1.53 | 0 | 1 | 2.6 | 0.78 |

Three readings:

1. **Re-planning is not the cost today.** Four of the last four programs re-planned zero times. The gates that
   BRACE describes (trigger AND cooldown AND commit window, faults override) are already coded: `limits.replan_cycles_per_stage`
   2, `limits.replan_cooldown_units` 1, minimum execution 1, `override: fault` (docs/PROGRAM.md section 5,
   "Re-plan gating"). The operator's instinct that re-planning and resetting too often is unnecessary matches both
   the corpus and the record; nothing here loosens or tightens those gates.
2. **Boundary sessions are the overhead that scales with units.** A session launches on every run end, every
   unit-end with found, routed or minted work, and every pending acceptance (`needsSession`,
   chain/program-runtime.mjs:237). Where discoveries were frequent (2026-10-11-3) that was 33 sessions for 41
   units; where they were rare (2026-10-20-2) it was 2 for 6. The successor's start gate also waits up to fifteen
   minutes for the session's `boundary-considered` (docs/PROGRAM.md, "Pending boundary").
3. **Lanes cannot grow.** The controller is an AIMD reducer (`laneLimit`, chain/program-model.mjs:60): plus one
   after a clean stage whose peak occupancy was at least half the limit, halved once per stage per signal kind
   (throttled, usage-limit, headroom hold, surface mismatch). Orbit's grant pins `limits.lanes` to 1
   (.orbit/config.json `chain.programGrant.terms.atMost`, batches/PROGRAM-GRANT.md), so for Orbit's own
   programs the controller is inert. The last three stages were clean and unattended, which is the promotion
   evidence the controller and the corpus ask for.

## What the corpus says, and how each change follows it

| Corpus rule | Entry or note | What it means here |
|---|---|---|
| Re-plan only when a trigger, a cooldown and a commit window agree; faults override; repair before regenerate | team-practices note, "Gate re-plans on trigger, cooldown and commit window", "Repair first"; ADP-06-PLANS_ARE_REVISABLE; BAAA-02A-ORCHESTRATION_REPLANS_INCREMENTALLY | Keep the coded gates. Plan the whole remaining work up front so re-plans stay exceptional (change 2). |
| Do not decide faster than feedback arrives; spend spare capacity on observation | RI-S011-AVOID_THRASHING | A unit's feedback is its CI run and merge (15 to 30 min); a boundary per unit end is as fast as the feedback, a boundary per discovery is faster. Batch discovery review to the stage end (change 3). |
| Separate planning from execution; reserve the expensive model for long-horizon reasoning | BAAA-05A-PLANNER_EXECUTOR_SPLIT; BAAA-05B-MATCH_PLANNING_TO_ACTION_COUNT_AND_ADAPT | The boundary session is the strong model (`chain.programModel`). Mechanical acceptance (code) should take every clean case; the model should run per stage or per exception (change 3). |
| Measure touch time against elapsed; if queue wait dominates, cut handoffs | MSAD-07B-MEASURE_TOUCH_TIME_VS_ELAPSED; unit-cycle-2026-10-20-2.md | The bounded wait for `boundary-considered` and the per-discovery session are handoffs between unit and successor (change 3). |
| Size WIP from the bottleneck by Little's law; grow by AIMD on a clean period; bound every queue | resource-limits note, "Size WIP from the bottleneck", "Borrow the controller"; RI-S005-BOUND_EVERY_QUEUE; JCIP-12B-EMPIRICAL_SIZING_OF_BOUNDS | CI is the drum. At about eight PR runs an hour, a 20 to 30 minute unit cycle and 1.2 to 1.5 publications per PR, useful WIP is two lanes, three at most. The controller already grows and shrinks; only the ceiling needs raising (change 1). |
| Limit WIP early, then maximise it once the infrastructure is proven | ESF-05C-WIP_LIMIT_THEN_MAXIMIZE | One lane was right for the first programs; the three clean unattended stages are the proof the entry asks for (change 1). |
| Widen autonomy in stages as reliability is demonstrated, with documented promotion criteria; the operator controls the change | BAAA-13-PROGRESSIVE_DELEGATION; BAAA-03A-ADAPTIVE_AUTONOMY_SUGGESTIONS; LLMF-05B-AUTONOMY_DEPLOYMENT_MODES | The grant change is the operator's; this plan writes the criteria and the demotion signals beside it (change 1). |
| Six or more concurrent Claude sessions on one Max account hit 429s in 14% of session-minutes; one to four, under 1% | resource-limits note, "Two throttles" | Two lanes plus one supervisor each plus at most one boundary is five sessions; three lanes would be seven. Two is the ceiling the account supports (change 1). |
| Bound every correction loop with attempt caps and stop conditions | PLEP-10C-BOUND_THE_REPAIR_LOOP; ADP-04-REFLECTION_STOP_CONDITIONS | The playbook's retry tables and the re-plan cap stay as they are. |
| Track goodput, not raw throughput; report cost per merged PR, conflict rate, plan versions | AIE-09A-GOODPUT_OVER_THROUGHPUT; team-practices note, "Measure the pipeline: seven numbers" | Add accepted units per hour and boundary cost per accepted unit to the metrics (change 4). |
| Shift detection left; earlier checks must be fast | SEAG-23-SHIFT_FEEDBACK_LEFT | Program 2026-10-21-2's units (the affected-test loop) are this rule at the unit level; the plan adds nothing. |
| Always hold an explicit plan for remaining work; plan versions are immutable | team-practices note rulebook (OctoNest, Temporal, ADK) | Multi-stage programs planned up front, changed only through `rebase` (change 2). |
| Lanes are dependency-graph communities at module granularity; hubs and shared fixtures owned by one lane or serialised | team-practices note rulebook (Co-Coder, CooperBench) | The second lane's surfaces come from the import graph and `map --json`; shared bookkeeping stays in `shared` (change 1 and change 5). |

## The changes

### 1. Raise the grant's lane ceiling to 2, with promotion and demotion written beside it

**Today.** `limits.lanes` at most 1 in .orbit/config.json (`chain.programGrant.terms.atMost`) and
batches/PROGRAM-GRANT.md ("What puts a program outside it"). docs/PROGRAM.md says in four places that Orbit's grant
pins the limit to 1 (lines 481, 875, 899, 1886 at this writing). tests/batch-briefs.test.mjs:123 checks the grant
text against the config terms.

**Change.** `limits.lanes` at most 2 in both places, with a paragraph in PROGRAM-GRANT.md: the controller starts
every program at one lane and earns the second on a clean stage (docs/PROGRAM.md section 6); it halves back on a
throttle, a usage-limit, a headroom hold or a surface mismatch; a program file may still declare `lanes: 1`.
docs/PROGRAM.md's four sentences are reworded to "pinned to 2 since 2026-10-xx; it was 1 for the first programs",
and the Decisions row gets a dated line. The operator's words granting the widening are quoted in the grant, as the
2026-10-08 widening of `unattended_mints` is.

**Promotion criteria, recorded in the grant.** Raised from 1 to 2 on: three consecutive programs with every stage
`clean: true`, zero operator interventions recorded, and the attempts-per-PR window at or under 1.35 by cause
(programs 2026-10-20-2, 2026-10-21-1 and, if it ends clean, 2026-10-21-2). The same paragraph names the demotion
signals the controller already applies and adds the operator's: a merge conflict between two lanes' pull requests
in one stage returns the ceiling to 1 until a plan lands that separates the surfaces.

**Grounding.** ESF-05C, BAAA-13, BAAA-03A, the resource-limits note's Little's-law bound and 429 knee, RI-S005.

**Acceptance.** `orbit chain program check` accepts a program file with `limits.lanes: 2` and two lanes whose
surfaces are disjoint, and refuses 3; tests/batch-briefs.test.mjs still finds every term in the grant text;
tests/program-spec.test.mjs's claim checks pass on the reworded sentences. Suite-green via `ci-ok`.

**Shared surfaces give no write serialisation.** `shared` only exempts a surface from the lane-overlap check
(chain/program-check.mjs:187); nothing serialises writes to it. So `shared` holds `backlog/**` and re-pinned
anchors only, where each lane writes its own task files and the merge order through `main` is the serialiser;
a fixture or doc two lanes might both edit goes to one lane, which owns it, never to `shared` (PP-06-ACTOR_OWNS_RESOURCE_SERIALIZES:
one owner checks and updates; SAHP-09A-DELEGATE_TECHNIQUE: others write through the owner). The rename case,
`backlog_cli.mjs done` moving a task file while the other lane merges `origin/main`, is distinct files and a
rename beside unrelated edits; the first two-lane stage's report counts it.

**Demotion must reach the judge.** The admission controller reads `limits.lanes` from the program's recorded
snapshot (chain/program-model.mjs:356, `p.limits.lanes`), not from the grant file, and halves only on the four
signal kinds `laneLimit` knows. So a grant edit changes new programs and `rebase`s, never a live program, and the
conflict rule above needs a signal: `laneLimit` gains a fifth kind, a `health` event whose `code` contains
`conflict` (the metric already counts these), halving once per stage like the others. The grant text says both.
A live program's ceiling drops only through `rebase` with `lanes: 1` or STOP.

**Shared pools.** Member units poll `gh pr view` every 30 s under the agent brief's guarded poll
(chain/briefs/AGENT.md:311: a GraphQL floor and a reset wait); the 60 s rule in AGENTS.md is for `gh pr checks
--watch`. Two lanes are about 240 GraphQL reads an hour plus two supervisors' reads, against a pool every session
on the account shares (Ops tabs, manager sessions). The response to the limit is already in place: the poll's
floor, and `orbit chain headroom` warning at 20% pool remaining, which admission reads. The 429 knee is counted
in concurrent Claude sessions on the account, not program sessions: two lanes, two supervisors and a boundary are
five, and any operator tab is a sixth. Admission therefore adds one reading: the count of live Claude Code
sessions on the machine (the same listing Ops uses), and holds a second lane while the total is at or above five
(BAAS-S007-MANAGE_RESOURCES_AND_BACKPRESSURE: adjust parallelism to external limits; RI-S003-UNBALANCED_CAPACITIES_RESILIENCE:
bulkheads reserve capacity for the operator's own sessions; RI-S005-BOUND_EVERY_QUEUE).

### 2. Plan the whole remaining work up front: several stages per program, re-plan only on trigger

**Today.** chain/briefs/PROGRAM.md line 38: "For a small job use one stage and one lane; extra stages need
dependencies/tooling boundaries." The standing grant caps a plan at 10 units, so one stage is at most 10 units,
and a planner reading the sentence as the default plans one stage. Program 2026-10-21-2 is one stage of seven;
its two unchosen candidates (seven and four units) would have been stages two and three of one program.

**Change.** The brief's planning section says: cut the ready backlog into stages by dependency community and
configuration, up to 10 units each, and plan every stage the appetite covers in one program; a later stage may
depend on an earlier one's tasks (the in-plan rule already allows it); the stage order is the critical path. Each
stage records its appetite share (already required). Re-planning stays what docs/PROGRAM.md section 8 says: at a
boundary, when `next` returns `replan`, on a trigger, inside the cap and cooldown. The sentence "For a small job use
one stage" stays for small jobs; "extra stages need dependencies/tooling boundaries" becomes "cut stages at
dependency, configuration or tooling boundaries, and plan all of them".

**Grounding.** "Always hold an explicit plan for remaining work" (OctoNest, team-practices rulebook, moderate);
BRACE's commit window (plan churn is the thing measured, not avoided); RI-S011 (decide at the cadence of
feedback: a stage end, not a unit end); BAAA-05B (richer planning for longer action sequences).

**Acceptance.** tests/program-brief.test.mjs pins the new sentence; `orbit chain program check` on a three-stage
fixture program passes. Whether the next program planned under the brief holds every coherent cluster the
appetite covers is a review item owned by that program's Socrates critique and the operator's reading of its
PROGRAM.md, which records the appetite share per stage. Suite-green via `ci-ok`.

**Not changed, and why.** `limits.replan_cycles_per_stage` 2 and `limits.replan_cooldown_units` 1 stay. BRACE
gives the gate's shape, not its lengths ("window lengths unknown" in the rulebook), and zero re-plans in four
programs is no evidence the window is too short. Measure plan churn (section 11 already counts attempted, landed and
failed) before moving either number.

### 3. Run the boundary session per stage or per exception, not per unit end

**Today.** `needsSession` (chain/program-runtime.mjs:237) returns true when any run ended without a surface check,
when any `unit-end` carries `found`, `routed` or `minted` work not yet `boundary-considered`, when a unit is
pending acceptance, or when `next` returns anything but `wait` or a clean `start`. Mechanical acceptance (docs/PROGRAM.md
section 8.1) already lets `program next` log `unit-accepted` and `surface-check` from GitHub for a merged pull
request, and the member-run launch performs that boundary before the successor's preflight (EN-MVHE44OFXYJS).
Found, routed or minted work still launches a session, and the successor's gate waits up to fifteen minutes for its
`boundary-considered`.

**Change.** Found work alone no longer launches a session mid-stage. The mechanical path logs `boundary-pending`
with reason `found` and a new event, `discovery-deferred` (`run_id`, `unit`, `review: stage-end`), with its own
schema in chain/program-events.mjs; `boundary-deferred` already exists with a required schema for worktree
ownership waits (chain/program-events.mjs:33) and is not reused. The successor's gate does not wait on a deferred
discovery; the stage-end session reads every deferred `unit-end.found`, reserves mint slots and mints in one pass,
and logs `boundary-considered` for each. A session still launches at once for: a `blocks` claim (below), `routed`
work (the operator is waiting), a `minted` task (a pull request that already landed changes the backlog under the
plan), a closed-unmerged or outside-surface pending unit, an abnormal run end, a health episode, a forecast
breach, and stage end. `limits.unattended_mints` and the duplicate-discovery refusal are unchanged; the slot is
reserved later, not more often.

**A `blocks` claim holds its target, atomically.** The successor gate checks only the preceding unit's pending
boundary in its own run (chain/run.mjs:672), so with two lanes a claim's target unit in the other lane could
start while the claim awaits judgment. The mechanical path therefore logs, under the program state lock and in
the same write as `boundary-pending`, a lane `freeze` on the lane that holds the target task, released by the
session's `intake-decision` (JCIP-02-CHECK_THEN_ACT_ATOMIC: the check and the hold are one operation; docs/PROGRAM.md
"Verified blockers" already puts an admitted blocker first). A one-lane program sees no change.

**Compatibility.** A runtime that predates the event never writes it and launches sessions as today; a log
without it replays as today; a program initialised under the old runtime keeps the old behaviour until the
operator's `orbit update`, which never happens under a live program (DDIA-05B-WORKFLOW_CODE_CHANGES_NEW_VERSION:
in-flight runs stay on their version; LLMF-10A-REPLAY_REQUIRES_VERSIONED_CONTEXT: the schema is versioned with the
log).

**Grounding.** RI-S011 (the review's feedback is the stage record); BAAA-05A (code does the mechanical step, the
strong model the long-horizon one); MSAD-07B (the wait for `boundary-considered` is a handoff); the team-practices
rule "mid-unit discoveries wait one unit of lag" becomes "wait to the stage end", which the brief already does for
`found-held` items past the cap.

**Acceptance.** tests/program.test.mjs: a run whose unit-end lists `found` only reaches `plan-complete` with one
boundary session (the stage end), which mints every discovery and logs `boundary-considered` per unit; a unit-end
with `blocks` or `routed` still launches a session at once; a two-lane fixture where lane A's unit claims `blocks`
on lane B's next task shows lane B frozen before B's gate, and released by the intake decision; the successor's
gate does not wait on a deferred discovery; replaying an old log without `discovery-deferred` events behaves as
today. docs/PROGRAM.md sections 4.1, 5 and 8.1 and chain/briefs/PROGRAM.md say the same. Suite-green via `ci-ok`.

**Risk.** A discovery that would have blocked a later unit of the same stage is now read at the stage end. The
`blocks` exception covers the case where the agent says so; a silent one costs the later unit a failure the
playbook already handles. Boundary cost per accepted unit (change 4) is the number that says whether the change
paid.

### 4. Two goodput numbers in the metrics and the stage report

**Today.** `metrics()` in chain/program-model.mjs returns accepted units, cycle time, first-pass share, retries,
skipped units, surface mismatches, conflicts, escalations, plan churn, cache rate, usage coverage and
`cost_per_accepted_unit` (settled dollars over accepted units, which for Codex units is mostly supervisor and
boundary cost). docs/PROGRAM.md section 11 lists them.

**Change.** Add `accepted_units_per_hour`: accepted units over the hours from `stage-start` to `stage-end` for a
stage (so the stage-end session's own review time, where change 3 moves work, is inside the measure), and from
`program-init` to `program-stop` for the program. Add `boundary_usd_per_accepted_unit`: settled `boundary-ended`
cost over accepted units, reported with a coverage object `{ launched, ended, cost_unknown }` from the
`boundary-launched` and `boundary-ended` events; the value is null, never zero, when any boundary of the window
has `cost_usd: null` or no `boundary-ended` at all (a dead session), and the report prints the coverage beside it
(REF-09-SPECIAL_CASE_VARIANTS: unknown and absent are distinct from zero; DDIA-09A-NO_RESPONSE_IS_AMBIGUOUS; the
same rule docs/PROGRAM.md section 11 already applies to `cost_unknown`). The stage report template in
chain/briefs/PROGRAM.md lists both beside the existing section 11 metrics, and `program status --json` carries
them. The first two-lane stage's report also prints the Co-Coder-style triple the team-practices note asks for:
wall-clock and cost against the one-lane programs above.

**The benefit gate.** The comparison set is the five programs in the table above, their numbers recomputed by the
new code from their logs (the same definitions on both sides). After two programs have run on the runtime with
change 3, and after the first two-lane stage, the planning session states both numbers beside that set in its
PROGRAM.md and keeps the change only if boundary cost per accepted unit fell and accepted units per hour did not
fall; otherwise it records the reversal as a decision (LLMF-01B-VALIDATE_LLM_WORKFLOW_GAINS: validate the
workflow gain on your own data; EFE-S010-REFOCUS_ON_BUSINESS_EACH_ITERATION; MSAD-07B). The engine difference
(Codex units in four of the five baseline programs) is named beside the comparison, not corrected for.

**Grounding.** AIE-09A (goodput over throughput); the team-practices note's seven numbers (cost per merged PR,
plan versions); JCIP-12B (choose bounds where the measured curve flattens).

**Acceptance.** tests/program.test.mjs: the metrics over a fixture log give the expected two values; null with
coverage when a boundary's cost is unknown or its ending is missing; null when no unit is accepted; the brief test
pins the report lines; docs/PROGRAM.md section 11 names both and the gate. Suite-green via `ci-ok`.

### 5. The planner cuts two lanes from the dependency graph and proves them with a pair merge

**Today.** The brief says to cut lanes as dependency communities and keep hubs in one lane; no program has had two
lanes, so the cut has never been exercised on Orbit's backlog.

**Change.** The planning brief gains the procedure for a two-lane stage: build the module import graph for the
member tasks' named files, take `map --json` edges, assign each task to the lane owning its hub files, put shared
fixtures and docs in `shared` or in one lane, serialise renames and deletes, and record the two surface lists. Before
landing, the planner runs a pair-merge rehearsal from the brief: two scratch branches from `main`, one touching a
representative file of each lane, `git merge` with no conflict. The stage report of a two-lane stage records
conflicts and surface mismatches per lane.

**Grounding.** team-practices rulebook: lanes are dependency-graph communities (strong: Co-Coder, CooperBench, PR
conflict study); SEAG-22-VCS_LIMITS_SPLIT_CHANGES (conflict probability grows with files and concurrent engineers);
the pair-merge test from the note's measurement section.

**What the checks prove, and what stays a judgment.** The pin test proves the procedure is in the brief; the
rehearsal proves two chosen edits merge. Neither proves that the lanes' real changes, shared fixtures and renames
compose, so the cut is a **review item with two owners**: the planning session's Socrates critique before the
program lands (the critique reads the surfaces against the import graph), and the stage-end report, which judges
the stage on its per-lane conflict count, surface mismatches and the `clean` flag, the controller's own signals
(BRAS-S023-TEST_WORKFLOWS_NOT_JUST_AGENTS: test the whole workflow, not the components;
BAAA-02B-END_TO_END_REALISTIC_EVALUATION). A two-lane stage that ends unclean on a conflict is the evidence the
grant's demotion rule (change 1) acts on.

**Acceptance.** tests/program-brief.test.mjs pins the procedure's lines; the first two-lane program's PROGRAM.md
records the rehearsal and names the two review owners above. Suite-green via `ci-ok`.

## Order, and what each step needs

| Step | Change | Kind, points | Depends on | Why this order |
|---|---|---|---|---|
| 1 | 4, the two metrics | feature, 2 | none | Measure before changing: the baseline for changes 1 and 3 is the programs above, read by the new numbers. |
| 2 | 3, boundary per stage or exception | feature, 3 | step 1 | The largest overhead in the record; it also removes a serialising wait before a second lane would double it. |
| 3 | 2, multi-stage planning in the brief | docs, 1 | none | A brief change; lands any time, read by the next planning tab. |
| 4 | 5, the two-lane cut and pair merge in the brief | docs, 1 | none | A brief change; must be in place before step 5 is used. |
| 5 | 1, the grant's ceiling to 2 | ops, 1 | steps 1, 2, 4 and the promotion criteria met | The operator's widening; the controller then earns the lane on the next clean stage. |

**Minted 2026-10-21** at the operator's request, ready for the next program: step 1 EN-MVI04P87CVFC, step 2
EN-MVI04PCHPZOI, step 3 DO-MVI04PGQ559M, step 4 DO-MVI04PKUHINR, step 5 EN-MVI04POXB495. Step 5's grant line waits for
the operator's quoted approval in its task file; without it the unit lands the code and routes the grant line.

Steps 1 and 2 are chain runtime: they reach a running program only after the operator's `orbit update`, so they
land first and the next program observes them. Steps 3 and 4 are brief text, read live from `origin/main` by the
next planning session. Step 5 is a two-line grant change plus docs. All five fit one stage of a later program, or
dispatch one at a time; none touches a live run.

## What is not changed

- `limits.replan_cycles_per_stage` 2, `limits.replan_cooldown_units` 1: see change 2.
- `limits.unit_cap` 10, `agent_minutes` 60, `hang_minutes` 60, `ack_timeout_minutes` 10: the unit-level bounds are
  the playbook's; no reading says they are wrong.
- The playbook's retry tables (three attempts, one layer, no retry on usage-limit): PLEP-10C and the SRE canon.
- A three-lane ceiling: the 429 knee and the CI arithmetic say two; three is for after two has been measured.
- Gradient2 over CI duration (resource-limits note): still deferred; the `admission` event collects the readings.

## Rollback

Each change reverses alone. The grant number back to 1 caps every program initialised or rebased after the edit;
a live program keeps the ceiling in its snapshot and drops only through `rebase` with `lanes: 1` or STOP (the
judge reads the snapshot, not the grant). The brief sentences revert. The `discovery-deferred` event is unread by an
older runtime, which launches sessions as today, and a program initialised under the older runtime never sees it.
The two metrics are additive fields.

## Open questions

- Whether two Claude lanes plus supervisors stay under the account's 429 knee on this machine is one reporter's
  number rescaled; the first two-lane stage's `throttled` count is the test, and the controller halves on it.
- Whether a two-lane stage's wall clock beats two serial stages by enough to pay a second supervisor: the triple
  in change 4 answers it on the first run.
