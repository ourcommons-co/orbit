<!-- The brainstorm note behind the program layer, copied from the ideas folder on 2026-10-07 so DO-MUW8WRA5FLE3 reads it at a stable path. Kept as written, except that the ideas folder's absolute path in the planning prompt is replaced by `<ideas>`. -->

# batch-planner-needs-IQ

Brainstorm with the operator, 2026-10-06, in the Orbit brainstorm sandbox at origin/main b8be109. Everything the operator raised is kept here, with what was verified in the repository (cited) separated from what is assumed.

## Idea

Started as "the BATCH planner needs IQ" and became: a **project-manager (PM) layer** above Orbit's batch machinery that a project can be handed to whole.

The operator's end state: Orbit runs in a project on YOLO mode, the PM runs delivery, and the operator only brainstorms and mints features (and answers product questions). The PM surveys the whole backlog once in-flight work has landed, ingests scope, acceptance criteria and the dependency map with a real understanding of the repository, and plans a pipeline that drains the READY set to zero. It plans the whole pipeline, dispatches batch runs to work through chunks, checks the status of each workstream, keeps the batch orchestrators (supervisors) in check, keeps everyone on the same goals, estimates effort and batch boundaries, predicts which code surfaces work will touch by thinking critically rather than only reading the dependency map, adapts when the backlog changes (new tasks, changed dependencies), can freeze impacted workstreams at an appropriate point and lead the re-plan, leads and collaborates with its team of agents as required, and is reachable and queryable by the operator (a log of its activity is nice, not required).

Today's planner (`chain/batch_plan_brief.mjs`) is a one-shot prose brief: survey, two or three candidate batches, one question, land a `PLAN.md`, start the run. It plans one batch, knows of other runs only through a pre-flight warning, and never looks again.

### Agreed direction

