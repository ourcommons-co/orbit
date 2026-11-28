---
id: T-MW1M7LR0RHTS
title: Build an opt-in drain loop that dispatches an umbrella task's ready children unattended
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - T-MW1M7LKNZNLS
  - T-MW01MM8NMOZQ
  - T-MW1M7LEIMIZ5
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-investigate-adapting-programs-or-retiring-in-fav.md", session: bf035935-94f4-4ba5-b7d8-e20a5800b28d }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit drain <EN-id> [--workers n] [--provider claude|codex|mirror] [--budget-usd n] [--wall-clock-hours n] [--hard]` runs a loop with no model call of its own: each tick it reads the backlog fresh, takes the initiative's members from the delivery map (T-MW01MM8NMOZQ) plus tasks whose origin names this drain, keeps those the hand-out rule (ops/hand_out.mjs) judges free, orders them most-unblocking first then by mint order, and starts `orbit dispatch <id> --headless` for as many as `--workers` (default 2) minus live allows, each launch 5 s apart. Its state lives in `<state>/drain/<drain-id>/` (`drain.json`: initiative, grant hash, limits, started; `attempts.jsonl`: one row per launch with task, run folder, outcome) and a rerun of the same command resumes from it: tasks landed or live are not relaunched, a task whose run ended without landing is continued once (its worktree, as dispatch does) and routed to the operator after a second failure. tests/drain.test.mjs runs the command as a child process over a fixture backlog with a stub standing in for dispatch (a process boundary) and asserts dependency order, the concurrency cap, the launch spacing, resume after a kill, the single retry and the route."
    check:
      command: "node --test tests/drain.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A `STOP` file in the drain's state folder stops new launches and lets live runs finish, as a program's STOP does; `--budget-usd` and `--wall-clock-hours` only warn (a `limit-warning` row in the log and a line in the report) unless `--hard` is given, when they stop launches like STOP. Before each launch the loop asks `checkLoad` (ops/load.mjs) and a CI-capacity reader (the spent-Actions signal BF-MVWZRR37RAYF defines, or `unknown` when it is not built) and holds the launch while either refuses, rechecking each minute and logging the hold; unknown never refuses. tests/drain-stop.test.mjs covers STOP mid-run, warn against hard, a load refusal that clears, and an unknown CI reading."
    check:
      command: "node --test tests/drain-stop.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Fold-in and outcomes. The loop exports `ORBIT_DRAIN_ID` to every agent it dispatches; `originOf` (ops/backlog_cli.mjs) stamps a mint made under it as `{ by: agent, via: drain, drain: <id> }`, `ORIGIN_SHAPE` and lint accept that shape, and such a task is in the drain's scope on the next tick once its file is on the base branch. A member whose dependency is outside the scope and not DONE is reported as blocked with the dependency named, never silently ended on. The loop ends when nothing in scope is free and nothing is live, and writes `<state>/drain/<drain-id>/REPORT.md` and `report.json` with every member and folded-in task under exactly one of: landed (PR merged and task DONE, checked through the backlog and gh), blocked (with the dependency), failed (routed after two attempts, with the run folders), pending (minted by a drain agent on a branch not yet landed), plus found work the agents listed, the limit warnings, the holds, and per-task evidence from `evidence.json` (T-MW1M7LKNZNLS). tests/drain-scope.test.mjs drives a mint under ORBIT_DRAIN_ID, an out-of-scope dependency and the four outcomes; tests/backlog-cli.test.mjs gains the origin shape case."
    check:
      command: "node --test tests/drain-scope.test.mjs tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md describes the command, its selection rule, state folder, STOP, limits, fold-in, outcomes and report; it names programs as the alternative that stays available during the trial. `batches/DRAIN-GRANT.md` is the operator's recorded grant for unattended drain launches on Orbit's backlog (workers at most 2 without the operator's words, the standing grant's terms per task, no `--hard` default), and `orbit drain` records its sha256 in `drain.json` and refuses without a grant. docs/AGENT-REFERENCE.md's request table, docs/OPS-MENU.md's headless dispatch section and backlog/README.md's origin description name the drain, and CHANGELOG.md has an `[Unreleased]` line saying what the next `orbit update` adds and that nothing changes unless `orbit drain` is run."
    check:
      command: "test -f docs/DRAIN.md && test -f batches/DRAIN-GRANT.md && grep -q 'orbit drain' docs/AGENT-REFERENCE.md && grep -q 'via: drain' backlog/README.md && grep -q 'drain' CHANGELOG.md && grep -q 'grant_sha256' docs/DRAIN.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
  - id: AC6
    done: true
    covers: behaviour-test
    text: "Retry eligibility is defined apart from the hand-out rule, which refuses the IN_PROGRESS, IN_REVIEW and held states an unfinished attempt can leave: a task this drain launched, whose run has ended without landing and which no live agent holds, is eligible for its one continuation, and an open pull request is waited on, never relaunched. tests/drain.test.mjs covers a kill between launch and the attempt row, an existing worktree, and an open pull request."
    check:
      command: "node --test tests/drain.test.mjs"
      expected_exit: 0
  - id: AC7
    done: true
    covers: behaviour-test
    text: "Every member lands in exactly one report outcome. A member never started because it is operator-owned, DEFERRED or BLOCKED, or because STOP or a hard limit came first, is reported under blocked with that reason named, and the loop does not call the drain complete while one remains. tests/drain-stop.test.mjs covers STOP with unlaunched members and an operator-owned member."
    check:
      command: "node --test tests/drain-stop.test.mjs"
      expected_exit: 0
  - id: AC8
    done: true
    covers: behaviour-test
    text: "Fold-in stays finite and visible: only mints stamped with this drain's id enter scope, and when folded-in tasks outnumber the initiative's members the loop writes a `limit-warning` row and a report line; under `--hard` it stops launching, as with the other limits. tests/drain-scope.test.mjs covers both."
    check:
      command: "node --test tests/drain-scope.test.mjs"
      expected_exit: 0
  - id: AC9
    done: true
    covers: docs-updated
    text: "batches/DRAIN-GRANT.md records the terms the operator approved on 2026-11-04 in the plan of program 2026-11-04-1 (batches/2026-11-04-1/PROGRAM.md, section Operator approval), and no wider ones: unattended drain launches on Orbit's backlog only, at most 2 workers, the standing grant's terms per task, no `--hard` default."
    check:
      command: "grep -q '2026-11-04-1' batches/DRAIN-GRANT.md"
      expected_exit: 0
  - id: AC10
    done: true
    covers: docs-updated
    text: "Review item: the agent reads docs/research/handover-continuation.md from the merged base before designing the drain's per-task launch and retry, and the pull request body says which of its recommendations the drain follows and why any is not followed."
    check:
      command: "test -f docs/research/handover-continuation.md"
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 25.291434, session: 5fd36a23-7ced-4b0a-acce-5f6e70170157, usage: { input: 175, cache_creation: 430559, cache_read: 28744416, output: 189848 }, context_pct: 46.1 }
---

