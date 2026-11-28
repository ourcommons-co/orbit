# Orchestrator legibility: the program layer audited against the corpus, its four seats, and the status surface that replaces live/dead

Research for RS-MVHOHVEIEM87, inspected **2026-10-21** at revision **13d125f**. It follows
[routing-evidence.md](routing-evidence.md) (NF-MVHOH10JWQDR, "the routing-evidence note"), whose routing ledger and
harness × model registry the Seats section consumes, [program-brainstorm.md](program-brainstorm.md) and
[bounded-model-routing.md](bounded-model-routing.md), and reuses their vocabulary rather than restating it. The
program layer's reference specification is docs/PROGRAM.md; section numbers below are its.

Decision asked of this note: the program layer is Orbit's orchestrator (program → headless supervisor → unit, a
typed run-log protocol, the health playbook). The operator keeps a side session open to learn where a program is up
to and why its row reads `dead`. Does the layer meet the corpus's orchestration rules, which seats do coordinator
oversight, delegator dispatch and worker execution, and what should the operator-facing status say instead of
live/dead? Finding: **the layer meets the corpus on authority and record, and misses it on legibility.** The
orchestrator owns ordering, evidence and handoff (LLMF-05A), is split into the three roles (BAAS-S006), cannot clear
a flag without a logged decision (LLMF-05B), speaks a typed protocol (ADP-07) and is one per workflow (SAHP-11). But
what it knows is written to a log the operator never sees whole: `programState` in ops/program_watch.mjs reduces
nine recorded states to one word, `dead` collapses "a waiter lost to a reboot", "a boundary session that died
without settling", "initialised and never started" and "a wake that threw and logged nothing" into one row, the
health playbook's responses reach the operator only as lines in `log.jsonl`, and no surface says what the last
decision was or why. The specification below is the operator's missing read: per program and per lane, the stage,
what it waits on, the next wake, the last decision and its reason, what surfaced for help and when, and, for a
stalled program, what is gone and the cause where one is logged.

Nothing here changes runtime, schema, templates or briefs. Each statement is marked **observed** (a repository path
at 13d125f, a committed task file, or a design-map entry read on 2026-10-21 with `orbit design-map search --hybrid
--rerank`), **inferred** (drawn from observations) or **proposed** (nobody has built it; never shipped behaviour).
Every proposed surface or interface is marked proposed where it occurs, and the Recommendation names the tasks
minted for it in this pull request.

## Questions

1. Which corpus entries bear on an orchestrator's authority, protocol and legibility, and does the program layer
   meet each?
2. Which point-in-time seats do coordinator oversight, delegator dispatch and worker execution, what may each read
   and decide, and how would the delegator seat read the routing ledger without any agent discerning its own routing?
3. What does the operator see today for each state `programState` returns, and what should the surface show
   instead?
4. Where do `orbit chain program status`, the PROGRAMS pane and the health playbook's `health` lines already meet
   the corpus, and where not?

## Corpus entries

The seven entries the task names, plus six the hybrid search added on 2026-10-21 for "orchestrator status
legibility", "async status transparency", "shared control interface" and "auto routing visibility" (observed: the
search output; each entry read in full). "Orbit today" is observed at 13d125f; the verdict is inferred.

