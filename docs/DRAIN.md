# The drain loop: orbit drain

[Documentation index](README.md)

A drain works through a related set of backlog tasks while the operator is away. An initiative (by convention an
EN- task whose `depends_on` and body links name its children) says what the work is, `depends_on` and the hand-out
rule say what may start, and `orbit dispatch <id> --headless` runs each task
([Headless dispatch](OPS-MENU.md#headless-dispatch-orbit-dispatch---headless)). The loop itself makes no model
call: it reads the backlog, picks, launches and records. It is opt-in: nothing changes unless `orbit drain` is run.

Programs are retired for new work by the [operator decision](research/drain-vs-program.md#decision) of
2026-11-05, without the matched comparison. The operator waived the two retirement-bar events not yet observed
in a real drain: a member blocked on an out-of-scope dependency and a fold-in. Use the drain for new initiatives;
existing program records stay readable and the commands still run ([PROGRAM.md](PROGRAM.md)). A drain reads the
live backlog at every pick and runs as many tasks at once as its grant allows; it has no lane surface check,
stage reports, re-planning or boundary sessions.

```bash
orbit drain <EN-id> [--workers n] [--provider claude|codex|mirror|antigravity|auto] [--profile <id>] [--budget-usd n] [--wall-clock-hours n] [--socrates-review <file>] [--skip-socrates] [--hard] [--land-routes] [--json]
orbit drain <EN-id> --check [--json]     # what the next tick would launch, with the compiled order and the projected plans; launches nothing
```

`--workers` is how many runs may be live at once (default 2, never above the grant's ceiling). `--provider` is the
harness every dispatch uses (default `claude`): each launch pins it, so under automatic routing the Router chooses the
model within it and never another harness. With `--provider antigravity`, pass `--profile <id>` (a Gemini profile such
as `carbon-medium`, `neon-high`, `neon-xhigh`, `hydrogen-low`, `hydrogen-xhigh`, or a `-sub-` variant); start, resume
and `--check` verify profile readiness before creating a state folder, exiting 2 on refusal. With `--provider auto`,
each launch leaves the harness to the Router (refusing `--profile`, falling back to Codex when no decision can be
built) and records the harness that actually launched in `attempts.jsonl`. `--json` prints the report as JSON when the loop ends. Exit 0: every
task in scope landed. Exit 1: the loop ended and the report names tasks that did not land. Exit 2: it refused to
start (no grant, a worker count outside the grant, an unknown initiative, a member that is in neither backlog
folder, a loop of the same drain already running, an unready Antigravity profile, or a refused pre-drain Socrates gate).

After its first gather and after writing its final `report.json` and `REPORT.md`, the drain starts
`orbit wt clean --unattended` detached. The end run also happens on STOP, SIGINT and SIGTERM, ignoring the
per-repository ten-minute launch stamp; the start run shares that stamp with headless dispatches. Neither run
waits for the cleaner. Failures (including a host without zsh) go to the drain's `log.jsonl` as `cleanup-failed`
events and change neither the report nor the exit code. Set `worktrees.autoClean: false` in `.orbit/config.json`
to disable the triggers. `--check` starts nothing, and SIGKILL has no end hook; the next launch or drain start
provides the next opportunity.

A task with `tags: [initiative-closure]` declares that all its `depends_on` edges
are members whose terminal outcome it accepts: `DONE` or `WONTFIX`. Ordinary tasks
still require `DONE`, including untagged EN/docs tasks. Missing dependencies block
both. A nested closure waits only on its open members in scope; an outside WONTFIX
member does not hold it. The tag changes neither the member's status nor the other
hand-out holds, and project adapter refusals remain authoritative. Remove the tag
to restore the ordinary DONE rule. The compiled check also omits dependencies
already satisfied for that particular row; required spec inputs still have to exist.

## The grant

Dispatch is the operator's (AGENTS.md), so an unattended drain needs their recorded grant. A project names it in
its Orbit config:

```json
"drain": { "grant": { "file": "batches/DRAIN-GRANT.md", "terms": { "atMost": { "workers": 2 } } }, "note": "batches/DRAIN-NOTE.md" }
```

`orbit drain` reads `drain.grant.file` from the main checkout, records its sha256 as `grant_sha256` in the drain's
`drain.json`, copies the text beside it as `authorisation.md`, and refuses to start when the key or the file is
missing. `--workers` above `terms.atMost.workers` (2 when the key is absent) refuses too. A resumed drain reads the
grant again and logs the old hash when it changed. Orbit's own grant is [batches/DRAIN-GRANT.md](../batches/DRAIN-GRANT.md).

### Started by a PM session

An interactive PM session (`orbit pm`, `ORBIT_SESSION_ROLE=pm`) starts a drain only where the main checkout's
`.orbit/config.json` sets `pm.allowDrain: true` ([PM.md](PM.md#orchestration-authority)); it is `false` when absent, and
a feature worktree's config cannot set it. Without it the drain refuses, naming `pm.allowDrain`, before it writes any
state or launches anything; `orbit drain <EN-id> --check` still reads. With it the drain runs under the same grant and
worker ceiling, and **runs the pre-drain Socrates gate by default** (`lib/socrates-incorporation.mjs`):

- For any initiative with 3 or more members or any high-consequence member (`needsSocratesGate`), a PM-started drain
  refuses before writing drain state or launching any worker (exit 2), naming the missing review and
  `orbit pm critique <EN-id>`, unless a valid cross-family review record exists (from `antigravity`/Carbon, `codex`,
  or `claude` other than `plan_author`, with zero design-map injection and every `Accepted` finding incorporated in a
  diff).
- Without `--socrates-review`, a PM-started drain automatically reads the newest review record for its initiative under
  the main checkout's `.orbit/pm/critique/` (written by `orbit pm critique <EN-id>`). A record for an older revision of
  the initiative or its member set does not satisfy the gate; execution-lifecycle updates on landed members (`status: DONE`,
  AC `done` marks, `actuals`) do not change that revision so a resumed drain keeps matching its approved review.
- A PM-started drain refuses `--skip-socrates` (exit 2): skipping the pre-drain Socrates gate stays the operator's.
  Operator-started drains behave as before — the gate stays opt-in (`--socrates-review <file>` or
  `ORBIT_DRAIN_SOCRATES_GATE=1`) and `--skip-socrates` remains accepted.
- A resumed drain keeps its recorded `started_by` (`pm` or `operator`) in `drain.json` and applies that rule on resume:
  resuming a `started_by: pm` drain (even from an operator shell) still runs the pre-drain Socrates gate and refuses
  `--skip-socrates`, while resuming a `started_by: operator` drain keeps operator semantics.

The drain runs in the PM session's shell, so the PM session is an agent ancestor of each dispatch's Router request;
under `router.mode: automatic` the Router admits that launch as the drain's (the hold is marked `admitted: "drain"`,
[ROUTER.md](ROUTER.md)) only while the main checkout grants `pm.allowDrain`, and refuses it as `agent-launcher`
otherwise. `drain.json` records who started it as `started_by`: `pm` or `operator`. The workers it launches never
inherit the PM role.

A drain's start and resume also run `orbit gates check` ([GATES.md](GATES.md)), at most 15 seconds. A backend that is
not ok is a warning on stderr and a `gates-check` row in `log.jsonl`; it never refuses or holds the drain. `--check`
sends nothing.

`drain.note` is optional: a Markdown file appended to the brief of every task a drain dispatches. It holds the
recurring friction of the repository as instructions, since nothing relays what one agent learnt to the next
(docs/research/handover-continuation.md, recommendation D3). A section headed ``## When `landing.authority` is
`agents` `` or ``## When `landing.authority` is `lander` `` reaches a worker only under that authority, without its
heading; the rest of the note reaches every worker. Orbit's own note, batches/DRAIN-NOTE.md, has both.

### Landing, per authority

A drain worker lands its pull request the way the project's `landing.authority` (docs/CONFIG.md) says, and the
launch reads it from `.orbit/config.json`, so the worker is told one procedure and never chooses between two:

- under `agents`, or with no `landing.authority`, the worker merges its own pull request once `ci-ok` passes
  (`gh pr merge <n> --merge --delete-branch`, queued with `--auto` where the base has required checks) and never
  pins it;
- under `lander`, it pins its tested head, applies `ready-to-land` and exits without polling or merging; `orbit land`
  lands it (docs/LAND.md).

Orbit's grant, batches/DRAIN-GRANT.md, states the same terms. A pull request left labelled `ready-to-land` while no
lander will take it (the authority is not `lander`, or no lander is running on this machine, as `orbit land status`
reads it) is a worker's error or a stopped lander: the member reads `pinned_no_lander` from the first tick after its
run ends, waits the usual 90 minutes for the operator or a lander, then is blocked with that reason. The loop logs one
`pinned_no_lander` event (`task`, `attempt`, `pr`, `head`) per attempt and prints one line saying the pull request
waits for a lander or the operator; a dependent's `unmet_dependencies` detail names `pinned_no_lander`.

#### High-tier independent seat hold

When the main checkout's `.orbit/config.json` enables the independent seat (`router.seat.enabled: true`;
[ROUTER.md](ROUTER.md#independent-seat)), a drain holds **High-tier** member pull requests (`orbit router severity`,
[ROUTER.md](ROUTER.md#severity-tiers)) until the independent seat records `verdict: "accept"` for that exact
`(pr, head_sha)`. Medium-tier and Routine drain work, non-drain pull requests, and projects with `router.seat.enabled`
off are unchanged (report-only / not held). An unreadable tier (`unknown` or a failed `orbit router severity` call)
and an unreadable seat store fail closed and are treated as High.

- **Durable membership.** The loop records every observed member pull request in `drain.json` (`member_prs`) alongside
  each launch's branch in `attempts.jsonl`. Both the rule guard and `orbit land` check durable drain membership as well
  as `ORBIT_DRAIN_ID`, so a pull request launched by a drain stays held whatever `ORBIT_DRAIN_ID` the merging session
  has. An accept record for an older head never authorises a newer head.
- **Under `agents`.** The rule-bypass guard (`plugin/lib/rule-guard.mjs`, run by Claude, Codex and Antigravity pre-tool
  hooks) refuses `gh pr merge <n>` (with or without `--auto`) while the head is High-tier (or unreadable) and lacks an
  exact-head `accept` record. If a worker queued `--auto` on a Routine head and a later push moves the head to High
  without an accept record for the new head, the drain loop disables the queued auto-merge
  (`gh pr merge <n> --disable-auto`), starts `orbit router seat run <n>`, and waits or blocks on the verdict.
- **Under `lander`.** `orbit land` refuses to land a drain member whose pinned head is High-tier (or unreadable)
  without an exact-head `accept` record. It leaves `ready-to-land` on the pull request, records `seat-hold` in its
  skipped entries and `<state>/land/seat-holds.json`, and the drain report reads that `seat-hold` reason. Once the
  seat records `accept` for that pinned head, the lander clears the hold and lands it on a subsequent tick.
- **What a worker does when held.** Under `agents`, when `gh pr merge` is refused because no seat record exists yet
  for the head, the worker runs `orbit router seat run <n>` once and retries `gh pr merge`; if the guard still refuses
  because the verdict is `reject` or `unavailable`, the worker stops without retrying or seeking findings and leaves
  the pull request open for the drain's escalation. Under `lander`, the worker pins `ready-to-land` and exits as usual
  while the drain runs `orbit router seat run <n>`. Findings remain hidden from the author: the guard tells the worker
  only that the head is held and whether it is pending, rejected or unavailable, never any finding text; the operator
  reads the private record under `.orbit/router/seat/` through the escalated report.
- **Mirror limit (detect-only).** Mirror runs no Orbit hooks, so Mirror sessions (and merges performed outside an
  Orbit-hooked session) cannot be refused pre-merge by the rule guard; instead they are caught after merge and listed
  as `seat_bypassed` in the drain report so the hold never fails silently.

The drain reports three seat outcomes (each naming the pull request and head SHA, and surfacing under **Needs you** in
`orbit pm status --json` until resolved or the initiative closes):

| Code | Where | Meaning |
|---|---|---|
| `seat_rejected` | `blocked` in `report.json` / `REPORT.md` | High-tier member PR whose independent seat verdict for the current head is `reject`; routed to the operator, never retried automatically. |
| `seat_unavailable` | `blocked` in `report.json` / `REPORT.md` | High-tier member PR whose seat verdict is `unavailable` (no eligible reviewer, cap hit, unreadable head or `unknown` tier, unreadable seat store, or seat command failure); unavailable never counts as accepted. |
| `seat_bypassed` | `seat_bypassed` in `report.json` and `## Seat bypassed` in `REPORT.md` | High-tier member PR this drain launched that merged without an exact-head `accept` record (for example from Mirror or a merge outside the session). |

## What one tick does

A tick runs once a minute, and at once after a launch. In order:

1. **Runs and pull requests.** The loop reads its own run folders (`orbit dispatch status` reads the same ones)
   and the open pull requests (`gh pr list`). They are read before the backlog on purpose: a run seen exited, or a
   pull request seen closed, was read before the base, so whatever it landed is in the ledger read after it.
2. **The base.** The main checkout is fast-forwarded to `origin/<base>`, under the launch lock, as a dispatch
   does. A checkout that cannot be brought level is logged (`sync-failed`) and the tick goes on with it as it is.
3. **The backlog, fresh.** Every task file is read again: the loop carries no plan to go stale.
4. **The scope.** The initiative's delivery-map members (`orbit backlog delivery-map <EN-id>`: every id in its
   `depends_on` and every task file its body links to), plus every task whose origin names this drain (see
   [Fold-in](#fold-in)). Nothing else is ever launched.
5. **The tripwires.** Each live run is checked once ([Tripwires](#tripwires)): a protected-path escape stops it
   and quarantines its task, silence is logged.
6. **The judgement.** Each task in scope is in one state (below).
7. **The order.** The launchable tasks, most-unblocking first (the open tasks that wait on it, directly and
   through others, as `orbit backlog unblockers` counts them), then in mint order.
8. **The launches.** Up to `--workers` minus the runs that are live, each launch 5 s after the one before, each
   behind the [pre-launch protocol](#the-pre-launch-protocol).

| State | When | What the loop does |
|---|---|---|
| landed | the task is DONE on the base | nothing more |
| running | a run this drain launched for it has not exited | counts it against `--workers` |
| free | never launched, the hand-out rule (`ops/hand_out.mjs`, or the adapter's) says free (open, not BLOCKED or DEFERRED, not the operator's, every dependency satisfied (see `initiative-closure` above), not held by a worktree with work the base lacks, an open pull request or a live headless run), and its fields are complete | launches it |
| waiting | never launched, held back only by dependencies in scope that can still land here | waits |
| retry | its one run ended without landing, and no pull request of its branch is open | launches it once more |
| waiting-pr | its run ended and its pull request is open, or its pull requests could not be read | waits, for 90 minutes after the run ended; never relaunches. A pull request labelled `ready-to-land` while no lander will take it reads `pinned_no_lander` from the first tick ([landing](#landing-per-authority)) |
| failed | two runs ended without landing | nothing more: it is the operator's |
| blocked | anything else, with the reasons | nothing: it will not start here |

**Unknown is never free or finished.** When a tick cannot read the open pull requests, the worktrees or the base
(a `gh` failure, a main checkout that will not fast-forward), a task it has not launched is held, a task whose run
ended is waited on, and a merged pull request is not taken as "merged without closing". The loop does not end on
such a tick: it logs `unsure`, and ends only after five of them in a row with nothing live, with those reasons in
the report.

File-disjoint picking is not part of this cut: task files name no paths, so two launched tasks may touch the same
file and one will have to merge the base before it lands.

### The pre-launch protocol

Code decides whether a task may start, so a task is refused with a reason, never launched for yolo rule 3 to patch.
The checks run in this order, and the first that fails is the task's hold:

| # | Step | Passes when | A failure is |
|---|---|---|---|
| 1 | `existence` | no open pull request or worktree with commits for the task, and the hand-out rule's other refusals clear | blocked, with the hand-out's reasons (`held`, `blocked`, `owned_by_operator`...) |
| 2 | `fields` | `kind` resolves and every required tag has a criterion with a check (`ops/readiness.mjs`) | blocked, `incomplete(<field>)`: `acceptance_criteria`, `kind`, `covers` (the reason names the tag) or `check` |
| 3 | `dependencies` | every `depends_on` is satisfied (DONE normally; DONE or WONTFIX with `initiative-closure`) | waiting while each can still land in this drain, else blocked with `unmet_dependencies` |
| 4 | load and headroom | the machine and CI can take a launch | a [hold](#holds) on launches, since it passes by itself: the `hold` row, not a blocked task |
| 5 | `plan` | `orbit plan validate` in the task's worktree passes | blocked, `plan_validate` |

A step's verdict is a `prelaunch` row in `log.jsonl` (`task`, `step`, `reasons`), written when it changes and not on
each tick or restart; `step: null` says the hold cleared. The terminal prints `<task> held at <step>: <reasons>` when
a hold starts and `<task> no longer held: now <state>` once when it clears, for a hold the running loop printed: a task
only waiting on a dependency prints neither, nor does a hold that began before a restart. Steps 1 to 3 hold a continuation only as far as the base has
changed (see [Retry](#retry-is-its-own-rule)): its own worktree and pull request are the point of it. `--check` shows
steps 1 to 3, and asks neither the machine nor `validate`, which counts mismatches.

**The plan step** runs once per launch and only when the task has a worktree, in practice a continuation. No worktree,
or no plan in it, passes, since the launch creates one. `current` and `no-citations` pass. The first mismatch
(`replan-required`, often the agent's own edit to the task file) launches with the changed inputs named in the note,
for the agent to reread and record with `"replan": true`: the loop has no model to do that. `blocked`, and a check
that fails, hold the task for the rest of this loop; replan in that worktree and run the command again. Write-set
overlap with live tasks is not checked before a launch: only the [compiled order](#the-compiled-order) reads a declared
write set, and no launch reads that.

**The plan each launch starts with.** The loop writes `plans/<task>-<attempt>.json` and hands it to the dispatch as
`ORBIT_DRAIN_PLAN`, since the worktree may not exist yet. Before anything starts, the dispatch creates the plan there,
bound `task:<id>`, with one step per criterion, the first current ([durable plans](DURABLE-PLAN.md)). It gives the
session `ORBIT_PLAN_BINDING=task:<id>`, so the session attaches to the plan without doing anything. A continuation
keeps the plan it finds. A plan bound to another task is never replaced: the dispatch refuses, and three refusals
report the task blocked (`dispatch_refused`). A retired plan in the worktree refuses the same way.

### The compiled order

`--check` prints a second order beside the launch order, compiled from what tasks declare rather than from how much
they unblock (`ops/plan_compile.mjs`; [target-architecture.md](plans/target-architecture.md), section 9). It is shadow
only: no tick reads it, and `orbit drain <EN-id>` launches as if it were not there. No model is involved.

The compiler takes the tasks that can still land here (`free`, `retry`, `waiting`, and as live runs `running` and
`waiting-pr`), their [spec blocks](TEMPLATES.md#the-typed-spec-block) and the catalogue, `templates/capabilities.yaml`.
Each task becomes one action, its dispatch through its landing:

| | Facts |
|---|---|
| precondition | `Success(dep)` for each `depends_on`; `Available(input)` for each spec input; `Capability(id)` for each required capability; `Clear(run)` for each live run whose `effects.writes` overlap the task's |
| adds | `Available(output)` for each spec output; `Success(task)`; for a live run, `Clear(run)` |

What holds at the start is `Success` of each DONE dependency, each input file in the main checkout's `HEAD`, each
`interface` input that no task here produces (there is no file to look for), each `machine` capability, and the `route`
capabilities of `--provider`'s harness. An input with `from` waits for that task even if the file exists already; if
that task has no spec it cannot list the output, so the input waits for its `Success`. A live run's action has no
precondition. A `path`, `fixture` or `doc` ref names a file, so one task's `doc` output meets another's `path` input.

**A task with no spec compiles with its `depends_on` only, and the output lists it.** A live run with no spec declares
no writes, so nothing is compiled as overlapping it.

A breadth-first search, with a budget of 2,048 expansions, answers one of three things:

| `result` | Meaning | Output |
|---|---|---|
| `ORDER` | the shortest valid order; where the facts leave a choice it keeps the launch order's priority, then lands live runs as late as it can | `order`, a live run marked `(live)` in the text |
| `NOPLAN` | no order exists | `missing`: each `{ task, fact, why }`, the facts nothing here adds, or with none of those the facts of a cycle |
| `LIMIT` | the budget ran out before either answer | `expansions`, `budget`; twelve independent tasks is enough, since every subset is a state |

The JSON carries it as `compiled`, with `agrees` (the search takes today's launches in the same order and holds none
of them), `held` (each task launched now with the facts it would wait for), `live`, `no_spec` and `base_sha`. A fault
compiling is `compiled.error` and one writing the text is `compiled.write_error`; neither changes the launch order or
the exit code.

The compiled domain and problem are written for inspection to `<state>/plan/<drain-id>/domain.pddl` and `problem.pddl`,
each fact in a comment beside its symbol, on every `--check`. They are the only files `--check` writes.

### The projected plans

The loop also scores candidate plans by Monte-Carlo rollouts over Orbit's own outcomes (`ops/plan_select.mjs`;
[target-architecture.md](plans/target-architecture.md), section 9). It is shadow only: `orbit drain <EN-id>` launches by
the launch order whatever they say, and a fault in scoring is `projected_plans.error` and nothing more. No model is
involved and no tokens are spent.

**The estimates, Φ, per (task kind, route).** A route is a harness and model; a `[1m]` variant is the same route.

| Estimate | From | Shape |
|---|---|---|
| success | each ended run in `<state>/dispatch/`: its drain attempt's outcome, or for a run outside a drain, whether it was the last run of a task now DONE | Beta |
| duration | a run's `started` to its `evidence.json` `ended` | log-normal |
| cost | `evidence.json` `cost_usd`, then the task's `actuals` when it has no run | log-normal |

A task's `actuals` also name its route, and count for nothing on success: only landed work has them, so they would call
every route certain. Below five observations of a (kind, route), its estimates are pulled toward the route-wide ones by
as many pseudo-observations as it is short of five; a route never run takes the rate over every route. With no run
anywhere, duration and cost are priors of 45 minutes and USD 4. A harness not metered in dollars has no cost estimate:
its runs add nothing to simulated spend, as they add nothing to the drain's own, and `cost_unknown_routes` names it.

**The candidates** are each order below × each retry policy, every plan run through the same 64 rollouts of a 2-worker
(`--workers`) simulation of the loop. A rollout takes a seeded draw of each estimate, so two plans meet the same outcomes.

- Orders: the launch order, the [compiled order](#the-compiled-order) when it has one, mint order, shortest and longest
  expected first, riskiest first, longest expected path first, and four seeded shuffles. Repeats are scored once.
- `Retry-1`: a second attempt on the route, as the loop does today. `Retry-2-other-family`: then a third, on another
  harness's most observed route. The loop cannot do this yet, so such a plan is a projection of what it would be worth.

The tasks are those that can still land here (`free`, `retry`, `waiting`, `running`, `waiting-pr`), so a `blocked` or
`failed` task counts for nothing in "all land". A live run holds a worker for what is left of its attempt, and a run
waiting on its pull request holds none and is decided at once. Plans rank by Pr(all land within `--budget-usd` and
`--wall-clock-hours`, counting what is already spent and elapsed; a limit not set does not count), then expected cost,
expected wall clock and fewer routes.

**`projected_plans` in `drain.json`**, rewritten when what can still land changes, which is at every report-back, and
kept when the drain ends:

| Field | What it holds |
|---|---|
| `plans` | the top three: `order`, `source`, `retry`, `routes`, `pr`, `expected_cost_usd`, `expected_wall_hours` |
| `baseline` | the launch order × `Retry-1`, what the loop will really do, scored the same way |
| `seed`, `rollouts`, `workers`, `limits`, `candidates`, `observations` | what it was scored from; the seed is the hash of the drain's id, so a seed and the same records give the same plans |
| `route`, `other_family_route`, `cost_unknown_routes` | the routes it simulated |
| `at`, or `error` | when it was scored, or why it could not be |

`--check` prints the same and, as ever, writes none of it.

**The qualifying test**, before anything may select by these plans, is `node ops/plan_replay.mjs [--seed n] [--json]`. It
replays each ended drain in `<state>/drain/`, with Φ built without that drain's tasks:

- **Beats**: the selected order finishes sooner than the historical one, each scheduled over the attempts that drain
  really had. A tie is not a win. Only the order is compared, since no drain has run a third attempt.
- **Calibration**: the mean Pr of the plan that ran (historical order, `Retry-1`) against the share of drains that landed
  everything within their limits.

Qualified needs at least 20 ended drains, beats on at least 60% and calibration within 15 percentage points. Exit 0 is
qualified, 1 not (each reason printed), 2 that it could not run. It reads only, and costs no tokens.

### Retry is its own rule

The hand-out rule refuses the states an unfinished attempt leaves (IN_PROGRESS, IN_REVIEW, a worktree with commits),
so it cannot say whether a task may be tried again. Retry eligibility is defined apart from it: a task this drain
launched, whose run has ended without the task landing, with no open pull request, is continued once. The dispatch
does the continuing: its guard finds the task's worktree and starts the new session there, and it refuses when a
live agent holds that worktree. A continuation is not started when the base now holds the task back (closed,
BLOCKED, DEFERRED, the operator's, or a dependency reopened), or when its pull request merged without closing the
task (`merged_not_closed`: the operator's to look at).

A second run that ends without landing fails the task. A task that failed once and was not continued is also
listed under Failed, with that detail, when STOP, a cap, an interruption or another launch refusal leaves it at
`retry`. A live snapshot can show this state before its continuation starts; it does not disable the retry.
The report lists each failed task with its run folders and the route to record: `orbit backlog route <id> ops --detail "..."`. Without `--land-routes`, the loop writes
only that report and does not edit the task file; a rerun never launches the task a third time.

**The bugbash exception.** One kind of task is continued past one: a member of a bugbash initiative (an EN carrying a
`bugbash:` policy block, minted by `orbit bugbash approve`) whose regression criterion is its pending reproducer, drained
by that initiative's own drain, while the operator's bugbash exception for it is in force (`orbit router grant
bugbash`, [BUGBASH.md](BUGBASH.md#bash)). Then the task is continued up the policy's ladder to its `maxAttempts`, each
continuation on the next eligible rung with the earlier rungs' diagnostics, branch and pull request. Its limits:

- The exception is the operator's, recorded at a terminal, at most 30 days, and shown `excepted`, never `pass`. A
  withdrawn or expired exception, or the policy's own `exceptionExpires` passing, returns the task to two attempts at
  its next rung, including in a restarted drain.
- The climb stops, and the task goes to the operator, on a challenged or edited reproducer (`reproducer_challenged`,
  `reproducer_altered`), an exhausted budget (`budget_exhausted`) or a rung whose cost is unknown
  (`cost_unknown_budget_hold`). It is never relaunched past those.
- A spent ladder fails the task with `bugbash_exhausted` and a failure packet, `packets/<task>.json` in the drain's
  state folder, listing every rung: profile, failure class, pull request and cost.
- An RS member, a re-triaged BF whose criteria do not name its reproducer, the same member in another drain, and
  every ordinary initiative keep "continue once, then fail" unchanged.

`--check` lists each bugbash member's current rung, the next rung's profile, attempts left and budget left; the
report's `bugbash.rungs` (and `## Bugbash rungs` in REPORT.md) counts, per rung, attempts, landings, eligible
failures, attempted escalations and verified rescues by the next rung.

Pass `--land-routes` to authorize one backlog-only pull request for the drain. It carries twice-failed tasks
and a task that failed once and was not continued. Before its first launch, a later start publishes an interrupted
loop’s routes from the earlier report of the same initiative when that report has no `routes_pr` or
`routes_pr_error`, or has `live: true`. Only the loop holding the drain’s lease publishes. An unreadable earlier
report is named in `previous_report_error` in the new report and supplies no routes.

Before cutting a worktree, the loop probes the backlog CLI with bare `route`, with no task or class, so it writes
nothing. Exit 0, the built-in CLI’s “class must be one of” diagnostic, or route-specific `usage: ... route <...`
confirms support. An unknown-verb or generic usage response says it has no route verb: the report records
`routes_pr_error: the backlog CLI has no route verb`, and no routes worktree is cut. Other probe failures are
reported with their diagnostic. The loop fetches
`origin/<base>`, creates its own worktree and branch, and runs the backlog CLI's `route` command there with each
failed task's report detail. It commits explicit task paths, pushes the branch and opens one pull request listing
the tasks and their run folders. Existing routes and tasks since closed on the fetched base are left alone.
No failed task (or none still needing a route) means no pull request. `--check` never publishes, even with the flag.
The failed agents' worktrees stay untouched. The loop still merges nothing: this pull request is the operator's
to merge, or a later grant's. The routes reach BACKLOG's For me lens and blockers after that merge.

A later publication reuses the same open routes pull request and adds newly failed tasks to its branch;
it never opens a second routes pull request while that one is open. Already routed tasks and DONE tasks are skipped.

Publication is separate from the drain result: a failed push, CLI edit or `gh` call adds `routes_pr_error` and
leaves the failed tasks, route commands and exit code intact. An uncommitted publication worktree is removed;
a failure after committing retains the branch and worktree, with their names in the error, for recovery.
The published branch is kept after success; its disposable worktree is removed. A repeated publication before
merge reuses the original open PR. A retained publication worktree or unpublished branch needs inspection before retrying.

A dispatch that refuses (exit 1 and no run folder: a live agent holds the task, the main checkout is dirty) is not
an attempt. The task is tried again on later ticks and is reported blocked (`dispatch_refused`, with the dispatch's
own reason) after three refusals in a row.

### What a dispatch is told

Each launch carries a note, appended to the task's brief (`orbit dispatch --note`) and kept under `notes/` in the
state folder. It says which drain launched the task and under which grant, and the grant's terms for the project's
`landing.authority` ([landing](#landing-per-authority)): push, open the pull request, close the task there, route
what it cannot finish, and either merge it once `ci-ok` passes (`agents`) or pin it for the lander (`lander`). Then,
following docs/research/handover-continuation.md:

- the project's `drain.note`, when there is one, with only the section for that authority (D3);
- for each dependency that landed in this same drain, its pull request, so the agent reads the change it builds
  on (D4);
- for a continuation, what the first run left: its run folder, exit code, pull request state and final message
  (D5). The note is in the drain's state folder, so it survives a restart of the loop.

Every dispatch is a fresh headless session, one per task (D1), and no handover file passes between tasks (D2).

### The state record

A headless dispatch's brief asks the agent to record its state with `orbit dispatch record`, passing JSON on
standard input (for example with a quoted here-document). The command validates the record and writes `final.json`
atomically beside `final.md` in the current run folder. It refuses outside a headless run: both `ORBIT_STATE_DIR`
and `ORBIT_DISPATCH_RUN` must be set, the run id must be a plain folder name, and the run folder must already exist.
The brief names a command rather than a path because under yolo a file-tool edit in the main checkout is refused.
A record written to the path by hand is still read. The schema and brief wording come from `lib/state-record.mjs`:

```json
{ "facts": ["..."], "numbers": { "tests": 12 }, "uncertainty": ["..."], "conclusion": "...", "next_action": "... or null",
  "changed_paths": ["ops/drain.mjs"], "ac_results": { "AC1": "pass" }, "pr": 42, "decisions": ["..."], "left_undone": [],
  "confidence": { "value": 80, "reason": "..." } }
```

Every key above is required. `ac_results` values are `pass`, `fail` or `skip`; `pr` is a number, a URL or null; `value`
is 0 to 100. Two keys are optional, for a run that did not fully succeed: `failure_attribution`, one of `context`
(the wrong or missing memory, pack, rules or brief was loaded), `procedure` (the steps were wrong: their order, a skipped
step, stopping early), `interface` (a tool, command or system behaved other than expected) or `none`; and
`failure_cause`, the root cause in at most 300 characters. They are what lets Einstein route a fix to the artifact at
fault (EN-MXIY5YNNGCD5), and the attempt's `report_back` keeps both. Keys beyond these are dropped and named in the
report rather than rejecting the record. The file is at
most 64 KiB, of plain text: no tabs or control characters, and each string at most 4096 characters.

The loop reads it once, when it sees the run has ended, and stores the verdict as the attempt's `report_back` (`state`
is `valid`, `missing` or `invalid`, with `errors`, `confidence` and `plan`). A valid record **replaces** the status
block of the worktree's active plan bound to the task (`extensions.status`, with `run` and `attempt` added; `orbit plan
show --json` prints it, a continuation's note points at it, and earlier blocks stay in `orbit plan history`); it is never
appended to. The same record read twice writes no revision, so a restart adds nothing. A `missing` or `invalid` file
leaves the block as it was, so one from an earlier run still names that `run`.

None of this is fatal. A missing or invalid file, or a plan that cannot take the record (`plan: "not written"`, with
`plan_error`: no active plan, a plan bound elsewhere, a worktree that is gone), is reported on the attempt's evidence line
in `REPORT.md` and changes no task's state. Codex and Mirror may not write outside their worktree under a sandbox, in
which case the file is reported missing. Confidence is recorded only: nothing routes on it yet.

### The run inbox

Each headless run has an inbox, `inbox.jsonl` in its run folder (`<state>/dispatch/<run>/`, `lib/inbox.mjs`): the store of
record for what Orbit tells that worker and what that worker tells Orbit. It uses A2A's vocabulary, not its transport.
Workers stay in silos, because a room is not what fails: orchestrator-to-worker notices and worker-to-orchestrator help are the
useful traffic (docs/plans/target-architecture.md §7). One line is one envelope:

```json
{ "messageId": "main-3f2a9c1b7d04", "contextId": "<run id>", "taskId": "T-...", "referenceTaskIds": ["T-..."], "from": "orbit",
  "kind": "notice", "parts": [{ "kind": "text", "text": "main moved to 3f2a9c1b7d04; files under this task changed: ops/drain.mjs" }],
  "metadata": { "plan_revision": 3, "provenance": "drain:en-...", "verified": "tool" }, "ts": "2026-11-08T00:00:00.000Z" }
```

The validator refuses any other key, and:

- any `kind` but `notice`, `help`, `clarify`, `report` or `status`, so the inbox cannot become a chat by accretion;
- a `taskId` or `contextId` that is not this run's;
- a `from` that is neither `orbit` nor `worker:<this run's task>`, and a kind its sender may not send: Orbit sends `notice`,
  a worker the other four;
- more than 4 KB as JSON.

`parts` holds a `{ kind: "text", text }` part and may hold `{ kind: "data", data }`, which is where a report's `confidence`
goes. `plan_revision` is the worktree's plan revision or null, and `verified` is `none`, `agent`, `tool` or `customer`: `tool` on
what Orbit read from git or gh, `agent` on what a worker says of itself. A line that does not validate is never read.

**Notices the drain appends**, each tick, for each live run:

| When | Says | `messageId`, so a restart says it once |
|---|---|---|
| main moved and the diff touches the task's files: its `spec.effects.writes`, its branch's commits or its worktree's uncommitted changes. Its own landing does not count. | `main moved to <sha>; files under this task changed: ...` | `main-<sha>` |
| `ci-ok` finished on its open pull request's head, one `gh` call a tick per live pull request | `CI for PR #<n>: <verdict> §<sha>` | `ci-<n>-<sha>-<verdict>` |

Each is logged to `log.jsonl` as `inbox` with `direction: to-worker`, `reason` (`main-moved`, `ci-finished`) and `delivery`.
A fault (`gh` failing, a reading it cannot parse, an append refused) is one `inbox-failed` line and stops nothing; what it
could not do is tried again next tick.

**Delivery** differs by harness; `run.json`'s `inbox_delivery` and each `inbox` log line name it, for Einstein to compare.

| Harness | `delivery` | How |
|---|---|---|
| Claude | `hook` | The plugin's hook (`plugin/hooks/inbox-delivery.mjs`) gives unread notices at the next turn boundary: `PostToolUse` and `PostToolUseFailure` as context, or `Stop`, sent back once with them. |
| Codex | `hook` | `codex/hooks/inbox.mjs`, installed by `lib/codex-hooks.mjs`, delivers unread notices on `PostToolUse` and `Stop`; `orbit inbox read` remains a manual fallback. |
| Antigravity | `hook` | `plugin/antigravity/orbit/hooks/pre-invocation.mjs` delivers unread notices on `PreInvocation`; there is no stop event. |
| Mirror | `none` | One turn, nothing delivered. The notices are still on record. |

Whatever the harness, a delivered notice is stamped as from Orbit, not from the operator or another agent, and as
information and never an approval. Which notices were delivered, when and how goes in `inbox-read.json` beside the inbox, which
is never rewritten. A subagent's tool call and a nested session (another session id) read nothing. A read the hook cannot
record delivers nothing and writes one stderr line, so a notice is not repeated every turn; two tool calls ending together may
deliver the same notice twice, which is harmless. Mid-run delivery depends on the installed plugin: a machine not yet on this
version of it keeps the store, and its Claude workers read nothing.

**Hook over socket.** Claude Code's cross-session socket could carry these too. The hook won because the file is the store of
record either way, and a hook needs no `crossSessionInbound: accept` in the launch's settings, no sender throttling and no
held-message case, and has the same timing: a socket message is also read only between tool calls.

**From a worker.** `orbit inbox send <help|clarify|report|status> "<one line>"`, with `--confidence <0-100>` on a report, appends
to the session's own run. Use `status` for a note nobody has to answer: progress, a handover note, or work left for an
operator's route. The drain logs each as `inbox` with `direction: from-worker` and prints it, and `report.json` and
`REPORT.md` show it under the attempt. No one answers during a run, and nothing routes on it, unless the project enables
Morse (docs/MORSE.md): its host bridges each `clarify` and `help` into a Morse question, and the answer comes back as an
Orbit notice in the same run's inbox. The drain's own launches name themselves to the dispatch's admission
(`ORBIT_ADMISSION_BY=drain`), which Morse's launches share, so the two never start one task twice. The confidence the drain
records for a whole run is the state record's, above. Under a sandbox that keeps Codex or Mirror inside their worktree, a send
is refused and a read goes unrecorded (it warns and still prints).

**Never worker to worker.** The command takes no run, task or recipient: the run comes from the session's environment. The
validator refuses a sender other than Orbit or the run's own worker, and delivery reads only `from: orbit` notices. What this
does not stop is a process writing straight to another run's file while forging `from: orbit`: workers run as one user, so the
state folder cannot refuse it, and the stamp above says no notice approves anything.

## State

A drain's id is its initiative's id in lower case, so the same command always finds the same folder:
`<state>/drain/<drain-id>/`, where `<state>` is `$ORBIT_STATE_DIR`, else the main checkout's `.orbit/`.

| File | What it holds |
|---|---|
| `drain.json` | `id`, `initiative`, `grant` and `grant_sha256`, `limits` (workers, provider, profile, budget_usd, wall_clock_hours, hard), `base_sha` (the base commit at the drain's first start, kept on resume), `ended_base_sha` (the base commit when the drain ended), `started`, `started_by` (`pm` for an interactive PM session, else `operator`; kept on resume), `resumed` (each later start), `ticks` and `last_tick` (the heartbeat: a running loop moves them each minute), `ended`, `ended_by`, the loop's `pid` while it runs, `phases` (the [phase stash](#the-phase-stash)), `member_prs` (durable map of PR number to `{ pr, task, branch, head_sha, base_sha, url, state, tier, recorded_at }` for the [High-tier seat hold](#high-tier-independent-seat-hold)) and `projected_plans` ([in shadow](#the-projected-plans)); `inbox`: run to `{ tip, worker }`, the base each run was last told about and the worker messages already logged |
| `authorisation.md` | the grant as it stood when the drain started or last resumed |
| `attempts.jsonl` | one row per launch: `task`, `attempt` (1 or 2), `at`, `provider`, `profile` (when pinned), `base_sha`, `run`, `run_dir`, `worktree`, `branch`, `outcome`, and `ended`, `exit_code` and `report_back` ([the state record](#the-state-record)) once the run is over |
| `log.jsonl` | append-only events: `start`, `resume`, `prelaunch`, `launched`, `refused`, `outcome`, `hold`, `hold-cleared`, `limit-warning`, `stop`, `sync-failed`, `unsure`, `inbox`, `inbox-failed`, `gates-check`, `pinned_no_lander`, `seat-started`, `seat-failed`, `seat-disable-auto`, `seat_rejected`, `seat_unavailable`, `seat_bypassed`, `end`. A `launched` row carries `replan`, the changed inputs, when `orbit plan validate` said `replan-required` |
| `states.json` | the last tick's judgement, rewritten every tick: each task's state and reasons, the launch order, `live`, `holding` and `stop`; Ops → DRAIN reads it, and nothing in the loop reads it back |
| `notes/<task>-<attempt>.md` | the note that dispatch carried |
| `plans/<task>-<attempt>.json` | the plan that dispatch creates unless its worktree has one |
| `STOP` | the operator's: see below |
| `REPORT.md`, `report.json` | written as each attempt settles and when the loop ends; `live` marks a running snapshot |
| `integration-review.json`, `integration-review.md`, `integration-review.log` | post-drain integration review record, its Markdown companion and detached trigger log ([After the end](#after-the-end)) |

An attempt's `outcome` is `launching` (the row is written before the dispatch starts), then `live`, then `landed`
or `ended`; `refused` and `not-launched` are launches that started no run and count as no attempt.

**Resuming.** Run the same command again. The loop reads `attempts.jsonl` and the run folders: a task that landed
or whose run is still live is not launched again, a row left at `launching` by a loop that was killed mid-launch
finds the run folder the dispatch left (same task, started after the row), and the count of attempts carries over.
Such a row counts as a live run for ten minutes while its run folder has not appeared, since the dispatch outlives
a killed loop and writes the folder only after its pull, worktree and `npm ci`; after that it is `not-launched`.
The drain keeps its first `started`. The limits and the worker count are the new command's. A second loop of a
drain whose first is still running refuses.

### The phase stash

`phases` in `drain.json` holds, per task with a launch under way, `{ phase, n, at }`: `n` is its attempt row, and
`phase` is `launching` (the row is written; the dispatch has not answered) or `dispatched-awaiting-report` (the
dispatch named its run, added as `run`, `run_dir` and `worktree`). The entry goes when the run is reported (`landed`,
`ended`) or the launch started nothing (`refused`, `not-launched`). It is written before the attempt row it
describes moves, so a loop killed between the two resumes the run the stash names rather than searching the run
folders for it, and never launches it again. Each phase of a launch was killed in a fixture and resumed: zero
duplicate launches (`tests/drain-prelaunch.test.mjs`).

## STOP

Create a file named `STOP` in the drain's state folder. No new launch starts; live runs finish; then the loop
writes its report and ends. Every task it could still have launched is reported blocked with `stop`. Remove the
file and run the command again to carry on. This is what a program's STOP does for its runs.

Ctrl-C (SIGINT), SIGTERM or SIGHUP (a closed terminal tab) ends the loop at once and writes the report
(`ended_by: signal`). The runs it launched are detached and carry on; run the command again to pick them up.

## Limits

`--budget-usd <n>`, `--wall-clock-hours <n>` and the fold-in bound only warn. When one is reached the loop appends
a `limit-warning` row to `log.jsonl` (once per limit), prints a line, puts a line in the report and carries on.
With `--hard` a reached limit stops new launches as STOP does: live runs finish, and the tasks left are reported
blocked with `hard_limit`. Nothing sets `--hard` by default.

- **Budget** is the sum of `cost_usd` over the `evidence.json` of this drain's runs. A run reports its cost when
  it ends, so the figure lags live runs; Codex and Mirror runs record no dollar cost and add nothing.
- **Wall clock** counts from the drain's first `started`, across resumes.
- **Fold-in** is reached when folded-in tasks outnumber the initiative's members.

- **Paid bound (`paid-bound` stop).** For a paid Gemini drain (`--provider antigravity --profile <id>`), when a run
  exits with `failure.code === "paid_bound"` (such as HTTP 402 depleted prepayment credits), or when the Google bound
  is expired or the paid ceiling cannot fit another launch while none of the drain's own runs are live, the loop stops
  new launches with `ended_by: paid-bound` and logs `stop` (`by: paid-bound`). Tasks left unlaunched (and the run that
  hit HTTP 402, which is never retried) are reported blocked with `paid_bound`, naming the Google bound reference, the
  paid ceiling, `orbit router usage show` and the steps to top up, settle or renew before resuming the same command.

## Holds

Before each launch the loop asks up to three things, and holds the launch while any refuses:

- the machine: `orbit load check --json --cpu 1` (`checkLoad` in `ops/load.mjs`: memory pressure at `warn` or above refuses,
  and so does a machine with less than one core idle by its 1-minute load);
- CI: the spent-Actions signal (`readActions` in `chain/headroom.mjs`, over the TOKENS billing cache): a GitHub
  Actions budget spent with usage stopped refuses, since no pull request could pass its checks;
- paid ceiling (for paid Gemini drains): when this drain's own live runs hold the paid ceiling so another reservation
  would exceed it, the loop holds launches (`paid: paid_ceiling`) until a live run finishes and settles, rather than
  refusing the dispatch.

A hold is logged once (`hold`, with the reasons), rechecked each minute with a fresh read of the backlog, and
logged again when it clears (`hold-cleared`). A reading that is unknown never refuses: no billing scope set, a
stale or unreadable reading, a load check that fails. The `launched` row records both readings.

## Tripwires

Once a tick, after the runs are read back, the loop checks each live run with the mid-run tripwires
(`lib/tripwires.mjs`, applied by `lib/drain-tripwires.mjs`). Each trip is logged once per run and code as a
`tripwire` row in `log.jsonl` (`task`, `run`, `code`, `detail`, `action`), which Ops → DRAIN, the PM snapshot and the
health scorecard count.

| Code | Signal | Action |
|---|---|---|
| `protected_scope_escape` | the run's worktree (its branch's commits since the base and its uncommitted changes) touches a high-severity glob (`DEFAULT_HIGH_GLOBS`, `lib/task-readiness.mjs`) or a path no unattended worker may change (`.githooks/**`, `.github/workflows/**`, `plugin/lib/installed.mjs`, `.orbit/config.json`) that the task's `effects.writes` does not declare | stopped: the run's monitor is sent SIGTERM, which ends its turn, and the task is quarantined |
| `silent_or_wedged` | no write to the run folder for 20 minutes | reported only: a long tool call writes nothing until it returns |

A quarantined task is judged `blocked` with reason `quarantined`, and so is every task that depends on it, directly
or through others; its siblings are untouched. The quarantine is kept in `drain.json` (`tripwires.quarantined`), so a
resumed drain keeps it; the operator clears it by removing the task's key there. A worktree that cannot be read skips
that run's scope check for the tick, never its silence check. `repeated_failure`, `high_churn_no_progress` and
`token_velocity_exceeded` are defined in `lib/tripwires.mjs` but not evaluated: no live signal for them reaches the
loop yet.

## Fold-in

The loop exports `ORBIT_DRAIN_ID` to every agent it dispatches. A task such an agent mints (`orbit backlog new`)
is stamped `origin: { by: agent, via: drain, drain: <drain-id> }`, and is in the drain's scope on the next tick
once its file is on the base branch, which is when the agent's pull request lands (it commits found work with its
assigned work). Until then the report lists it as pending. This is what keeps a prerequisite an agent discovers
from falling outside the drain and hanging it.

It stays finite and visible. Only that stamp brings a task in: the operator's own tasks, another drain's mints and
unrelated work never enter. When folded-in tasks outnumber the members, the loop warns (`fold-in`), and stops
launching under `--hard`. `orbit backlog list --json --origin drain:<drain-id>` lists a drain's open mints.

A member whose dependency is outside the scope and unsatisfied is never waited on: the loop cannot start that
dependency, so the member is reported blocked with the dependency named.

## The report

The loop writes `REPORT.md` and `report.json` as each attempt settles, before the attempt row advances.
Beside the spend, the report carries the prompt cache hit rate per harness (`cache`: attempts, cache reads, all input
tokens and the pooled rate, from each attempt's `evidence.json` usage; `lib/cache-rate.mjs`), and `REPORT.md` prints it
as one `Prompt cache hit rate:` line.
Each file is replaced atomically. A SIGKILL or restart leaves a snapshot naming every settled attempt; a kill
between the report and row writes replays the same settlement on resume. While the loop runs, `live: true` and
`complete: false` mark a snapshot, not a final verdict. The final write clears `live`; the loop ends when nothing
in scope is launchable and nothing is live. A live snapshot uses `ended_by: running` and `ended` as its snapshot
time. Every report lists each member and folded-in task under exactly one
of the following (a task the drain launched stays in the report, marked `no longer a member`, if the initiative's file stops naming it):

- **landed**: DONE on the base. For a task this drain launched, the pull request of its branch as `gh` reports
  it, and `merged: true` when that is merged. A member that was DONE before the drain started says so.
- **blocked**: it did not land and will not start here, with the reasons. Among them: `owned_by_operator`,
  `blocked`, `deferred`, `closed`; `unmet_dependencies`, naming each dependency and whether it is outside the
  scope, failed or blocked in this drain; `held`, naming the worktree, pull request or run; `open_pull_request`;
  `seat_rejected`, `seat_unavailable` and `seat_hold` (the [High-tier seat hold](#high-tier-independent-seat-hold));
  `pinned_no_lander`; `merged_not_closed`; `dispatch_refused`; `paid_bound`; `incomplete(<field>)` and `plan_validate` (the
  [pre-launch protocol](#the-pre-launch-protocol)); `stop`, `hard_limit` or `interrupted` for a task the loop could still
  have launched when it ended, and `still_running` for a run that outlived an interrupted loop.
- **failed**: two attempts ended without landing, or a task that failed once and was not continued (`retry`);
  its run folders and the route to record, including the once-failed detail.
- **pending**: a task a drain agent minted on a branch that has not landed (read from the task files in that
  agent's worktree), with the task that minted it.
- **seat_bypassed** (`## Seat bypassed (n)` in `REPORT.md`): any High-tier member pull request this drain launched that
  merged without an exact-head independent seat accept record, naming the task, pull request and merged head.

`complete` is true only when nothing is blocked, failed or pending (a WONTFIX member aside): the loop does not
call a drain complete while a member remains. The report also holds, per task, the evidence each run recorded
(`evidence.json`: provider, model, `cost_usd`, usage, `context_pct`, plus the attempt's outcome, exit code and
`report_back`; `REPORT.md` shows its confidence, or says `final.json` is missing or invalid),
the found work the agents listed (the "Found work" section of the pull request body, else of the final message),
the limit warnings, the holds, `spend_usd` and `ended_by` (`running` in a live snapshot; `drained`, `stop`,
`hard-limit`, `paid-bound` or `signal` at the end).

The report's `unrouted_launches` and `## Unrouted launches (n)` section list runs that kept the fixed
configuration under automatic routing, with their task, run and recorded reason codes, plus dispatch reason text
when available. Each also gets one stderr notice and an `unrouted-launch` row in `log.jsonl` at launch (or when a
resumed drain discovers the run after a kill). Earlier sittings remain in the report. For `build-unqualified`, the
notice says the operator can run `orbit router requalify --settings <file>` from their terminal. The drain goes on
with these launches: they do not hold, stop or retry it. Routed, fixed and shadow launches are not listed. A missing
launch log is silent; an unreadable record gets a diagnostic naming the fault, and the loop carries on.

The `Skill loads` section lists successful skill calls and file reads observed in each attempt. The JSON report
records these as `skill_loads` with the skill name and count. Each attempt’s `brief_digest` identifies the
delivered brief. Use `orbit chain briefs-report --json` to compare the recorded loads and outcomes across drains.

The report's `refused_skills` and `## Refused skill calls (n)` section list the skills the Router's delegation guard
refused in each attempt's Claude run (or Claude blocked because the guard failed), with the reason and how often, read from the run's `events.jsonl`
([Skills in a routed launch](ROUTER.md#skills-in-a-routed-launch)); each also shows under its attempt. A refused skill
stops nothing: the lane goes on without it, which is why it is listed. An event log that cannot be read is named as
`refused_skills_error`.

With `--land-routes`, `report.json` also holds `routes_pr: { number, url }` when the route pull request opens,
or `routes_pr_error` with the failure reason. `REPORT.md` prints that link or error alongside the original route
commands. Opening the PR does not mark a failed task landed or make the drain complete. The invocation's flag
is recorded as `land_routes` in `drain.json`; a resume must pass the flag again to authorize publication.

## Lane outcomes

A lane is one dispatched session working one task. A drain records its lanes in the report as attempts settle;
task files change only through the optional routes pull request. A run dispatched outside a drain has no drain
report. To cover both entry points, the verdict is derived on read. `lib/lane-outcomes.mjs` (`laneOutcomes`) classifies each task's newest run from the
records the launchers already leave, the moment it is asked:

| Verdict | When | Read from |
|---|---|---|
| `running` | the run's monitor lives (a silent run is still running) | `<state>/dispatch/<run>/run.json` and its pid's command line |
| `crashed` | the monitor's pid is gone or reused and the run left no `exit.json` | the same |
| `failed` | a non-zero exit code or a signal; Mirror's `failed` or `interrupted` turn, with its failure passed through; a drain launch that was `refused` or `not-launched` | `exit.json`, `attempts.jsonl`, `<state>/dispatch-tab/<launch>.json` |
| `unlanded` | exit 0, but the worktree holds uncommitted or unpushed work and no pull request is known | the exit record, and the worktree facts the caller supplies |
| `ended` | exit 0 otherwise: a pushed, clean branch, or a pull request named by `final.json` or the caller's open-PR cache | the same |
| `unknown` | a record cannot be read: a torn line in `attempts.jsonl`, an unreadable `run.json` or `exit.json`, a run folder that vanished during the read, a worktree whose state was not supplied, a worktree that is gone with nothing proving its branch landed. It carries the reason, and is never `ended` | whichever record failed |

The shared reader (`readLanes`, `ops/lane_status.mjs`) supplies the facts outside the state folder. The backlog rows are
every task as the base holds it, closed ones too: with the built-in backlog, the task files on `origin/<base>`; with a
project's own backlog CLI, its `list --json` rows (which win for a task both name) joined with the `id` and `status`
front matter of every Markdown file under `backlog.dir` on `origin/<base>`, archive folders included, since a project's
`list` may answer open rows only. A worktree a record names that Git no longer lists and whose folder is gone (CLEAN UP
removed it) is supplied as gone, and as landed only on proof: the task reads DONE on the base, or a branch is still
held for the run, locally or on `origin`, and every such branch is merged into `origin/<base>` (the branch the record
names, else the branches naming its task id). An exit 0 in a gone, landed worktree is `ended`; gone with no proof stays
`unknown` and needs the operator. A summary of unreadable lanes names the first five and counts the rest (`+N more`).

It reads five sources under `<state>`: headless runs (`dispatch/<run>/`: `run.json`, `exit.json`, `final.md`,
`final.json`), every drain's `attempts.jsonl`, and the exit record an interactive dispatch leaves
(`dispatch-tab/<launch>.json`, [OPS-MENU.md](OPS-MENU.md#headless-dispatch-orbit-dispatch---headless)). A drain attempt and its headless run
are one run, joined by run id and never counted twice: the run's verdict carries the attempt number and the drain.
An attempt with no run folder is read alone.

Beam (Mirror) tab dispatches are read from `<state>/mirror/<worktree>-<hash>/record.json`. A recorded pid whose
command is still Mirror gives `running`, including the interactive view after the unattended turn. Once it stops,
`exec.state` of `failed` or `interrupted` gives `failed`, passing through `exec.failure`; `answered` gives `unlanded`
or `ended` using the same worktree and pull request facts above. The later of `started` and `prepared` orders the run (including a prepared resume) and
`ended` (or `exec.ended`) supplies its end time. A missing or unreadable launch record, unreadable process identity,
or absent terminal turn outcome gives `unknown` with its reason.

Ops' background Claude dispatch writes `<state>/dispatch-bg/<launch>.json` before starting `claude --bg`, then adds
the printed `job_id`, task, worktree and launch exit code. A detached observer copies the job's state from
`~/.claude/jobs/<job-id>/state.json` once a second, stopping at a terminal state and retaining it when Claude prunes
its registry. The reader uses that terminal copy, otherwise the current job entry (a fixture registry can be passed
as `laneOutcomes({ jobs: <folder>, ... })`). `working`, `running`, `idle`, `blocked`, `pending` and `starting` give
`running`; `failed`, `error`, `stopped` or cancellation give `failed`, with any recorded failure; `done` or
`completed` gives `unlanded` or `ended` from the worktree facts. A non-zero launch exit is `failed`. A missing launch,
missing printed job id, malformed job entry, or job removed before its terminal state was copied gives `unknown`
with the reason. A successful launch command alone never proves the background session ended. When a missing launch can be identified
only from its surviving job, or a Mirror record cannot be read, last write time orders that unknown evidence if its
launch time is unavailable, so an older successful run does not hide it. The observer stops
if its job entry disappears or becomes unreadable; that gap remains unknown rather than guessing success.

Only a task's newest run counts; an older failure is history. A verdict of `crashed`, `failed`, `unlanded` or
`unknown` has `needs_operator` set, and **clears** (it stays listed, with `cleared` saying why) when the task reads
DONE on the base, or when its worktree is gone and its branch landed; a newer run of the task replaces it. A run whose
task id is no longer in the backlog is still listed, `orphaned`. Each verdict carries the run id, source, provider,
exit code, end time, worktree, the dirty and unpushed counts, the drain attempt number and the pull request.

None of this needs the project's backlog CLI or a pull request: the reader runs no command and no git, makes no
network call and writes nothing. The caller supplies the worktrees' facts, the backlog rows and its cached open pull
requests. The scan is bounded: a launch names its record `<task>-<UTC stamp>-<suffix>`, so of a task's run folders
only the newest is opened (background launches tied to the same second are read together to compare their recorded millisecond starts); Mirror records and job entries with no task in their folder name are bounded to 200 per source. The task file still changes only through `--land-routes`, below.

## After the end

A drain's end is when a set of tasks has landed, so the loop starts what follows one. When the loop ends with any
`ended_by` but `signal` (`drained`, `stop`, `hard-limit`, or `initiative-missing` when the initiative's file left the
base and there is no report):

- it reconciles the attempts' actuals read-only into `<state>/drain/<id>/reconcile.json`, touching no tracked file;
- when the Einstein schedule is on (`<state>/einstein/schedule.json` records a cadence: `orbit einstein schedule
  daily|weekly`), it starts `einstein outcomes --replay` in the background, which re-runs each Einstein proposal's
  falsifier under containment into its run's `OUTCOMES.md` (docs/EINSTEIN.md, "Falsifier replay"), and appends a line
  to `<state>/einstein/drain-end.log`, which then takes the replay's output. With the schedule off nothing starts;
  `orbit einstein schedule off` opts a project out;
- when the independent seat is on (`router.seat.enabled: true` in the main checkout's `.orbit/config.json`) and **two
  or more members were landed by this drain** (tasks already `DONE` before the drain started do not count), it starts
  one detached **post-drain integration review** (`ops/drain_integration_review.mjs`, built on `orbit router seat run
  --range`) and logs its start to `<state>/drain/<id>/integration-review.log`. The review inspects the combined change
  from `base_sha` (recorded at the drain's first start) to the base commit at the drain's end, restricted strictly to
  the landed members' merge commits (excluding unrelated commits that landed in between), on a read-only reviewer from
  a provider other than the majority of those members' authors, under the seat's spend, time, concurrency and load-slot
  caps ([ROUTER.md](ROUTER.md#independent-seat)). It is report-only (holds nothing) and visible to the PM: it writes
  `<state>/drain/<id>/integration-review.json` and `integration-review.md` (verdict `clean`, `findings`, or
  `unavailable`, range, reviewer, findings with deterministic `IR-<12-hex>` identifiers and the landed `member_prs`
  each finding touches), records `unavailable` with its reason whenever it cannot run (failed reviewer, missing base
  commit, no eligible cross-provider reviewer, cap hit), and returns the first record when asked again for the same
  range. `orbit pm status --json` surfaces finished reviews with findings under Needs you (`integration-review`) and
  unavailable or unreadable reviews as a separate `low` item (`integration-review-unavailable`; [PM.md](PM.md)). With
  `router.seat.enabled` off (`false` or unset, the default), fewer than two members landed by this drain, or
  `ended_by: signal`, nothing starts; setting `"router": { "seat": { "enabled": false } }` (or leaving `router.seat`
  unset) in the main checkout's `.orbit/config.json` opts a project out.

A signal starts nothing, since it is the restart path: run the command again, and any follow-on starts when that loop
ends. Both the replay and the integration review are detached, so neither holds the end up or changes the exit code or
the report; one that cannot start is a line on stderr. The replay refuses while an Einstein run is live (it shares
Einstein's `live.lock`), which shows in its log. Both triggers are conveniences and can also be run by hand.

## In Ops

Ops → **🌪️ DRAIN** (in WORK) starts, watches and stops drains from the menu using the drain records above
([OPS-MENU.md](OPS-MENU.md#drain-an-initiative-unattended)). Its New drain picker runs `orbit drain <id> --check`
as its preview and starts the loop in its own tab; its `s` key writes `STOP`.

A drain that finished with open leftovers reads **ended**. Its DRAIN pane shows the failed, blocked and pending
counts in yellow. The landed fraction includes all three kinds of open work in its denominator, including mints
still pending on a branch. The view checks the main checkout's backlog and archive. DONE leftovers move into the
landed count. WONTFIX leftovers and blockers whose only reason is `closed` leave the total. Once every leftover
closes, or the initiative itself is DONE or WONTFIX, the drain reads **complete**. Use PULL to bring task closures
into the checkout. Enter opens the report. Its timestamp and contents stay as recorded.

**Open after the first drain trial.** The Ops view leaves these to the first real drain (T-MW31AHWT1E2Y); each sits
in the code under the tag `DRAIN-TRIAL:` (`grep -rn DRAIN-TRIAL ops docs`):

- where the loop lives: its own Ghostty tab (now), or a detached process that outlives the tab;
- whether the DRAIN row and pane refresh while Ops stays open, as PROGRAMS's do, and how often;
- whether the menu pane shows the machine's and CI's capacity now, or only the detail does;
- the initiative's title in the live detail: `drain.json` does not carry it;
- how the New drain picker tells an initiative from an EN that only has ordinary dependencies.
- the menu's process budget: once a drain folder exists, opening Ops starts one more Node (`drain_view.mjs`), one
  over the 25 the interaction budget allows; fold the row into the menu publisher, or accept it, once a real drain
  has been watched from Ops.

## What it is not

- Not a scheduler: it runs while its process runs. Start it in a terminal you leave open, or under `nohup`.
- Not a second guard: `orbit dispatch` still pulls, runs the double-dispatch guard and refuses a task a live agent
  holds. The loop's own reading, the pre-launch protocol included, only decides what to try.
- Not a planner: it never mints or re-plans. Only `--land-routes` edits and publishes task routes; the loop never merges.

Tests: `tests/drain.test.mjs` (order, the cap, spacing, resume, the retry and the route, refusals, what the end starts),
`tests/drain-stop.test.mjs` (STOP, limits, holds), `tests/drain-routes.test.mjs` (optional route publication and failures), `tests/drain-scope.test.mjs` (fold-in and the outcomes),
`tests/drain-prelaunch.test.mjs` (the protocol, the plan and a kill at each phase),
`tests/drain-report-back.test.mjs` (the state record, its plan status and the report),
`tests/drain-pm-socrates-gate.test.mjs` (PM default pre-drain Socrates gate, `.orbit/pm/critique/` discovery, stale/same-family/`--skip-socrates` refusals and `started_by` resume semantics),
`tests/drain-seat-hold.test.mjs` (High-tier drain seat hold across rule guard, durable membership, `--disable-auto`, `orbit land` `seat-hold`, `seat_rejected`/`seat_unavailable`/`seat_bypassed` reporting and `orbit pm status --json`),
`tests/drain-integration-review.test.mjs` (post-drain integration review trigger rules, restricted merge-commit range, cross-provider majority pairing, record/idempotency/failure modes and `orbit pm status` reporting),
`tests/plan-select.test.mjs` (the projected plans and their replay) and
`tests/drain-view.test.mjs` (the Ops view over a real drain's files, and STOP from it). Each
runs the command as a child process on a scratch repository, with stubs on PATH for `orbit dispatch`,
`orbit load check` and `gh`; no model is called. Tuning for tests: `ORBIT_DRAIN_TICK_SECONDS` (60),
`ORBIT_DRAIN_SPACING_SECONDS` (5) and `ORBIT_DRAIN_PR_WAIT_MINUTES` (90).