A drain is the brainstorm's replacement for a program's job of working through a related set of tasks while the
operator is away, built from what exists: an umbrella task (an EN- initiative whose `depends_on` lists its
children, the shape EN-MVZ2GQPWX1P7 set) names the work, `depends_on` and the hand-out rule order it, and
`orbit dispatch --headless` runs each task (docs/OPS-MENU.md, "Headless dispatch": pull, guard, worktree, brief,
detached launch). The loop itself makes no model call. Programs stay available while the drain is trialled;
T-MW1M7LVN3VRQ compares the two and decides.

Why this and not an adapted program. The brainstorm's reading of the records (uncontrolled, so a hypothesis): the
larger programs landed 0.6 to 2.2 units per hour against 2.3 for two days of headless dispatch, while a unit inside
a program took no longer than a dispatched task (median 45 against 43 minutes). Programs ran one lane, two at most
under the grant, behind stage barriers, one per project, from a plan frozen at stage start (docs/PROGRAM.md:295),
and 2026-10-27-1 needed an operator re-plan after 11 hours. The drain reads the backlog fresh at every pick and runs
as many tasks as the operator allows. What it gives up: the lane surface check, mid-run stage reports, re-planning,
boundary sessions.

What the loop must have (Socrates on the note, accepted): explicit membership shared with T-MW01MM8NMOZQ's
delivery map; a recorded grant, because AGENTS.md keeps dispatch the operator's; restart-safe attempt tracking in
its own state folder, not only the backlog; landed distinguished from blocked and from failed; a bounded fold-in;
a CI-capacity signal beside the machine's, because `checkLoad` reads this machine only (ops/load.mjs:340).