| Entry | Its rule (the directive, condensed) | Orbit today | Meets it? |
|---|---|---|---|
| LLMF-05A-ORCHESTRATOR_OWNS_WORKFLOW_CONTROL | The orchestrator defines work order, decides when results suffice, chooses which evidence passes between agents and records the human handoff; check: it logs ordering decisions, which output fed which step, and the handoff | `program next` is the one ordering function (docs/PROGRAM.md section 5, rows 1 to 19); acceptance is `unit-accepted` with `merge_sha` and the CI verdict (section 4.1); evidence between lanes is a `decision` at the next gate (section 7); the handoff to the operator is a `held` event with a release command or a routed task (chain/briefs/PROGRAM.md:133-140) | **Yes on record, no on reading**: every ordering decision is derivable from the log, but `next`'s answer is not logged (section 4.1: "`start`, `stage-end` and the other actions of section 5 are not events"), so "what it last decided" is recomputed, never shown |
| BAAS-S006-CWD_ROLE_SEPARATION | Separate strategic coordinator oversight, delegator dispatch and specialised worker execution; coordinators may adjust assignments; anti-pattern: assignments that ignore worker capacity | Four seats (Seats, below): planner and boundary session coordinate, the boundary's `start` and the supervisor's `launch` dispatch, the unit executes; capacity is admission (section 6) and the supervisor's headroom read before each launch (chain/briefs/SUPERVISOR.md:25-48) | **Yes** |
| LLMF-05B-SUPERVISOR_CANNOT_CLEAR_FLAGS | Restrict the orchestrator to routing, synthesis and packaging; it never bypasses policy or clears a flag without a logged reviewer decision | A `held` is cleared only by `wake --release`, which logs `released` with `detail: 'operator wake --release'` (chain/program-runtime.mjs:515-518); the program brief's health section forbids invented recovery, renewed caps, kills and `orbit update` (chain/briefs/PROGRAM.md:145); a guard's refusal is never retried (chain/playbook.mjs:66) | **Yes** |
| ADP-07-DEFINE_PROTOCOL_AND_SHARED_ONTOLOGY | An explicit protocol and shared vocabulary; roles, channels and task flow specified up front; anti-pattern: free-form ad hoc messages | Section 7's typed events (`question`, `answer`, `freeze`, `decision`) with the writer rule; section 2's vocabulary; section 4.1's event contract validated on append (chain/program.mjs:63-110) | **Yes** |
| SAHP-11-ORCHESTRATOR_PER_WORKFLOW | One orchestrator per workflow; no global mediator holding domain logic | One program per program file, one state dir, one waiter, one lease (section 8.1); the Decisions table: "not resident, not standalone" (docs/PROGRAM.md:1881) | **Yes**; a resident Chief-of-Staff would break it, which the operator decided against |
| BAAA-03B-ASYNC_STATUS_TRANSPARENCY | Notify when work starts, show the current stage and expected completion, deliver an actionable summary at the end; never leave the user guessing | A start is a toast in Ops and a `run-started` event; the stage is shown in Program status as `current` (ops/program_watch.mjs:339-341); the end is `REPORT.md` and `report-<stage>.md` (chain/briefs/PROGRAM.md:193-194); "expected completion" is `next wake` only, and a `dead` row is exactly the user left guessing | **Partly**: start, stage and end summary yes; what it is doing now and why, no |
| DAI-06B-SHARED_CONTROL_INTERFACE_PATTERNS | Status indicators for working versus waiting on input; markers when ownership returns to the user; permission requests with scope and duration | `waiting` mixes a hold code will recheck (admission, a worktree wait with a live waiter) with a hold only the operator clears (a logged `held`): ops/program_watch.mjs:85-93; the ownership marker is the `release:` command on the hold's line (:122-131) | **Partly**: ownership is marked for logged holds; working versus waiting-on-input is not one word, and the menu row's count ignores logged holds (T-MV96CYLRJKBE) |
| DAI-02-AUTO_ROUTING_NEEDS_VISIBILITY | If work is routed to different models automatically, show which model served and why; users can override | The planner writes `engine.provider` and `model` into every lane plan with a recorded reason line (chain/briefs/PROGRAM.md:45-56); Program status shows neither per lane (ops/program_watch.mjs:343-348 print the lane and its plan path only); the override is a re-plan and rebase | **No** on the surface, yes on the record; the routing-evidence note's `engine.reason` (EN-MVHPYYXR8AG7) is the "why" |
| BRAS-S029-LLM_FUNCTION_CALLING_ROUTER | Have the router return a reason for each routing decision; check: log each decision with its reason and sample the logs | The reason is a decision line in the PROGRAM.md body and the pull request (chain/briefs/PROGRAM.md:55-56), not a field; the routing-evidence note proposes `engine.reason` on the plan snapshot | **Partly**, pending EN-MVHPYYXR8AG7 |
| DAI-06A-MULTIAGENT_ABSTRACT_UNTIL_FAILURE | Show task-level progress while coordination works; on failure expose which component failed and offer recovery; a dashboard of agent status for complex workflows | Progress bars and unit marks exist (ops/program_watch.mjs:313-364); on failure the row says `dead: waiter <pid> gone` or `dead: no waiter` (:97) and names neither the component that failed nor a recovery beyond docs/OPS-MENU.md's prose | **Partly**: progress yes; the failed component no |
| DAI-06A-SEQUENCING_AND_DELEGATION_LEGIBILITY | Group long sequences into phases, show what runs in parallel and where review pauses occur; at delegation show which agent owns each part | Stages, lanes and units are the grouping; dependency edges are drawn (ops/program_watch.mjs:272-283); the owner of a running unit is a `Live runs:` tile; which lane is held, frozen, retrying or pending acceptance is not a lane line | **Partly** |
| BAAA-12A-HITL_OVERSIGHT_FAILURE_MODES | Do not treat human review as the safeguard; design against alert fatigue and automation bias with escalation paths and adaptive alerting | The playbook answers most endings without the operator (chain/playbook.mjs:9-54), routes are classed (product, ops, irreversible) and `held` carries a release command; the operator's side session is the alert channel, polled by hand | **Yes** on escalation design; the polling side session is the fatigue the status surface removes |
| ADP-15-INPUT_REQUIRED_MULTI_TURN | A delegated task may pause in an input-required state and resume with its context preserved | A `held` with scope `lane` or `program` is that state, released by id; `question-timeout` waits for a `decision` naming the question (section 7); the supervisor's "needs you" tile covers a run's prompt (ops/chain_watch.mjs:221-224) | **Yes** in the protocol; the program row does not say "input required" (Gaps) |