1. **Not resident, not standalone: a program layer in the repo**, the same shape as a run one level up. A committed program file of stages (each stage one or more batch plans that may run concurrently because their code surfaces do not overlap), a program state dir with an event log, a `program status/next` command computed from the run dirs, and a program brief that a session re-enters at boundaries to re-plan. Oversight is code; the model runs at boundaries. Every Orbit agent is a brief, a thin command and a state dir, configurable per project (`docs/CONFIG.md` `commands.*`, `chain.briefs.*`); a standalone AI breaks "Keep Orbit general" (AGENTS.md) and cannot be adopted by other projects or tested like `run.mjs supervise --dry-run`.
2. **Design for parallel lanes partitioned by code surface from day one; ship stage 1 with one lane**, add lanes once the surface map proves itself. "Fastest, most effective" means parallel eventually.
3. **Adaptation at boundaries.** The PM re-reads the backlog, dependency map and every run's cursor whenever it is re-entered: a run ends (`plan-complete`, `stop-file`, `launch-failed`, `second-crash`, docs/BATCH.md §7), a run drops tasks at fire time, a `unit-end` lists `found` or `routed` work (`chain/briefs/AGENT.md` l.81), a mint PR lands. A new task minted mid-unit is picked up at the next boundary; lag of at most one unit, accepted.
4. **Flow control through existing primitives.** `STOP` in a run dir stops it at the next unit boundary (docs/BATCH.md §4 step 4, §7); a later run resumes the same plan with `--first-unit` (§3.3); together that is "pause". A run's plan is frozen in `run.json` `plan_snapshot` (§5), so re-planning never edits a live run: it stops one and starts another. **No mid-unit pause**: a unit is one branch and one PR, and `kill <pid>` is the supervisor's crash-recovery path, not a control. The PM stopping a run is new authority and needs its own grant line.
5. **Complete handoff moves these decisions from the operator to the PM** (today's decision points, verified): the plan pick (the planner's one AskUserQuestion is the operator's approval, `chain/batch_plan_brief.mjs`) → approved by the program's grant inside its terms; drops at fire time (`start` asks or takes `--yes-drops`; no terminal = no, `chain/start.mjs` header) → `--yes-drops`, re-plan the dropped tasks; found work (`authorisation.mint: none` routes it to the operator, `batches/STANDING-GRANT.md`; `unattended` lets agents mint, docs/BATCH.md §3) → `unattended` with a brake, or the PM mints at boundaries from the `found` lists; STOP/resume (§5: "the operator") → the PM's, at boundaries. **Stays the operator's**: product questions (below), and anything outside the grant terms (budget, unit cap, wall clock, production).
6. **Escalation rule (operator):** as few dev-ops items raised to the operator as possible. Flow and tooling faults are fixed at code level so they are not thrown, or the PM has a **playbook** for them. What reaches the operator is **product**: spec Q&A so the right thing is built, major changes to functionality, anything a PM's client would want to be consulted on. Today `stream: needs_operator` (`AGENT.md` l.64) does not distinguish product from ops; the routed task needs a reason class (schema-adjacent: backlog CLI lint, `rowOf`, the docs/CONFIG.md contract that other projects' adapters follow).
7. **Change handling ("the huddle").** The operator's gut feel: when the backlog changes under live work, freeze the impacted workstreams at an appropriate point, gather handoffs from the impacted orchestrators, hold a short huddle where the agents collaborate on solutions, next steps led by the PM. The operator does not need to be in it or see it; "huddle" is a shorthand, not a request for anthropomorphised agents. The operator's pushback on "the PM just reads the cursors": a handoff cannot hold everything, it covers the last unit not the live one, and it is technical context the PM does not share, so the PM must be able to ask the orchestrators (senior devs) and impacted agents questions and get answers by whatever means suits the agents. Established practice this borrows from (from general knowledge; the sandbox has no network): change control and re-baselining (assess impact, freeze at a safe point, new baseline, never edit the live one, which `plan_snapshot` already enforces); Scrum's rule that scope changes only at the sprint boundary (unit = sprint); Kanban WIP limits (lane count); Shape Up's fixed appetite (budget and unit cap as the appetite, scope flexes). The operator asked for a proper investigation of frontier PM practice for AI-led software engineering, and of the old ways.
8. **How the PM talks to its team.** Three sources, by cost:
   - (a) **Live artefacts no one is asked for**: the agent's stdout log `agent-<n>-<session>.log` (docs/BATCH.md §5), the branch's commits, and the PR description the unit brief has the agent write as it goes (`chain/briefs/BACKLOG-UNIT.md` step 2). These answer "what is the lane doing now" today.
   - (b) **The agent's own session.** Agents run as `claude -p --session-id <fixed id>` (`chain/launch-agent.sh` l.95), so the engineer's full context survives in the transcript. After a unit boundary the PM can put a question to that session (`claude -p --resume <session> "<question>"`; **to verify** the flag on the installed Claude Code) and get an answer with all the context, with no agent kept alive. Never while the agent runs: two writers on one session is a shared-state clash.
   - (c) **Live Q&A with a supervisor**, an interactive `claude` session in a tab (`chain/start.mjs` step 5) polling `run next --wait 10`. The harness has cross-session messaging (this session's ListAgents/SendMessage tools list "other local Claude sessions on this machine"); whether a supervisor mid-`--wait` receives and acts on a message is **unverified**.
   - **A typed protocol, not a chat**, whatever the transport: `question`/`answer`, `freeze` (STOP at boundary with a reason the handover must address), `decision` (the PM's ruling, written into the next handover). Only the PM initiates; supervisors answer; every message is a run-log event with a timeout. That is the deterministic routing and the loop guard. First transport: the run dir (one more action `run next` can return, beside `launch` and `recover`). Later transports behind the same events: Claude Code cross-session messaging, Claude Code agent teams (experimental, https://code.claude.com/docs/en/agent-teams), the A2A protocol (Google/IBM). The operator's requirements for any transport: unified open protocols, deterministic routing, no loops, no shared-state clashes; the PM can lead and collaborate with some or all of its team as required.
   - The operator accepted this reshaping in principle; the first-version question (resume-session + run-dir protocol, with the other transports as a research task) was put and the operator moved to wrap up without objecting.

## Who it is for

The operator running one or more projects on Orbit who wants to hand delivery over entirely: brainstorm, mint, answer product questions, and let the PM plan, dispatch, oversee and re-plan. Secondary: any project adopting Orbit, since the PM is a brief and commands in the repo like the supervisor, configured per project.

## Verdict

**Ready for research and design, not for building.** The direction is agreed and the plumbing it stands on exists (runs, supervisor, cursor/handover, STOP, pre-flight, dependency and blocker maps, standing grant). Three prerequisites must land before any pipeline runs more than one stage: the in-plan dependency drop in `ready.mjs`, per-unit cost in the run log, and the product/ops reason class on routed tasks. The operator chose to hand the work to a dedicated planning session (prompt at the end of this note) rather than mint here; **no task was minted in this session**. The planning session mints: an `RS-` research task first, then the design.

## What already exists

- `chain/batch_plan_brief.mjs`: the planner, prose only. Rules it carries: a unit is usually one task; independent low-risk first; overlapping files after; tooling-the-run-uses last; leave out BLOCKED, operator-owned, PR-held tasks; one AskUserQuestion with 2-3 candidates and a cost upper bound (unit count × budget per agent). Nothing computes any of this.
- `chain/plan-check.mjs`: validates plan shape and standing-grant terms (docs/BATCH.md §3). No order, dependency or overlap checks.
- `chain/ready.mjs` + `chain/start.mjs`: fire-time pre-flight. **Bug/contradiction:** it DROPs any plan task whose `depends_on` is not DONE at fire time (`ready.mjs` ~l.241-262, `handOut(..., statusOf)`), so a plan that correctly orders a dependent unit after its dependency loses it anyway. Verified: `batches/backlog-polish/CURSOR.md` "Left out at fire time: T-MUVZAARE8429 (unit 4, waits on T-MUVZAAOTUCQ5)". The planner brief says to order dependents later; the pre-flight makes that pointless. Any multi-stage pipeline needs this fixed (in-plan dependency counts as satisfiable, or stages are the unit of dependency).
- The pre-flight only **warns** on a live run beside the new one (`W("live-run", ...)`, `ready.mjs`), dirty worktrees and stale rows; it does not partition by surface.
- Run state and queries: `orbit chain run status/next/log`, the run log contract (docs/BATCH.md §5, §8), `supervise --dry-run` for tests. The supervisor (`chain/briefs/SUPERVISOR.md`) launches agents one at a time, acts only on `run next`, never does unit work: the template for the PM one level up.
- Live artefacts: agent stdout log, PR-description-as-you-go, cursors and handover files. Agents are `claude -p --session-id` (`chain/launch-agent.sh`), supervisor an interactive `claude` in a Ghostty tab (`start.mjs`), model configurable (`engine.model`, `chain.supervisorModel`), reviewer can be Codex (`ops/review_once.mjs --reviewer codex`).
- Grant: `batches/STANDING-GRANT.md` with terms pinned in `.orbit/config.json` (`chain.standingGrant.terms`): `merge: coordinator`, `mint: none`, `migrations: none`, budget ≤ 50/agent, unit cap ≤ 10, wall clock ≤ 24 h. Nothing says what a program may do to runs.
- Backlog data: points on every task; `backlog_cli.mjs blockers --json`, `map` (T-MUV5KYG5H3L3); kind templates and required `covers` (T-MUV5TF88XFS5) make ACs well-formed; `type` codes (T-MUV5SC56O328). **No actuals**: the run log records `budget_usd` on `agent-launched` (`chain/run.mjs:68`) and never what a unit cost or how many tokens it used. Estimation has no feedback data today.
- Run history (`batches/*/PLAN.md`, `CURSOR.md`, git log): backlog-features (2026-10-05) 7 units, stopped after 3 on a red `main`, re-planned as backlog-review (4 units, all done); backlog-polish (2026-10-06) planned 4, dropped 1 at fire time, then ended at once with `launch-failed` because the main checkout was off `main` (memory `main-checkout-stays-on-main`). None of these was a planning fault; all are health/pre-flight concerns.
- Tests: `tests/batch-briefs.test.mjs` pins the planner brief's text only.

## Risks and concerns for the research agents to explore and plan around

Cost and latency
- **Text volume.** Multi-agent chains generate vast volumes of text. The infrastructure should use cache-aware routing, automatic prefix caching and anything else available to cut end-to-end latency and operating cost (operator's requirement). Concretely: keep every brief, grant, plan and program file as a stable prefix that changes rarely and sits first in context; put volatile state (cursor, run log tail) last; reuse sessions (`--resume`) instead of re-reading; measure cache hit rate per launch.
- **Model tiering.** Status, polling and health checks are code, never a model. Re-planning uses the strong model; routine boundary bookkeeping could use a cheaper one. Decide per message type in the protocol.
- **Re-plan churn.** A PM re-entered at every boundary that re-plans everything each time burns tokens and destabilises lanes. Needs hysteresis: re-plan only stages that have not started, only when the change touches them, with a minimum stage size.
- **Idle cost.** When nothing is READY the program must cost nothing (no polling session).

Loops and runaway behaviour
- **Found-work feedback loop.** `mint: unattended` + a PM that schedules everything READY: agents find work → tasks → PM schedules → more found work. Brake: a cap on unattended mints per run or program, and/or found work stays un-planned until a brainstorm or `/unblock` touches it.
- **Message loops.** Only the PM initiates; answers never trigger questions automatically; every message has a timeout and a log event; a stage has a maximum number of freeze/re-plan cycles before it routes to the operator.
- **Retry storms** on health blocks (red base, CI flake): bounded retries with backoff, then route as ops-blocked.

Shared state and concurrency
- **Parallel lanes on one surface**: rebase storms, lint/format fights, CI queue contention. Needs a surface map per task (predicted files/modules) and a rule that two lanes never share a surface in one stage; measure predicted vs actual touched files from each unit's PR to improve the predictor.
- **The main checkout is a single writer** (`_main_sync`, launch-agent's fast-forward rule): every lane's agent launches from it. Parallel runs today all go through it; verify it is safe under concurrency or give the program its own launch checkouts.
- **One session, one writer**: never resume an agent's or supervisor's session while it is live.
- **Run-tooling changes** (backlog CLI, chain engine, briefs) reach the next agent on the freshly pulled base (`BACKLOG-UNIT.md` Traps). In a parallel program such a unit must be its own stage with nothing beside it.
- **GitHub API rate limits** with many lanes polling `gh`; the TOKENS view caches `gh` 60 s already, reuse that pattern.

Authority and safety
- **New grant lines**: a program grant saying what the PM may do (start runs from landed plans, STOP at boundary, `--yes-drops`, mint with a brake) and may never do (kill, edit a live run dir, touch the installed copy, production, force push). Program-wide budget and wall-clock caps, not only per agent.
- **YOLO blast radius**: agents already run `--dangerously-skip-permissions`; a PM that can start many runs multiplies it. Per-project kill switch (a program `STOP`), and a dry-run mode for the program like `supervise --dry-run`.
- **Prompt injection through the backlog**: task bodies, cursors and `found` lists are written by agents and read by the PM as instructions-adjacent text. The PM's brief must treat them as data; the protocol's typed messages help here.
- **Vendor lock**: Claude-only transports (agent teams, cross-session messaging) versus Orbit's configurable engine and Codex reviewer. Keep the protocol in the run log; transports pluggable.

Planning quality
- **Estimation without actuals**: land per-unit cost and token counts in the run log (`unit-end` or `summary`) before any estimator; then compare points, predicted surfaces and actual cost per unit.
- **Spec quality is upstream of the PM**: kind templates and `covers` exist; the PM should refuse or route a task whose ACs lack checks rather than guess.
- **Product questions block only their lane**: when the PM routes a product question to the operator, the other lanes continue; the operator's latency must not stall the program.
- **In-plan dependency drop** (`ready.mjs`): prerequisite fix.
- **Health playbook**: red base, off-base or dirty main checkout, stranded worktrees, CI flakes, hung agents (`hang_minutes`), `ack-timeout`. Each a playbook entry with a bounded automatic response; every new block the PM meets becomes a playbook candidate. Target: zero dev-ops escalations.

Observability and trust
- **Program log**: the same event-log pattern as runs, so every decision (freeze, re-plan, mint, route) is auditable after the fact even if the operator rarely reads it; a `program status` Ops row.
- **Context exhaustion on re-entry**: the program state the PM reads must stay compact (a cursor for the program, like a run's), or the PM hits the same handover-at-60% problem agents have.
- **Multi-project**: one PM per project (config in `.orbit/config.json`) rather than one across projects; the operator wants it in several projects.
- **Testing**: the program needs a dry-run against stub runs (like `dry-agent.mjs`) so the planner and protocol are tested without a model or network.

## Related task ids

- T-MUVYS2RONGP4 (archived, DONE): chain test isolation; found by a run; shows run-environment faults the planner cannot see and the health playbook must.
- T-MUV5KYG5H3L3 (archived, DONE): blocker map (`backlog_cli.mjs blockers`, `map`), an input to the PM's dependency reading.
- T-MUV5SC56O328 (archived, DONE): type codes on ids; backlog shape by type, an input to planning.
- T-MUV5TF88XFS5 (archived, DONE, via backlog-review unit 4): kind templates and required `covers`; the spec-quality gate the PM relies on.
- T-MUVZAARE8429 (open, TODO): the unit backlog-polish lost at fire time to the in-plan dependency drop; also AC progress marks, a live-lane status signal the PM could read.
- T-MUW1GN5X4RIQ (open, TODO): blocker map rendering; adjacent.
- NF-MUW3YPSJPFTT (open, TODO): generic REFRESH; the PM would call it at boundaries to clear stale rows (the pre-flight warns on them).
- T-MUVZ3RZRJP6W (open in list, landed in PR #40): installed-copy-behind warning; part of the health picture.
- No task yet for the program/PM layer, the `ready.mjs` dependency drop, per-unit cost in the run log, or the product/ops reason class. The planning session mints them.

## Open questions

- Transport for live supervisor Q&A: run-dir action first; whether Claude Code cross-session messaging reaches a supervisor mid-`--wait`; whether agent teams or A2A earn a place. Research task decides; operator confirms.
- Does `claude -p --resume <session-id>` work on the installed Claude Code for a finished `-p` session, and what does it cost in cache terms. Verify first.
- Stage boundary for concurrency: how a stage is cut (surface map granularity: file, directory, module) and how predicted surfaces are checked against actual PR diffs. Research + design.
- The found-work brake: cap per run, or hold until seen. Operator decides.
- The product/ops reason class on routed tasks: field name and values in the backlog contract (schema-adjacent). Design proposes, operator decides.
- What the program grant permits, in full. Operator decides.
- Whether the in-plan dependency drop is fixed in `ready.mjs` (dependency inside the same plan is satisfiable) or by making stages the unit of dependency. Design decides.
- Fresh sources on AI-led software PM practice (this sandbox had no network): part of the research task.

## Second opinion

none

## Prompt for the planning session

See the operator's copy in the brainstorm transcript; the same text is kept here for anyone who missed it.

> You are planning the **program layer** for Orbit: a project-manager (PM) agent that a project is handed to whole, which plans a pipeline of batch runs to drain the READY backlog, dispatches and oversees them through Orbit's existing chain plumbing, re-plans at boundaries, and escalates only product questions to the operator. Read `<ideas>/2026-10-06-batch-planner-needs-iq.md` first and whole: it holds the agreed direction, every point the operator raised, what already exists (with file citations), the risks to plan around, and the open questions. Treat its "Agreed direction" as decided unless you find a verified fact that contradicts it; then say so and stop for the operator. Then read docs/BATCH.md, docs/CONFIG.md, chain/briefs/*.md, chain/batch_plan_brief.mjs, chain/ready.mjs, chain/start.mjs, chain/run.mjs, batches/STANDING-GRANT.md and the three plans and cursors under batches/. Work in two parts, one question to the operator at a time, and mint on Orbit's backlog (`ops/backlog_cli.mjs new --type ...`, kind templates apply) in a worktree, never on the main checkout. **Part 1, research (an `RS-` task or tasks):** frontier and classical project-management practice for AI-led engineering (change control, re-baselining, WIP limits, fixed appetite) applied to Orbit's unit/run/stage model; agent-to-agent transports (Claude Code cross-session messaging and agent teams, the A2A protocol, Orbit's run-dir events) against the operator's requirements: unified open protocols, deterministic routing, no loops, no shared-state clashes, vendor-pluggable; cache-aware routing and prefix caching for multi-agent chains, with a measurement plan; verify `claude -p --resume` on a finished agent session. **Part 2, design and prerequisites (tasks with acceptance criteria and check commands, `depends_on` set):** the `ready.mjs` in-plan dependency drop; per-unit cost and tokens in the run log; the product/ops reason class on routed tasks (schema-adjacent, flag it); the program file format and `program status/next`; the program brief; the typed message protocol (`question`/`answer`, `freeze`, `decision`) as run-log events; the program grant and its terms; the health playbook; a program dry-run for tests. Design for parallel lanes partitioned by code surface, ship stage 1 with one lane. Size by relative points, never time. Keep Orbit general: no project, person, home folder or secret in anything you write (tests/scan.test.mjs enforces it). Do not build; do not push, open PRs or merge unless the operator asks.

## Status, 2026-10-06 evening (the planning session)

Landed as PR #52 on `main`: four research tasks (RS-), three prerequisites, five plumbing tasks (slow check polling,
the usage-limit hold, launcher caps with clean-up via `wt clean`, the headroom probe, CI concurrency and merge-group
rules), a design-spec task (DO-MUW8WRA5FLE3) that waits on all twelve and gates the six design tasks behind
AR-MUW7E24G3OEG, and docs/PROGRAM.md as a skeleton with `[fill: ...]` markers the spec task resolves. The YOLO work
(PR #51) landed first and the tasks were reviewed against it: the found-work brake is a program-level cap on
`task-minted` (yolo grants `mint: unattended`), route classes are product, ops and irreversible mapped from yolo's
four ask tags, and worktree clean-up reuses `wt clean`.

Sequencing the operator chose: plumbing and prerequisites first as one batch (`program-plumbing`, eight units,
engine changes before brief changes); research dispatched from BACKLOG (PM practice and caching on Codex, the
resume spike and the transport research on Claude, transports after the spike); then the spec; then the PM design.
No PM code before the spec is approved.

Two deep-research reports sit beside this note in `reports/`: "Program manager agent team practices" (team
structure, collaboration, re-planning, oversight, measurement) and "Agent fleet resource and CI limits" (single-
device load, model throttling, CI overload, admission control), with their notes under `research_notes/`. Their
lane counts and thresholds are marked inferred; their firm rules are vendor caps and production formulas.