Fold-in is a schema touch: `originOf` (ops/backlog_cli.mjs:433) stamps `{ by: agent, program?, run, unit }` only
inside a chain run and `{ by: operator }` otherwise, so `ORIGIN_SHAPE` (:399) gains the drain origin. A task minted
by a drain agent is visible to the loop only once its PR lands (the agent commits it with its assigned work, yolo
rule 5), so the report shows it as pending until then. A member that gains a dependency on an out-of-scope task is
reported blocked: the loop never waits on work it cannot start.

Selection each tick, in order: list the backlog fresh; keep the scope (members plus drain-origin tasks); apply the
hand-out rule (open, not BLOCKED or DEFERRED, not operator-owned, every dependency DONE, not held by a live agent,
worktree or open PR); drop tasks this drain tried twice; order most-unblocking first (`orbit backlog unblockers`),
then mint order; start up to workers minus live, holding while load or CI refuses. File-disjoint picking is out of
scope for this cut (task files name no paths); the comparison task counts DIRTY merges instead.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): an unattended drain must survive; work through a set of tasks while the operator is away, starting each next task without them.
- Operator decision (2026-11-04): keep spend and time logs, along with reports and metrics, to inform Einstein, ongoing learning and meta-harness work. Keep the evidence; do not assume hard caps survive: "Often the caps are arbitrary and disrupt work for no good reason."
- Operator decision (2026-11-04): "moving base" means PRs going behind or dirty against `main` while several agents land at once, needing a merge of `main` before landing. Consequence: it is the cost of parallel landing, not a program defect; programs avoid it by running nearly serially, and any faster design inherits it.
- Operator decision (2026-11-04): "moving base" also means the plan becoming stale. A loop that picks from the live backlog at each dispatch carries no plan to go stale.
- Operator decision (2026-11-04): replace programs with a drain loop over the backlog.
- Operator decision (2026-11-04): scope folds in mints that come from within the loop. "If the agent is working on an existing task ... and mints a new task which is a separate scope of work ... but that task needs to be done first before the child task can be done, we don't want it falling outside the drain or the umbrella because then the loop will hang. At the same time, we probably don't want endless incoming of random tasks unrelated to the broader work."

Tests that prove it: the three test files above, built on tests/helpers/ops-fixture.mjs with a temporary HOME,
`withoutOrbitEnv`, a scratch git repository with a fixture backlog (an EN- initiative, children with dependencies,
one operator-owned, one BLOCKED), a stub dispatch executable on PATH that records its calls and writes the run
folder shape ops/dispatch_headless.mjs documents (run.json, exit.json, final.md, evidence.json), and a stub gh;
assert printed JSON, exit codes and the files written, never a stub's call count alone. Failure modes: no grant,
an unknown initiative, a delivery map naming a member in neither folder, a kill mid-tick followed by resume.