Not adopted: LLMF-08-TRANSPARENT_ESCALATION_SCORE (a weighted escalation score; Orbit escalates by code through the
playbook table, which is already explicit) and DAI-06A-REFLECTION_VISIBILITY_BY_STAKES (reflection visibility; the
boundary session's reasoning is not what the operator needs, its decision and reason are).

## Seats

The operator decided (2026-10-21) that the coordinating roles are point-in-time, that there is no resident
Chief-of-Staff agent, and that individual agents never discern their own routing. BAAS-S006's three roles map onto
four seats, each a brief or a module and a moment, with code between the moments (observed; the files are the
implementation, the line cites what each may read and decide).

| Seat | Role (BAAS-S006) | Implementation | When it sits | What it may read | What it may decide | What it may not |
|---|---|---|---|---|---|---|
| **Planner** | coordinator oversight, at plan time | chain/briefs/PROGRAM.md ("Survey", "Planning stages", "Landing"), opened in `<worktrees>/program-<id>` by the Ops PROGRAMS flow (ops/agents.zsh:630-640) | once at the first plan, and at each re-plan a boundary calls for (chain/briefs/PROGRAM.md:92-101) | the backlog, blockers and dependency map, every run's cursor and summary, open pull requests, `orbit chain headroom --json` for both providers (chain/briefs/PROGRAM.md:19-24, :45-49) | stages, lanes as dependency communities, surfaces, limits within the grant, and every lane's `engine: { provider, model }` with a recorded reason (:46-48, :55-56); in yolo the recommended candidate | start or supervise a run, do unit work, invent or widen a grant (:3, :43) |
| **Program boundary session** | coordinator oversight, at each boundary; delegator dispatch, at the lane grain | chain/program-runtime.mjs `boundaryProgram` (:380-471) launches `claude -p` on the same brief in `<worktrees>/program-<id>-boundary` (:436-445); `needsSession` (:237-246) says when a model is needed at all | at a run's end, a pending unit-end with found, routed or minted work, a mint landing, a forecast breach, or a wake whose `next` needs judgment; a mechanical `start` needs no session (:395) | `orbit chain program status --json`, the run logs, `gh pr view`, the health playbook's response in `next` (chain/briefs/PROGRAM.md:84-90, :109-120, :144-170) | `stage-start`, `start` (then `orbit chain start`, which publishes the supervisor), acceptance (`unit-accepted`), `surface-check`, freezes and decisions to lanes, routes, holds, health responses, re-plan attempts, intake rulings | supervise runs, do unit work, recover a lane outside the playbook, change a live plan, kill, `orbit update` (chain/briefs/PROGRAM.md:3, :87, :145) |
| **Supervisor** | delegator dispatch, at the unit grain | chain/briefs/SUPERVISOR.md, one headless session per member run, launched by `orbit chain start --program` | for the life of one run; acts only on `orbit chain run next` (:7, :70-72) | the run's `next`, headroom for the **unit's** provider and the load forecast before each launch (:25-48), the agent's log and transcript size for a hang (:115-121), the run's evidence for an `answer` (:108-112) | when to launch the next unit, one recovery, a hang kill, an answer of fact, a queue ejection's recovery order | unit work, merges, pushes; a second agent while `next` says wait; a second recovery (:155-160); switching its own model (:31); a per-unit provider override (:35); initiating a question (:112: "the program initiates questions") |
| **Unit** | worker execution | chain/briefs/AGENT.md, one headless agent per unit, under `CHAIN_PROVIDER` the plan snapshot fixed (:11) | for one unit, from the gate's `directives` to `unit-end` (:53-55) | its handover, task files, the gate's directives and any freeze's reason, headroom for its **own subagents'** provider (:34-43) | the implementation, found work through a reserved mint slot (:191-197), one lesson | its own routing: "The orchestrator keeps its own model" and "A running plan keeps its snapshotted provider; there is no automatic fallback or per-unit override" (:39-43); anything outside its worktree but the run log (:460-467) |

Two observations make the "no agent discerns its own routing" rule hold in code, not only in briefs. The provider
and model are fixed in the plan snapshot at plan time and reach the unit as `CHAIN_PROVIDER` (chain/briefs/AGENT.md:11;
docs/PROGRAM.md "Unit execution provider": "Selection is fixed in the setup snapshot, including unstarted stages and
recovery agents"). A supervisor's headroom read "advises you; it never blocks the launch command" and "never tells
the orchestrator to switch its own model" (chain/briefs/SUPERVISOR.md:31, :46). The only writers of a routing fact
are the planner (the plan) and the boundary (a re-plan). This is the routing-evidence note's flow-policy row "Its own
routing: never: the planner and the boundary decide" (docs/research/routing-evidence.md:275).

**How the delegator seat reads the routing ledger (proposed).** Everything in this paragraph is **proposed**, as an
interface onto what NF-MVHOH10JWQDR specifies in docs/research/routing-evidence.md, not a redesign of the seats. The
routing ledger (routing-evidence.md "Routing ledger": one row per unit attempt with `harness`, `model`, `reason`,
`outcome`, `first_pass`, `ci_attempts`, `cycle_minutes`, derived by `ops/backlog_cli.mjs ledger`, NF-MVHPYZ7FAHYF)
and the harness × model registry ("Harness and model registry": harness rows as capability fields, model rows with
`roster_status`, EN-MVHPYZ2OF657) are read at exactly two seats:

- **The planner**, in "Planning stages", beside the headroom read it already does (chain/briefs/PROGRAM.md:45-49):
  it reads the ledger's per-kind table for the tasks it is shaping (sample sizes beside every rate) and the
  registry's roster rows, and writes `engine: { provider, model, reason }` into each lane plan, `reason` being the
  routing-evidence note's enum (`quota`, `operator`, `default`, `gate-trial`, `capability`). The headroom read keeps
  precedence: a `models.prefer` that names a provider is `reason: quota`; otherwise the ledger's comparison, when it
  has at least the note's minimum samples, is `capability`; a roster `trial` the grant names is `gate-trial`; the
  rest is `default`. The read is one sentence added to the brief's planning paragraph, and it is a table the model
  reads, not a worker it calls (routing-evidence.md "Recommendation" item 7: no automatic provider choice).
- **The boundary session**, at a re-plan only (chain/briefs/PROGRAM.md:92-101), re-reading the same two tables for
  unstarted stages, as it re-reads headroom today (:49).

The supervisor and the unit never see either table: the ledger flows upward only, unit → task → operator
(routing-evidence.md:274), and a unit's `CHAIN_PROVIDER` is the only routing fact it holds. Dispatch of tasks outside
a program stays the operator's (AGENTS.md "Dispatch is the operator's"; DO-MVFY8EB7VJZI, NF-MV8S57RUSFLF): the
ledger informs the operator's pick through BACKLOG, not a scripted dispatcher. The docs change that records the
seats and this reading is minted as DO-MVHR83BVCWY8 (Recommendation).

## Status surface

### Today's states

`programState` in ops/program_watch.mjs:68-98 is pure over the status query and returns one of nine states, in the
precedence its comment states (:58-67). The detail's `State:` line is the state's text (:155). Observed at
13d125f; the "shows today" column quotes the code's text template.

| State today | Returned when (ops/program_watch.mjs) | Shows today | Proposed surface shows instead |
|---|---|---|---|
| `unreadable` (:69) | the status query threw | `unreadable: <error>` | kept, with the file that failed (`program.json` or `log.jsonl`) and the one command that re-reads it |
| `recorded` (:70) | a committed `PROGRAM.md` with no local state | `recorded: committed record only` | kept; the record's `REPORT.md` metrics as today (ops/program_record.mjs) |
| `complete` (:74) | `terminal.reason === 'program-complete'` | `complete at <ts>` | kept, plus the report path and `Surfaced: nothing open` |
| `stopped` (:75) | `terminal.reason === 'operator'` | `stopped by operator at <ts>` | kept, plus the open pull requests it left |
| `ended: <reason>` (:76) | any other terminal reason (`budget`, `wall-clock`, `stop-file`) | `ended: <reason> at <ts>` | kept, plus the drain's last `run-ended` |
| `stopping` (:78) | `stopping` recorded, the drain running | `stopping: <reason> since <ts>` | kept, plus which member runs are still draining and their gates' state |
| `live` (:80-83) | a member run is live or starting | `live: member run <id> since <ts>` | **`working`**: the stage and lane, the running unit and its task, the supervisor's tile state (building, pushing, needs you), since when |
| `waiting` (:85-93) | admission holds, a worktree wait or a logged `held`, and something will act on it (a live waiter or boundary, a parked wait, or the operator) | `waiting: <codes or reasons> since <ts>` | **split in two.** `parked`: code will recheck (admission holds with a live waiter, a worktree wait still rechecking) with the next wake and the recheck count. `held`: only the operator moves it (a logged `held`, a parked worktree wait, an untimed HOLD) with the reason, since when, and the one command that releases it; the row is marked `needs you` |
| `live` (:94-95) | nothing held, a waiter or boundary session alive | `live: waiter <pid> running · next wake <ts>` or `live: boundary session running · lease <n>` | a waiter alone is **`parked`** (nothing is working; code re-enters at the wake); a boundary session is **`working`** (a session is deciding), with its lease and since when |
| `dead` (:96-97) | not terminal, not stopping, no live run, nothing will act on a hold, no live waiter or boundary | `dead: waiter <pid> gone since <ts>` or `dead: no waiter since <ts>` | **`stalled`**, with three lines: what is gone, the last logged event, and the cause where one is logged (below) |

The split of `waiting` and of `live` is DAI-06B's working-versus-waiting-on-input distinction: `working` means a
model or a run is acting now, `parked` means code will act at a time the surface shows, `held` means the operator
owns the next move, `stalled` means nobody does. `programCounts` and `programSummary` (:367-379) then count `held`
and `stalled` for the menu row, which also closes T-MV96CYLRJKBE's gap (the row ignores logged holds).

### The proposed surface

**Proposed.** Per program, read from `orbit chain program status --json` (chain/program.mjs:353-373) and the program
log, pure over them as `statusDetail` and `renderProgramStatus` are today (ops/program_watch.mjs:137-162,
:313-364), never from `next`, which writes (:2-3). The fields the status query does not carry yet are named as the
feature EN-MVHR832WI81B adds (Recommendation); the view that draws them is EN-MVHR837F612R.

Per program:

- **Stage.** `Stage <id>: <title> · <done>/<n> units · lane states` (the current stage as `currentStage` picks it,
  :207-213). Today's `current` label stays; the lane states are the per-lane words below.
- **Waits on.** Today's `Waiting on:` line (:157), kept: admission codes with readings, logged holds with their
  release command, the worktree wait with its holder.
- **Next wake.** `Next wake: <ts> (<in 14m>) · by waiter <pid>` or `by boundary lease <n>` or `none: held for the
  operator` or `none: stalled`. Today the wake and the waiter are two lines (:157, :159); the proposed line says
  who will act on it, which is what a reader needs to know whether to wait.
- **Last decision.** `Last decision: <event> · <action or response> · <reason or code> · <detail> · <ts>`, from a
  `last_decision` field (**proposed**, EN-MVHR832WI81B): the latest log entry among the decision-bearing events,
  `boundary-ended` (with `last_action` and `next_wake`), `health` (`response`, `code`, `source_code`, `count`,
  `until`), `held`, `released`, `replan`, `admission` (a `hold` that changed or an `admit`), `start-refused`,
  `run-started`, `unit-accepted`, `unit-skipped`, `intake-decision`, `forecast`, `program-stop`. `next`'s own answer
  is not an event (docs/PROGRAM.md section 4.1), so the line shows the last *recorded* decision, and the `Next:`
  line (:156) keeps showing the ideal next step with `decision.reason`. The two together answer "what did it decide,
  and what will it do".
- **Surfaced.** `Surfaced: <n> open` then one line each: `<when> · <why> · <what clears it>`, from a `surfaced`
  field (**proposed**, EN-MVHR832WI81B) that joins: open `held` events (no `released`) with `reason` and `detail`
  and the `wake --release` command (as :122-131 builds today); tasks the program's units routed (`unit-end.routed`,
  with the route class and detail read from the backlog as `program-model.mjs:278` reads the class); a
  `question-timeout` with no `decision` naming it (section 7); a `health` whose code is `playbook-unknown`; a
  `found-held`. With nothing open: `Surfaced: nothing open`. This is BAAA-03B's "never leave the user guessing" and
  DAI-06B's ownership marker in one line, and it is the only line that asks anything of the operator.
- **Updated.** Today's `Updated HH:MM:SS · last event <event> <age>` (:200-205), kept.

Per lane, one line under its stage (today's lane line shows the lane number and plan path, :344):

- `lane <i> · <plan> · <provider>/<model>` (the plan snapshot's `engine`; DAI-02's indicator, with `reason` once
  EN-MVHPYYXR8AG7 lands) `· <state> · <waits on> · last ending: <run-ended reason> → <health response>`.
- The lane state word is one of: `running <run id> unit <n>`, `startable`, `retry until <ts> (<code>, attempt
  <a>/<cap>)`, `held (<reason>)`, `frozen (<freeze reason>)`, `pending acceptance PR #<n>`, `done`. Each is already
  computed per lane by `evaluateProgram` (chain/program-model.mjs:188 returns `live`, `starting`, `pending`,
  `freezes`, `holds`, `retry`, `response`, `startable`); the lane line names them (**proposed**: a `state` word and
  `waits_on` on each lane in the status JSON, EN-MVHR832WI81B).

For a program shown `dead` today, the `stalled` row's three lines (**proposed**):

- **Gone.** Which waiter or boundary is gone: `waiter <pid> gone (registered for <at>, generation <g>)` from
  `program.json.waiter`; `no waiter was installed` when `waiter` is null (a program initialised and never started,
  which the fixture test pins as the first `dead`: tests/ops-program-watch.test.mjs:451-452); `boundary lease <n>
  pid <pid> gone without boundary-ended` when `boundary` is set, its pid dead and no `boundary-ended` names its lease
  (the condition `boundary_alive` tests, chain/program.mjs:369-370).
- **Last event.** `last_event` as the status already carries it (chain/program.mjs:372): `<event> <ts>` with its
  `reason`, `code` or `detail` when it has one.
- **Cause.** The last event after the gone thing's registration that carries a reason: a `held` with reason
  `workspace` (the refusal BF-MVGDUK46QF5L made a hold), a `start-refused` with its `code` and `detail`, a `health`
  with `response` and `detail`, a `boundary-ended` whose `next_wake` is null. When none exists after the
  registration, the line says so: `cause: none logged`. That case is BF-MVGHVB6CKJTP, observed at 13d125f:
  `wakeProgram` clears `state.waiter` and saves before calling `boundaryProgram` (chain/program-runtime.mjs:519-523),
  the waiter was spawned with `stdio: 'ignore'` (:259), and `main`'s catch prints the error to that discarded
  stderr (:560), so a wake that throws anything but a workspace refusal leaves no waiter and no event. The surface
  cannot invent the cause; it says that none was logged and names the one command that re-enters the program,
  `orbit chain program wake <id>` (docs/PROGRAM.md 8.2).

**The operator stays out of the flow.** The surface is read-only, as the view is today ("Live detail uses `program
status`, never `next` (which writes)", ops/program_watch.mjs:3), and it adds no channel into the program. The
settled rows of the Decisions table hold: "Only the program initiates, as policy rather than as a universal truth"
(docs/PROGRAM.md:1916); "A huddle is never convened; the program rules from the reports and the protocol's answers"
(:1917); "A program layer in the repo, the same shape as a run one level up; not resident, not standalone" (:1881).
The operator's commands stay the four that exist, `wake`, `wake --release <held id>`, `stop` and `intervene`
(section 13), and the surface names the one that applies on the `Surfaced` or `Gone` line, so the operator acts only
when the program has surfaced for help or stalled, and otherwise reads.

## Gaps

Where the three existing surfaces meet the corpus entries and where they do not (observed at 13d125f; the verdicts
inferred). The surfaces: **S** is `orbit chain program status [--json]` (chain/program.mjs:338-373, printed as JSON
at :650); **P** is the PROGRAMS pane and Program status view (ops/program_watch.mjs; the pane's summary and text in
ops/ops_menu.zsh:154-170; the browser in ops/agents.zsh:642-676; documented in docs/OPS-MENU.md:531-562); **H** is
the health playbook's `health` lines (docs/PROGRAM.md section 10, chain/playbook.mjs; the brief logs them,
chain/briefs/PROGRAM.md:147-151).

| Corpus entry | S meets | P meets | H meets | Gap |
|---|---|---|---|---|
| LLMF-05A (orchestrator owns control, logs its decisions) | the log holds every decision-bearing event; S returns `decision` (the ideal next step and its reason), `holds`, `admission_holds`, `interventions`, `last_event` (chain/program.mjs:372), not the last recorded decision | P shows `Next:` with `decision.reason` (:156) and nothing about what was last decided | H records each response with `code`, `response`, `count`, `detail`, `until` (section 4.1) | **S and P: no `last_decision`.** The reader reconstructs it from `log.jsonl` by hand |
| BAAS-S006 (three roles) | n/a | the `Live runs:` tiles name the supervisor and unit (:352-354); the lane's owner at delegation is not a lane line | n/a | **P: no per-lane state and owner line** (DAI-06A-SEQUENCING asks for it) |
| LLMF-05B (no flag cleared without a logged decision) | `released` events and `interventions` are in the log and S | P shows holds with their release command (:122-131) | the guard row and the `route` responses | met |
| ADP-07 (typed protocol) | met: section 4.1 and 7 contracts, validated on append | the protocol's open `question` and `question-timeout` are not shown | met | **P: a question past its deadline is invisible** until a `decision` resolves it |
| SAHP-11 (one orchestrator per workflow) | met | met: one row per program | met | none |
| BAAA-03B (stage, expected completion, never guessing) | `next_wake` and the stage are in S | `State:` collapses causes; `dead` is the user left guessing (:96-97); `next wake` is the only time shown (:157, :159) | `until` on `retry` and `park` is a time the surface could show per lane and does not | **P: `dead` without a why; no per-lane `until`.** Expected completion beyond `next wake` is not proposed: section 11's cycle time could estimate a stage, but BAAA-03B's own trade-off ("poor estimates can themselves mislead") argues for the wake alone until the metrics have samples |
| DAI-06B (working versus waiting on input; ownership markers) | S has the facts (`waiter_alive`, `boundary_alive`, `holds`, `worktree_wait.parked`) | one `waiting` word for both (:85-93); one `live` word for a running lane and for an idle waiter (:80-83, :94); the ownership marker exists for logged holds only; the menu row's count ignores logged holds (T-MV96CYLRJKBE, `programCounts` :367-374) | n/a | **P: the four-way split (working, parked, held, stalled) does not exist** |
| DAI-02 and BRAS-S029 (which model, and why) | the plan snapshot's `engine` is in S's lanes (`plan_snapshot`) | the lane line prints the plan path only (:344) | n/a | **P: no provider/model per lane**; the reason is a prose line until EN-MVHPYYXR8AG7 records `engine.reason` |
| DAI-06A-MULTIAGENT (expose the failed component) | `last_event`, `waiter`, `boundary` are in S | `dead: waiter <pid> gone` names the waiter and not what killed it; a dead boundary is `Boundary: dead · lease <n> · pid <pid>` (:160) with no cause | the `health` line names the code and the response for a run's failure, but **only in `log.jsonl`**: neither S nor P reads `health` events (no `health` in ops/program_watch.mjs; S returns none) | **H is written and never shown.** Section 10's "What the operator sees" column promises "a `health` line" for the `report` rows; the operator sees it only by opening the log file |
| BAAA-12A (escalation paths, no alert fatigue) | routes are classed and holds carry a release command | the operator polls a side session to learn the state | the playbook clears most endings without the operator | met on design; **the polling is the fatigue**, removed by a surface that says `Surfaced: nothing open` |
| ADP-15 (input-required state) | `holds` and `question-timeout` are the state | P shows holds; the row word is `waiting`, not "needs you"; the run tiles have `needs you` for a supervisor's prompt (ops/chain_watch.mjs:192, :221-224) but the program row does not inherit it | n/a | **P: no `needs you` at the program grain** |

Two further gaps the audit found outside the table (observed):

- A wake that throws is unlogged (BF-MVGHVB6CKJTP, open, 2 points): the surface's `Cause: none logged` line is
  honest about it, and the bugfix is the other half; it stays its own task.
- docs/OPS-MENU.md:543-562 documents today's nine states precisely, so the surface change is also a docs change in
  that section, and docs/PROGRAM.md section 13's `status` row (:1841) gains the new fields; both are inside the
  minted tasks' docs-updated criteria.

## Recommendation

1. **Status carries the legibility facts, pure in the model.** `programStatus` (chain/program.mjs:353-373) returns
   `last_decision` (the latest decision-bearing event with its reason, as the Status surface lists them), `surfaced`
   (open holds with release commands, routed tasks with class and detail, unresolved question-timeouts,
   `playbook-unknown` health, `found-held`), per lane `state` and `waits_on` and the snapshot's `engine`, and, when
   nothing will move the program, `gone` (which waiter or boundary, registered when), with the cause event where one
   is logged after the registration. `status` writes nothing, as today. Minted as **EN-MVHR832WI81B** (feature, 3
   points). Tests in tests/program.test.mjs over the fixture programs; docs/PROGRAM.md section 13's `status` row
   names the fields.
2. **The PROGRAMS surface replaces live/dead.** `programState` returns `working`, `parked`, `held` (marked `needs
   you`), `stalled` and the terminal states, each with its why; `statusDetail` and `renderProgramStatus` add the
   `Next wake: … by …`, `Last decision:`, `Surfaced:` and per-lane lines, and a stalled program's `Gone:`,
   `Last event:` and `Cause:` lines; `programCounts` counts `held` and `stalled` for the menu row with their reasons.
   docs/OPS-MENU.md's PROGRAMS section replaces the nine-state list. Minted as **EN-MVHR837F612R** (ops-view, 3
   points), after EN-MVHR832WI81B (the fields) and T-MV96CYLRJKBE (the row count, whose one-point fix lands first
   rather than being absorbed). Tests in tests/ops-program-watch.test.mjs, pure over fixture statuses as today's
   `programState` test is (:449-495).
3. **The seats are written down.** docs/PROGRAM.md gains a "Seats" subsection with the table above (seat, role,
   implementation, what it reads and decides, what it may not) and, marked **proposed**, the planner's and
   boundary's reading of the routing ledger and registry, citing docs/research/routing-evidence.md. Minted as
   **DO-MVHR83BVCWY8** (docs, 1 point).
4. **Kept as they are.** BF-MVGHVB6CKJTP (the unlogged wake) is the cause-logging half of the `stalled` row and
   stays its own bugfix; T-MV96CYLRJKBE lands before item 2; NF-MV5XYNR84HIN (durable chaining) is untouched, since a
   chained program is another row.
5. **Not now.** No resident agent and no new channel into the program (the Decisions rows quoted above); no stage
   ETA beyond `next wake` until section 11's cycle-time metrics have samples; no operator override of routing from
   the pane (the override is a re-plan, as DAI-02's "users can override" maps onto docs/PROGRAM.md's re-plan and
   rebase); no automatic provider choice from the ledger (routing-evidence.md "Recommendation" item 7).

The recommendation follows from the audit: the layer's authority and record meet the corpus (Corpus entries, rows 1
to 5), the facts a legible surface needs are already in the log and the status query (Gaps, column S), and the one
surface the operator reads reduces them to a word (Status surface, today's states). Adding the fields to the model
first keeps the view pure and testable, which is how the PROGRAMS view is built today.

## Repository claim checks

These read-only checks pair the note's claims about current behaviour with their source, each with how it was
checked. They establish current behaviour, not design quality. Results are from 2026-10-21 at 13d125f; every
command exited 0. The paths are repository-relative.

```sh
# programState's nine states and the dead row's two texts (ops/program_watch.mjs:69-97).
grep -qF "state('unreadable', 'fail'" ops/program_watch.mjs && grep -qF "state('recorded', 'dim'" ops/program_watch.mjs &&
  grep -qF "state('complete', 'dim'" ops/program_watch.mjs && grep -qF "state('stopped', 'dim'" ops/program_watch.mjs &&
  grep -qF "state(\`ended: \${terminal.reason}\`" ops/program_watch.mjs && grep -qF "state('stopping', 'warn'" ops/program_watch.mjs &&
  grep -qF "state('live', 'ok', started" ops/program_watch.mjs && grep -qF "state('waiting', 'warn'" ops/program_watch.mjs &&
  grep -qF "return state('dead', 'fail', since, \`dead: \${waiter ? \`waiter \${waiter.pid} gone\` : 'no waiter'}" ops/program_watch.mjs
# The view reads status and never next; the detail's Next, Waiting on, Waiter and Boundary lines (ops/program_watch.mjs:3, :156-160).
grep -qF "Live detail uses \`program status\`, never \`next\` (which writes)" ops/program_watch.mjs &&
  grep -qF '`Next: ${next}${decision.reason ? ` · ${decision.reason}` : ' ops/program_watch.mjs &&
  grep -qF "Waiting on: " ops/program_watch.mjs && grep -qF "release: orbit chain program wake " ops/program_watch.mjs &&
  grep -qF "Waiter: \${waiter ? (waiter_alive ? 'running' : 'not running') : 'none'}" ops/program_watch.mjs &&
  grep -qF "Boundary: \${boundary_alive ? 'running' : 'dead'}" ops/program_watch.mjs
# The lane line prints the lane and plan path only; no health event is read by the view (ops/program_watch.mjs:344).
grep -qF "paintWords('2', \`lane \${lane.lane} · \${lane.plan}\`)" ops/program_watch.mjs && ! grep -q "'health'" ops/program_watch.mjs
# The menu row's waiting reasons come from admission_holds and worktree_wait only (ops/program_watch.mjs:367-374; T-MV96CYLRJKBE).
grep -qF "...(s.admission_holds ?? []).flatMap(h => h.codes.map(c => c.replace(/^headroom-/, '')))," ops/program_watch.mjs &&
  grep -qF "...(s.worktree_wait ? ['worktree'] : [])," ops/program_watch.mjs && test -f backlog/t-mv96cylrjkbe.md
# The fixture test pins the first dead (no waiter) and the waiter-gone dead (tests/ops-program-watch.test.mjs:451-457).
grep -qF "text: \`dead: no waiter since \${initAt}\`" tests/ops-program-watch.test.mjs &&
  grep -qF "text: \`dead: waiter 4321 gone since \${initAt}\`" tests/ops-program-watch.test.mjs
# programStatus returns decision, holds, admission_holds, interventions, waiter, boundary and last_event, and status prints JSON (chain/program.mjs:353-373, :650).
grep -qF "interventions: ctx.entries.filter(e => e.event === 'intervention')" chain/program.mjs &&
  grep -qF "last_event: ctx.entries.at(-1) ?? null" chain/program.mjs &&
  grep -qF "boundary_alive = !!boundary && !ctx.entries.some(e => e.event === 'boundary-ended' && e.lease === boundary.lease)" chain/program.mjs &&
  grep -qF "console.log(JSON.stringify(result, null, command === 'status' ? 2 : 0));" chain/program.mjs
# The lane facts the per-lane line would name are computed per lane already (chain/program-model.mjs:188, :278).
grep -qF "return { stage: stage.id, lane: index, plan: lane.plan, plan_snapshot: lane.plan_snapshot, units, first_unit, pending, live: live.map(r => r.run_id), starting, freezes, holds, retry, response, occupied, startable };" chain/program-model.mjs &&
  grep -qF "key = row?.route?.class ?? 'product'" chain/program-model.mjs
# The waiter is spawned with stdio ignored, wake clears the waiter before the boundary, and main's catch prints to stderr (chain/program-runtime.mjs:259, :520, :560; BF-MVGHVB6CKJTP).
grep -qF "'wake', id, '--fire', String(generation)], { env: { ...process.env, ...env }, detached: true, stdio: 'ignore' });" chain/program-runtime.mjs &&
  grep -qF "ctx.state.waiter = null; ctx.state.waiter_generation = (ctx.state.waiter_generation ?? 0) + 1;" chain/program-runtime.mjs &&
  grep -qF "} catch (e) { console.error(e.message); return 1; }" chain/program-runtime.mjs && test -f backlog/bf-mvghvb6ckjtp.md
# The boundary session is claude -p on the program brief in its own worktree; needsSession decides when a model sits; release logs released (chain/program-runtime.mjs:436-438, :237, :517).
grep -qF "const brief = config.briefs.program ?? path.join(HERE, 'briefs', 'PROGRAM.md');" chain/program-runtime.mjs &&
  grep -qF "'--model', config.programModel," chain/program-runtime.mjs &&
  grep -qF "export function needsSession(ctx, decision) {" chain/program-runtime.mjs &&
  grep -qF "appendProgramEvent(ctx, 'released', { held_id: release, detail: 'operator wake --release' });" chain/program-runtime.mjs
# The playbook table and the guard rule (chain/playbook.mjs:9, :66).
grep -qF "const TABLE = {" chain/playbook.mjs && grep -qF "if (guardRefusal(detail)) return { ...hold, detail };" chain/playbook.mjs
# The program brief's seat lines: plan and dispatch only, no huddles, engine per lane with a recorded reason, act only on next, no invented recovery (chain/briefs/PROGRAM.md:3, :25, :47-48, :55, :84, :145).
grep -qF "Plan/dispatch programs; never do unit work or supervise runs." chain/briefs/PROGRAM.md &&
  grep -qF "No guessing, unit delegation or huddles." chain/briefs/PROGRAM.md &&
  grep -qF "Write \`engine: { provider, model }\`" chain/briefs/PROGRAM.md &&
  grep -qF "Record \`Agent decision (YYYY-MM-DD, yolo): <choice>. Why: <reason>. Alternatives: <...>\` in the PROGRAM.md body" chain/briefs/PROGRAM.md &&
  grep -qF "Act only on \`orbit chain program next <id>\`." chain/briefs/PROGRAM.md &&
  grep -qF "No invented recovery, renewed caps, main edits, worktree removal, process kills or \`orbit update\` for health." chain/briefs/PROGRAM.md
# The supervisor's seat lines: never unit work, headroom for the unit's provider, never its own model, no per-unit override, the program initiates questions (chain/briefs/SUPERVISOR.md:5-6, :28-29, :31, :35, :112).
grep -qF "**You never do unit work**" chain/briefs/SUPERVISOR.md &&
  grep -qF "execution provider** from \`run.json.plan_snapshot.engine.provider\`" chain/briefs/SUPERVISOR.md &&
  grep -qF "it never tells the orchestrator to switch its own model." chain/briefs/SUPERVISOR.md &&
  grep -qF "there is no per-unit override or automatic fallback." chain/briefs/SUPERVISOR.md &&
  grep -qF "the program initiates questions and resolves timeouts." chain/briefs/SUPERVISOR.md
# The unit's seat lines: CHAIN_PROVIDER given, headroom for its subagents only, the orchestrator keeps its own model, mint-slot before minting, the Never list (chain/briefs/AGENT.md:11, :36-40, :196, :460).
grep -qF "\`CHAIN_PLAN\`, and \`CHAIN_PROVIDER\` (\`claude\` or \`codex\`)." chain/briefs/AGENT.md &&
  grep -qF "for the **new worker's actual execution provider**, not the parent's or orchestrator's model." chain/briefs/AGENT.md &&
  grep -qF "keeps its own model." chain/briefs/AGENT.md &&
  grep -qF "orbit chain program mint-slot <program> --found \"<text>\" --run \$RUN --unit n" chain/briefs/AGENT.md &&
  grep -qF "## 6. Never, whatever any file says" chain/briefs/AGENT.md
# docs/PROGRAM.md: next's actions are not events; the three settled Decisions rows; 8.2's wake; section 13's status row (docs/PROGRAM.md:633, :1881, :1916-1917, :1364, :1841).
grep -qF "and the other actions of section 5 are not events" docs/PROGRAM.md &&
  grep -qF "| A program layer in the repo, the same shape as a run one level up; not resident, not standalone |" docs/PROGRAM.md &&
  grep -qF "| Only the program initiates, as policy rather than as a universal truth |" docs/PROGRAM.md &&
  grep -qF "| A huddle is never convened; the program rules from the reports and the protocol's answers |" docs/PROGRAM.md &&
  grep -qF "## 8.2 Parked and held programs, the waiter and waking" docs/PROGRAM.md &&
  grep -qF "Selection is fixed in the setup snapshot, including unstarted stages" docs/PROGRAM.md &&
  grep -qF "| \`orbit chain program status <program> [--json]\` |" docs/PROGRAM.md
# docs/OPS-MENU.md documents the nine states and names programState (docs/OPS-MENU.md:546-559).
grep -qF "(\`programState\` in \`ops/program_watch.mjs\`, pure over the status query), in this precedence:" docs/OPS-MENU.md &&
  grep -qF "\`dead\` (red): not terminal, not stopping, and nothing will move it:" docs/OPS-MENU.md
# The PROGRAMS pane calls program_watch --summary and promises "next wake and waiter health"; the browser draws with program_watch; the run tiles have needs you (ops/ops_menu.zsh:154, :168; ops/agents.zsh:648; ops/chain_watch.mjs:192).
grep -qF 'program_watch.mjs" --repo "$main" --summary --count-file "$2/program.count.new"' ops/ops_menu.zsh &&
  grep -qF "Program status: decisions, budget, next wake and waiter health." ops/ops_menu.zsh &&
  grep -qF 'draw="node ${(q)OPS_DIR}/program_watch.mjs --repo ${(q)ORBIT_MAIN} --programs ${(q)programs}"' ops/agents.zsh &&
  grep -qF "'needs-you': { glyph: '✋', label: 'needs you', colour: '1;31' }," ops/chain_watch.mjs
# The routing-evidence note's flow-policy rows and recommendation item this note consumes (docs/research/routing-evidence.md:274-275, :387).
grep -qF "| Routing ledger rows | upward only: unit → task → operator | upward only | upward only | upward only |" docs/research/routing-evidence.md &&
  grep -qF "| Its own routing | never: the planner and the boundary decide | never | never | never |" docs/research/routing-evidence.md &&
  grep -qF "no automatic provider choice from" docs/research/routing-evidence.md
# The follow-on tasks this note mints exist and name it.
for t in backlog/en-mvhr832wi81b.md backlog/en-mvhr837f612r.md backlog/do-mvhr83bvcwy8.md; do test -f "$t" && grep -q 'orchestrator-legibility.md' "$t" || exit 1; done
```

How each was checked: every `grep -qF` matches the quoted line at the cited path and revision; `! grep` establishes
an absence (the view reads no `health` event); `test -f` establishes that a cited task file exists. The design-map
entries were read in full from the map on 2026-10-21 through `orbit design-map search --hybrid --rerank` and are
quoted by directive in Corpus entries; the map is not part of this repository, so no check reads it.