Agent decision (2026-11-05, yolo): carry the p15-drain plan's added terms into this task's criteria for manual dispatch. Why: program 2026-11-04-1 ended on its wall clock before this stage started, and the operator chose to dispatch the remaining tasks by hand, so a dispatched agent reads this file and not the plan. Alternatives: point the task at batches/p15-drain/PLAN.md (rejected: a prose pointer has no check and is easy to miss); start a new program for two tasks (rejected: the operator chose dispatch).

Agent decision (2026-11-05, yolo): the drain's id is its initiative's id in lower case. Why: "a rerun of the same command resumes" then needs nothing remembered, and one folder holds one initiative's attempt count. Alternatives: a dated id per start with `--resume <id>` (rejected: the operator would have to keep the id to resume); a counter per initiative (rejected: two folders for one initiative split the attempts, so a task could be tried four times).
Agent decision (2026-11-05, yolo): the loop crosses a process boundary for the dispatch and for the load (`orbit dispatch ... --headless`, `orbit load check --json`, through the `orbit` on PATH with this checkout's as the fallback). Why: the task asks for a stub on PATH at the process boundary, and `orbit load check` is `checkLoad` with its history sample kept. Alternatives: import `readLoad` and `checkLoad` (rejected: the tests would need a seam in the loop to hand it a machine reading); name the dispatch executable in an environment variable (rejected: a test-only switch in the loop that also changes what runs).
Agent decision (2026-11-05, yolo): the grant is named in the project's Orbit config (`drain.grant.file`, `drain.grant.terms.atMost.workers`, and `drain.note` for the note every dispatch carries). Why: Orbit names no project's paths, and the standing and program grants are configured the same way. Alternatives: read batches/DRAIN-GRANT.md by a fixed path (rejected: only Orbit's own backlog has that file); put it under `chain` (rejected: a drain is not a chain run and reads none of the chain's config).
Agent decision (2026-11-05, yolo): a failed task's route is written into the report with the command that records it, and the loop edits no task file; EN-MW2XCCKPU29S is minted for landing it. Why: the loop commits nothing and the recorded grant gives it no pull request of its own. Alternatives: edit the task file in the failed task's worktree (rejected: an uncommitted edit lands nowhere); open a routes pull request from the loop now (rejected: wider than the grant recorded on 2026-11-04, and nobody watches its checks).
Agent decision (2026-11-05, yolo): an open pull request is waited on for 90 minutes after its run ended, then the task is reported blocked with `open_pull_request`. Why: a red or conflicted pull request never lands by itself, and the loop must end. Alternatives: wait without a bound (rejected: the loop would hang on work it cannot start); judge by the pull request's check state (rejected: a green pull request that is behind or dirty hangs the same way, and it adds a second gh reading to get wrong).
Agent decision (2026-11-05, yolo): a dispatch that refuses is not an attempt; the task is tried again on later ticks and blocked with `dispatch_refused` after three refusals in a row. Why: a refusal is often transient (a live scan that failed, a dirty main checkout), and counting it would fail a task no agent ever worked on. Alternatives: count it as an attempt (rejected: two transient refusals would route a task untouched); retry without a bound (rejected: the loop would never end on a task a live agent holds).
Agent decision (2026-11-05, yolo): the request table gains a fourth operation, "Drain an initiative", through plugin/lib/operations.mjs. Why: the table is rendered from that list and a test refuses a hand-written row. Alternatives: name the drain only in the flows table (rejected: AC4 names the request table); a row added by hand between the markers (rejected: tests/operations-list.test.mjs compares the table with the rendering).
Agent decision (2026-11-05, yolo): the command also takes `--check` and `--json`. Why: `--check` shows what the next tick would launch and writes nothing, as the lifecycle commands' `--check` does, and `--json` is the printed JSON the tests and a caller read. Alternatives: no read-only form (rejected: the only way to see the selection would be to start launches); a separate `orbit drain status` verb (rejected: one more verb for the same reading).
