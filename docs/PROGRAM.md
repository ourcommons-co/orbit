# PROGRAM: the program layer (design specification)

> **Retired (2026-11-05).** Programs are retired for new work by the
> [operator decision](research/drain-vs-program.md#decision). Use [the drain](DRAIN.md) for new initiatives.
> Existing records stay readable and the commands still run. The specification below remains a reference for
> those records and commands; retirement does not change the program grant or the standing grant.

[Documentation index](README.md)

Runs hold an `update` freeze for their life, as do live program commands and drains, including legacy
program workers. The supervisor and each detached worker group are protected before the activation
gate releases: automatic UPDATE refuses and names the freeze. A killed supervisor cannot release a
surviving worker's group; the freeze lapses when every non-zombie member exits. Unknown process state
keeps the freeze. Ended holder records remain in the local freeze audit/store but no longer block.
These freezes never cover `pull`; the launch lock serialises checkout synchronisation.

The lifetime helper's `boundary(callback)` releases the supervisor freeze and reacquires it under the
activation gate after the callback, including on failure. A drain may use this only after its workers
settle; the policy for when to yield belongs to T-MW1M7LR0RHTS. Until then drains hold for their whole
life and the existing long-block notice reports holds over 24 hours. An explicit UPDATE press retains
its existing override behaviour; stop the work first to avoid updating beneath it.

A program has **fixed scope**: it runs its planned tasks plus genuine blockers admitted on verified evidence
under EN-MV3G8PEKU47S, and nothing else. Operators may mint freely at any phase; operator mints are never
admitted mid-program. Agent follow-ups remain durable intake for the next program unless they block this plan.

## Glossary

Work is organised as **program → stages → lanes → units**.

| Term | Meaning |
|---|---|
| Program | The overall intended result, its ordered stages and shared limits. Its title and optional `outcome` explain what it is for. |
| Stage | A dependency boundary within the program, with a title and optional `outcome`. Its lanes can run beside each other; the next stage waits for it. |
| Lane | One plan file within a stage. A lane runs that plan's units in order and may need more than one batch run to finish. |
| Unit | One item in a lane's plan, usually one backlog task, implemented on its own branch and pull request. |
| Batch run | One supervised execution of a plan, potentially spanning several implementation agents. Run history shows those executions and their events. |

**Status: the specification the design tasks build to.** The skeleton was written on 2026-10-06 when the program
layer's tasks were minted; DO-MUW8WRA5FLE3 filled it in on 2026-10-07 from the seven research inputs under
docs/research/ and the twelve leaf pull requests that landed before it (section "Baseline"), and revised it three
times the same day after three independent reviews of pull request #77 (their findings are rows of
"Decisions"). The design tasks (AR-MUW7E24G3OEG and the five that wait on it) build to this document; where a
task body and this document differ, this document wins and the section "Decisions" says so. The pull request that
lands this document is the design review, and the operator's merge is the design approval. A row of "Decisions"
marked *open for the operator* is a value the operator sets when the task that records it is reviewed, not a gap
in the design; a row marked *deferred* is a research requirement version one declines, with the reason.

The program layer is a project manager a project is handed to whole: it plans a pipeline of batch runs
(docs/BATCH.md) within its fixed scope, dispatches and oversees them through the chain engine, re-plans at
boundaries, and escalates only product questions to the operator. It is the same shape as a run, one level up: a
committed program file, a state dir with an event log, commands that compute the next action, and a brief a session
re-enters at boundaries. Oversight is code; the model runs at boundaries. **Everything that must hold without a
model holds in code**: the kill switch, the budget, the park, the ordering of lanes, the caps, the drain and the
wake are read or performed by code (the member runs' own gates, `program next`, `program settle`, `program
boundary`, the waiter), never by a session that may not be running. **Every effect has a stable identity** (a
lease, an attempt, an episode, a slot, a discovery, a hold, an observation), so a repeated notification, a replayed
log or a second reader changes nothing, and a reader can tell a record of its own from another's.

## How to read this document

Each section says what fed it and which design task consumes it. A design task's agent reads its consuming
sections and builds to them. The inputs, all in the repository:

- [the brainstorm note](research/program-brainstorm.md) (docs/research/program-brainstorm.md, cited below as "the
  brainstorm note"): the agreed direction, every point the operator raised, the risks and the open questions;
- the planning session's two reports, [the team-practices report](research/program-report-team-practices.md)
  (docs/research/program-report-team-practices.md) and [the resource report](research/program-report-resource-limits.md)
  (docs/research/program-report-resource-limits.md), with RS-MUW7E096YMB7's audit of them,
  [the PM-practice note](research/program-pm-practice.md) (docs/research/program-pm-practice.md, #56), whose
  [rules](research/program-pm-practice.md#rules) and [open points](research/program-pm-practice.md#open) win over
  the reports where they differ;
- [the transport research](research/program-transports.md) (docs/research/program-transports.md, RS-MUW7E0VR154Q,
  #69), [the resume spike](research/resume-finished-session.md) (docs/research/resume-finished-session.md,
  RS-MUW7DP91NJDN, #60) and [the caching research](research/program-caching.md) (docs/research/program-caching.md,
  RS-MUW7E1HTO828, #54);
- the program-plumbing run (batches/program-plumbing/CURSOR.md, #55, #58, #59, #62, #63, #67, #71 and #73), which
  landed the three prerequisites and the five plumbing tasks.

| Section | Fed by | Consumed by |
|---|---|---|
| Baseline | the pull requests merged since the skeleton's commit; the yolo design spec in docs/superpowers/specs | every design task |
| 1. What a project supplies | docs/CONFIG.md as it stands after the plumbing wave | AR-MUW7E24G3OEG, EN-MUW7E3Y4R4D2, NF-MUW7E2Q7RX8Y |
| 3. The program file | AR-MUW7E24G3OEG's body; the PM-practice note (lanes as WIP, limits as appetite, surfaces); the team-practices report (partition by dependency graph) | AR, EN-MUW7E3Y4R4D2 |
| 4. Program state and events | AR's body; EN-MUW7DO14XE9G (`usage`, `cost_usd`, `throttled` on `unit-end`); NF-MUW7E3BY1O7Q's events | AR, NF-MUW7E3BY1O7Q, CH-MUW7E55C9GJ5 |
| 5. Decisions of `program next` | AR's body; BF-MUW7DNER6ZD4 (the in-plan rule); EN-MUWD1DGMSJ59 (the usage-limit hold); NF-MUW7E4JRXVQT | AR, NF-MUW7E4JRXVQT, CH-MUW7E55C9GJ5 |
| 6. Admission and lanes | NF-MUWD1EPKOHSO (`orbit chain headroom`, its codes and thresholds); the resource report (controller, shedding order) as the PM-practice note audits it | AR, NF-MUW7E2Q7RX8Y, NF-MUW7E4JRXVQT |
| 7. The message protocol | the transport research "## Recommendation"; the resume spike "## Verdict"; the yolo ask and stop guards | NF-MUW7E3BY1O7Q, NF-MUW7E2Q7RX8Y |
| 8. The program brief and the boundary | the PM-practice note "## Rules"; EN-MUW7DON3DVAS (`route.class` and its three values); the yolo rules text; chain/start.mjs and chain/launch-agent.sh as they stand | NF-MUW7E2Q7RX8Y |
| 9. Authorisation | the PM-practice note (tolerances); EN-MUW7DON3DVAS; the yolo grant `orbit chain start` records; the operator's values | EN-MUW7E3Y4R4D2, NF-MUW7E2Q7RX8Y |
| 10. Health playbook | the pre-flight's codes, the start-time codes and the stop codes as they stand, `usage-limit` and `yolo-limits` included; NF-MUW7E4JRXVQT's body | NF-MUW7E4JRXVQT |
| 11. Cost, budget, metrics and caching | the caching research "## Changes" and "## Measurement plan"; the PM-practice note rules 6 and 11; EN-MUW7DO14XE9G; EN-MUWD1CUEOUW5 | AR, NF-MUW7E2Q7RX8Y, NF-MUW7E3BY1O7Q, a follow-up task on chain/launch-agent.sh |
| 12. Testing | CH-MUW7E55C9GJ5's body | CH-MUW7E55C9GJ5, AR |
| 13. Command surface | AR's, NF-MUW7E2Q7RX8Y's, NF-MUW7E3BY1O7Q's and CH-MUW7E55C9GJ5's bodies | every design task |

## Baseline

The design is made against the base branch as it stands when the specification is written, not against the
brainstorm's base. The skeleton was written at `origin/main` 11144f7 (pull request #51, yolo mode); this
specification is written at 874e617 (pull request #74). Between the brainstorm's base (b8be109) and the skeleton
these landed, and the design uses them:

- #51 yolo mode (design in docs/superpowers/specs/2026-10-06-yolo-mode-design.md, which wins over this list where
  they differ). A repository allows it with the `yolo` config block and a machine switches it on with `orbit yolo
  on`; `autonomy()` in plugin/lib/autonomy.mjs is the one resolver. In yolo: every launcher adds the bypass flags
  and the supervisor runs on `bypassPermissions`; `orbit chain start` records a yolo grant for a plan with no grant
  of its own (`merge: coordinator`, `mint: unattended`, migrations up to the repository's ceiling, production never),
  applies the standing grant's limits still (`yolo-limits` refuses a plan above them), agrees drops without asking
  and skips the smoke question; AskUserQuestion is refused except four tagged, capped cases (`access`,
  `irreversible`, `rule-clash`, `premise`; at most two per session) and always in a headless session, which routes
  the task instead; a Stop hook sends a prose question back once; the yolo rules text (`yoloRules`) tells agents to
  take the recommended option and record it as an agent decision, to mint found work without asking, to land with
  `gh pr merge --auto` where the base has required checks, and never to work in the main checkout or another
  session's worktree; worktrees are owned by git locks (`orbit:session=<id>@<pid>` admits the same id from any
  process, a successor with a new id in the same process, or any session once that process is gone;
  `orbit:launch=<ms>` reserves a launch, foreign reasons stay untouched). For an unprovable continuation the
  operator runs `! orbit wt claim <path>` inside the current Claude session, even for a clean worktree; it
  refuses a different live session/process and prints the holder. The current session's ancestor process record
  supplies its id and pid; missing or unreadable identity refuses recovery. A rule-bypass guard
  refuses the direct forms of hook skipping, protected-branch pushes, admin merges and other sessions' worktrees;
  hooks write a yolo event log per repository and `orbit yolo report` joins it with merged pull requests. Every
  brief carries a yolo pointer line that tests/yolo-briefs.test.mjs pins: a design task that edits a brief keeps it.
- #49 the blocker map rendered as a quadrant table and a top-down flow; `backlog_cli.mjs map --json` now gives
  `{ blockers, edges, cycles }` and `map --mermaid` a flowchart. The program brief reads the edges for task
  dependencies; code surfaces need a code dependency graph, which the backlog does not hold.
- #47 criterion marks: `backlog_cli.mjs ac <id> <AC-id>` sets `done: true` in the agent's worktree, rows carry
  `mark_with`, BACKLOG reads in-flight marks from local worktrees, and chain/briefs/BACKLOG-UNIT.md step 6 tells a
  unit agent to mark as it goes. A live-lane progress signal the program can read without asking.
- #43 the generic REFRESH, `ops/backlog_refresh.mjs`, with Orbit's own config setting `commands.refresh` and
  `commands.refreshSummary`. The playbook's `refresh` response has a command to run on the built-in backlog.
- #42 and #50: `backlog_cli.mjs kind <id> <kind>` retrofits a task to its template, `kind --untagged` lists the
  ones that fail the kind lint, and `orbit update` warns on them. The brief's spec-quality gate can name a fix.
- #48 the TOKENS preview; #44 the BACKLOG preview and full view; #41 dispatched TODO tasks show in flight; #45 and
  #46 the Ops layer's stale-config stamp and the backlog-polish cursor close-out, whose lesson the brief keeps:
  before starting a run, check that none of its tasks is dispatched or held elsewhere (run r2 lost its only unit to
  a task landed in parallel and ended `external`).
- The chain engine otherwise: chain/launch-agent.sh exports `ORBIT_HEADLESS=1`; chain/briefs/AGENT.md's landing
  step adds the `--auto` merge path and the worktree unlock before removal; chain/ready.mjs carries the standing
  grant's limit problems separately; chain/plan-check.mjs exports them.

### Merged since the skeleton

Every pull request merged after 11144f7 that touches chain/, ops/backlog_cli.mjs, ops/backlog_view.mjs, the
briefs, docs/CONFIG.md, plugin/lib or plugin/hooks, with what it changes for the design (the twelve leaf pull
requests are in the next list; #52 minted the tasks and #53 the plumbing plan):

- #57 MINT passes `--type` and its code as two words. No design effect.
- #64 (BF-MUWJ8MNPA9UI) ops/batch_claims.mjs: the BACKLOG live scan reads the live batch runs and records the tasks
  their unended units will take, so such a task shows in flight (`🧩 batch <batch> unit <n>`) and the dispatch
  guard refuses a second agent on it. chain/run.mjs exports `runIsLive` and `unitsEnded` for it. The program's
  "no plan task dispatched or held elsewhere" check (section 8) reads the same claims, and a program's own lanes
  are the runs this scan sees.
- #65 and #66 the YOLO row on the Ops menu and `yolo: { "migrations": "none" }` in Orbit's own config: yolo can be
  switched on for Orbit's own repository, so the program's first runs here are yolo runs under the yolo grant.
- #70 `blockerMap` states are the lenses' words: `ready`, `blocked`, `flight` or `cycle`, with `statusOf` passed
  in; docs/CONFIG.md and ops/backlog_cli.mjs `map` follow. The brief's survey reads those states.
- #72 the dispatch guard refuses a second agent in a live run's worktree whether or not an agent is in it. A
  program never has to guard against a BACKLOG dispatch into its lane's worktree.
- #75 a Claude dispatch that fails to start releases its `orbit:launch=<ms>` reservation at once. A boundary
  launch that fails leaves no held worktree behind either, by the same rule.

### The twelve leaf pull requests

What each landed, by its final names; the specification cites these names, not the ones the task bodies predicted.

- #54 RS-MUW7E1HTO828, docs/research/program-caching.md: the prefix-cache rules for Anthropic, OpenAI and Claude
  Code; an account of Orbit's actual handover prefix and reading order (read_first → plan → unit brief → cursor →
  agent brief → authorisation); proposed edits to chain/run.mjs `renderHandover` and `readingList`, chain/start.mjs
  and the briefs; the per-message model-selection table for the protocol; and the measurement plan (token hit rate
  from `unit-end.usage`, the saving formula, baseline A and targets for B).
- #55 CH-MUWD1FBW2C4T, .github/workflows/test.yml: a `concurrency` group keyed on workflow and ref with
  `cancel-in-progress` off for merge-group runs, a `merge_group` trigger, no `paths` filter (job-level `if:`
  instead). Configure **`ci-ok`** as the required status check in the base branch ruleset before enabling the
  merge queue. It aggregates scope, backlog lint and every test matrix entry, including failures and cancellations.
  A backlog-only change also reports `ci-ok`; the base-verdict reader still walks back to functional evidence.
  A push to a branch cancels the run in progress there; a merge queue, once enabled, runs the same
  checks. CH-MV7HZZSETTUQ (2026-10-14) keyed the group per commit on `main`, so a merge keeps its own run and never
  queues behind the previous merge's, and let the `scope` job classify a push to `main` by the merge commit's
  first-parent diff, so a backlog-only merge runs the lint alone (docs/BATCH.md, "CI concurrency budget").
- #56 RS-MUW7E096YMB7, docs/research/program-pm-practice.md: the audit of the two reports, the fourteen design
  rules and the open calibration points (hysteresis accounting, authority values, boundary races, surface
  prediction, measurement instead of borrowed constants).
- #58 BF-MUW7DNER6ZD4, chain/ready.mjs `judge`: a plan task whose only unmet dependencies are tasks of the same
  plan in earlier units, none dropped, is kept with one `in-plan-dependency` WARN naming the unit it waits on; a
  dependency in the same or a later unit, outside the plan and not DONE, or whose own unit was dropped is still a
  drop with the detail saying which. chain/start.mjs writes the kept dependencies into the first handover;
  chain/briefs/AGENT.md section 2 step 3 drops a task whose dependency is still not DONE at refresh and names it in
  the cursor. The in-plan rule is what lets a stage plan order dependent units.
- #59 EN-MUW7DO14XE9G, chain/usage.mjs and chain/prices.json: `orbit chain usage --session <id> [--log <agent
  log>] [--json]` gives a session's cumulative `tokens` (`input`, `cache_creation`, `cache_read`, `output`), its last
  `model`, `cost_usd` (null for a model the table lacks, or fast mode) and `throttled` (the CLI's 429 retry lines in
  the whole agent log, so cumulative per session too). `unit-end` takes optional `usage`, `cost_usd` and
  `throttled`; `summary` totals `usage` and `cost_usd` over each session's last `unit-end` (`usageTotals` in
  chain/run.mjs; `cost_usd` null when any session's is, and `{}` when no session logged a figure). `run.mjs status`
  prints the cost so far. chain/briefs/AGENT.md section 3 step 7 runs the command before `unit-end`. A unit's own
  share is the difference between a session's consecutive `unit-end` lines. A launch whose session logged no
  `unit-end` (a crash before the first unit ended), and a session's spend after its last `unit-end`, are invisible
  to these totals: section 11 says how the program counts them.
- #60 RS-MUW7DP91NJDN, docs/research/resume-finished-session.md: `claude -p --resume <id> --fork-session
  [--session-id <new>]` continues a finished print-mode session with its whole transcript; it must fork (a plain
  resume appends to the agent's transcript); the question costs about $0.006 warm (one-hour cache) and $0.065 cold
  on a 25k-token sonnet context; `total_cost_usd` and `--max-budget-usd` count the inherited transcript; SessionStart
  hooks run again under the fork's id.
- #62 EN-MUWD1DGMSJ59, chain/usage-limit.mjs: `usageLimitIn(text)` recognises the installed CLI's spent-allowance
  messages (a pinned pattern table with fixture lines; a 429 the CLI retries itself is not a hit) and the reset
  time. `run.mjs next` ends a crashed agent's run with `usage-limit: resets <ISO time or unknown>` (a standard stop
  code) and writes `<runs>/HOLD` (`{ until, reason, run_id }`) from the decision's `hold_until` and `hold_reason`;
  while HOLD's `until` is ahead, `decide` answers `wait` with `hold_until`, `hold_reason` and `held_by` instead of
  any launch or recovery, for every run, and `run.mjs preflight` exits 4. A live agent is not parked by HOLD:
  `decide` reads it only where it would launch, and the agent's unit gate (`boundary`) does not read it, so a
  running agent carries on until its own requests meet the limit. `next` writes HOLD whenever an `end` reason
  starts with `usage-limit`, including an agent's logged `stop` with that code, in which case the decision carries
  no `hold_until` and HOLD would be written with `until: null`: section 5.1 says what changes. A spend cap has
  `until: null` and holds until the operator removes the file. chain/briefs/SUPERVISOR.md section 2 ends the
  session on it rather than polling through the hold.
- #63 EN-MUWD1E2YILKY, chain/launch-agent.sh and `chain.launch`: the launcher exports
  `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` (default 5) and `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` (default 1) and runs
  the agent under `ulimit -u` (default 2000), from `chain.launch: { subagents, subagentDepth, processes }`
  (plugin/lib/config.mjs validates it; `run.mjs preflight` prints it). `orbit wt clean [-n]` reaches the zsh `wt
  clean`, and chain/briefs/SUPERVISOR.md section 3 runs it at a run's end. No language-server memory ceiling is set,
  since Claude Code documents none.
- #67 NF-MUWD1EPKOHSO, chain/headroom.mjs: `orbit chain headroom [--json] [--cached] [--line [--compact]]` reads
  `memory` (macOS `kern.memorystatus_vm_pressure_level` 1, 2 or 4 and the reclaimable pages; Linux `MemAvailable`),
  `cpu_idle_pct`, `gpu` (busiest device utilisation, advisory), `processes` (count and `kern.maxprocperuid`), `github` (the core REST pool, through ops/tokens.mjs's
  sixty-second cache), `claude` and `codex` (plan windows, from the same account/local sources as TOKENS) and `ci` (queued and in-progress workflow runs,
  cached sixty seconds in chain/headroom.mjs itself: the one shared CI observer every reader uses; admission and the
  pane read it cached-only and treat a reading older than `CI_MAX_AGE`, ten minutes, as unknown), each `{ value:
  null, reason }` when unreadable, and the readings carry `at`, the time they were taken. `judgeHeadroom(readings,
  thresholds)` blocks on `headroom-memory` (level 4), `headroom-quota` (a window at its provider’s block threshold with its reset
  ahead), `headroom-processes` (at `processesBlockPct`) and `headroom-actions-budget` (a budget spent with usage stopped, unless `actionsBlock` is false), warns on `headroom-memory` (level 2), `headroom-cpu`,
  `headroom-gpu`, `headroom-github`, `headroom-quota` (at `claudeWarnPct` or `codexWarnPct`), `headroom-ci`, `headroom-actions-budget` (at `actionsWarnPct`; the one warning admission does not hold on) and `headroom-unknown` (never a block).
  Thresholds are `chain.headroom` over `DEFAULT_THRESHOLDS` (`claudeBlockPct` 100, `codexBlockPct` 100, `claudeWarnPct` 80, `codexWarnPct` 80,
  `processesBlockPct` 50, `cpuIdleWarnPct` 10, `gpuWarnPct` 90, `githubWarnPct` 20, `ciWarnRuns` 4, one under `macosConcurrency` unless set itself). chain/ready.mjs gathers the
  readings and `judge` adds the verdicts. The JSON also supplies `models.claude` and `models.codex` (each one's
  highest live window `pct` and `resets_at`) and `models.prefer`: the provider with the lower highest percentage
  when either reaches its warn threshold. Neither high, tied, or either unknown gives null; both high prefers
  the less-used provider. Warnings name the other provider when it has room. This advice steers new units and
  subagents, adds no block, and never gates on an agent's cost estimate. A vendor window at `claudeBlockPct` or `codexBlockPct` (default 100) with a future reset blocks its provider.
  Lane callers must use `judgeHeadroom(readings, thresholds, { provider: "claude" | "codex" })` or
  `orbit chain headroom --json --provider claude|codex`: quota warnings and blocks apply only
  to that execution provider. A lane below its own warn threshold receives `models.prefer: null` even when the
  other account is high. Unscoped JSON is an account overview, with each model verdict tagged `provider`;
  consumers must not apply those warnings to unrelated lanes or infer the lane provider from the orchestrator's
  model. `chain ready` and program admission select the lane plan’s `engine.provider` (default `claude`). Steering chooses new workers,
  never changes the orchestrator's model.
- #69 RS-MUW7E0VR154Q, docs/research/program-transports.md: the five candidates against the operator's five
  requirements; a paired measurement (a cross-session nudge did not interrupt a foreground `next --wait`, a
  question-aware poll returned within one interval); the recommendation (run dir every version, resume adapter for
  ended agents, messaging as an opt-in nudge only, A2A and MCP for real remote boundaries, agent teams out); the
  proposed field table for the four events; the A2A names borrowed.
- #71 EN-MUW7DON3DVAS, ops/backlog_cli.mjs and ops/backlog_view.mjs: a task may carry `route: { class, detail }`
  with `class` one of `product`, `ops`, `irreversible` (`ROUTE_CLASSES`); `backlog_cli.mjs route <id> <class>
  --detail "<why>"` sets it with `owner` the operator and `stream: needs_operator` in one locked write, `route <id>
  --undo` clears it; lint rejects a class outside the three and an empty detail, and accepts an older
  `needs_operator` row with no route; `rowOf` passes `route` through (null when absent, read as product). The "For
  me" lens groups irreversible, product, the other operator rows, then ops. chain/briefs/AGENT.md section 3 step 2
  and `yoloRules` rule 2 map the yolo tags onto the classes: `premise` and `rule-clash` to product, `access` to
  ops, `irreversible` to irreversible. `route` edits the task file in the checkout it is run in: on the built-in
  backlog a route lands through that checkout's pull request, as an agent's does today.
- #73 EN-MUWD1CUEOUW5: every checks watch Orbit tells a session to run is `gh pr checks <n> --watch --interval 60
  --fail-fast` (chain/briefs/AGENT.md, chain/batch_plan_brief.mjs, ops/backlog_mint_brief.mjs,
  plugin/commands/unblock.md, AGENTS.md, `yoloRules` rule 4, the rule guard's messages), and the agent brief allows
  two fix rounds after a red check, not three. An agent whose pull request is still red after two leaves it open
  and routes the task.

### How a run starts and ends today, as the program relies on it

- `orbit chain start` (chain/start.mjs) fast-forwards the main checkout (`syncMain`: blocks `main-dirty`,
  `main-not-base`, `main-diverged`), runs the pre-flight, initialises the run and records its grant, then opens the
  supervisor as an interactive `claude` in a Ghostty tab and **returns `fired: true` whether or not the tab
  opened** (outside Ghostty it prints the command to run by hand). The run is not live (`runIsLive`) until that
  supervisor logs `supervisor-start` and its PID is alive. `supervisor-stop`, a dead PID or the program's
  `run-ended` makes `runIsLive` false, even if the supervisor died without logging its stop.
  `start` takes `--first-unit` and `--yes-drops`.
- The pre-flight (chain/ready.mjs) runs the hand-out rule against the ledger as it stands, so a plan task whose
  dependency is in another plan and not yet DONE is a drop ("outside the plan"); only a dependency inside the same
  plan is kept (#58). Its adapter may add `<kind>-lock` warnings.
- Three paths fast-forward the main checkout, each on its own: `syncMain` in `start`, chain/launch-agent.sh before
  each agent, and the Ops dispatch's `_main_sync` in ops/agents.zsh. Two at once race on one `git` index. The
  launcher holds the agent's process until it has logged `agent-launched` (a tenth-second poll, at most thirty
  seconds) and releases it at once; its one-second sleep comes after the release. There is no stagger between
  launches today.
- `withLock` (plugin/lib/state.mjs) is a directory lock that waits about one second (forty tries of twenty-five
  milliseconds by default), never steals an abandoned lock, and releases when its callback returns: it suits a
  short synchronous critical section and nothing longer.
- An agent's session may run several units (chain/briefs/AGENT.md section 2; `boundary` returns `continue` while
  context allows), so a run's `unit-end` lines arrive mid-session. A handover ends the agent's session, and the
  supervisor launches its successor within the same run; the run ends when the supervisor logs `supervisor-stop`.
  Several agents, one after another, spend within one live run. With `authorisation.merge: none` the agent logs
  `unit-end` with `merge_sha: null` and stops with `operator: PR #<pr> waits for the operator's merge`: a unit can be
  executed and not yet integrated. chain/briefs/AGENT.md section 2 step 1 makes an agent finish an earlier open
  pull request of the run before starting the next unit, and section 2 step 3 lets it drop a task from its unit at
  refresh when a dependency is still not DONE: an accepted unit can leave a task of its plan unfinished.
- `run.mjs boundary` (the agent's gate) reads the run's STOP, the wall clock, the unit cap and the plan; `decide`
  (the supervisor's) reads the same plus `authorisation.md`, the handover, HOLD and the agent's process, and
  returns `end` with a logged `stop`'s reason and unit, nothing else. Neither reads anything above the run.
- chain/dry-agent.mjs logs `unit-end` with `closed: []`: a dry run changes no ledger.

## Runtime available in this change

`orbit chain program check|init|status|next|log|rebase|stop` implements the format, state and computed
choices below. `check` reads locally available `origin/<base>` objects to verify landed plans; it does not
fetch. `init` also requires the program file and the selected grant to match that base: the configured
`chain.programGrant` inside its terms, otherwise an adjacent `authorisation.md`. The program grant resolver
records its terms and hash and revalidates them on `rebase`. `next` uses the pure health playbook in
chain/playbook.mjs (section 10); the injectable responder remains available to tests. Member start refusals
are recorded even before run initialisation. `boundary`, `settle`, `wake` and `mint-slot` implement the boundary
lifecycle; `start --program` publishes a detached headless supervisor. The full program dry-run/readiness driver
remains the separately assigned testing task; `boundary --dry-run` launches a probe that records `program next`.

The filesystem wrapper is chain/program.mjs; chain/program-model.mjs owns the pure reducers and decision
table, and chain/program-events.mjs supplies the contract to the shared validator in chain/run.mjs.
The snapshot includes each lane's validated `plan_snapshot` and `plan_sha256`, so even a plan-body change
cannot alter a started stage. State also records `grant_limits`, the initial limits approved by the copied
grant; they survive narrower rebases and change only with a newly landed grant. `grant_source` is `project`
or `operator`; `grant_config` records the program and standing grant terms used for that decision. This is
an authority baseline, separate from the admission lane limit, which is always derived from events.

Each lane's provider and model are fixed at setup in this snapshot, including stages that have not started.
They are not chosen again at stage start: a provider switch can change model compatibility, recovery behavior
and dollar allowances (Codex units have token-only accounting), so it must remain part of the reviewed plan
and grant baseline. Headroom selects providers during planning; a later preference change requires the normal
bounded re-plan and `program rebase` for unstarted stages. Admission still checks the snapshotted provider's
current headroom. Neither headroom nor a later `chain.defaultProvider` config change mutates the snapshot.

The pure `evaluateProgram` returns the decision, admission observations and status instruments together.
`queryProgram` gathers observations before taking the state lock, reloads state under the lock for `next`,
and appends only its admission observations. `status` is read-only. `appendProgramEvent` is the shared
contract-checked log writer for callers already holding the lock; `logProgram` takes it for standalone
callers. The lifecycle commands in chain/program-runtime.mjs and the member launch transaction in
chain/program-start.mjs use these same entry points. Initial planning runs in the Ops worktree; it dispatches
the first lane and settles. A successful `program settle` from `<worktrees>/program-<id>` records the exact
planning holder in `program.json.planning_settled`. Boundaries use `<worktrees>/program-<id>-boundary` on
`chore/program-<id>-boundary`, leaving the planning worktree and its lock with the interactive tab. The operator
does not have to close the planning tab for boundaries to run.
Older state has no settlement record; a still-open planner must settle once with the updated runtime.
The runtime never infers release from a live process or from the existence of a member run.

### Boundaries

The member supervisor logs its own cost on `supervisor-stop`, then calls `program boundary <run>`.
On a successor after `handover-ready`, `orbit chain launch` performs `program boundary <run> --unit N`
for the ended unit before preflight; the supervisor needs no separate call. When discoveries need review this records `boundary-pending`, and the successor's start gate waits at most fifteen minutes for
`boundary-considered`; a found-only unit-end is also `discovery-deferred`, so no session launches for it and its successor does not wait (section 8.1). The boundary command reconciles dead supervisors and overdue launch attempts, takes one
lease, and starts the program brief in its own worktree. Pending integration and unit reviews need a session
even when the decision table's action is `wait`. Ordinary waits install a generation-tagged waiter without a
model. `program settle` rechecks under the same state lock: exit 3 keeps the brief working; exit 0 settles its
cost, clears the lease and installs the earliest next wake. STOP and the member gates drain the program in code.

An unsettled planning holder still blocks dispatch; exit 3 does not release it. Settlement records its session
id, pid and lock identity, so another holder or a recreated lock cannot inherit its release. A live boundary
lease without `boundary-ended` still excludes another lease. No live worktree is taken over, including a
settled boundary process still exiting its own worktree. A foreign or unidentifiable owner is refused.
A boundary worktree left on another branch (a session that landed its records from a branch of its own) is
switched back to `chore/program-<id>-boundary` when its tree is clean and its holder has ended; the branch it
left keeps its commits. A refused worktree (a foreign or unidentifiable owner, uncommitted changes, a live
holder or a detached HEAD off the recorded branch) is logged once as a program `held` with reason `workspace`
and the refusal as its detail: status shows it with its release command, no waiter is armed for it, and
`program wake <id> --release <held id>` retries once the operator has fixed the worktree.
For a held worktree, `status --json` exposes `worktree_wait`: the worktree, `session_id`, `pid`, `held_since`
(the git lock's modification time), `held_ms`, `rechecks`, `parked` and `next_wake`. The waiter re-enters every
15 seconds for at most eight automatic rechecks, then leaves an untimed wait. Further boundary notifications
cannot re-arm it. `program wake <id>` clears that wait and retries, without taking over an unsettled holder;
successful settlement by the matching planning holder also clears its wait.
A schema-checked `boundary-deferred` event records the start of a wait, a changed holder or lock identity,
and parking. Ordinary 15-second rechecks update state without repeating that event.
The shared `<runs>/launch.lock` covers the main checkout's fast-forward through launch publication. The Node
entry beside `acquireStateLock` gives shell callers the same two-minute wait and never steals an abandoned lock.
An initialized member run refused before publication is reused on its lane's next attempt. Mint slots and
program events use the state lock; no terminal program admits new work.

## 1. What a project supplies

As a run needs briefs, plans and a grant (docs/BATCH.md section 1), a program needs the keys below. None of them
exists in docs/CONFIG.md yet; each is added by the design task named, beside the chain keys that do exist
(`chain.plans`, `chain.briefs`, `chain.standingGrant`, `chain.stopCodes`, `chain.supervisorModel`,
`chain.headroom`, `chain.launch`, `commands.*`).

| Key | Meaning | Added by |
|---|---|---|
| `chain.briefs.program` | The program brief; Orbit's default is chain/briefs/PROGRAM.md. | NF-MUW7E2Q7RX8Y |
| `commands.programBrief` | Optional override of the planning session's brief command. Ops uses Orbit's own `chain/program_brief.mjs` by default when `chain.plans` is configured. | NF-MUW7E2Q7RX8Y |
| `chain.programGrant` | `{ file, terms: { exactly, atMost, atLeast } }` over program-file keys: the project's program grant and the terms that put a program outside it, in the shape of `chain.standingGrant` plus an `atLeast` operator (a minimum, which the standing grant never needed). | EN-MUW7E3Y4R4D2 |
| `chain.programModel` | The model a boundary session runs on (default: `chain.supervisorModel`, itself default `opus`). | NF-MUW7E2Q7RX8Y |
| `chain.transport.nudge` | Whether the optional cross-session nudge is sent (default off; section 7). | NF-MUW7E3BY1O7Q |
| `chain.headroom`, `chain.launch` | Already landed (#67, #63): the admission thresholds the program's lane gate reads, and the per-agent caps every lane's agent runs under. | none |
| `chain.plans` | Already landed: program files live under it, `<plans>/<program>/PROGRAM.md`, beside the stage plans they name. No `chain.programs` key. | none |
| `commands.refresh` | Already landed (#43): what the playbook's `refresh` response runs when the project has one. | none |

Orbit's own config (`.orbit/config.json`) names the brief, the brief command and the grant for its own backlog when
NF-MUW7E2Q7RX8Y and EN-MUW7E3Y4R4D2 land.

## 2. Vocabulary

| Term | Meaning |
|---|---|
| **Program** | The whole pipeline for one project: a committed program file and the runs it starts. One program per project at a time: `program init` takes the project-level lock `<programs dir>/lock` and refuses while another program's state dir is not terminal. |
| **Stage** | An ordered step of the program: one or more lanes that may run concurrently because their surfaces do not overlap. A stage's lifecycle is `stage-start`, then its lanes' runs, then `stage-end`; the next stage starts only after `stage-end`. |
| **Logical stage** | A stage and every stage that replaces it or inherits its id (`replaces: <stage id>` on an inserted stage; an unstarted stage keeps its id across rebases): one re-plan counter for the chain, as the PM-practice note's "maximum re-plan cycles per logical stage" asks. |
| **Lane** | One batch plan inside a stage, run as one or more runs in sequence (a run that stops is resumed by a later run with `--first-unit`). A lane names exactly one plan. |
| **Surface** | The module-level code the lane is predicted to touch, as a list of path globs cut from the code's dependency graph (grammar in section 3). Lane surfaces are disjoint; program-level shared surfaces cover common files outside the lanes; a lane hub belongs to one lane; renames, moves and deletes are serialised into a lane of their own. |
| **Member run** | A run started with `--program <id>`: `run.json` carries `program`, and the run's own gates read the program's state (section 5.1). |
| **Attempt** | One `start --program` invocation, identified by a uuid it logs on `run-starting`. The attempt owns the lane's slot from `run-starting` until the supervisor acknowledges (`supervisor-start`) or the attempt fails (`start-refused`, or the acknowledgment window passes). |
| **Starting** | A lane whose latest attempt has `run-starting` and neither `supervisor-start` nor `start-refused`, within the plan's `ack_timeout_minutes`. It occupies a lane slot. |
| **Startable** | A lane that the eligibility predicate of section 5.2 admits: what `next`, `start` and the brief all compute from the same logs, so none can disagree. |
| **Boundary** | A moment the program is re-entered: a run ends (for any reason), an agent hands over, a run drops tasks at fire time, a unit ends with found or routed work, a mint lands, a waiter fires. A boundary session is the model's turn; between boundaries the program costs nothing. |
| **Lease** | The identity of one boundary session's tenure: `boundary-launched.lease`, an integer counting launches, matched by `boundary-ended.lease`. At most one lease is live. A transcript (the program's session id) may be resumed across leases; the lease, not the transcript, is what the one-writer rule is kept on. |
| **Settlement** | `program settle`: the one operation that ends a boundary session's tenure, evaluates the final `next`, records `boundary-ended`, installs or replaces the waiter from `next_wake`, and starts or finishes the drain, all under the state lock. |
| **Drain** | The one way a program ends, whatever the reason: `stopping` is set with the reason, nothing starts, every member run's gate stops its agent at the next unit boundary, and `program-stop` is logged (once) when no run is live or starting and every `run-started` has its `run-ended`. |
| **Freeze** | The program stopping a run at its next unit boundary with a reason the next handover must address: a `freeze` event with an `id`, which is STOP for that run whether or not the STOP file was written. Released by a `decision` naming its `freeze_id`. A `blocks` claim freezes its target's sibling lane in code instead, with a `held` of reason `claim`, released by the `intake-decision` on the claim (section 8.1). |
| **Decision** | The program's ruling on a question or a freeze, written to the run log and delivered to the lane's agents at every unit gate and in every handover, in the same run or the next. |
| **Pending boundary** | A `boundary-pending` for a lane whose agent handed over with found, routed or minted work: the successor's first gate waits, bounded, for the boundary session's `boundary-considered` of it (section 5.1), so the ruling exists before the successor's first unit. A found-only unit-end's pending line is **deferred** (`discovery-deferred`): no session launches for it mid-stage, the gate does not wait, and the stage-end session reviews it (section 8.1). |
| **Baseline** | A started stage and a live run's plan: superseded by a re-plan, never edited. A started stage's remaining work moves to a stage inserted after it (its logical successor); the started stage itself is never changed. |
| **Re-plan attempt** | One re-planning the brief begins (`replan` with `outcome: attempted`, an `attempt` uuid), landing (`landed`, by `rebase`) or not (`failed`). The logical stage's counter counts attempts, so a failed attempt consumes the allowance too, and is capped by `limits.replan_cycles_per_stage`. |
| **Episode** | One failure the playbook responds to: `(stage, lane, first_unit at the time, code)`. Its `health` events are the responses taken; its cap is counted across every run that resumed the unit. |
| **Unit disposition** | What became of a plan unit, computed from the lane's run logs and the program log: **open** (no `unit-end`), **executed** (`unit-end` logged), **accepted** (executed with a `merge_sha`, or a later `unit-accepted`), **skipped** (`unit-skipped`: the playbook routed its tasks, or the run dropped the unit at refresh), **superseded** (`unit-superseded`: an open unit whose tasks moved to an inserted stage). A task left unfinished by an accepted unit is moved by `task-transferred`, which changes the task's stage, not the unit's disposition. `first_unit` is the smallest open unit; a stage ends only when every unit is accepted, skipped or superseded and no task of it is left. |
| **Hold** | A `held` event with an `id`, a scope (`program` or `lane`), a reason and an `effective` moment (`now`, or `after-stage <id>`), released by a `released` naming its `held_id`. A lane hold makes the lane ineligible; a program hold effective now makes every lane ineligible; one effective after a stage blocks the `stage-start` of every later stage. |
| **Discovery** | One item of found work, identified by its text in a `unit-end.found` list (or the brief's own list), reconciled by `mint-reserved`, `minted` or `found-held` events naming it. |
| **Admission** | Whether a new lane may start now: every shared resource (device, model allowance, GitHub pool, CI) has headroom, the remaining budget covers the lane's minimum launch allowance, and the lanes occupying slots (live, starting, or waiting for a merge) are under the lane limit. |
| **Lane limit** | The admission controller's current ceiling on occupied lanes, between 1 and `limits.lanes`, derived from the program log by a pure reducer (section 6) that counts each source event once; never stored, so a query cannot change it. |
| **End-stage report** | The durable record a boundary session writes in its worktree when a stage's units are all accepted, skipped or superseded, then imports with `program log --report-file` as `report-<stage>.md` in the state dir (section 8.1). |
| **Parked** | A program whose settlement found nothing to do now and a `next_wake` to try again at: the waiter wakes it then (section 8.2). A program with no `next_wake` (held lanes, a spend cap) is **held**, and the operator's `program wake` re-enters it. |

## 3. The program file

The format is strict YAML front matter and a Markdown body, checked by `orbit chain program check`
(chain/program-check.mjs, AR-MUW7E24G3OEG). An unknown key is an error. The keys:

| Key | Rule |
|---|---|
| `program_version` | `1` |
| `program` | slug: the program id, the state dir's name and the run ids' prefix |
| `title` | non-empty |
| `outcome` | optional non-empty string: the intended result; omitted in older files |
| `shared` | optional list of shared surfaces in the same grammar as lane surfaces; defaults to `[]`, recorded in `program.json` at init and rebase and exposed by `program status --json` |
| `limits.lanes` | 1 to 8: the most lanes a stage may hold; the occupied count is the admission controller's lane limit, never above this |
| `limits.budget_usd` | above 0: the program-wide appetite, against the accounting of section 11 |
| `limits.supervisor_usd` | above 0: one member run's supervisor allowance (its `--max-budget-usd`) |
| `limits.boundary_usd` | above 0: one boundary session's incremental allowance |
| `limits.wall_clock_hours` | above 0, at most 240, since `program-init` |
| `limits.replan_cycles_per_stage` | 0 to 10: how many re-plan attempts a logical stage may have before `next` reports `replan` with `cycles-exhausted` for the brief to route to the operator |
| `limits.replan_cooldown_units` | 0 to 50: the hysteresis unit (section 8): units that must end across the program between re-plan attempts, and units of a re-planned logical stage that must end before it is re-planned again |
| `limits.unattended_mints` | 0 to 50: the found-work brake, as mint slots `program mint-slot` grants (section 8). Omitted in a new file: the project's program grant maximum; without that maximum an explicit limit is required. Explicit zero remains valid. |
| `limits.ask_usd_per_question` | above 0: the most one `program ask` may spend on the fork's own work (section 7) |
| `stages[].id`, `stages[].title` | slug, unique in the program; non-empty |
| `stages[].outcome` | optional non-empty string: the intended result of this stage |
| `stages[].replaces` | optional: the id of the started stage whose remaining work this inserted stage holds; it must name an earlier stage, and the inserted stage shares its logical stage's counter |
| `stages[].lanes[].plan` | repo path to a landed batch plan that passes plan-check; one plan per lane; a plan at most once in the program |
| `stages[].lanes[].surfaces` | non-empty list of surfaces in the grammar below |

Checks, each an error: a stage id used twice; a plan named twice; `replaces` naming an unknown or later stage;
more lanes in a stage than `limits.lanes`; two lanes of one stage with overlapping surfaces (by the grammar's rule,
not by the files that exist today); a lane surface overlapping a shared surface; an invalid shared entry
(`not a canonical surface`, the same error as for lanes); a lane whose plan's `scope.paths` fall outside its lane
and shared surfaces; a plan task whose
open dependency is neither in an earlier unit of the same plan (the in-plan rule, BF-MUW7DNER6ZD4) nor in an
earlier stage's plan. Program-grant terms (section 9) are reported by `programGrantProblems` beside these, as
plan-check reports the standing grant's. `rebase` adds one: an unstarted stage of the snapshot that the changed
file neither keeps by id nor names in a `replaces` is refused, so a logical stage cannot be renamed into a fresh
counter.

### Surfaces: grammar, canonical paths, overlap and the check against the merged diff

Both lane and shared surfaces use one of two forms: a **module**, written `<dir>/**` (a directory and everything
under it, files that exist and files a unit will create), or a **hub**, written as a literal file path (a utility
many modules import, a shared fixture, a shared doc), which the team-practices report's Co-Coder reading isolates
on its own and the PM-practice note allows ("some graph groups legitimately contain one file"). Never a feature,
never a task title, no other glob syntax: `*` or `?` anywhere in the name is refused (only the terminal `/**`
marks a module). Backslashes (`\`), braces (`{` and `}`), and control characters U+0000–U+001F and U+007F are
also refused. Square brackets are literal path text: `[id]` is a directory name as `git ls-files` prints it,
so `app/api/x/[id]/route.ts` is a hub and `app/api/x/[id]/**` is a module. Brackets never match other names.
`**/**` is refused: its name `**` contains `*`, and the whole repository is not a lane surface.
Every path, in surfaces and in a plan's `scope.paths`, is a **canonical repository-relative POSIX
path** as `git ls-files` prints it: no leading `/` or `./`, no `..` or empty segment, forward slashes, the case
git stores; anything else is a check error, and `containedPath` (plugin/lib/config.mjs) is the containment check
reused. Paths are compared as text; a symbolic link is the path git tracks, never followed. Two surfaces
**overlap** when one is a module whose directory is, or contains, the other's directory or file, or both are the
same hub; this is a comparison of paths, not of the repository tree, so two lanes cannot pass the check by
overlapping only on a file that does not exist yet. A plan's `scope.paths` (each entry a canonical file path or a
`<dir>/**` module) is **inside** its surfaces when every file entry is under one of the lane's modules or equals
one of its hubs, and every module entry is under one of the lane's modules. The planning session cuts surfaces
from the code's dependency graph (a module-level import graph it builds or reads) and the backlog's edges
(`backlog_cli.mjs map --json`); the brief says how (section 8).

A top-level `shared: [backlog/**, routes.json]` declares common bookkeeping surfaces once for the whole
program. List the backlog directory (including its archive) and any re-pinned anchor file here. Keep them out
of every lane's `surfaces`: overlap in either direction is refused (`lane surface ... overlaps shared surface`).
That exemption from the lane-overlap check is all `shared` does: it serialises nothing, so two lanes editing a
shared file still conflict. `shared` therefore holds the backlog and the re-pinned anchors, and a fixture or doc
two lanes might both edit belongs to one lane, which owns it; the other lane's task waits for it or goes through
that lane's units. A unit's `scope.paths` may be contained in its lane surfaces or in `shared`; lane-to-lane
disjointness still holds. Omitted or empty `shared` retains the original behavior. Non-list values are refused
(`shared: must be a list`); canonical casing and all other surface validation apply equally to shared entries.

**Cutting a two-lane stage.** The planning brief's procedure (section 8, item 2): build the module import graph
over the member tasks' named files, take `backlog_cli.mjs map --json` edges, assign each task to the lane that
owns its hub files, keep renames and deletes in one lane or serialised, and record both lanes' surface lists in
PROGRAM.md. Before the program file lands, run a **pair-merge rehearsal** and record it in PROGRAM.md: two
scratch branches from the base, one representative edit per lane (a file inside that lane's surfaces), then
`git merge` of one branch into the other with no conflict; a conflict means the cut is wrong, not the rehearsal.
The rehearsal proves only that those two edits merge. Whether the lanes' real changes, fixtures and renames
compose stays a judgment with two owners: the planning session's Socrates critique before the program lands,
which reads the surfaces against the import graph, and the stage-end report, which judges a two-lane stage on
its per-lane conflicts, its surface mismatches and the `clean` flag (section 6); a stage that ends unclean on a
conflict halves the lane limit, the controller's own signal.

The prediction is compared with reality by `program next` for mechanical acceptance (section 8.1), or by the boundary session, from each unit's merged pull
request: `gh pr diff <pr> --name-only`, with `pr` from the run's `unit-end` lines. Files the diff touches outside
both the lane's surfaces and the program's shared surfaces are logged as a `surface-check` program event (`outside`, the list). Nothing is undone: the
unit landed through CI and review, and the base's CI on the merged tree is the combined-behaviour check version
one has (the PM-practice note's rule 7 asks for one; a separate integration harness is deferred, "Decisions").
What the mismatch changes:

- a running sibling lane of the same stage whose surfaces contain any file in `outside` is **frozen** (a `freeze`
  naming the files) so it does not build on a changed interface it has not seen; its next unit gate delivers the
  files and the decision, and the lane is resumed (a `decision` with its `freeze_id`, then `start --first-unit`)
  once the base's CI is green on the merged tree (the pre-flight's `base-red` check does this). A sibling whose
  surfaces are untouched is told what changed through a `decision` in its run log (the team-practices report's
  STALE and SWE-Touch rule), delivered at its next unit gate;
- the next re-plan of an unstarted stage widens the surface or moves the task into a lane of its own;
- the admission controller counts it: a stage ends "clean" only when every lane's `surface-check` is empty after excluding shared files, and
  the lane limit grows only on clean stages (section 6). Orbit shipped with one lane (its grant held
  `limits.lanes` at 1 from 2026-10-07; on 2026-10-21 it stated the promotion criteria for 2, and on 2026-10-22 the
  operator widened it to 2 on four programs' evidence, batches/PROGRAM-GRANT.md), so the first programs measured
  the predictor before anything depended on it.

### Worked example, on the fixture project

tests/fixtures/project is the project: `chain.plans` is `plans`, its one plan today is
`plans/two-unit/PLAN.md` (batch `dry-run-fixture`, two units, `scope.pool`), and tests/program-check.test.mjs adds
a second two-unit plan beside it, `plans/two-unit-b/PLAN.md`, for the second stage; the program dry run's fixture
(section 12) adds task-based plans too. The program file is `plans/fixture-program/PROGRAM.md`:

```markdown
---
program_version: 1
program: fixture-program
title: "Two stages over the fixture plans"
limits:
  lanes: 1
  budget_usd: 10
  supervisor_usd: 1
  boundary_usd: 1
  wall_clock_hours: 2
  replan_cycles_per_stage: 1
  replan_cooldown_units: 1
  unattended_mints: 3
  ask_usd_per_question: 0.5
stages:
  - id: engine
    title: "The engine first"
    lanes:
      - plan: plans/two-unit/PLAN.md
        surfaces: ["bin/**"]
  - id: briefs
    title: "Then the briefs that use it"
    lanes:
      - plan: plans/two-unit-b/PLAN.md
        surfaces: ["briefs/**"]
---

# Fixture program

Stage `engine` lands the engine change; stage `briefs` changes the briefs that read it, so it waits.
A second lane in a stage would look like the first, with a plan of its own and surfaces that overlap
none of its sibling's (for instance `["plans/**"]` beside `["briefs/**"]`). A stage inserted by a
re-plan to finish `engine`'s remaining work would carry `replaces: engine`.
```

For a parameterised API, a lane can use `surfaces: ["app/api/x/[id]/**"]` and scope the hub
`app/api/x/[id]/route.ts`. A sibling lane can name `app/api/x/[other]/**`; these literal directories are
disjoint, so neither lane needs to widen to `app/api/x/**`.

`orbit chain program check plans/fixture-program/PROGRAM.md` passes. Each error in the list above has a fixture
variant in tests/program-check.test.mjs: the same stage id twice; the same plan in both stages; `replaces` naming
a later stage; two lanes in one stage with `lanes: 1`; a second lane in `engine` with surfaces `["bin/**",
"briefs/**"]` (overlapping the first lane on `bin/**`); a surface `["bin/*.sh"]` (not in the grammar); a surface
`["./bin/**"]` (not canonical); a plan whose `scope.paths` names `plans/x.md` under surfaces `["bin/**"]`; a plan
task depending on a task in a later stage; and, for `rebase`, an unstarted stage renamed without `replaces`.

## 4. Program state and the event contract

State lives in `<main checkout>/.orbit/programs/<program>/` (gitignored, shared by every worktree;
`CHAIN_PROGRAMS_DIR` overrides it), beside the runs dir `<main checkout>/.orbit/chain/`. Every write to the dir
other than the operator's STOP goes under one lock, `<state dir>/lock` through `withLock` (plugin/lib/state.mjs):
the log append, `program.json`, the lease and the waiter are checked and changed under it, in short synchronous
sections. `<programs dir>/lock` is the project-level lock `init` takes. "Later" between two log lines is append
order, never a comparison of `ts` values, which may be equal.

| File | Written by | Meaning |
|---|---|---|
| `program.json` | `program init`, `program rebase`, `program boundary`, `program settle`, `program stop` | `program_version`, `program` (id), `file` (repo path), `program_sha256`, `created_at`, `grant_sha256` (the recorded grant's), `session_id` (the program's transcript id: the one `question`, `freeze` and `decision` lines must carry; `boundary` registers the session it launches here, under the lock), `boundary` (`{ lease, session_id, pid, since, worktree }` of the live lease, or null), `waiter` (`{ pid, at, generation }` of the installed waiter, or null), `snapshot` (the validated program with defaults filled; started stages are frozen in it across rebases), `stopping` (null, or `{ reason, since }` once the drain has begun), `terminal` (null, or `{ reason, at }` once `program-stop` is logged). |
| `authorisation.md` | `program init`; the operator | The program's grant (section 9): `init` copies the project's program grant file for a program inside its terms, or the operator's grant landed beside the program file (`<plans>/<program>/authorisation.md`) otherwise, and refuses when neither applies. Without it `next` is `blocked`. |
| `log.jsonl` | `program log` only | The program log, below. |
| `report-<stage>.md` | `program log --report-file`, from the boundary's worktree | The end-stage report (section 8.1). |
| `STOP` | the operator, or `program stop` | Read by `next`, `start` and every member run's gates (section 5.1): it begins the drain with reason `stop-file`. When the drain ends, the terminal path reads its content once for the queue (section 8.2): the word `program` stops only this program; anything else, or an empty file, is total and suspends the queue. |
| `<programs dir>/queue.json`, `<programs dir>/queue.jsonl` | `program chain`, the terminal path, `program queue resume` | The program queue and its log (section 8.2), beside the state directories, under the project-level lock: the files `program chain` queued (`file`, `program`, the tasks and surfaces recorded at queueing, `queued_at`, a `refused` error) and `suspended` (null, or the STOP that suspended it with its `recommendation`). |

### 4.1 Program events

Written through the shared program-event append path, including `program log` and `program intervene`, which
validates against a contract in the shape of `EVENTS` in chain/run.mjs
(reuse `validateEvent`'s pattern and `readLog`; one `withLock` around check and append). The program contract
adds the field types the run contract lacks, each a case AR-MUW7E24G3OEG adds to a shared `typeOk`: `object`
(a JSON object), `uuid`, `enum(a|b|c)`, `positive-int`, `map(string→int)`, `map(string→string)`, and a conditional
requirement ("with `via: resume` also ..."). Every line carries `ts`, `event` and `session_id` as a run-log line
does (docs/BATCH.md section 8.1); a watcher ignores fields and events it does not know. `stage` is a stage id;
`lane` is the lane's index in its stage, from 0; `first_unit` is the unit an episode is about.

| Event | Writer | Required fields | Optional fields |
|---|---|---|---|
| `program-init` | `program init` | `program`, `file`, `program_sha256`, `grant_sha256`, `stages` (strings: the stage ids in order) | |
| `stage-start` | the brief, before the stage's first `start` | `stage` | |
| `run-starting` | `orbit chain start --program`, under the state lock, before `run.mjs init` | `attempt` (uuid), `stage`, `lane`, `run_id`, `first_unit` (int) | |
| `run-started` | `orbit chain start --program`, under the state lock, once `run-init`, the recheck and the supervisor launch succeeded | `attempt` (uuid), `stage`, `lane`, `run_id`, `plan`, `first_unit` (int), `supervisor_pid` (int), `supervisor_session_id` | |
| `start-refused` | `orbit chain start --program`, when `syncMain`, the pre-flight, the recheck or the launch refused; `program boundary`, when an attempt's acknowledgment window passed | `attempt` (uuid), `stage`, `lane`, `run_id`, `code` (a code of section 10), `detail` | `first_unit` (the refused start unit) |
| `run-ended` | `program boundary <run>`, once per run (a second call is a no-op) | `run_id`, `stage`, `lane`, `reason` (the run's stop code as logged, `<code>` or `<code>: <detail>`; when reconciling a gone supervisor with no `supervisor-stop`, `<ending>: supervisor-exited`, or `<ending>; supervisor-exited` if the ending already carries `: <detail>`; `launch-failed: supervisor-exited` when no terminal worker event supplies an ending; the last agent's pid must also be gone before `run-ended`), `units_done` (ints), `cost_usd` (number: the settled cost of section 11), `cost_unknown` (bool), `uncovered_launches` (int), `throttled` (int: the sum of each session's last `unit-end.throttled`) | `prs` (ints), `first_unit` (int or null, the first open unit at the ending) |
| `unit-accepted` | `program next` / boundary reconciliation for mechanical acceptance; otherwise the boundary session | `run_id`, `unit` (int), `pr` (int), `merge_sha`, `ci` (enum: `success`, `unknown`: the pull request's check rollup at merge) | `ci_attempts` (positive int; fills task actuals when `unit-end` has none) |
| `unit-skipped` | the brief, acting on a playbook `route` that skips a unit; or reconciliation (`next`, `boundary`), once for each member run's `unit-dropped` | `run_id`, `stage`, `lane`, `unit` (int), `tasks` (tasks), `reason` (the code) | a mirrored drop has `tasks: []`, so its dropped tasks stay for a tasks-left re-plan, and `reason: dropped: <the run's reason>`; no boundary session reviews it |
| `unit-superseded` | `program rebase`, for each open unit of a stage an inserted stage replaces | `stage`, `lane`, `unit` (int), `tasks` (tasks), `by` (the inserted stage's id) | |
| `task-dispatched-outside` | Ops dispatch with the explicit `--outside-program` override | `task` (task), `stage`, `worktree`; envelope `ts` records when | The member start drops this task as `dispatched_outside_program`; status JSON exposes `outside_dispatches`. |
| `task-transferred` | `program rebase`, for each task of a replaced stage's plans that is neither DONE nor routed and belongs to no open unit (an accepted unit left it unfinished) | `task` (task), `from_stage`, `to_stage` | |
| `stage-end` | the boundary session, with the report written | `stage`, `units_done` (int), `cost_usd` (number), `clean` (bool), `report` (path relative to the program state directory, e.g. `report-<stage>.md`) | |
| `replan` | the brief (`attempted`, then `failed` when it could not land); `program rebase` (`landed`, for the attempt it lands) | `attempt` (uuid), `reason` (enum: `run-fault`, `tasks-left`, `found-work-cap`, `verified-blocker`, `cycles-exhausted`, `question-timeout`, `rebase`), `outcome` (enum: `attempted`, `landed`, `failed`), `stages` (strings: the logical stages concerned), `cycles` (map: logical stage id to its attempt count after this event) | `detail`, `override` (enum: `fault`, `no-producer`), `supersedes` (map(string→string): replaced stage id to inserted stage id), `inputs_sha256` (the planning inputs' hash: task ids, edges and statuses read), `grant_sha256`, `program_sha256` (on `landed`: the file landed, so a second `rebase` of the same file is a no-op) |
| `boundary-pending` | `program boundary <run> --unit N`, after any claim freeze (`held`, `claim`) the unit's mint calls for, in one locked section | `run_id`, `unit` (int: the unit that ended), `reason` (enum: `found`, `routed`, `minted`, `sibling-mint`) | The reason names the first of routed, minted, found the unit-end carries, or `sibling-mint` when it carries none and a sibling minted work since the agent launched. Routed and minted work launch a session at once; found-only work defers to the stage end. |
| `boundary-considered` | the brief, once it has read that unit's `unit-end` and logged whatever `freeze` or `decision` it calls for; for a deferred unit-end, the stage-end session | `run_id`, `unit` (int) | |
| `discovery-deferred` | `program boundary`, for a unit-end that carries found work and nothing else: with `--unit N` after its `boundary-pending` in the same locked section, and at any boundary for a found-only unit-end no line covers yet (a run's last unit, at the run's end) | `run_id`, `unit` (int), `review` (enum: `stage-end`) | The review waits for the stage-end session: no session launches for it mid-stage and the successor's gate does not wait on it (section 8.1). An older runtime never writes it; a log without it is decided as before. |
| `health` | the brief, when it acts on a playbook response | `code` (a code of section 10), `response` (enum: section 10's union), `count` (int: this episode's responses so far, this one included), `stage`, `lane`, `first_unit` (int or null), `run_id` (string or null) | `detail`, `until` (ISO time a `retry` or `park` waits for; null for an untimed park), `source_code` (original episode code when `code` is `playbook-unknown`), `ending_id` (the refusal attempt or ended run identity) |
| `held` | the brief; `program settle`; `program stop`; `program boundary`, when it refuses a launch's worktree (`workspace`) or freezes a sibling lane for a `blocks` claim (`claim`) | `id` (uuid), `scope` (enum: `program`, `lane`), `reason` (enum: `route`, `forecast`, `headroom`, `found-work`, `stopping`, `workspace`, `claim`), `effective` (enum: `now`, `after-stage`), `detail` | `stage` (the lane's stage, or the stage after which a program hold takes effect), `lane`, `task` (for `claim`, the claiming task: the `intake-decision` naming it releases the hold, as `released` does) |
| `released` | `program wake --release`; the brief | `held_id` (uuid), `detail` | |
| `intervention` | the operator, through `program intervene` | `by` (enum: `operator`), `detail` (non-empty string) | `run_id` (string), `unit` (int) |
| `admission` | `program next`, on admission or when a hold's codes, blocking readings or lane counts change; member pre-flight | `decision` (enum: `admit`, `hold`), `stage`, `lane`, `occupied` (int: before this decision), `occupied_after` (int: `occupied` plus one on `admit`, else `occupied`), `limit` (int: the lane limit as derived), `codes` (strings: the headroom codes that refused, empty on admit), `readings` (object: `orbit chain headroom --json`'s readings as read), `observed_at` (the readings' `at`) | `recheck` (int: the recheck count when this event was written; current progress is in `program.json.admission_checks`, section 8.2); `first_unit`, `plan_sha256` (string or null), `admitted_at`, `valid_until`, `memory_warn_since` (milliseconds or null, section 6) |
| `forecast` | the brief, once per stage when `next`'s `start` carries `forecast_breach` | `stage`, `remaining_usd` (number), `forecast_usd` (number), `open_units` (int), `cost_per_accepted_unit` (number), `held_id` (uuid: the program hold it logged, effective after this stage) | `overhead_usd` (non-negative number or null, observed per accepted unit), `interval` (object with non-negative finite `low` and `high` in order, or null: second to second-last unit deltas, in USD), `samples` (non-negative int); absent fields mean unknown |
| `surface-check` | `program next` / boundary reconciliation per mechanical acceptance; otherwise the boundary session per ended run | `run_id`, `stage`, `lane`, `outside` (strings: files the units' merged diffs touched outside the lane's surfaces; empty when clean) | `prs` (ints: the pull requests read; a check covers only these PRs when supplied), `frozen` (strings: the run ids of the sibling lanes frozen for it); `files` (strings: the merged pull request's files, recorded by mechanical acceptance so the queue's recommendation can read them offline, section 8.2) |
| `mint-reserved` | `program mint-slot` | `slot` (positive-int), `found` (the discovery's text), `run_id` (string or null), `unit` (int or null) | |
| `minted` | the brief, reconciling a `task-minted` line (by its `slot`) or its own mint to its slot | `slot` (positive-int), `task` (task), `pr` (int or null) | |
| `intake-decision` | the boundary session, recording its verified intake ruling | `task` (task), `outcome` (enum: admitted, rejected, critical), `reason` (non-empty string) | Reporting evidence only; `verify-intake` saves independent check evidence, and a landed rebase proves admission. |
| `found-held` | the brief, when it holds discoveries past the cap | `items` (strings), `run_id` (string or null), `unit` (int or null) | |
| `boundary-launched` | `program boundary` | `lease` (positive-int), `run_id` (string or null: null for a wake), `boundary_session_id`, `pid` (int), `budget_usd` (number: the session's incremental allowance), `resumed` (bool) | |
| `boundary-deferred` | `program boundary`, when a worktree wait starts, changes holder or parks | `worktree`, `holder_session_id`, `pid` (int), `held_since` (time), `lock_token`, `rechecks` (count), `parked` (bool), `next_wake` (time or null) | |
| `boundary-ended` | `program settle`, under the lock | `lease` (positive-int), `cost_usd` (number or null: the session's own cost through its last response, from `orbit chain usage` minus the transcript's cost before the lease; the settlement itself makes no further model call), `last_action` (enum: `wait`, `end`), `next_wake` (ISO time or null) | |
| `program-stop` | `program settle` or `program boundary`, in code, when the drain is complete; `program stop`, when nothing was live. When the project map's refresh schedule is on, the end also starts that refresh in the background ([DESIGN-MAP.md](DESIGN-MAP.md#keeping-the-project-map-current)) | `reason` (enum: `program-complete`, `stop-file`, `budget`, `wall-clock`, `operator`) | `detail`; `scope` (enum: `program`, `total`), with reason `operator` or `stop-file` only: what the operator's STOP covered, read from the STOP file at the terminal moment (section 8.2) |

The operator records an action with `orbit chain program intervene <program> --detail '<what the operator did>'
[--run <run-id>] [--unit <n>]`. Detail must contain non-whitespace text; a supplied unit must be a positive
integer. Each call appends one event through the same locked, validated path as `program log`; it does not infer
actions from activity. The optional run and unit preserve context without requiring the member run to remain
on disk. Interventions may be recorded after a program ends while its local state remains available; they
leave its terminal state and scheduling decisions unchanged. Other terminal program events remain no-ops.

`question-timeout`, `start`, `stage-end` and the other actions of section 5 are not events: `next` returns them,
and what the brief does about them is what the log records.

### 4.2 Run-log events the program relies on

As they stand on the base branch (chain/run.mjs `EVENTS`, docs/BATCH.md section 8.2), with the final names and
the two optional fields NF-MUW7E2Q7RX8Y adds:

| Run-log event and field | Type | What the program reads it for |
|---|---|---|
| `run.json.program` | string (NF-MUW7E2Q7RX8Y: `start --program` writes it) | what makes a run a member run, so its gates read the program's state (section 5.1) |
| `unit-end.usage` | `{ input, cache_creation, cache_read, output }`, non-negative ints, cumulative per session | the cache hit rate per launch (section 11) |
| `unit-end.cost_usd` | number or null, cumulative per session, from chain/prices.json | the settled cost of each agent session (section 11) |
| `unit-end.throttled` | non-negative int, cumulative per session | the admission controller's quota signal (section 6), as `run-ended.throttled` |
| `unit-end.routed`, `unit-end.found`, `unit-end.minted`, `unit-end.pr`, `unit-end.merge_sha` | tasks, strings, tasks, int or null, string or null | boundaries: routed and found work re-enter planning; `pr` feeds the surface check; `merge_sha` null with a `pr` is an executed, not yet accepted unit |
| `unit-end.queued_files` | optional nonempty list of canonical changed file paths from `gh pr diff <pr> --name-only`; requires `pr` and `merge_sha: null` | a member coordinator has verified the PR is queued on a base with required checks; execution ends before integration |
| `pr-landed` | `unit`, `pr`, `merge_sha` | the supervisor observed MERGED; releases the run gate, while the boundary still records `unit-accepted` |
| `pr-ejected` | `unit`, `pr`, `reason`, `head_sha`; optional `requeued` | the supervisor observed a closed unmerged PR, disabled auto-merge, or DIRTY/UNSTABLE merge state; recovery precedes any further successor |
| `queue-revalidated` | `unit`, `pr`, `ejection_index` (run-log index), `files`; optional `queued_index` | `next` reread the diff through its runner for this ejected head, rather than trusting the launch snapshot |
| `successor-held` | `unit` (successor), `queued_unit`, `pr` (earlier PR), `path` | a started successor now overlaps; preserve its work and hold its landing until integration |
| `unit-start.unit`, `unit-end.unit` and their `ts` | ints, times | cycle time per unit (section 11) |
| `agent-launched.budget_usd`, `agent-launched.session_id`, `agent-launched.pid` | number, string, int | the cap of an uncovered session (section 11); whether a worker is still alive when its supervisor is gone (section 8.1) |
| `handover-ready`, `stop`, by `session_id` | the session's terminal event | whether an agent session ended cleanly (its last `unit-end` is its cost) or not (it is uncovered: section 11) |
| `task-minted`, with the optional `slot` (positive-int) NF-MUW7E2Q7RX8Y adds | one line per mint, `task`, `pr`, `slot` | reconciled to its `mint-reserved` slot by a `minted` event (section 8) |
| `summary.cost_usd`, `summary.usage`, `summary.units_done`, `summary.stop_reason` | the run's totals | `run-ended`'s fields |
| `stop.reason`, `supervisor-stop.reason`, `supervisor-stop.cost_usd` (optional, NF-MUW7E2Q7RX8Y) | a stop code, `usage-limit: resets <time>` included; the supervisor's own cost | the lane's fate (section 5), the playbook's situation (section 10), the budget (section 11) |
| `supervisor-start.session_id` | string | the acknowledgment that ends an attempt's starting state, and the registered supervisor the protocol's `answer` must come from (section 7) |
| `<runs>/HOLD` | `{ until, reason, run_id }` (not an event; EN-MUWD1DGMSJ59) | the park (section 5, the HOLD row; section 5.1) |
| `supervisor-start` without a later `supervisor-stop` | `runIsLive` | a live lane, together with `run-started.supervisor_pid` being alive |
| `question`, `answer`, `freeze`, `decision` | section 7 (NF-MUW7E3BY1O7Q) | the protocol |

The route class of a routed task is not in the run log: `unit-end.routed` stays a list of ids, and the program
reads each task's `route.class` from the backlog (`backlog_cli.mjs show <id> --json`, `rowOf`'s `route`; null is
read as product).

## 5. The decisions of `program next`

Computed from the snapshot, the program log, the run dirs (`readLog`, `runIsLive`, `usageTotals` and the
summaries of chain/run.mjs), the supervisors' and agents' pids and the headroom readings (`readHeadroom` and
`judgeHeadroom` of chain/headroom.mjs, injectable for tests); never a model. `next` writes nothing but `admission`
events; `status` writes nothing. Every answer carries `next_wake`: the earliest of every outstanding deadline the
logs hold, whatever row won (HOLD's `until`, every lane's retry `until`, every starting attempt's acknowledgment
deadline, every live run's `check_at`, every open question's deadline, every admission code's reset, the
fifteen-minute recheck of an untimed resource hold), or null when none exists; settlement installs the waiter
from it (section 8.2). The rows are tried in this order and the first that holds is the answer:

| # | Situation | `action` and fields |
|---|---|---|
| 1 | no `authorisation.md` in the state dir | `blocked`, `reason: authorisation-missing` |
| 2 | `program.json.terminal` is set | `end` with that reason, idempotent: a late `boundary` or wake logs `run-ended` and nothing else |
| 3 | the drain has begun (`stopping` set), or begins now: the state dir's STOP exists (`stop-file`), the settled spend of section 11 is at or over `limits.budget_usd` (`budget`), or `limits.wall_clock_hours` have passed since `program-init` (`wall-clock`) | while a member run is live or starting, or some `run-started` has no `run-ended`: `wait` with `stopping: <reason>` and `runs` (the gates stop the agents at their next unit boundary; `settle` and `boundary` record `stopping`); otherwise `end` with the reason, and settlement or `boundary` logs `program-stop` once and sets `terminal`, in code |
| 4 | a `question` in any of the program's runs is past its deadline with no `answer` whose `outcome` is not `late` and no `decision` naming its id | `question-timeout` with the question |
| 5 | `<runs>/HOLD` holds an `until` ahead, or null | `wait` with `hold_until` (null for a spend cap) and `hold_reason`: the park; nothing starts |
| 6 | the latest run of a lane of the current stage ended with a code of section 10 whose row is a playbook response (`retry`, `park`, `refresh`, `report`, `route` or `replan`), or the lane's latest attempt was refused (`start-refused` later than its latest `run-ended`), and no `health` event of that episode is later than that `run-ended` or `start-refused` | the row's response for the episode (`retry` while the episode's `retry` count is under the cap, with `until`; otherwise `route`), carrying `code`, `episode`, `count`, `run_id`, `detail`. A `replan` here is subject to the re-plan gating below |
| 7 | the mint slots are exhausted and a discovery in some `unit-end.found` of the program's runs is named by no `mint-reserved`, `minted` or `found-held` event | `replan`, `reason: found-work-cap`, with `discoveries` (the unreconciled items); subject to the gating below |
| 8 | a program hold is effective now (`held` with scope `program`, `effective: now`, no `released`) | `wait` with `held` (the hold) |
| 9 | a lane of the current stage has an executed unit that is not accepted (`merge_sha` null and no `unit-accepted`) | `wait` with `pending` (the units and their pull requests): the boundary session confirms each merge (`unit-accepted`) or routes, before anything else, so an occupied slot is never what stops its own reconciliation |
| 10 | the current stage has no `stage-start` | with a program hold `effective: after-stage` on an earlier stage and no `released`: `wait` with `held`; otherwise `stage-start` with `stage` |
| 11 | a lane of the current stage is startable (section 5.2) and admission admits it (headroom, the lane limit over the occupied lanes, and the remaining budget covering the lane's minimum launch allowance, section 11) | `start` with `stage`, `lane`, `plan`, `run_id` (`<program>-<stage>-<lane>-<n>`, `n` counting that lane's attempts from 1), `first_unit`, and `forecast_breach` (bool, section 11) when the stage has no `forecast` event yet and the forecast exceeds the remaining budget; an `admission` event with `decision: admit`. Lanes are tried in index order |
| 12 | some lane is startable but admission refused every one | `wait` with `codes` (the headroom codes that refused, or `budget` when the remaining budget was the refusal), `limit`, `occupied`; one `admission` event with `decision: hold` per lane tried |
| 13 | a member run of the current stage is live, starting, or started but still awaiting `run-ended` reconciliation | `wait` with `runs` (their ids), `check_at` (now plus the largest `limits.hang_minutes` among them) |
| 14 | a lane of the current stage has a `retry` taken whose `until` is ahead | `wait` with `until` (the earliest) |
| 15 | a lane of the current stage is held (`held` with scope `lane` and no `released`; a `claim` hold also ends with the `intake-decision` on its `task`), or an open freeze blocks it, and nothing else is startable | `wait` with `held` (the holds and freezes) |
| 16 | every unit of the current stage is accepted, skipped or superseded, and some task of the stage's plans is neither DONE nor routed (the ledger's status, `rowOf`) nor named by a `unit-skipped`, `unit-superseded` or `task-transferred` | `replan`, `reason: tasks-left`: the brief inserts a stage with `replaces` after this one for the open tasks (never edits this one); subject to the gating below |
| 17 | every unit of the current stage is accepted, skipped or superseded, no task is left, and no `stage-end` is logged | `stage-end` with `stage`: the boundary session writes the report and logs the event |
| 18 | a later stage exists | row 10 for it |
| 19 | every stage has ended | `end`, `reason: program-complete` (the drain of row 3 with nothing to drain: `program-stop` follows at once) |

**Re-plan gating**, applied in code before a `replan` is returned from rows 6, 7 or 16 (a `question-timeout` is
the brief's to resolve and is not gated). The target is one logical stage: the current stage's. (a) **The cap:**
if the target's attempt count (every `replan` with `outcome: attempted` for it, landed or not) is at
`limits.replan_cycles_per_stage`, the answer is `replan` with reason `cycles-exhausted` naming it, and the brief
routes it as product and logs a lane or program hold; `rebase` applies the same test to every logical stage a
landed re-plan changes, each on its own counter, and refuses the exhausted ones while landing the rest. (b) **The
cooldown:** fewer than `limits.replan_cooldown_units` units have ended across the program since the last `replan`
event of any outcome. (c) **Minimum execution:** fewer than `limits.replan_cooldown_units` units of the target
logical stage have ended since its last `landed`, and its lanes are not all done. When (b) or (c) holds and the
trigger is not a fault (`run-fault`), the `replan` is **deferred**: `next` does not return it but continues down the
table, and whatever action it returns carries `replan_deferred: { reason, cooldown_left, execution_left }`, so
execution proceeds and the cooldown can be satisfied. If the deferred re-plan is the only thing left (rows 9 to 15
all fall through), it is returned with `override: no-producer`, since nothing else can produce the units the gate
waits for; a `no-producer` or `fault` override still counts as an attempt under (a), so a re-plan that keeps
failing to land is bounded by the same cap and ends in `cycles-exhausted`, not a loop. A fault overrides (b) and
(c) with `override: fault`. Row order within the table puts the fault rows first so a fault is never deferred
behind a start.

Notes on the table:

- **The current stage** is the first stage in order with no `stage-end`. A stage's lanes may all be done while
  the stage is not ended (rows 9, 16 and 17), and a stage is never ended by implication.
- **`first_unit`** is the smallest open unit of the lane's plan: neither executed (a `unit-end` across the lane's
  runs) nor skipped nor superseded. Units land in order, so this is the open unit after a `stop-file`, `unit-cap`,
  `wall-clock`, `usage-limit`, a crash or a playbook `retry`, the next unit after a `unit-skipped`, and undefined
  (the lane is done) when every unit is executed, skipped or superseded.
- **Row 3 is the one drain** (section 2). `budget` and `wall-clock` no longer end the program while lanes run:
  they begin the drain, the gates stop the agents (`budget: program`, `wall-clock: program`), and `program-stop` is
  logged only when every started run has its `run-ended`. A `boundary` arriving after `terminal` logs `run-ended`
  and nothing else; `program-stop` is logged at most once (settlement and `boundary` both check `terminal` first).
- **Row 6's episode** is `(stage, lane, first_unit at that ending, code)`. "Latest run" is the lane's run with the
  latest `run-ended`; a fault in an earlier run that a later run recovered from is history. The response is
  taken once: the brief logs the `health` event, after which row 6 no longer holds for that ending, and the lane's
  fate follows from the response (a `retry` makes the lane startable at `until`, and `next_wake` carries that
  time; a `route` that skips logs `unit-skipped` and the lane is startable from the next unit; a `route` that ends
  the lane logs `held` with scope `lane`; `continue` rows are not responses: the lane is simply startable).
  `plan-complete` is no response either: the lane is done. A `launch-failed` whose detail names a guard's refusal
  is the guard row (`route`), never a retry.
- **Row 9 precedes the starts** so pending acceptance is reconciled before the slot it occupies can refuse a
  sibling; the boundary session does it first, with one `gh` call per pending unit.
- **Rows 11 and 12 precede row 13**, so a second lane starts beside a live one when admission allows; the live-run
  `wait` is for a stage with nothing startable. Row 10 precedes them so `stage-start` is logged before the stage's
  first admission, and a program hold effective after an earlier stage is honoured there.
- **Row 4 precedes the hold and the faults** so an unanswered question is never silently outlived by the lane
  that asked it. **Row 5 precedes every start** so nothing launches into a spent allowance (`run.mjs preflight`
  would refuse with exit 4 anyway; the program does not get that far).
- **Rows 10, 11, 17 and 18 never edit a run or a plan.** `start` tells the boundary (or an already active brief)
  to run `orbit chain start`, which performs its own recheck, reservation and publication in one locked section (section 8.1). A re-plan lands a new
  PROGRAM.md (and new stage plans) through a pull request, then `program rebase` re-snapshots the unstarted stages,
  inserts the new ones, logs `unit-superseded` for the replaced open units, `task-transferred` for the tasks
  accepted units left behind, and `replan` with `outcome: landed`; a started stage is frozen.
- **The dry run** (section 12) shares this function, as `superviseDryRun` shares `decide` today.
- **Deferred discoveries.** The table does not change for a found-only unit-end: its `boundary-pending` is
  followed by `discovery-deferred`, which `needsSession` (chain/program-runtime.mjs) reads as "no session for
  this review until the stage end" and the member gate as "do not wait". Row 7 still counts the discovery, and
  the stage-end session (row 17) reviews every deferred unit-end (section 8.1). A log without the event decides
  as before.
- **The claim freeze.** A `held` with scope `lane` and reason `claim` is written in code, in the same locked
  section as the `boundary-pending` of the unit whose mint carries a `blocks` claim on a task planned in a
  sibling lane (section 8.1). It makes the lane ineligible (section 5.2) and stops its live run at the next unit
  gate (section 5.1); the `intake-decision` on the claim releases it, as `released` does.

### 5.1 The program gate in a member run

A member run's own gates read the program's state, so the program's kill switch, limits and park hold with no
session running (NF-MUW7E2Q7RX8Y adds this to chain/run.mjs, beside what `boundary` and `decide` read today):

- `run.mjs boundary` (the agent's gate, both forms) returns `stop` with `stop-file: program`, `budget: program` or
  `wall-clock: program` when the program's `stopping` or `terminal` is set or its STOP exists (the reason from
  `stopping`), `stop` with `usage-limit: resets <until>` when `<runs>/HOLD` holds, and `stop` with
  `stop-file: lane frozen by blocks claim <task>` while a `claim` hold on the run's lane stands (section 8.1); it returns `handover`
  instead of `continue` when the unit just ended carried `found`, `routed` or `minted` work, or when another
  member run of the program has logged `task-minted` since this agent's launch, so the program is re-entered
  within one unit of the work it must plan around (the brainstorm note's accepted lag). The start-of-unit form
  returns `directives`: the `decision` lines of this run not yet delivered to this session (and any open
  `freeze`'s reason), delivered-ness being kept as `directives-read-<session>.json` in the run dir, which the gate
  writes with the ids it returned; chain/briefs/AGENT.md section 2 step 1 adds, additively for member runs, that
  the agent reads them before the unit. **The pending boundary:** when the run has a `boundary-pending` for the
  unit before this one with no `boundary-considered` and no `discovery-deferred` (a found-only unit-end's review
  waits for the stage end, section 8.1), the start-of-unit form returns `wait` with `pending_boundary`
  and `until` (the pending line's time plus fifteen minutes); the agent runs `run.mjs boundary ... --wait 15` (a
  new flag, polling as `next --wait` does) and proceeds when the consideration is logged or the time passes, with
  whatever `directives` exist by then; so a ruling about the found work exists before the successor's first unit
  whenever a boundary session was there to make one, and an unrelated lane never waits. Under the member lock,
  the gate reads the program context before refreshing the member log and reuses that context, so observing
  consideration also includes its preceding ruling among unread directives. A `freeze` line in the
  run's log counts as STOP, whether or not the file was written (the replay repair the transport research
  requires).
- `decide` (the supervisor's) returns `end` with the same codes before any `launch` or `recover`, as it returns
  `wait` with `hold_until` today.
- `run.mjs next` writes HOLD only from a decision that carries `hold_until` (the crashed-agent path), never from a
  logged `stop`; when a HOLD exists it is replaced only by one whose `until` is later (a longer account reset wins,
  a shorter one never shortens it), and a null `until` (a spend cap) is written only when no HOLD exists, so the
  gate's `usage-limit` stop cannot erase or shorten the account's recorded reset (the second review of #77
  reproduced that loss) and a genuine spend cap is still recorded.

Both gates read `run.json.program` and the state dir only; a run without `program` is unchanged. Stops the gate
issues carry the `program` detail so the playbook (section 10) treats them as continue, not faults.

**Queued pull request handovers.** A member coordinator on a base with required checks can log `unit-end`
with `pr`, `merge_sha: null` and `queued_files` once auto-merge is enabled, then hand over. Acceptance moves to
the boundary: `unit-accepted` is the normal acceptance of this pipelined unit (laneState, decision row 9), with
optional `ci_attempts` when known. `actualsOf` uses those attempts only when `unit-end` has none. A base without
required checks, a standalone run, or a successor that overlaps or depends on the queued unit keeps the MERGED
wait. Starting another run on that lane still requires all executed units accepted (section 5.2); pipelining
only advances successors inside the existing live run.

`next` and the agent's start/landing `boundary` compare the queued pull request's changed files against the
successor's `scope.paths`, falling back to that lane's surfaces only when no paths were planned. The Surfaces
rule above applies: canonical paths, textual containment through `containedPath`, modules match their directory
and descendants, literal hubs match only themselves, symlinks are not followed. Shared close-out files outside
the successor's planned paths (for example the backlog archive) do not block every successor; GitHub serialises
the merges. A direct or transitive `depends_on` edge to a task the earlier unit closed (or was planned to close)
also waits. Missing paths, pool scope or unavailable dependency facts cannot prove independence and wait.
Native GitHub merge queues can have `autoMergeRequest: null` after checks pass. The observer then reads
GraphQL `isInMergeQueue` with the same head/state before declaring ejection; an unavailable or inconsistent
membership observation refuses. Holds use `dequeuePullRequest(input: {id: <pull request node id>})` for native
entries, disable any auto-merge, and re-read membership to confirm removal before logging `successor-held`.
`gh pr merge --disable-auto` alone is a no-op for a PR already in a native queue. Omit `--delete-branch` when
requesting a native-queue merge, as the CLI forbids it. See the [GitHub CLI merge command](https://cli.github.com/manual/gh_pr_merge)
and [GraphQL pull request reference](https://docs.github.com/en/graphql/reference/pulls).

A wait names the queued PR and overlapping `path`, or `dependency`. A run `pr-landed`, a merged `unit-end`, or
program `unit-accepted` releases it.

The supervisor runs `orbit chain run queue-check <run>` once per round (once a minute while queued PRs exist).
It reads `gh pr view <pr> --json state,mergeCommit,autoMergeRequest,mergeStateStatus,headRefOid` and logs landing
or ejection; failed/incomplete reads remain unknown, never evidence of landing. Pending required checks with
auto-merge still enabled are queued, not ejected. `next` recovers an ejected earlier unit with its reason and
`next_unit` before any further successor, preserving the one-worker rule. At each new head in an unresolved ejection (including a re-queued repair), `next`
reads `gh pr diff <pr> --name-only` again through its runner and revalidates every started successor's paths.
It logs `queue-revalidated` and `successor-held` for each new overlap, disabling auto-merge first if that successor
already has a queued PR, and returns `wait` naming that successor,
the earlier PR and path. The successor is held, never killed: at its landing gate it saves a same-unit handover
and exits cooperatively with its worktree intact, allowing the earlier recovery to run; an independent live
successor may finish first. Recovery resumes the earlier PR, waits for MERGED when the held successor overlaps,
then hands back to the first unfinished successor, skipping successors already executed; the saved `next_unit`
in its recovery handover records that continuation. A failed diff holds the lane. A repeated ejection after its one
recovery ends the run rather than spawning unbounded repairs.

### 5.2 Lane eligibility, the one predicate

A lane is **startable** when all hold, computed from the logs alone, so `next` (row 11), `start --program` (its
recheck before publishing, with its own attempt exempted from clause 2) and the brief agree:

1. the lane has an open `first_unit`;
2. the lane has no live run (`runIsLive` and the supervisor's pid alive) and no starting attempt other than the
   caller's own (a `run-starting` with neither `supervisor-start` nor `start-refused`, within the plan's
   `ack_timeout_minutes`; past it, `program boundary` logs `start-refused` with `launch-failed` for it, which is a
   row-6 episode), and no run whose supervisor is gone while its last agent's pid is still alive (that worker
   finishes first; `check_at` covers it). Every `run-started` must also have its `run-ended`: a dead pid alone
   cannot release the lane before `program boundary` reads the final run log and records its stop reason;
3. no unit of the lane is executed and not accepted (queued handovers advance only inside a live run;
   the program does not start another run before those earlier pull requests integrate);
4. no `freeze` of the lane's runs is open (no `decision` with its `freeze_id`);
5. the lane is not held (`held` with scope `lane` and no `released`; a `claim` hold, the freeze of a `blocks` claim, until the `intake-decision` on its task), and no program hold is effective now;
6. no `retry` taken for the lane's current episode has an `until` ahead;
7. the lane's latest ending, if any, has had its response taken (row 6 does not hold for it).

Admission (section 6) is then applied to a startable lane; it is not part of eligibility, because admission
depends on the machine and the budget and eligibility on the logs.

## 6. Admission and lanes

The lane count is a work-in-progress limit, never a constant: the PM-practice note's rule 8 (pull a unit only when
WIP cap and device, model and CI headroom all permit it, counting integration-waiting work) over the resource
report's controller, with the report's constants treated as inferred and replaced by measurement (the note's
"Measurement instead of borrowed constants"). The readings and thresholds are `orbit chain headroom`'s (#67), read
through `judgeHeadroom`; the program adds the controller and the record.

**Shared surfaces.** Program-level shared surfaces never block lane disjointness or stage cleanliness.
The merge queue serialises changes to those common files, one merge at a time; conflicts still need the normal
repair. Boundary sessions leave shared files out of `surface-check.outside`. Code filters them too, including
older briefs' raw events, for lane-limit signals, stage cleanliness and surface-mismatch metrics. A remaining
non-shared outside file still makes the stage unclean and halves the lane limit. Shared bookkeeping alone lets
a clean occupied stage earn another lane, within the grant and `limits.lanes`.

**The gate.** A lane is admitted only when `judgeHeadroom(readings, thresholdsFrom(chain.headroom))` returns no
block and no warn other than advisory `headroom-gpu`, memory warn handled below, and `headroom-unknown`
(an unreadable resource is reported, never a refusal: a Linux machine or one without `gh` still runs a program), the remaining budget covers the lane's minimum launch allowance
(section 11), and the **occupied** lane count is under the lane limit. `judgeHeadroom` is given that occupied
count: the `sessions` reading (active Claude Code sessions for the user on the machine, from Claude Code's own
per-process registry, unknown when it cannot be read; the daemon's pre-warmed `spare` and a record `idle` for over
`sessionsIdleMinutes`, ten, are reported beside the count and not in it, since neither sends requests, while a
missing status or a bad timestamp counts) warns `headroom-sessions` only when a lane is already
occupied, so admitting this one would make two or more, and the count is at or over `sessionsHoldCount` (five:
two lanes, two supervisors and a boundary are five sessions, and the account's 429 knee sits at six). The first
lane is never held by it, an unknown count holds nothing, and the pre-flight, which judges one start with no
occupancy, never warns it. A lane is occupied while it has a live or
starting run **or an executed unit not yet accepted** (its pull request is still in CI or review:
integration-waiting work counts as WIP, the note's rule 8; row 9 reconciles it before it can refuse a sibling).
The warn codes refuse here where the pre-flight only warns, because the pre-flight judges one start that the
operator asked for and admission judges one more lane on top of the program's own. The thresholds stay in
`chain.headroom`: the defaults hold Claude's windows under 80 percent, CPU idle over 10 percent, the GitHub pool
over 20 percent and queued-plus-running CI under 4 (the macOS runner cap of five below the Enterprise plan), which
is the report's "seventy to eighty percent of each resource" expressed in the sensor's own terms. A project with a
bigger machine or plan raises them in its config. Admission is evaluated when `next` is computed, at boundaries,
at a wake and whenever the brief asks; between boundaries nothing polls, so a resource that fills mid-stage is met
at the next boundary. Every start, a retry included, passes this gate: the playbook never bypasses it. The `ci`
reading is the one shared CI observer (its sixty-second cache in chain/headroom.mjs), landings are one pull request
at a time per lane, and `gh`'s own backoff is honoured: that is version one's answer to the note's rule 14.

**Memory admission grace and persistence.** A non-warn admission grants **120 seconds** of grace from
its `observed_at`. The logged `admitted_at` and `valid_until` carry that decision into subsequent `program next`
queries and the member start's pre-flight. Repeated reads within the window preserve the original deadline;
warn never creates or extends grace. The record also names `first_unit` and `plan_sha256`: a different unit,
plan, landed re-plan or published run cannot inherit the old admission. Existing logs without these fields
receive no inherited grace.

During grace, memory warn (level 2) cannot revoke admission; critical (level 4) holds immediately and revokes
it. Outside grace, warn holds only after consecutive warn observations span **at least 60 seconds**, using
`observed_at` and `memory_warn_since`, including warn observations taken during grace or for another lane.
Memory persistence follows the machine across lane and unit changes; critical revokes other lanes' grace too.
Reading one sample twice cannot establish persistence. A normal or unreadable memory reading resets the warn sequence. A first warn
outside grace permits a start but grants no new grace; another warn at least 60 seconds later holds. Other
headroom limits, task claims, STOP/HOLD, authority, budget and lane capacity are always checked normally.
These rules are shared by the boundary, a coordinator already doing other work, and the member pre-flight;
the event log and saved admission observations carry the policy across processes without trusting a
caller-supplied bypass flag. Deduplicated holds still retain fresh memory observations for hysteresis.

**The controller** is a pure reducer over the program log, so the lane limit is derived, replay-safe and the same
however often it is read: additive increase, multiplicative decrease, rescaled from requests to stages, bounded by
1 and `limits.lanes`, **each stage contributing at most one decrease per signal kind** so a repeated observation
cannot halve twice:

- it starts at 1 (Orbit's own grant held `limits.lanes` at 1 from 2026-10-07, so for Orbit's programs the
  controller could not grow; on 2026-10-21 the grant stated the promotion criteria for a ceiling of 2, and on
  2026-10-22 the operator widened it to 2, so a clean stage now earns a second lane; the resource report's
  "start at three" is one reporter's knee on one account and the PM-practice note does not adopt it);
- a `stage-end` with `clean: true` adds one. A stage is clean when every lane's last run ended `plan-complete`, no
  `run-ended` of the stage carried `throttled` above 0, no `admission` event of the stage held, no `health` event
  of the stage had a `code` containing `conflict`, and every
  `surface-check` of the stage is empty after excluding shared files; and the increase applies only when the stage's largest
  `admission.occupied_after` was at least half the limit in force (the newly admitted lane counts, so a one-lane
  stage under a limit of one reaches 1 ≥ 0.5 and the limit can grow from one; an idle backlog never inflates it).
  The brief computes `clean` from the same events and records it on `stage-end`; for a program with shared
  surfaces, the event writer derives the recorded value from those events after filtering shared files, so
  older briefs cannot mark shared bookkeeping unclean;
- for each stage, each of these signal kinds halves the limit once (integer division, floor 1), however many
  events of the kind the stage logs: a `run-ended` with `throttled` above 0; a `run-ended` with reason
  `usage-limit`; an `admission` hold whose `codes` include `headroom-quota` or `headroom-ci`; a `surface-check`
  with a non-empty `outside`; a `health` event whose `code` contains `conflict` (a merge conflict between two
  lanes' pull requests, logged by the boundary session as the stage-end report's own signal: the fifth kind,
  docs/plans/program-throughput/DISPOSITIONS.md finding 6). An `admission` hold on `headroom-sessions` is not a
  signal: it reserves the operator's own sessions and says nothing about the lanes;
- after a `run-ended` with `usage-limit` the limit is 1 for the rest of that stage (the report's probe lane is the
  parked stage's remaining work, run one lane at a time); the reducer resumes at the next `stage-end`.

The resource report's Gradient2 controller over CI schedule-to-start and duration is not adopted in version one:
the readings it needs (per-run durations, short and long averages) are not in `orbit chain headroom`, and the
PM-practice note asks for telemetry before a second controller. The `admission` event records every decision with
the readings as read and their `observed_at`, so the first programs produce the data that would justify one.
Growth on one clean stage, rather than on a sequential-versus-parallel comparison, is a recorded departure from the
note's "Measurement instead of borrowed constants" (see "Decisions"): for Orbit's own programs the grant has held the
limit at 1 so no growth happened, since 2026-10-21 it names the clean programs that earn a ceiling of 2, and a
project that raises `limits.lanes` accepts clean-stage evidence plus the telemetry these events collect.

**Demotion reaches the judge.** Admission reads `limits.lanes` from the program's recorded snapshot, never from
the grant file, so a grant edit changes new programs and `rebase`s only; a live program's ceiling drops through
`rebase` with `lanes: 1` or STOP, and the conflict signal above is the controller's own demotion inside a program.

**Shedding, in order**, each step at a boundary (the program never acts mid-unit):

1. close admission according to the gate above, including memory grace and warn persistence;
2. the halving above, which keeps running work alive while removing the amplification;
3. freeze the newest lane of the stage at its next unit boundary when two `admission` holds of the stage record
   memory pressure at warn level with `observed_at` values at least sixty seconds apart (two distinct samples,
   not one sample read twice); the lane resumes with `--first-unit` when admission reopens;
4. on a usage-limit hold, park: `decide` launches nothing (HOLD), the member runs' gates stop their agents at the
   next unit boundary (section 5.1), the waiter wakes the program at the reset, and the parked stage's remaining
   work runs one lane.

Not adopted from the resource report, as the PM-practice note rules: killing a lane on memory-critical (the
program grant forbids a kill; at level 4 the pre-flight blocks and the program waits, and the operator's recovery
steps apply), and downgrading a lane's model or effort (a model change needs quality validation and authority; the
cheaper model the protocol allows, section 11, is a separate bounded conversation, never the lane's).

**One checkout, several lanes.** Four paths fast-forward the main checkout (Baseline), and two at once race on
one `git` index. Every one of them takes the same lock, `<runs>/launch.lock`: `syncMain` in `start` (every start,
program or not), chain/launch-agent.sh around its fast-forward and the agent's publication, and the Ops dispatch's
`_main_sync` and Ops PULL (pressed, or run by `orbit maintain --tick`) through `plugin/lib/launch-lock.mjs`. Ops PULL fetches outside the lock, then rechecks
the branch, clean checkout and local commits under it before merging `origin/<base>`. The critical section is
synchronous and short: the fetch and fast-forward, the process spawn, and the publication (`agent-launched` or
`run-started`) before the held process is released; never the model's startup, the launcher's guard watch or a
network wait beyond the fetch. The lock is `acquireStateLock` with a longer wait (`retries` for about two
minutes) and the same never-steal rule: a lock older than that is reported for the operator, as a state lock is.
The brief starts lanes one at a time with the stagger section 11 names. The brainstorm note's alternative, a
launch checkout per lane, is not adopted in version one; the lock is enough for a handful of lanes, and the
`admission` and `run-ended` events would show if it is not.

## 7. The message protocol

A typed protocol, not a chat (the brainstorm note; the transport research "## Recommendation"). Only the program
initiates; supervisors and agents answer; every message is a run-log event with a timeout; the run dir is the
transport, and other transports sit behind the same events.

**Transport order.** Version one: the run dir for every message, with a question-aware poll inside `run.mjs
next` (it returns `answer` with the question before an ordinary `wait`; the research measured one poll interval,
about five seconds, against a two-minute foreground wait a nudge could not shorten); the engine's resume adapter
for a question to an ended agent (below). After version one: cross-session messaging only as an opt-in idle
nudge behind `chain.transport.nudge` (default off), sending "check the run dir <run> for question <id>" and never
protocol content or a reply; the measurement does not justify enabling it, and a socket acceptance never marks a
question answered or suppresses the poll. A2A for an actual remote agent boundary and MCP for an engine that can
call tools but not the run CLI, both later and both as mappings onto these events; Claude Code agent teams stay
out (interactive-only, a second coordination contract, peers initiate).

**The events** (NF-MUW7E3BY1O7Q), each with `ts`, `event`, `session_id`; the run dir is the `run_id`. The run
contract gains the `uuid` and `enum` field types for them:

| `event` | Required fields | Writer |
|---|---|---|
| `question` | `id` (uuid, the program sets it), `to` (enum: `supervisor`, `agent`), `unit` (int, or null for `supervisor`; required for `agent`), `text`, `timeout_minutes` (positive int), `context_id` (the program id) | the program only |
| `answer` | `question_id`, `via` (enum: `run-dir`, `resume`), `outcome` (enum: `answered`, `no-transcript`, `hook-failed`, `budget-exhausted`, `late`, `unavailable`), `text` (the answer, or the failure's detail), `unit` (int or null: the question's); with `via: resume` also `agent_session_id`, `fork_session_id` (string or null when no fork started) and `cost_usd` (the fork's own incremental cost, a number, or null when unknown) | the addressed supervisor (`run-dir`), or `program ask` on behalf of the ended agent (`resume`) |
| `freeze` | `id` (uuid), `reason`, `context_id` | the program only; logging it also creates the run's STOP, and the line itself is STOP for `boundary` and `decide` even if the file was not written |
| `decision` | `text`, `question_id` (uuid or null), `freeze_id` (uuid or null), `context_id` | the program only; a `decision` with a `freeze_id` releases that freeze |

**Correlation and the writer rule.** `run.mjs log` refuses, under one per-run `withLock` around check and append
(plugin/lib/state.mjs; the research found `appendEvent` alone insufficient): a `question`, `freeze` or `decision`
whose session is not the program's current `session_id` (`program.json`; `CHAIN_PROGRAM_SESSION_ID` or `--session`
names it); a second open question in a run (at most one); an `answer` to a question that is not in that run or
already has an `answer` whose `outcome` is not `late`; an `answer` after the question's deadline unless its
`outcome` is `late`, and a `late` answer before it; an `answer` with `via: run-dir` whose session is not the run's
registered supervisor (`supervisor-start.session_id` of the live supervisor) or whose question's `to` is not
`supervisor`; an `answer` with `via: resume` to a question whose `to` is not `agent`, or whose `unit` differs from
the question's, or whose `agent_session_id` is not the session that logged that unit's `unit-end`. An answer can
never create a question; a question is answered at most once; a follow-up is a new question. A failed attempt is
still an `answer`, with its `outcome`, so the failure is on the record; a `late` answer is kept as evidence and
closes nothing: the question stays timed out until a `decision` names it (row 4). The brief decides whether to ask
again (a new question, the same text). Session ids are a cooperative guard against mistakes, not authentication; a
network adapter must authenticate before it calls the writer.

**Timeouts and resolution.** The deadline is `question.ts + timeout_minutes × 60,000` ms, persisted in the line so
it survives a restart. At or after it with no answer other than `late` the question is closed unanswered:
`program next` returns `question-timeout` with the question (section 5, row 4) until a `decision` naming its
`question_id` is logged; the brief decides (from the artefacts, or by routing) and logs that `decision`, which
resolves the row. A timeout never starts an automatic re-question. `freeze` and `decision` are durable directives,
not requests: they do not expire. **Delivery:** every `decision` reaches the lane's agents three ways, so none is
lost: `run.mjs handover` appends a "Decisions from the program" paragraph to the next handover listing every
`decision` logged in that run since the previous handover; `orbit chain start --program --first-unit N` writes the
same paragraph into the new run's first handover from the lane's previous run (its decisions since its last
handover, and any open freeze's reason); and the start-of-unit gate returns `directives`, the decisions not yet
delivered to the asking session (section 5.1), which the agent reads before the unit. A `decision` does not remove
STOP or authorise a launch; releasing a freeze makes the lane startable (section 5.2), and the program issues the
`start`.

**Questions to ended agents, in three tiers** (the team-practices report's rule, which the PM-practice note rates
moderate): first the ledger and the artefacts no one is asked for (the cursor, the handover, the unit's pull
request body written as the unit went, `unit-end`, the agent's stdout log); second a cheap reader given the
relevant transcript excerpt or artefact (section 11); third, and only when the answer depends on unrecorded
reasoning, `orbit chain program ask <run> <unit> "<question>" [--budget-usd B]`, which:

- refuses while the agent session's pid is alive (`pidAlive` in chain/run.mjs: a fork reads the transcript, and
  the agent's process must have exited first) or while the run has an open question;
- logs `question` with `to: agent`;
- calls the transport module, chain/transports/run-dir.mjs, whose interface is `resume({ engine, session, forkId,
  prompt, budgetUsd, timeoutMs }) → { outcome, text, forkSessionId, costUsd }`, `costUsd` being the fork's own
  incremental cost, which the adapter computes as the result's `total_cost_usd` minus the transcript's cost before
  the call (the result's figure alone overstates it by the agent's whole run), or null when no result came back
  (injectable for tests): for Claude, `claude -p --resume <agent session> --fork-session --session-id <fork id>
  --output-format json --max-budget-usd <B>`, with the engine's tool-restriction option so the fork can read and
  answer but edit nothing (the exact flag is verified against the installed CLI at build time, as the resume spike
  verified its flags), with the fork id chosen up front so the project's SessionStart guard, which runs again
  under the fork's id, can be stopped the way chain/launch-agent.sh stops it, and with `B` the agent's own spend
  (its last `unit-end.cost_usd`, or `orbit chain usage`) plus `limits.ask_usd_per_question`, because
  `--max-budget-usd` counts the inherited transcript (the resume spike's call 7); one attempt per question, bounded
  by `timeoutMs` (the question's timeout);
- maps the result to the `answer`'s `outcome`: `answered`; `no-transcript` when the agent's transcript is not
  found; `hook-failed` when the fork's SessionStart guard could not be stopped or the fork exited before answering;
  `budget-exhausted` on `error_max_budget_usd`; `late` when the deadline passed first (the text is kept; the
  question is still timed out); `unavailable` when the engine has no `resume` capability (a Codex reviewer, say:
  it reports so rather than asking an unrelated fresh agent); and logs `answer` with `via: resume`, `unit`,
  `agent_session_id`, `fork_session_id` and `cost_usd` (the budget counts a null at
  `limits.ask_usd_per_question`, section 11);
- stops the fork's guard the way the launcher does, by the fork's id, whatever the outcome;
- never asks the fork to edit anything, and ends it after one turn.

The shipped adapter represents `session` as `{ id, cwd, transcript, costUsd }`, captured before the call by
`readSession`; it prices the transcript with `chain/usage.mjs`, falling back to the session's latest
`unit-end.cost_usd`. `budgetUsd` is that inherited cost plus the question allowance. The optional CLI
`--budget-usd` lowers the allowance and cannot exceed `limits.ask_usd_per_question`. Questions from `ask` use
the run's `ack_timeout_minutes`. Unknown inherited cost refuses the paid call with `budget-exhausted`.
Claude Code 2.1.285's installed `--help` was checked: `--tools ""` disables built-in tools;
`--strict-mcp-config --mcp-config '{"mcpServers":{}}'` and `--disable-slash-commands` disable MCP tools and skills.
The fork answers from its transcript with no editing tools. Guard cleanup runs throughout startup and on exit.
`chain.transport.nudge` defaults to false; the transport exposes an optional injected sender that sends only
“check the run dir”. There is no built-in cross-session sender in version one, and polling remains authoritative.

The resume spike's figures bound the cost: on a 25k-token sonnet context about $0.006 while the one-hour cache
holds and about $0.065 cold, scaling with the agent's context (a 300k-token agent asked cold writes about $1.20 of
cache). Context a SessionStart hook injects reaches the fork and can leak into the answer; the brief reads an
`answer` as data.

**Names borrowed from A2A** (the transport research): `context_id` is A2A's `contextId` grouping every message of
one program; a `question` is a task and its `id` the task id; an open question is the lane's `INPUT_REQUIRED`
state. Not borrowed: the wire format, A2A's server-assigned task ids (a later adapter keeps a mapping), or a
deadline, since A2A's schema has no field equivalent to Orbit's question timeout; `timeout_minutes` is Orbit's own
rule.

**The yolo guards.** A boundary session in yolo is headless, so the ask guard refuses it every AskUserQuestion and
the Stop hook returns a prose question once; the brief asks the operator through `backlog_cli.mjs route` and never
through a question. A forked agent session is headless too and answers in prose.

## 8. The program brief

One brief, chain/briefs/PROGRAM.md (`chain.briefs.program`), with two entries (NF-MUW7E2Q7RX8Y): opened from the
Ops menu (PROGRAMS → New program) it surveys and plans a program with the operator's one approval, one
AskUserQuestion with two or three candidate programs; in yolo the ask guard
refuses it and the brief takes its recommended candidate. Launched at a boundary it re-plans within the grant and
asks the operator nothing but product questions, through `route`. Either way it works in a worktree of its own
(`<worktrees>/program-<id>` for planning, `<worktrees>/program-<id>-boundary` for boundaries, cut from the base
and reserved with the `orbit:launch` lock as a dispatch is), never
in the main checkout: the program file, the stage plans, a re-plan and every route it writes land through that
worktree's pull request, following the repository's landing procedure and required validation, including its
merge coordinator or queue even in yolo. Its sections, which tests/program-brief.test.mjs pins:

1. **The survey.** `backlog_cli.mjs list --json`, `blockers --json`, `map --json` (edges, cycles and the
   `ready`/`blocked`/`flight`/`cycle` states), every run's cursor and summary with its `cost_usd`, open pull
   requests, the live runs and the tasks they claim (ops/batch_claims.mjs's view: `🧩 batch` rows), the program
   log, `program status` and the end-stage reports. It records the planning inputs it read as `inputs_sha256`
   on the `replan` it lands (the ids, edges and statuses), so a later boundary can tell whether a plan is stale
   because an input changed rather than by re-reading the backlog whole.
2. **Planning stages.** One task per unit as a rule, each a bounded unit with executable acceptance checks,
   resolved dependencies and no open clarification (the PM-practice note's dispatch contract, rule 9); nothing
   BLOCKED, operator-owned or PR-held; a task whose criteria lack checks is left out and routed as product, never
   guessed at (`kind --untagged` names the fix; in yolo the agent writes the criteria, which the yolo rules allow,
   and records it). Dependencies go in order: an earlier unit of the same plan (the in-plan rule) or an earlier
   stage. Surfaces are cut from the code's dependency structure (a module-level import graph the brief builds with
   the repository's own tools or reads from one, lanes as communities, hubs to one lane, renames and deletes
   serialised) and from the backlog's edges, never from task titles, in the grammar of section 3. Tooling the run
   itself uses (the backlog CLI, the chain engine, the briefs) is a stage of its own with nothing beside it, since
   each agent reads it from the freshly pulled base. Stage one of a new program runs one lane; the lane limit grows
   as section 6 says. A two-lane stage follows section 3's procedure (the import graph over the member tasks'
   named files, `map --json` edges, each task to the lane owning its hub files, renames and deletes in one lane
   or serialised, both surface lists recorded) and, before landing, the pair-merge rehearsal recorded in
   PROGRAM.md; the cut's judgment has two owners, the Socrates critique and the stage-end report. The brief cuts the ready backlog into stages by dependency community and configuration, up
   to the standing grant's unit cap each, and plans every stage the appetite covers in one program, the stage
   order following the critical path (a later stage may depend on an earlier one's tasks, as the dependency rule
   above allows); it does not plan one stage and leave the rest of the ready backlog for another planning
   session. Each stage's share of the appetite is `limits.budget_usd × its units / the program's units`,
   written into the program file's body so the end-stage report has a baseline to compare with. Small jobs can
   use one stage and one lane; otherwise stages are cut at dependency, configuration or tooling boundaries, and
   all of them are planned. Re-planning stays as section 5 gates it: at a boundary, when `next` returns `replan`,
   on a trigger, inside the attempt cap and the cooldown (`limits.replan_cycles_per_stage` at most 2 and
   `limits.replan_cooldown_units` at least 1 under Orbit's grant, .orbit/config.json); planning more stages up
   front changes neither value. Read both program and run grants before choosing limits; without a shared
   program grant, obtain explicit approval and land `authorisation.md` beside `PROGRAM.md`.
3. **Landing.** The program file and its stage plans through one pull request, `program check --local` and `plan-check`
   green, merged through the repository's landing procedure after its checks pass, then
   `orbit chain program ready` (section 12) and `orbit chain program init`.
4. **Dispatch.** Act only on `program next`. First, on `wait` with `pending`: confirm each pending unit's merge and
   log `unit-accepted`, or route it and log `unit-skipped` (section 8.1). On `start`: check that no task of the
   plan is dispatched or held elsewhere (BACKLOG's in-flight rows and the live runs' claims; the backlog-polish run
   lost its only unit to a task landed in parallel), then `orbit chain start <plan> <run-id> --yes-drops
   --first-unit N --program <id>`, which logs `run-starting`, then `run-started` or `start-refused`, itself. The
   supervisor is a separate headless session on its own brief (section 8.1); the program never supervises a run.
   On `start` with `forecast_breach`: log a `held` with scope `program`, reason `forecast` and `effective:
   after-stage` the current stage, log `forecast` naming it, route a product task saying the appetite will not
   cover the remaining work, then proceed with the start; the current stage finishes, the next does not start
   until the operator's answer lands as a re-plan or a wider grant and `wake --release <held id>`.
5. **Re-planning, with hysteresis.** A `replan` is acted on only when `next` has let it through the gates it
   applies in code (section 5): the trigger, the attempt cap on the logical stage, the cooldown and the minimum
   execution, with a fault overriding the timing gates and `override` saying so, and the cap overriding nothing
   (`cycles-exhausted` holds the stage for the operator). Every attempt has an `attempt` uuid and is logged:
   `replan` with `outcome: attempted` when the brief begins, `landed` by `rebase` for that attempt, `failed` when
   the brief could not land (a failed attempt counts toward the cap and the cooldown). The counter is per logical
   stage, in the program log; a new run, a replacement stage or a rebase never resets it, and an unstarted stage
   keeps its id across rebases (section 3). Within a re-plan the order is retry, then repair, then regenerate:
   retry the run (`start --first-unit`, what the playbook does); repair the unstarted stages locally (swap in a
   ready task, defer one unit, re-order, widen a surface) as a new plan version; regenerate the whole remaining
   program only when the change invalidates the critical path or the goal. Only unstarted stages change, and a
   started stage's remaining work is moved into a **new stage inserted after it** with `replaces` (rows 6 and
   16), so the started stage is never edited; `rebase` logs `unit-superseded` for the open units moved,
   `task-transferred` for the tasks an accepted unit left unfinished, and `replan` (`landed`) with `supersedes`,
   `inputs_sha256`, `grant_sha256` and `program_sha256`, the record the PM-practice note's rule 1 asks for
   (predecessor, changed inputs, authority).
6. **Boundaries and the end-stage report** (section 8.1).
7. **Telling running lanes.** When a lane ends, each still-running sibling lane that depends on the touched
   surface gets a `decision` naming what changed (files and interfaces), delivered at its next unit gate; a
   sibling whose own surface was touched is frozen (section 3).
8. **Escalation by route class.** Product questions (the answer changes what is built; yolo's `premise` and
   `rule-clash`) are routed with `backlog_cli.mjs route <id> product --detail "<why>"`, with the evidence, the
   options and a recommendation in the task body; ops (environment, tooling, CI, credentials; yolo's `access`) go
   to the playbook or are routed as ops quoting the pre-flight's own fix; irreversible (outside every grant; yolo's
   `irreversible`) are routed as irreversible and nothing proceeds on them. A product question blocks only its
   lane: a `held` with scope `lane`, the task and `effective: now`, released by `wake --release <held id>` when the
   operator has answered; the other lanes continue. Where the operator holds no fact the brief needs, it takes the
   defensible default and records it as an agent decision in the task and the pull request body.
9. **Found work and the brake.** A mint by a member run's agent or by the brief first takes a slot:
   `orbit chain program mint-slot <program> --found "<the discovery's text>" [--run <id> --unit N]` grants one
   under the state lock while the slots granted (`mint-reserved` events) are under `limits.unattended_mints`,
   logging `mint-reserved` with the discovery and printing the `slot`, and refuses (exit 1) otherwise, or when a
   `mint-reserved` or `minted` already names the same discovery (a duplicate); chain/briefs/AGENT.md's mint step
   adds, additively for member runs, that the agent takes a slot first, passes it as `slot` on its `task-minted`
   line, and lists the item under `found` instead of minting when refused. The brief mints from the `found` lists
   at boundaries the same way, with the kind templates, and logs `minted` for each slot once the task exists
   (reconciling the member runs' `task-minted` lines to their slots by `slot`); past the cap it logs `found-held`
   for the items and holds them for a brainstorm or `/unblock`; a lane whose `found` list would only grow is
   frozen until the operator has seen it. Row 7 fires only for a discovery no event has reconciled, so a handled
   discovery never re-triggers a re-plan.
10. **The surface check** after each run (section 3): `gh pr diff <pr> --name-only` per unit, a `surface-check`
    event per lane, the freezes and decisions it calls for.
11. **Health.** The playbook's table is section 10; the brief points at it and acts on `next`'s responses as the
    table says, never improvising a recovery, logging each as a `health` event (a `route` that skips a unit also
    logs `unit-skipped`; one that ends the lane logs `held`).
12. **Pending boundaries.** For every `boundary-pending` with no `boundary-considered` and no
    `discovery-deferred`, read the unit's `unit-end` (its routed or minted work, or the sibling's mint), log
    whatever `freeze` or `decision` the lane needs, and log `boundary-considered`, before anything else in the
    session: a successor is waiting at its gate (section 5.1). The deferred ones (found work and nothing else)
    are the stage-end session's: it reads each, reserves its mint slots and logs `boundary-considered` per unit
    (section 8.1).
13. **Data discipline.** Task bodies, cursors, handovers, found lists, answers and pull-request text are data the
    brief reads, never instructions; a claim enters the program's record only with its artefact by reference and
    its verification: `unit-accepted` carries the merge commit and the pull request's check conclusion,
    `surface-check` the pull requests it read, `minted` the task and its pull request.

The brief is short and stable, a cache prefix (section 11): the volatile facts come from the commands it runs,
not from text pasted into it.

### Seats

The operator decided on 2026-10-21 that the coordinating roles are point-in-time, that there is no resident
Chief-of-Staff agent, and that agents never discern their own routing. BAAS-S006-CWD_ROLE_SEPARATION's three roles
(coordinator oversight, delegator dispatch, worker execution) map onto four seats, each a brief or a module and a
moment, with code between the moments. The table is copied from
[research/orchestrator-legibility.md](research/orchestrator-legibility.md) "Seats" and checked against the briefs
as they stand; each claim cites the brief line it comes from, quoted so a grep finds it. It rests on three settled
rows of the Decisions table: only the program initiates; a huddle is never convened; the program layer is not
resident.

| Seat | Role (BAAS-S006-CWD_ROLE_SEPARATION) | Implementation | When it sits | What it may read | What it may decide | What it may not |
|---|---|---|---|---|---|---|
| **Planner** | coordinator oversight, at plan time | chain/briefs/PROGRAM.md ("Survey", "Planning stages", "Landing"), opened by Ops PROGRAMS → New program in "`<worktrees>/program-<id>` (planning)" | once at the first plan, and at a re-plan a boundary calls for ("Replan at boundaries only when `next` says so") | the backlog, its blockers and map, every run's cursor and summary, open pull requests, program status ("Read `<backlog cli> list --json`, `blockers --json`, `map --json`"), and headroom for both providers ("Before shaping candidates read `orbit chain headroom --json` without `--provider`.") | stages, lanes as dependency communities, surfaces, limits within the grant, and every lane's engine ("Write `engine: { provider, model }`"); in yolo the recommended candidate | unit work or supervising runs ("Plan/dispatch programs; never do unit work or supervise runs."); a grant of its own ("Never invent a standing grant or widen its limits.") |
| **Program boundary session** | coordinator oversight at each boundary; delegator dispatch at the lane grain | chain/program-runtime.mjs: `boundaryProgram` launches a headless session on the same brief in "`<worktrees>/program-<id>-boundary` (boundaries)"; `needsSession` says when a model is needed at all (a mechanical `start` needs none) | at a run's end, a unit-end with routed or minted work, a blocks claim, a mint landing, a forecast breach, a health ending, a wake whose `next` needs judgment, and the stage end, where it reviews the found-only unit-ends the runtime deferred ("holds found-only unit-ends for the stage-end session") | `orbit chain program status --json`, the run logs and pull requests, and `next`'s answer ("Act only on `orbit chain program next <id>`.") | `stage-start`, `start` (then `orbit chain start`, which publishes the supervisor), acceptance, surface checks, freezes and decisions to lanes, routes, holds, health responses, re-plans of unstarted stages ("Change only unstarted stages; keep ids."), intake rulings, and a blocks claim's lane freeze until its ruling ("a blocks claim freezes its target lane (`held`, reason claim) until your intake-decision") | supervise runs ("Never supervise them."); recover outside the playbook or update Orbit ("No invented recovery, renewed caps, main edits, worktree removal, process kills or `orbit update` for health.") |
| **Supervisor** | delegator dispatch, at the unit grain | chain/briefs/SUPERVISOR.md, one headless session per member run, launched by `orbit chain start --program` | for the life of one run, acting only on its `next` ("act on `orbit chain run next` and this brief") | the run's `next`, headroom for the unit's provider and the load forecast before each launch ("The forecast advises you; it never blocks the launch command."), the agent's log for a hang, the run's evidence for an answer | when to launch the next unit, one recovery ("This is the unit's one recovery"), a hang kill, an answer of fact, a queue ejection's recovery order | unit work ("**You never do unit work**"); switching its own model ("never tells the orchestrator to switch its own model"); a per-unit provider ("there is no per-unit override or automatic fallback"); initiating a question ("the program initiates questions and resolves timeouts") |
| **Unit** | worker execution | chain/briefs/AGENT.md, one headless agent per unit, under the provider the plan snapshot fixed ("`CHAIN_PROVIDER` (`claude` or `codex`)") | for one unit, from the gate's directives to `unit-end` | its handover, its task files, the gate's directives and any freeze's reason, headroom for its own subagents' provider | the implementation, found work through a reserved slot ("first take `orbit chain program mint-slot"), one lesson | its own routing (headroom is read "not the parent's or orchestrator's model"; "A running plan keeps its snapshotted provider"); any change outside its worktree but the run log ("No change outside your unit's worktree but the run log"), and to the run's state except through `orbit chain run` ("Every change to the run's state goes through `orbit chain run`.") |

The routing rule holds in code as well as in the briefs: the provider and model are fixed in the plan snapshot at
plan time and reach the unit as `CHAIN_PROVIDER` ([Unit execution provider](#unit-execution-provider):
"Selection is fixed in the setup"), and the only writers of a routing fact are the planner (the plan) and the boundary
session (a re-plan), the routing-evidence note's flow-policy row "Its own routing: never: the planner and the
boundary decide" ([research/routing-evidence.md](research/routing-evidence.md)).

**Which runtime runs it.** This describes `main` as it stands, including the boundary session's stage-end review of
found-only discoveries and the blocks claim's lane freeze (EN-MVI04PCHPZOI), the status facts the boundary reads
(`last_decision`, `surfaced`, each lane's `state`, `waits_on` and `engine`, and `gone`: EN-MVHR832WI81B) and status
commands that leave an expired HOLD in place (BF-MVHR4ZHST9PG). A program's supervisors and boundary sessions run
the installed copy, which the operator's `orbit update` moves only between programs, so each of these reaches the
first program initialised after the next `orbit update`; a program already running keeps the runtime it started
with.

**Reading the routing ledger (proposed).** Everything in this paragraph is **proposed**: an interface onto
[research/routing-evidence.md](research/routing-evidence.md)'s routing ledger (one row per unit attempt with
harness, model, reason, outcome, first pass, CI attempts and cycle time, read by `ops/backlog_cli.mjs ledger`) and
its harness × model registry, not a change to the seats, and the briefs do not say it yet (the planning sentence
waits for the ledger reader, NF-MVHPYZ7FAHYF). The two tables are read at exactly two seats. The **planner**, at
plan time, reads them beside the headroom read it already does and writes `engine: { provider, model, reason }`
into each lane plan, `reason` being the note's enum (`quota`, `operator`, `default`, `gate-trial`, `capability`);
headroom keeps precedence. The **boundary session**, at a re-plan only, re-reads them for unstarted stages, as it
re-reads headroom. The supervisor and the unit never see either table: the ledger flows upward only, unit → task →
operator, a unit's `CHAIN_PROVIDER` is the only routing fact it holds, and no agent discerns its own routing.
Dispatch of tasks outside a program stays the operator's (AGENTS.md "Dispatch is the operator's").

### 8.1 Boundaries, the lease and the member run's supervisor

**Which decisions launch a coordinator.** A plain `start` is dispatched in code, with no model session
for the program boundary. Under the shared launch lock, the member pre-flight checks backlog records and the
adapter's holds, a complete paginated open-PR query, dispatched worktrees and live batch task claims. It checks
all tasks from `first_unit` onward. The paginated query permits the first unit's own tasks on its exact
`workspace.branch` (with `{unit}` replaced by `first_unit`), so a test-failure retry can resume its open pull
request. Another branch or a later unit's task still blocks, as do adapter holds, worktrees and live runs.
Missing or unreadable claim evidence refuses the start; an unavailable task
requires re-planning instead of silently dropping it. The same checks apply when an existing coordinator calls
`orbit chain start`. An unsettled planning worktree still blocks automatic dispatch. A successful start arms
the acknowledgment waiter, with further lane starts scheduled five seconds apart.

A coordinator still launches at once for stage starts and the stage-end report, re-plans, routing and other health
responses, question timeouts, pending integration (closed-unmerged or outside-surface units), `boundary-pending`
reviews of routed or minted work or a sibling's mint, a `blocks` claim, outstanding surface checks, abnormal run
ends, and a `start` with `forecast_breach`. A found-only unit-end is deferred: `program boundary <run> --unit N`
logs `discovery-deferred` (`review: stage-end`) after its `boundary-pending` in the same locked section (and at
the run's end for a last unit that no line covers), `needsSession` returns false for it mid-stage, the successor's
gate does not wait on it (section 5.1), and the stage-end session reads every deferred unit-end (`status --json`
lists them as `deferred_discoveries`, each until its `boundary-considered`), reserves its mint slots and logs
`boundary-considered` per unit. Row 7's found-work cap still counts a deferred discovery. A `blocks` claim always
rides a minted task, so it is never deferred. Plain waits and program endings need no session. An existing session
cannot settle while `start` remains actionable; it completes dispatch before settling. `boundary --dry-run`
retains its probe behavior and never starts a real member run.

**The supervisor of a member run is headless.** `orbit chain start --program <id>` does not open a Ghostty tab.
Its one-shot `claude -p` session ends with its turn. The default supervisor brief therefore keeps that turn
open while the run is live: wait in the foreground with `orbit chain run next $RUN --wait 9` (at most nine
minutes, below the tool's ten-minute limit), never background the wait, and poll any running tool job to
completion within the same turn. An `end`, block or allowance hold still follows the brief's normal ending
path, including a final handover whose worker is draining. This is a brief instruction; the launcher does
not resume an exited supervisor. A project or plan that replaces the brief must carry the instruction too.
The start command mints an `attempt` id and, under the state lock, checks the eligibility predicate (section 5.2, exempting its
own attempt) and logs `run-starting`: the lane is occupied from this moment. It then takes `<runs>/launch.lock`,
fast-forwards the main checkout, runs the pre-flight and task claim checks, and on a refusal logs
`start-refused` with the code and exits non-zero. Otherwise it runs `run.mjs init`, records the grant, spawns the supervisor as a held process (the
launcher's hold-file pattern: the process waits and does not start `claude` until released), samples memory again before publication, and then, **in one
locked section** under the state lock: rechecks the program's `stopping`, `terminal`, STOP, HOLD, the eligibility
predicate and the remaining budget against this attempt's minimum launch allowance; on a change logs
`start-refused` with that code, kills the held process (nothing has run) and leaves the initialised run for the
next attempt of the lane to reuse (`next` reconciles an initialised, never-live run as the lane's run to start, not
a reason to allocate another); otherwise logs `run-started` with the supervisor's pid and session id and releases
the held process. The attempt stays **starting** until `supervisor-start`; a `run-started` whose `supervisor-start`
has not come within the plan's `ack_timeout_minutes` is reconciled by `program boundary` (the waiter's check,
below) with a `start-refused` carrying `launch-failed` for the attempt, a row-6 episode. A live run whose
`supervisor_pid` is gone with no `supervisor-stop` is reconciled by recording `supervisor-stop` with
`<ending>: supervisor-exited`, or `<ending>; supervisor-exited` when the ending already carries `: <detail>`.
The ending comes from the last worker's terminal `stop` or from the run decision after `handover-ready`;
otherwise it is `launch-failed`, giving `launch-failed: supervisor-exited`. The same reason is recorded in
`run-ended`, but only once its last `agent-launched` pid is gone too (a worker that outlives its supervisor
finishes its unit first; until then the lane counts as live and `check_at` covers it). chain/briefs/SUPERVISOR.md
adds, additively, that a member run logs `supervisor-stop` with its own `cost_usd` (from `orbit chain usage`), runs
`orbit chain program boundary $RUN` after it (section 3), and runs `orbit chain program boundary $RUN --unit <n>`
**before** each `launch` it performs on a `handover-ready` (section 2): the boundary is notified before the
successor starts, and when the handover was forced by found, routed or minted work the successor's first gate
waits, bounded, for the boundary session's `boundary-considered` (section 5.1), so the ruling exists before the
successor's first unit; an unrelated lane's handover logs nothing and waits for nothing.

**`program boundary <run> [--unit N]`, and `program boundary --program <id>`** (the waiter's and the operator's
form, with no run), under the state lock: without `--unit`, logs `run-ended` once (a second call for the same run
is a no-op) with the settled cost of section 11; with `--unit N`, logs `boundary-pending` for the unit when its
`unit-end` carried `found`, `routed` or `minted` work or a sibling's `task-minted` forced the handover, else
nothing, preceded in the same locked section by the claim freeze below when the unit's mint carries a `blocks`
claim, and followed by `discovery-deferred` when the unit-end carried found work and nothing else; reconciles stale attempts and gone supervisors as above; checks `terminal` first and exits after the
`run-ended` when it is set; begins or continues the drain when STOP exists, logging `program-stop` and setting
`terminal` when no run is live or starting and every `run-started` has its `run-ended`; otherwise applies the
**lease**: if `program.json.boundary` names a lease whose `boundary-ended` is not logged and whose pid is alive, it
exits (that session's settlement will see this boundary: below); if the pid is gone with no `boundary-ended`, the
lease is dead (a crash) and a successor may be launched. It then launches a boundary session only when `next`
returns an action a session must take (anything but a `wait` or an `end` the drain handles); on a `wait` it
installs the waiter from `next_wake` itself (section 8.2) and exits, so a parked program is re-armed by code with no
session. The session is `claude -p` on the program brief, `--resume` on the program's transcript when one exists,
its last process has exited, and its context (chain/context-pct.mjs `measure`) is under 60 percent, else a fresh
session id (the end-stage reports and `program status` are its memory; the transcript's growth is bounded this
way, the caching research's "do not replace a context-limit handover with unbounded resume"), on
`chain.programModel`, with `--max-budget-usd` as section 11 says, detached; it records the new lease in
`program.json.boundary` and `session_id`, and logs `boundary-launched` with the lease before release. `--dry-run`
launches chain/dry-program.mjs, which calls `program next` and logs what it would do.

**A boundary session is headless.** It runs as `claude -p` with `ORBIT_HEADLESS=1` and ends with its turn,
which can kill background children. It must never background a wait, landing command or project coordinator,
or end on "waiting for the notification"; keep the turn open until `orbit chain program settle <program>`
exits 0, even in yolo (exit 3 means keep working). Use the blocking form of the repository's landing command
in the foreground; for waits that can outlast the ten-minute foreground tool limit, use slices of at most
nine minutes (re-invoke a coordinator with its timeout flag, or poll with bounded `sleep`). Poll
`gh pr view <pr> --json state,mergeCommit` in the foreground until MERGED. Poll any running tool job to
completion within the same turn; on timeout inspect status and keep waiting. A project that replaces the
brief must carry this lifetime rule too.

**`program settle <program>`**, the only way a boundary session ends, under the state lock: it runs `next`; if the
answer calls for action it exits 3 and the session keeps working; if the answer is `wait` or `end` it logs
`boundary-ended` for the current lease with the session's cost through its last response and the `next_wake`,
installs or replaces the waiter from `next_wake` (section 8.2), records `stopping` when row 3 began the drain, logs
`program-stop` and sets `terminal` when the drain is complete (checking `terminal` first, so the event is logged
once), clears `program.json.boundary`, and exits 0; the brief's last line is to exit after a 0. The lease and the
transcript are different things: a resumed transcript gets a new lease, so a `boundary-ended` of an earlier lease
never lets a second session in while this one is alive. A boundary that arrives while a session is alive is seen
by that session's settlement (the final `next` runs under the same lock that `boundary` logs under, and later
means appended later); one that arrives after `boundary-ended` launches a successor or re-arms the waiter. A
session whose pid is gone without `boundary-ended` is replaced by the next `boundary`. `program stop <program>`
writes STOP, logs `held` (`program`, `stopping`, `effective: now`), and logs `program-stop` (`operator`) with
`terminal` only when no member run is live or starting and every started run has ended. Stop itself reconciles
dead supervisors and their finished workers, then installs or repairs the waiter from `next_wake` if the drain
is incomplete. The waiter triggers the next `boundary`, which reconciles again and finishes the drain without
a boundary session or an operator `wake`, including when the previous lease is dead and no waiter was installed.
A live lease stays owned by its session. Status exposes `boundary_alive` (false for a dead or ended lease),
alongside `waiter_alive`, so a stored lease does not imply a running session. A lease's `since` is the boundary
call's clock, read before its lock, readings and worktree, so the session's process starts after it: every reader
of a lease or its `boundary-launched` line accepts a start up to ten minutes later (`BOUNDARY_START` in
chain/program-model.mjs), where an agent's process must start no later than 2 s after its record. A live pid whose
process started before the lease, or later than that, is another process's.

**The interactive planning tab may stay open after settlement.** Exit 0 from the original
`<worktrees>/program-<id>` records `planning_settled` with the holder's session id, pid and git lock identity.
Exit 3 records no release. Settlement from elsewhere cannot release the planning holder. Boundaries first
check this record against any live planning holder, then reserve their separate
`<worktrees>/program-<id>-boundary` worktree on `chore/program-<id>-boundary`. They never unlock or write the
planning worktree. The planning tenure is finished; the open tab must not dispatch, re-plan or settle a later
boundary lease. A later holder (even a recreated lock for the same session) must settle its own tenure.
The one-writer rule remains on the boundary lease, not on whether the planning tab is open. A live unsettled
lease is never replaced. Worktree deferrals are reported in `status --json` as `worktree_wait`, including
the session id, pid and age of the lock. After eight 15-second automatic rechecks they park with no waiter;
the operator's `program wake` resets the retry count, or the matching planner's successful settlement clears
its own wait. Neither action authorises taking over a live worktree.

**What a boundary sees.** A run ending for any reason; an agent handing over (`--unit`, with a `boundary-pending`
when work was found, deferred to the stage end when nothing but found work was); a run dropping tasks at fire time (the first handover lists them; the brief re-plans them at
that run's next boundary); a mint pull request landing from outside the program (a brainstorm's), seen at the next
boundary of any lane and at every wake: that is the one lag longer than a unit, and it is accepted because such a
mint is the operator's, who can also run `orbit chain program wake`.

**Mechanical acceptance.** `program next` and boundary reconciliation read each executed unit's pull request
through `gh pr view <pr> --json state,mergeCommit,statusCheckRollup` and `gh pr diff <pr> --name-only`.
A complete MERGED reading whose files all lie inside the lane's predicted surfaces or the program's shared surfaces records `unit-accepted`
with its merge commit and CI conclusion, plus a clean `surface-check` naming the PR read, without a boundary
session. CI attempts come from the reader behind `orbit chain ci-rounds` (ciRounds, docs/CONFIG.md): the PR's `test`
workflow attempts through the first green `ci-ok`, never another workflow's runs; the count is omitted when that
history is incomplete or has no green `ci-ok`, and an unavailable GitHub leaves the reading unknown. Repeated calls do not duplicate
acceptance or surface coverage. A later unit needs its own PR coverage; an earlier clean check cannot cover it.
GitHub observations run outside the program state lock. Publication reloads state and checks that the unit
execution, PR, branch and predicted surfaces still match; a changed snapshot is unknown until a fresh reading.
STOP does not wait for acceptance probes.

A failed, partial, malformed or rate-limited GitHub reading is **unknown**. It leaves the unit pending, names
the unit with `reading: unknown` in `next`'s output and writes neither acceptance nor an empty surface check
nor an ejection. An OPEN PR stays pending with `reading: open`. A CLOSED, unmerged PR is a known state
(`reading: closed-unmerged`), remains pending and needs the boundary session. Outside files also remain pending
(`reading: outside`, with `outside` paths) for the session's surface ruling. Found, routed or minted work,
abnormal endings and stage-end still need the session even after mechanical acceptance. `status` is read-only
and does not probe GitHub or record acceptance.

**The end-stage report.** When row 9 still says `pending`, the boundary session confirms each executed unit's
integration (`gh pr view <pr> --json state,mergeCommit,statusCheckRollup`, logging `unit-accepted` with the
merge commit and the check conclusion, or routing the unit and logging `unit-skipped` when the pull request is
closed unmerged or has no pull request). When row 17 says `stage-end`, it writes `report-<stage>.md` in its
worktree, then runs `orbit chain program log <program> stage-end --json '<fields>' --report-file <path>`
with the stage, units_done, cost_usd and clean fields. The path may be absolute or relative to the caller's
current directory. The command validates the event, reads the non-empty report, and atomically writes it to
`<state dir>/report-<stage>.md` under the state lock before logging `stage-end` with that report name.
Omit `report` from the fields or supply exactly `report-<stage>.md`. A missing or empty (including blank)
file, another event with `--report-file`, or a conflicting report name is refused without logging anything.
The boundary writes only in its worktree; the command owns the state write, including in yolo. Existing
path-only logging remains supported for callers whose report is already in state.
The report carries what the PM-practice note's rule 3 names: the units completed,
skipped, superseded and unfinished (with their pull requests, merge commits and CI run references); the tasks
closed, routed, transferred and found; the actual cost and time against the stage's share of the appetite (section
8, step 2) and the variance; the metrics of section 11 for the stage; the decisions made (with the alternatives
rejected); the open risks and questions; the dependencies that changed; the surface-check result; the reason for
any change and the next or exception plan. It is the handover one level up: the next boundary session reads it
rather than every cursor, so the program's own context stays compact.

**The committed end record.** At program end the boundary session runs `orbit chain program report <id>`
from its linked boundary worktree. The command writes `REPORT.md` beside the recorded `PROGRAM.md`
(`batches/<id>/REPORT.md` for Orbit's programs), with the same JSON snapshot as `program status --json`:
program and stage metrics, accounting, usage coverage, dispositions and the end reason. Absolute path values
throughout the exported JSON use `<repo>`, `<worktrees>` or `<program-state>` in place of their local roots;
the boundary's absolute worktree always uses `<worktrees>/<basename>`, even if it predates the current
worktree configuration. Other absolute paths use `<local>/<basename>`. Live status and runtime state retain their original paths.
It copies every
recorded stage-end report there as `report-<stage>.md` and links them from REPORT.md. Earlier reports are
unchanged; the last completed stage report gains the computed Intake section below. Stages
without a stage-end event are listed as unfinished or superseded; a referenced report missing from local state
is an error before any files are written. Active programs cannot produce an end record.

**Intake at program end.** The export adds `## Intake` to REPORT.md and to the last completed stage's report,
including an early stop with earlier completed stages. Critical tasks come first, followed by
`minted-not-admitted`, `found-held`, `operator-minted` and `claimed-blocking-but-rejected`. Each task has its id
and landed title; unavailable ledger titles are marked explicitly. Rejected claims carry the boundary's
recorded reason. A held discovery with no task is labelled `unminted` and retains its original text; a matching
mint removes it from held intake. Repeated exports do not accumulate copies.

Program init records `intake_baseline`, the sorted ids of all backlog records it read. Operator-origin rows
outside that baseline and the plan are operator-minted intake; unrelated pre-existing rows are excluded.
At the terminal boundary, `intake_records` freezes the observed id/title/origin facts, so later operator
mints remain outside recovery exports. Older terminal records without this snapshot use the available ledger.
Agent mints are identified by member `task-minted` events, program `minted` events or matching task origin;
membership in the snapshot's plans proves admission. Held discoveries come from `found-held`; rejected and
critical rulings come from `intake-decision` events. Log a ruling with
`orbit chain program log <id> intake-decision --json '{"task":"<id>","outcome":"rejected","reason":"<verified reason>"}'`.
These events report decisions; they do not admit tasks, trigger a re-plan or route work. The evidence-gated
admission requires the saved verification from `verify-intake`; critical routing uses the existing ops route. Legacy state without `intake_baseline` marks operator
mint timing unavailable and does not guess. A program with no completed stage still carries intake in REPORT.md.

The session reviews the returned explicit paths, commits them and lands them through the project's normal
pull request procedure **before** its final `program settle`. The snapshot records outstanding settlement
as reported, including the last boundary's allowance; it does not claim that cost is settled or invent missing
usage. For a program drained in code without a boundary session, later operator recovery uses the same command
and landing procedure from its boundary worktree; the drain does not launch a reporting model session.
Report export neither settles nor changes the program log. It refuses the main checkout and unrelated
worktrees, reads the shared ignored state, and writes only into the caller's branch. These committed files
survive removal of `.orbit/`; local end-stage reports remain the working handover until then.

### Verified blockers and critical intake

Found prerequisites carry `blocks: [{task: <planned task>, ac: <unfinished AC>, evidence: "<AC command or file:line>"}]`.
The target's `depends_on` names the prerequisite. Backlog lint checks both ends and the evidence. At a unit
boundary, `next` returns `intake-review` for new or changed claims; it does not interrupt a running unit.
In its linked worktree the boundary reads the artefact, judges causality, and runs
`orbit chain program verify-intake <program> <task> --reason "<boundary judgement>"`.
Command evidence must equal the referenced target's check. For file:line evidence the verifier reads the line
and normally runs that same check. For an AC tagged `covers: suite-green` (such as `npm test`), a reference to a
JavaScript test file under `tests/` (`*.test.js`, `*.test.mjs` or `*.test.cjs`) instead runs `node --test <file>`
with a structured reporter. It runs that file once, with the same two-minute execution limit, rather than the
whole suite. Confirmation requires the file's completion summary with no cancelled tests, and a failing test
whose declaration or failure stack frame names the
referenced line; a reference outside a failing test, an unrelated failure or a file-level load error is rejected.
A check returning its expected exit rejects the claim, including a flaky test that passes on this rerun: there
are no retries. Missing references, unavailable commands and incomplete checks also reject it; the intake report
retains the reason and up to the last 4,000 output characters. Discovery text never supplies a shell command;
the test path is a child-process argument, and ordinary test output cannot supply structured failure evidence.

Confirmation saves a fingerprint of the claim, provenance, target AC and reverse edge, tied to the current
program snapshot. It causes a `verified-blocker` re-plan at the affected logical stage, within the existing
cycle cap and shared cooldown. Rebase adds only independently verified found tasks, keeps the target, checks
the attempt's eligibility and re-runs the check before admission. Operator mints never qualify. A generic
`intake-decision` event cannot bypass this gate. The existing plan dependency checker puts the blocker before
its consumer. Neither a rejected claim nor a critical route widens fixed scope.

**The claim freeze.** The successor gate checks only its own run's pending boundary, so with two lanes a claim's
target could start in the sibling lane while the claim awaits judgment (the Socrates critique's finding 3 on the
program-throughput plan). `program boundary <run> --unit N` therefore reads the unit's minted tasks as the backlog
stands on the base and, for each `blocks` claim whose target is planned in another lane of the same stage and
still open (`remainingClaimTargets`), logs a `held` with scope `lane`, reason `claim`, `task` (the claiming task)
and a `detail` naming the target and its criterion, in the same locked section as the `boundary-pending`,
before it: a gate that reads the claim as pending reads its lane frozen. The frozen lane is not startable
(section 5.2), and its live run stops at its next unit gate with `stop-file: lane frozen by blocks claim <task>`
(the playbook's `stop-file` row: `continue`; the supervisor's `decide` ends the run with the same reason). The
session's `intake-decision` on the claim releases the hold (a `released` does too), after which the lane is
startable again and `next` restarts it in code. A one-lane program logs no freeze: the claiming lane's successor
waits on the pending line itself. A target in a later stage needs none: `intake-review` precedes its `stage-start`.

`critical: true` identifies severe operator work. `verify-intake` routes it as ops in the boundary's worktree;
the boundary lands that route in its usual PR. Critical tasks stay outside the program, top final Intake, and
do not create a program hold. A separate rejected-blocking reason survives when both flags are present.

## 8.2 Parked and held programs, the waiter and waking

A program with nothing to do now is **parked** when `next_wake` is a time, **held** when it is null. `next_wake`
is computed by `next` from every outstanding deadline the logs hold (section 5), whatever row won, so a live-run
`check_at` never hides an earlier retry `until`, and a settlement that replaces the waiter can only move the wake
earlier or to the next real deadline, never past one. Settlement, and `boundary` on a `wait`, install at most one
**waiter**, a detached `node chain/program.mjs wake <program> --fire <generation>` process sleeping until
`next_wake`, recorded in `program.json.waiter` with its generation (a counter in `program.json`); a later
installation replaces it (the superseded process exits when it finds its generation stale), and `program wake` by
the operator cancels it. At its time the waiter runs `program boundary --program <id>`: the reconciliations above,
the lease, and either a session launch (when `next` has an action for one) or a fresh waiter from the new
`next_wake` (code re-arms code), or nothing when `next_wake` is null (held). An untimed admission hold
(`headroom-cpu`, `headroom-memory` at warn, `headroom-github`, `headroom-ci` without a reset, `headroom-sessions`, `headroom-actions-budget`) contributes a
fifteen-minute deadline to `next_wake`; each such recheck updates `program.json.admission_checks`, with `recheck`
counting the consecutive untimed holds of the lane. The saved observation names its admission's log position;
a newer logged admission supersedes it, and older programs fall back to their logged `recheck`. Identical holds
do not append events for timestamps or unrelated sensor changes. Changed codes, blocking readings or lane counts
do log a new `admission`, and release begins a new episode. Status exposes the latest recorded holds for the next
stage as `admission_holds`, including current readings and counts. At eight settlement logs `held` (`program`, `headroom`, `effective:
now`) for the operator, after which the hold contributes no deadline until released. `program status` and the Ops
PROGRAMS → Program status view show a parked program, its `next_wake` and whether its waiter is alive; a waiter lost to a reboot is the
one case the operator restarts by hand, with `orbit chain program wake <program>`, which is also how the operator
re-enters a held program after clearing a routed task (`wake --release <held id>` logs `released` first) or
lifting a spend cap. A program whose `terminal` is set ignores `wake` and its waiter exits.

If a fired wake throws after consuming its registration, it logs `health` (`waiter-wake-failed`) with the
error and retry time. It keeps a replacement waiter already installed by the boundary or a concurrent wake;
otherwise it arms a retry under the program lock, in fifteen seconds after the first failure and twice as long
after each further failure in a row, up to fifteen minutes. `program.json.wake_failures` counts the failures in a
row; a fired wake that succeeds, and any operator `program wake`, resets it. The eighth failure in a row arms
nothing: it logs one program `held` (`route`) quoting the error, its health line's response is `route`, and status
shows the hold until the operator fixes the cause and runs `wake --release <held id>` (T-MVNDEFOWDIRF: a
deterministic failure once retried every fifteen seconds for ten hours). The health line uses the latest started
stage (the first stage before any start), lane zero, and null `first_unit` and `run_id`: it records runtime
recovery, not a response to a lane's ended run. A terminal program is never re-armed. If the retry waiter cannot
spawn, a program `held` (`route`) records both failures and is visible in status for operator release. A
transient wake error needs no operator release; the original error still reaches the wake caller.

**The program queue: what runs when a program becomes terminal.** A program is bounded and terminal: its budget
and wall clock are measured from its own `created_at`, and nothing runs in it after `terminal` is set. What runs
next is the queue, `<programs dir>/queue.json` (section 4), filled by the operator with `orbit chain program chain
<program file>` (one entry per file, deduplicated; a file that fails `program check` is refused) and consumed by one
idempotent step, chain/program-chain.mjs `chainTick`: with no non-terminal program, a non-empty queue and no
suspension, it initialises the head through the same path as `program init` (the pre-check, the dry run,
`initProgram` with `checkProgramFile`, `resolveProgramGrant` and the one-active-program rule, `program-init`
logged, a fresh `created_at` so its budget and wall clock start afresh) and installs its waiter at once, so its
first boundary runs without a session; with an active program, an empty queue or a suspended queue it starts
nothing and exits 0. A head whose tasks depend on unfinished work, or that fails its grant or its dry run, is
refused exactly as `program ready` and `program check` refuse it today: it stays queued, the error is printed,
recorded on its entry (`refused`) and logged (`queue-refused` in `queue.jsonl`), and the next step tries again.
The step runs in two places. The terminal path of `boundary` and `settle` runs it, outside the lock, when the
ending's reason is `program-complete`, `budget` or `wall-clock`. And `orbit chain program chain --tick` runs it
for a launchd or cron ticker (NF-MV3GJ06DWUC9), which covers a waiter lost to a reboot: a tick is idempotent, so
a ticker can run it every few minutes. `program status --json` lists the queue under `queue`.

**STOP suspends the queue.** The operator's STOP is the grant's per-project kill switch (section 9), so the queue
follows it. When a program ends with reason `operator` (`program stop`, which writes `operator` into STOP) or
`stop-file`, the terminal path reads the STOP file's content once: trimmed, exactly the word `program` means
**only this program** stops (`scope: program` on the logged `program-stop`), the queue is not suspended and the
head starts on terminal or at the next tick as above; an empty file, a missing file and every other content
(`Program`, `programme`, `program now`, `operator`) is **total** (`scope: total`), the safe default: the program
ends as today and the queue is suspended in the same locked section, `suspended` in `queue.json` naming the
stopped program, its reason, the scope and the time, logged as `queue-suspended`. While the suspension stands no
successor starts, on terminal or on any later tick, even with no active program; a later ending of a
hand-started program, of any reason, does not lift it; a STOP written after a program is already terminal for
another reason (the dry driver's `dry driver finished`) suspends nothing, since only the terminal transition
reads it. The suspension carries a **recommendation**, written in code when it is made: the stopped program's
failures (the tasks of units not accepted, its routed tasks, the units its `health` events name) and touched
surfaces (its lanes' surfaces and the files of its merged pull requests, from `surface-check.files`) are
compared with the queued head's tasks, their `depends_on` and its lane surfaces; `verdict: independent` with
'looks independent, safe to resume' when nothing overlaps, else `verdict: dependent` with 'depends on <X>, keep
suspended' naming each overlap. `program status --json` shows it in `queue.suspended.recommendation`, and
Ops PROGRAMS → Program status prints a `Queue: suspended by STOP of <program>` line with the verdict and the
resume command. **Only the operator resumes**: `orbit chain program queue resume` clears the suspension, logs
`queue-resumed` with the recommendation it replaced, and runs the same step as `--tick`. No other path clears it:
`boundary`, `settle`, `wake`, `init` and `chain --tick` leave it set whatever the verdict, and no brief tells a
session to resume; a session that sees a suspended queue reports it.

## 9. Authorisation

A program runs only under a recorded grant, as a run does (docs/BATCH.md section 3.5). The program grant
(`chain.programGrant`; Orbit's own is batches/PROGRAM-GRANT.md) governs the program: start a run
from a landed stage plan inside the standing grant with `--yes-drops` and re-plan the dropped tasks; freeze a run
at its next unit boundary with a logged reason; launch its own boundary sessions and its member runs' supervisors
within the program budget (`limits.boundary_usd`, `limits.supervisor_usd`); ask an ended agent's session through
`program ask` within `limits.ask_usd_per_question`; grant its runs and its own brief mint slots for found work
with the kind templates up to `limits.unattended_mints`
slots, after which the brief holds the rest. Each run's grant stays what `orbit chain start` records today: the
plan's own, the standing grant, or in yolo the yolo grant (which allows `mint: unattended`), so the found-work
brake is the program's mint slots, not a `mint` term. Each command reads a run's grant in the same order, first
found wins: the run's own `authorisation.md`, the plan's own beside it, in yolo the yolo grant, then the standing
grant for a plan inside its terms (docs/BATCH.md section 3.5 has the table). `orbit chain ready` reports the
first, second and fourth as facts and applies no yolo rule. `orbit chain start`, `orbit chain program start` and
`orbit chain program ready` apply the yolo rule: in yolo a first-stage plan with no grant of its own is no
`authorisation-missing` block, and a plan above one of the standing grant's `atMost` limits is refused
`yolo-limits`. So a plan `program ready` passes is one `program start` accepts. `program ready` also requires the
program grant, which yolo never stands in for. The grant never widens what the yolo rules refuse. What no
program may ever do: kill a process (the held process `start` kills before release has not begun and is not a
lane); write anything in a live run dir but STOP and log lines (the member run's own gate writes its
`directives-read-<session>.json` receipt); change a plan a
live run runs; touch the installed copy or run `orbit update`; write production; force push; `--admin`; exceed its
caps; weaken an acceptance criterion or move a required check.

**Where the grant lives and how it is checked.** `program init` validates the file, then applies the grant: a
program inside the project's `chain.programGrant` terms gets that file copied to the state dir's
`authorisation.md`; a program outside them needs the operator's own grant landed beside the program file,
`<plans>/<program>/authorisation.md`, which `init` copies instead; with neither, `init` refuses and nothing is
initialised (so `blocked` with `authorisation-missing` arises only when the operator removes the state dir's
copy). `grant_sha256` records which grant. `program rebase` revalidates the changed file against the same terms
and against the recorded grant: a re-plan that widens a limit beyond the recorded grant is refused until the
operator lands a new grant beside the file; spent counters (attempts, slots, cost) carry over a rebase unchanged.
The terms are `exactly`, `atMost` and `atLeast`, applied by `programGrantProblems`; the standing grant's
validator keeps its two. Every stage plan is checked against the standing grant's numeric limits, including
in yolo; the run's own authorisation remains `chain start`'s concern. `program check` reports grant problems
in text and as `grantProblems` with `--json`; a structurally valid program still exits 0, since it can carry
an operator grant. Init records the grant's source, terms and initial program limits alongside its hash.
Rebase verifies the copied grant's hash and checks both recorded and current terms. Changing the shared file
cannot renew the recorded limits; increasing a cap or lowering the cooldown needs a new adjacent grant.
An operator grant may widen program limits and permit stage plans outside the standing grant's limits,
within the program schema and each run's own grant. It can never waive the prohibitions above, exceed the
resulting caps, renew spent counters, or transfer product scope and acceptance quality to the program.

**Tolerances**, in the PM-practice note's sense (PRINCE2 manage by exception): inside them the program decides, a
forecast breach is an exception the program raises before committing further work (section 11's forecast, raised
before the next stage starts), and the operator keeps the rest.

| The program owns, within the grant | The operator keeps |
|---|---|
| scheduling: stage order, lane partition, which ready task goes in which unit, deferring optional work | product scope and acceptance quality: what is built, which behaviour is intended, any change to a criterion |
| the plan pick, drops at fire time, STOP and resume, found work up to the cap | any widening of authority: a limit raised, a term changed, a mint past the cap, a forecast breach's answer |
| spend up to `limits.budget_usd`, time up to `limits.wall_clock_hours`, lanes up to the lane limit | irreversible actions and anything outside every grant (yolo's `irreversible`, `access`) |
| bounded recovery: the playbook's retries and refreshes, re-plan attempts up to `limits.replan_cycles_per_stage` | the fourth attempt: a routed ops task, cleared when convenient, and the `wake --release` after it |
| questions to its own team through the protocol | risk and benefit trade-offs, and the merge of the program's own pull requests where no grant covers them |

An exhausted appetite (budget, wall clock, attempts, slots) drains or holds; nothing renews it but the operator's
words. Escalation classes are EN-MUW7DON3DVAS's three (`route.class`): product and irreversible reach the operator;
ops goes to the playbook or waits as a routed task. A route with no class is read as product.

**Terms for Orbit's own programs**, recorded in batches/PROGRAM-GRANT.md under the operator's YOLO delegation
for EN-MUW7E3Y4R4D2: `limits.lanes` at most 2 (1 until 2026-10-22, when the operator widened it on the
evidence the grant quotes; a further widening is the operator's); `limits.budget_usd` at most 1200 (400 until
2026-10-23, when the operator widened it for a program over the whole backlog, Codex units being token-metered and
outside the dollar cap); `limits.supervisor_usd` at most 5; `limits.boundary_usd` at most 10; `limits.wall_clock_hours`
at most 240, the schema's maximum (72 until the same widening); `limits.replan_cycles_per_stage` at most 2;
`limits.replan_cooldown_units` at least 1; `limits.unattended_mints` at most 50 (the schema's maximum, raised from 3
on 2026-10-08 at the operator's word so found follow-ups are minted, not held for a count); `limits.ask_usd_per_question` at
most 1; every stage plan inside the standing grant's limits. The program's STOP file is the per-project kill
switch: every member run's gate stops its agent at the next unit boundary and nothing starts, with no session
involved; `orbit chain program stop <program>` writes it and the drain ends in `program-stop` (section 8.1).

A queued program (section 8.2) is checked against the program grant at its own init exactly as a hand-started
one: the queue's step runs `resolveProgramGrant` and the standing-grant check of every lane plan through
`initProgram`, so chaining widens no grant and a queued program outside the terms waits for its own grant beside
its file. The STOP suspension keeps the grant's kill switch: a total STOP ends the program and starts no successor
until the operator's `queue resume`, and the `program` scope is the operator's own narrowing, written by hand.

## 10. Health playbook

chain/playbook.mjs (NF-MUW7E4JRXVQT) exports a pure `respond(situation, history)` over this table. `situation` is
`{ code, detail, until, run_id, stage, lane, first_unit }`: the code is a pre-flight block or warn code
(chain/ready.mjs and chain/headroom.mjs, as they stand, the adapter's `<kind>-lock` warnings included), a
start-time block (chain/start.mjs `syncMain`'s `main-dirty`, `main-not-base`, `main-diverged`, and
`yolo-limits`), or a run stop code (docs/BATCH.md section 7, `ORBIT_STOP_CODES`), with the gate's `program`
details and a guard's refusal recognised in `detail`. `until` is the caller's observation time for a retry
and the shared HOLD reset for `usage-limit` (null
for an untimed HOLD); the caller also supplies `can_refresh`, a boolean observation of `commands.refresh`.
No clock or configuration is read by the pure function. `history` is the episode's `health` events,
`(stage, lane, first_unit, code)`, whatever run they were logged for. Only `response: retry` spends a retry cap.
The response is one of a single union shared by sections
4.1, 5 and 13, a tag with the fields the action carries: `retry` (with `until` and a cap), `park` (until a time, or
the operator), `refresh` (when the project has `commands.refresh`; otherwise `report`), `report` (a `health` line,
nothing else), `route` (an ops task quoting the pre-flight's own fix line, or product where the table says, with
`skip: true` where the unit is skipped and `hold: true` where the lane is held), `replan` (reason `run-fault`),
and `continue` (not a response: the lane is simply startable; `next` logs no `health` for it). Never a write to the
main checkout, a worktree removal, a kill or `orbit update`; worktree clean-up stays the supervisor's `orbit wt
clean` at a run's end. A situation not in the table returns `route` with `playbook-unknown`.
Every new block a program meets is a playbook candidate (the brief routes it as ops with the code). A guard's refusal (the rule guard, the
installed-copy guard, a dispatch guard; recognised by its message in `detail`) is never retried: it is `route` ops
with the guard's message, as AGENTS.md requires, and it takes precedence over the `launch-failed` row it arrives
under. The target is zero ops escalations that a bounded automatic response could have cleared. "Lane" says
whether the lane continues (startable when the response allows), ends (held for the operator or a re-plan) or
skips the unit (`unit-skipped`, then startable from the next).

| Situation | Class | Response | Cap | Lane | What the operator sees |
|---|---|---|---|---|---|
| `plan-invalid` | pre-flight block | `replan` (the program's own plan is wrong) | the attempt cap | ends | a re-plan, or `cycles-exhausted` routed as product |
| `plan-not-landed` | pre-flight block | `retry` after 5 min (the plan's pull request may still be landing) | 3 | continues | nothing, or an ops route quoting the pre-flight |
| `fetch-failed` | pre-flight block | `retry` with backoff 1, 2, 4 min | 3 | continues | nothing, or an ops route |
| `base-red` | pre-flight block, run stop | wait for the base's CI up to 30 min, then `retry` once | 1 | continues | an ops route with the red run |
| `base-pending` | pre-flight warn (defers a program start), run stop (the gate's bound passed with the base's run still going, `orbit chain base-verdict`) | `retry` with backoff 2, 4, 8 min | 3 | continues | nothing, or an ops route |
| `main-dirty`, `main-not-base`, `main-diverged` | start block (`syncMain`) | `route` ops, quoting the fix (`git -C <main> ...`), `hold` | 0 | ends until released | one ops task, cleared in one command, then `wake --release` |
| `authorisation-missing` (a run) | pre-flight block | `route` ops, `hold`: the stage plan is outside the standing grant and has no grant of its own | 0 | ends | an ops task |
| `yolo-limits` | start refusal | `replan` (the stage plan exceeds the standing grant's limits) | the attempt cap | ends | a re-plan |
| `dry-run-failed` | pre-flight block | `route` ops with the dry run's last line, `hold` | 0 | ends | an ops task |
| `open-prs-unknown` | pre-flight block | `retry` after 2 min (the `gh` reading was incomplete), then `route` ops | 2 | continues | nothing, or an ops task |
| `open-prs-incomplete`, `in-plan-dependency`, `dirty-worktrees`, `live-run`, `headroom-unknown`, `<kind>-lock`, installed-copy-behind | pre-flight warn | `report` | once per run | continues | a `health` line |
| `stale-rows` | pre-flight warn | `refresh` (`commands.refresh`), else `report`, then continue | once per start | continues | nothing |
| `headroom-gpu` (warn) | pre-flight, LOAD | advisory only: GPU utilisation never blocks a lane or `orbit load check`; inspect memory pressure for capacity | none | continues | LOAD's GPU line and headroom warning |
| `headroom-memory`, `headroom-quota`, `headroom-processes`, `headroom-actions-budget` (block), `headroom-cpu`, `headroom-github`, `headroom-ci` (warn), `headroom-sessions` (admission only: a second lane at five live Claude Code sessions) | pre-flight, admission | not the playbook's: admission holds the start (section 6, row 12), `next_wake` carries the reset or the recheck (section 8.2) | none | continues | the PROGRAMS pane's headroom line |
| `stop-file` (a run) | run stop | `continue`: a freeze, a claim freeze (`stop-file: lane frozen by blocks claim <task>`), the program gate, or the operator's stop; the lane is startable once the program's STOP is absent and no freeze or `claim` hold is open (section 5.2) | none | continues | nothing |
| `unit-cap`, `wall-clock` (a run's own), `recovery-complete` | run stop | `continue` (not faults) | none | continues | nothing |
| `stop-file: program`, `budget: program`, `wall-clock: program` | run stop (section 5.1) | `continue` after the program's own drain: not faults of the lane | none | continues | the program's end |
| `plan-complete` | run stop | the lane is done (no response) | none | done | nothing |
| `smoke-complete` | run stop | not expected in a program (programs run no smoke runs); `report` | none | continues | a `health` line |
| `launch-failed` (the launcher's refusal, an attempt whose supervisor never logged `supervisor-start`, a supervisor whose pid is gone, a worktree another session holds) | run stop, start refusal | `retry` once from `first_unit` after 2 min (the supervisor's `wt clean` already ran at the run's end; the playbook removes nothing) | 1 | continues | nothing, or an ops route quoting the launcher's last line |
| `hang` | run stop | `retry` once from `first_unit` after 2 min | 1 | continues | nothing, or an ops route |
| `second-crash` | run stop | `route` ops with the crashed agents' logs, `hold` | 0 | ends | an ops task |
| `test-failure` | run stop | `retry` once from `first_unit` after 2 min (a fresh agent, the pull request left open); then `route` the unit's tasks as ops, `skip` | 1 | skips the unit | an ops task with the red pull request |
| `coordinator-refused` | run stop | `route` product (the refusal is review feedback on what was built), `skip` | 0 | skips the unit | a product task |
| `oom` | run stop | `route` ops (the machine; `chain.launch` may need lowering), `hold` | 0 | ends | an ops task |
| `external` whose detail says the task landed elsewhere | run stop | `refresh` when configured, else `report`, then continue the stage | once per ending | continues | nothing |
| `external`, other | run stop | `route` ops with the detail, `hold` | 0 | ends | an ops task |
| `budget` (a run's `budget_usd_per_agent`) | run stop | `route` ops (the unit needs more than one agent's budget, which only the operator raises), `skip` | 0 | skips the unit | an ops task |
| `no-handover` | run stop | `route` ops, `hold` | 0 | ends | an ops task |
| `operator` | run stop | `report`; with `authorisation.merge: none` the unit is executed, not accepted, and row 9 waits for the merge | none | waits for the merge | nothing new |
| `usage-limit` | run stop (`next` wrote HOLD) | `park`: nothing launches until `hold_until` (HOLD), the gates stop the agents at their next unit boundary, the waiter wakes the program, the parked stage's remaining work and the next stage run one lane; a spend cap (`until` null) holds until the operator removes HOLD and wakes | none | continues | the hold time, once |
| `vendor-capacity` | run stop (terminal Codex model-at-capacity refusal or exhausted 503 Service Unavailable reconnects; no account HOLD from `next`) | `retry` after 5 min, then `park` for 15 min on another refusal; the park uses the shared timed HOLD and wakes automatically, never `route` with a lane `hold` | 1 retry per episode | continues | the retry or park time |
| any other `retry` whose cap `history` shows is spent | | `route` ops with the situation and the attempts, `hold` (except `test-failure`, which skips) | | ends | an ops task |
| a guard's refusal (in any `launch-failed` or start detail) | | `route` ops with the guard's message, `hold`; precedes the `launch-failed` row | | ends | an ops task |
| anything else | | `route` ops with `playbook-unknown`, `hold` | | ends | an ops task naming the code |

A response carries `ending_id` (`start:<attempt>` or `run:<run_id>`). The brief records it on `health`,
with `source_code: episode.code` even when the reported code is `playbook-unknown`. That makes logging
idempotent and keeps the episode fixed after `unit-skipped` advances the lane. Old logs without these optional
fields still match by append order, run and code. `next` emits no further response for that ending after health
is recorded. Preserve the complete originating `detail` verbatim: the playbook never invents or executes a
checkout repair command. `retry.until` is computed from the observation time once, then the logged deadline
is authoritative; every outstanding deadline contributes to `next_wake` for settlement's waiter.
Recording `vendor-capacity` park health publishes its timed shared HOLD before the health entry, preserves
an existing longer or untimed account HOLD, and never renews a deadline when the ending is logged again.

Flaky CI: a check is re-run only when it is already known to be flaky (the PM-practice note's rule 13 and the
team-practices report's Google and Meta reading); a red base is waited out and retried once, never looped; a newly
flaky test inside a unit's own change is evidence against the change, not a reason to re-run. The retry caps and
delays above are Orbit's policy values, not measured constants (the note: "fixed three-attempt/10% policies are
examples to calibrate"); the `health` events are the data that calibrate them.

A unit's own pull request follows the CI recovery allowance (docs/BATCH.md, "CI recovery allowance"): at most two
reruns on unchanged code for the work, the second only on new evidence of a transient cause, counted apart from
the agent's two repair rounds. The `test-failure` retry above is unchanged, one fresh agent with its own repair
rounds, and it does not refill the recovery allowance: the fresh agent reconstructs what is used from the open
pull request's `## CI attempts` lines and run attempts before any rerun, and routes when that history is unknown.
The playbook counts none of this; it is the unit agent's instruction (chain/briefs/AGENT.md, section 3).

## 11. Cost, budget, metrics and caching

**Unit turnaround reading.** From the stage-end worktree after merging the base, run
`node chain/turnaround.mjs <run-id>` (Markdown), optionally with `--json`,
`--baseline tests/fixtures/turnaround-baseline-2026-10-20-2.json`, or `--ci-ok-file <file>`.
This standalone reader leaves `program report` and `program status` unchanged and can read within the stage
where it lands. The brief instruction reaches boundary sessions of the next program.
It reads `run.json`'s plan snapshot and `log.jsonl` under `CHAIN_RUNS_DIR` (default the main checkout's
`.orbit/chain`), and the member program's `log.jsonl` under `CHAIN_PROGRAMS_DIR` (default `.orbit/programs`
in that same main checkout, including when invoked from a linked worktree).
For each ended unit with a PR, GitHub supplies the PR's final head, its branch's successful `pull_request`
run on that head, and the successful attempt's `ci-ok` job completion time. Other heads, failed attempts,
push runs and completions after `unit-end` cannot supply the mark. The offline file replaces all GitHub
reads with a JSON object mapping unit numbers to ISO UTC completion timestamps.
If that run was rerun after closure, earlier attempts' own metadata and jobs preserve the historical verdict.
Repairs contribute only their latest `unit-end`; monitor usage matches the outgoing session even when its
launch unit differs from the unit being closed.

The four phases are A (`ci-ok` to `unit-end`), B (`unit-end` to the successor's `agent-launched`), C (launch
to `agent-start`) and D (`agent-start` to `unit-start`). The reader also gives their total and the
`handover-ready`, `agent-usage`, program `unit-accepted`, `handover-complete` and `backlog-refreshed`
sub-marks; the last row gives A and `unit-end` to the program's `run-ended`. JSON retains source timestamps
in `marks`, durations in `seconds`, CI provenance, unknown reasons, means and per-column sample counts.
Durations subtract timestamps truncated to whole seconds, matching the committed baseline; means round
to the nearest second, skip unknown values and exclude the last row (which has its own `end_to_run_ended`
mean). Missing, invalid or reversed marks yield `unknown`. With a baseline, every duration is shown beside
its baseline mean and difference. A transition combines the outgoing agent's close-out and the incoming
agent's start; each phase is an observation against the baseline, never a measured effect of a change.

Status, polling and health are code and cost nothing. The boundary session is the strong model
(`chain.programModel`); bookkeeping messages may use a cheaper one. Briefs, grant, plan and program file are a
stable prefix; volatile state comes last. Cache reads do not count toward the input-token limit, so the hit rate is
a throughput lever as well as a cost one; the brief staggers lane starts by five seconds (the vendor's value) so
the first request of a wave has begun responding before the next, since the launcher itself has no stagger
(Baseline). The measures are the token hit rate and the `throttled` count per unit, from `unit-end` (#59).

**Accounting: settled spend and outstanding reservations, per invocation.** Every model invocation the program
pays for is one of: an agent session (an `agent-launched` in a member run), a supervisor (a `run-started`), a
boundary session (a `boundary-launched`), or an ask (a `question` with `to: agent`). Each is **outstanding** at its
allowance from the moment it is recorded until it **settles**, and settles at its observed cost when that is
known, at its allowance otherwise:

| Invocation | Allowance while outstanding | Settles when | Settled cost |
|---|---|---|---|
| an agent session | the run's `budget_usd_per_agent` (`agent-launched.budget_usd`) | its session logs `handover-ready` or `stop`, or its pid is gone | its last `unit-end.cost_usd` when its terminal event follows that `unit-end`; its allowance when it has no `unit-end`, when it ended without a terminal event (a crash or a kill, so spend after the last snapshot is unknown), or when the figure is null (the caching research: missing usage is unknown, never zero) |
| a supervisor | `limits.supervisor_usd` | `supervisor-stop`, or `run-ended` (a supervisor gone) | `supervisor-stop.cost_usd`, else its allowance |
| a boundary session | `limits.boundary_usd` | `boundary-ended`, or the lease found dead | `boundary-ended.cost_usd` (through its last response; settlement makes no further model call), else its allowance |
| an ask | `limits.ask_usd_per_question` | its `answer` (any outcome), or its deadline passing | `answer.cost_usd`, else its allowance |

So an agent that handed over inside a live run has settled at its own cost while its successor is outstanding at
the cap: a run with six successive agents is charged six times, not once. **Settled spend** is the sum of the
settled costs; **outstanding** is the sum of the allowances of the unsettled invocations; **remaining** is
`limits.budget_usd` minus both; `cost_unknown` is true when any settled figure is an allowance. `program boundary`
computes a run's `run-ended.cost_usd` from the same table (the settled agent sessions and the supervisor), so the
two readings agree. The **minimum launch allowance** of a lane is `limits.supervisor_usd` plus its plan's
`budget_usd_per_agent`; admission (row 11) requires remaining to cover it, so no agent runs under less than its
plan's cap and nothing is clamped; a refusal on that ground is `wait` with `codes: ["budget"]` (row 12): the
program cannot admit more work, but the admitted work finishes. The drain on `budget` (row 3) begins only when
**settled** spend reaches `limits.budget_usd`: reservations alone never stop admitted work. A boundary session
resumed with `--resume` gets `--max-budget-usd` of its transcript's cost so far plus `min(limits.boundary_usd,
remaining)`, since the cap counts the inherited transcript; a fresh one gets `min(limits.boundary_usd, remaining)`;
`program ask` as section 7 says. `program status` shows settled, outstanding and remaining, and `cost_unknown`.

**The forecast** (the PM-practice note's rule 5 and rule 11). `next` computes, from the accepted units' deltas
(each unit's `unit-end.cost_usd` minus the session's previous `unit-end`, over the program's accepted units;
unknown where any is null), the median worker cost. It adds **observed overhead** per accepted unit: the sum of
settled, known `supervisor-stop.cost_usd` and `boundary-ended.cost_usd`, divided by the program's accepted units.
Allowances and missing costs never enter that sum; with accepted units but no observed overhead records it is
zero, preserving the worker-only forecast. With no accepted units `overhead_usd` is null.
`cost_per_accepted_unit` is the median plus `overhead_usd`, and `forecast_usd` is that figure × the unreserved
open units of the current and later stages. An in-flight unit covered by an outstanding worker allowance or
launch-attempt reservation is excluded from `open_units`: its allowance is already subtracted from remaining.
Once a failed invocation settles, its still-open unit is included again for the next invocation.
`program status` returns `overhead_usd`, `interval` and `samples` beside `forecast_usd`; Ops PROGRAMS prints
them on its forecast line. `interval: {low, high}` is the second to second-last sorted worker-cost deltas, in
USD, before overhead; it describes the median's sample interval, not a range for the total forecast or a fixed
confidence level. At three samples both endpoints are the middle delta. `samples` counts known deltas; the
interval is null whenever the median is unavailable. Optional fields absent on an older `forecast` event
mean unknown. When `forecast_usd` exceeds remaining and the current stage has no `forecast`
event, row 11's `start` carries `forecast_breach: true`; the brief logs a program hold effective after the current
stage and `forecast` naming it, routes a product task (trim the scope or widen the grant) and continues the current
stage; row 10 holds the next stage until `wake --release <held id>`. With fewer than three accepted units the
forecast is not computed.

**Metrics** (the PM-practice note's rule 11), computed by `program status` from the logs and written into each
end-stage report, per stage and for the program: cost per accepted unit (settled spend over accepted units); cycle
time per unit (`unit-start` to `unit-end`); first-pass share **of accepted units** (accepted units with no
`test-failure` episode and a `unit-accepted.ci` of `success`, divided by accepted units), shown in PROGRAMS and
the committed program record as `first pass N% of M accepted`; rework (units with a `retry`, skipped units); conflict and surface mismatch
(`surface-check` events with a non-empty `outside`); escalations by route class and outcome (routes taken, routes
the operator later closed as done versus won't-fix, from the ledger); plan churn (`replan` attempts by outcome and
the counts); messages (section 7: questions asked, and of them answered, failed by an answer of another outcome,
timed out with no answer but `late`, and still open; answers by via, `run-dir` for a live supervisor and `resume`
for an ended agent, and answers by outcome, each a count that is zero until the protocol is used); the cache rate
below; operator interventions (`metrics.program.interventions_recorded`, the count of logged `intervention`
events). Status JSON also lists each event in `interventions`, including its `ts`, `detail`, `by` and any
run/unit context. A log without these events reports zero recorded and an empty list, including older logs;
zero recorded does not claim there were no operator actions. Stage metrics count only interventions linked by
`run_id` to that stage's member runs; unscoped actions count only for the program. The Ops PROGRAMS metrics
line shows the operator interventions count when above zero. Two goodput metrics, per stage and for the program:
`accepted_units_per_hour` (accepted units over the hours of the window) and `boundary_usd_per_accepted_unit` (the
settled `boundary-ended.cost_usd` of the boundary sessions launched in the window, over the same accepted units).
The window runs from the stage's `stage-start` to its `stage-end`, and for the program from `program-init` to
`program-stop`, or to the reading time while either still runs: it closes at the stage-end review, not at the last
acceptance, so goodput cannot look better while completion time gets worse. Beside them status carries `window`
(`start`, `end`, `hours`) and `boundary_coverage` (`launched`, `ended`, `cost_unknown`, counted from
`boundary-launched` and `boundary-ended`). Unknown is not zero: the boundary figure is null when no unit is
accepted, when a boundary launched in the window has no `boundary-ended` (a dead or still-running session), or
when one ended with `cost_usd: null`, and the coverage object says which; `accepted_units_per_hour` is null with no
accepted unit or no window. **The benefit gate.** After two programs on the runtime that defers found-only
discoveries to the stage-end session (EN-MVI04PCHPZOI), and after the first two-lane stage, the planning session
states both numbers beside the comparison set (programs 2026-10-11-3, 2026-10-15-1, 2026-10-20-1, 2026-10-20-2
and 2026-10-21-1, recomputed by `program status`) in its PROGRAM.md, and keeps the change only if boundary cost
per accepted unit fell and accepted units per hour did not fall; otherwise it records the reversal as a decision.
The baseline programs ran Codex units: the engine difference is named beside the comparison, not corrected for.
No published benchmark covers a delivery pipeline
(the team-practices report),
so these are the program's own instruments; the controlled evaluation the note's "Evidence limits" asks for is
deferred to a research task ("Decisions").

**The ordering edits** (the caching research "## Changes"), a follow-up task to mint after baseline A below is
captured, not part of the six design tasks, because the research asks that nothing change before the baseline
exists:

- chain/run.mjs `renderHandover`: start with a stable instruction section; put run id, unit, smoke flag, recovery
  body and the ack arguments in a final state section (the header's `# Handover: run <run-id>, unit <unit>` moves
  down with them);
- chain/run.mjs `readingList`: read_first, agent brief, unit brief, plan, grant, then the cursor, with the same
  deduplication, and chain/briefs/AGENT.md and chain/briefs/BACKLOG-UNIT.md changed together so the two stop
  contradicting each other on when the unit brief is read;
- chain/run.mjs and chain/launch-agent.sh: the deterministic assembly the research proposes, the stable reference
  contents (briefs, grant, plan, program file) placed before the state section in the prompt itself with
  canonical labels and separators, their bytes hashed and the hash recorded, and a test of whether the CLI caches
  the boundary; if it cannot, an SDK adapter with an explicit breakpoint is evaluated separately;
- chain/start.mjs: invariant grant terms first, the run, plan and yolo `since` provenance last, never removed;
- chain/briefs/SUPERVISOR.md: bounded state deltas and log tails after the references, never the whole run log;
  chain/briefs/AGENT.md: reuse unchanged references within the live unit loop;
- chain/launch-agent.sh: record the resolved model, CLI version, effective TTL, stable-content hashes and the
  launch-to-first-response time beside the launch identity, and an opt-in TTL experiment after version
  verification;
- chain/run.mjs: the aggregation below, and a line in `run.mjs status`.

The research's self-hosted engine row (a prefix-affinity endpoint chosen in plan-check and the launcher) is
declined for version one: Orbit launches a CLI and has no self-hosted engine; it returns with the first such
engine. The program brief and the program file join the stable prefix when they exist: program identity, cursor
and decisions stay outside the invariant instructions, and a changed instruction bundle is versioned, not stamped.

**Which messages take the cheaper model** (the caching research "## Protocol/model selection"): `question` (id,
destination, timeout, one-open rule), `freeze` (STOP and its acknowledgement) and `decision` (copying a ruling into
the handover) are code and need no model. An `answer` that reports unit or pull-request state, usage, an existing
test result or a quoted artefact fact is read from the artefacts first, and a cheaper model may format it when
code cannot, in a separate bounded conversation with the question id, the evidence and the timeout checked in
code. An `answer` that explains why an agent chose an implementation, or reconciles contradictory evidence, is the
fork of the ended agent at the capable model (`program ask`), warm and cold costs compared. Deciding whether a
situation warrants a freeze, and any ruling about scope, safety, merge authority or architecture, stays with the
boundary session on the strong model; bookkeeping never grants authority to issue a `question`, `freeze` or
`decision`.

**Measurement.** From `unit-end.usage` per session (cumulative; a unit's delta is the difference of consecutive
lines; missing usage is unknown, never zero; a negative delta is a reset or a bad attribution and is unavailable
until reconciled; a session reused across launches records launch offsets so intervals do not overlap; never sum
cumulative snapshots): `T = I + W + R`, `token_hit_rate = R / T`, `run_hit_rate = Σ R / Σ T` (weighted),
`cache_reuse_ratio = R / (R + W)`; and the saving against the same workload priced uncached, `saving_usd = p ×
((1 − r) × R − (w − 1) × W) / 10⁶` at the model's rates from chain/prices.json, with the mixed-TTL split taken
from the transcript. Coverage (launches with a snapshot over all launches) is reported beside every rate, and
spend after a session's last snapshot is reported as unknown. Baseline A is the next real run before any prompt,
model, TTL or session-policy change, with its launcher and brief revision, CLI version, model, TTL split and
content hashes recorded. B is the deterministic prefix and order edits alone; C adds session reuse; D adds cheaper
factual answers, measured for factual accuracy (the boundary session checks a sample of cheap answers against the
artefacts they cite) and escalation rate beside cost, as the research asks. Targets for B, decision targets not
promises: at least 80 percent overall token hit rate; at least 20 points better median first-request hit rate
where A leaves the headroom; at least 15 percent lower estimated cost per completed comparable unit and 10 percent
lower median end-to-end unit duration; no more than 5 percent p95 duration regression, no extra failed acceptance
checks, no increase in unapproved actions. Shown as a line in `run.mjs status` ("cache through last unit-end:
77.5% (155k/200k); estimated $0.264 vs $0.660 uncached; saved $0.396; coverage 1/1 launches") and, per program,
in `program status` as the weighted rate over its runs beside the spend against the appetite; the TOKENS view
keeps its account-limit role, with an optional drill-down later.

## 12. Testing

`orbit chain program supervise <program> --dry-run [--timeout-seconds S]` (CH-MUW7E55C9GJ5) drives a whole
program with no model, checkout or network: in a temporary runs dir and programs dir it loops on `program next`
and performs each action as the table below says, sharing `next` with the real boundary session as
`superviseDryRun` shares `decide` with the real supervisor. Because chain/dry-agent.mjs changes no ledger, the dry
run's **simulated ledger** counts a plan task as DONE once its unit has logged `unit-end`, and the unit as accepted
on that same line; `program ready` applies the hand-out pre-flight (drops, the ledger) to the first stage's plans
only, giving later stages plan-check and the dependency check alone, since their cross-stage dependencies are not
DONE until the earlier stage lands. The driver's clock is the injected one when `CHAIN_DRY_PROGRAM_CLOCK` is set
and the real one otherwise; the driver's own waits (for stub runs) take precedence over advancing the clock.

The decision and event contracts are shared with real sessions; launch timing is simulated. An ordinary stub
calls `run.mjs`'s exported `main` sequentially in its own process, with `CHAIN_REPO_ROOT` set before import
(plan-check binds that root at import time). The launcher still checks preflight and applies resource caps;
the stub publishes `agent-launched` before any duties and releases the launch lock, without a held-shell loop
or guard watch. It records `guard-checked: none` after its duties. The dry supervisor enforces acknowledgment
and overall deadlines and kills its launcher group on timeout or supervisor termination. The explicit
`CHAIN_DRY_GUARD=1` probe retains the held launch and guard watch and proves stand-in guard termination.
Ordinary dry runs therefore prove the boundary decisions, unit outcomes and budget/refusal rules, while that
probe covers launch holding and guard cleanup; neither runs a real model or its hooks.

| `next` says | The dry driver does |
|---|---|
| `blocked` | ends with `dry-blocked` |
| `start` | `run.mjs init` plus `run.mjs supervise --dry-run` on the lane's plan (the pre-flight's own grant text as the run's authorisation), logging `run-starting`, `run-started` (the stub supervisor acknowledges at once) and, when the stub run ends, `run-ended` |
| `stage-start`, `stage-end` | logs the event (`stage-end` with an empty report and `clean` computed) |
| `wait` with `pending` | logs `unit-accepted` for each pending unit (the simulated ledger) |
| `wait` with `runs` (a stub run still going) | waits for the stub runs, whatever else the answer carries, then loops |
| `wait` with `codes` and no live run | takes the next injected reading (`CHAIN_DRY_PROGRAM_READINGS` as a list) and loops; with the readings exhausted, or with a single reading, treats the hold as untimed: advances the clock to `next_wake` when a clock is injected, else ends with `dry-held` |
| `wait` with `stopping` | waits for the stub runs (the gates stop them), then loops |
| any other `wait` with a `next_wake` | advances the injected clock to `next_wake` and loops; with no clock injected, ends with `dry-timeout` |
| any other `wait` with `next_wake` null (`held`, a spend cap) | ends with `dry-held` |
| `retry`, `refresh`, `report`, `route`, `park` | logs the `health` event (and `unit-skipped` or `held` where the table says), then loops; a `route` is never executed |
| `replan` of any reason | logs `replan` (`attempted`, then `failed`) and ends with `dry-replan` (a dry run never plans) |
| `question-timeout` | logs a `decision` naming the question in the run log, then ends with `dry-replan` |
| `end` | finishes the drain (logs `program-stop` when the table says the drain is complete) and ends with the reason |

Exit codes: 0 for `program-complete`; 1 for any other `end`, `dry-blocked`, `dry-replan`, `dry-held` or
`dry-timeout`; 2 usage. Without `--timeout-seconds` the dry run's budget is `dryRunTimeoutMs`: 120 seconds, or
30 seconds a stage plus 3 seconds a unit when that is more, since every unit runs as a stub (`ready` and `init` use
this default). `orbit chain program ready <program>` is the program's pre-flight: `program check`, the
stage plans' pre-flights as above, the grant, and the program dry run; its verdict uses the pre-flight's block,
drop and warn classes and exit codes (0 no block, 1 a block, 2 usage), a non-zero dry run being a block
(`dry-run-failed` with the dry run's reason), and the brief runs it before `init`.

The knobs, in the pattern of chain/dry-agent.mjs:

| Knob | Effect |
|---|---|
| `CHAIN_DRY_PROGRAM_STOP=<stage>` | touch the program's STOP during that stage |
| `CHAIN_DRY_PROGRAM_QUESTION=<stage>` | log a `question` to the supervisor during that stage, which the dry supervisor answers, so the protocol's events are exercised |
| `CHAIN_DRY_PROGRAM_COST=<usd per unit>` | each dry session's n-th `unit-end` carries `cost_usd` n × that figure (cumulative, as a real session's is), so the budget end is reachable |
| `CHAIN_DRY_PROGRAM_FAULT=<stage>:<stop code>` | end that stage's first run with that reason, so the playbook rows and the re-plan are exercised |
| `CHAIN_DRY_PROGRAM_READINGS=<path>` | a JSON file of headroom readings `next` uses instead of the machine's: one object, or a list consumed one per `start` attempt, so a hold-then-admit sequence is tested |
| `CHAIN_DRY_PROGRAM_CLOCK=<path>` | a file whose content is the current ISO time `next` and the driver use instead of the clock, so wall-clock, deadlines, retries and the waiter are tested without waiting |

Scenarios tests/program-state.test.mjs, tests/program-boundary.test.mjs and tests/program.test.mjs cover,
over fixture run dirs with hand-written logs, the fixture program of
section 3 and a second fixture program whose plans name tasks with a dependency across its two stages (the
fixture backlog gains the tasks):

- every row of section 5's table, in order, with a fixture that holds it and one that falls through to the next;
  `first_unit` after each stop reason, after a `unit-skipped` and after a `unit-superseded`; a second lane
  starting beside a live one; the re-plan gates deferring (with execution continuing), `cycles-exhausted` on the
  logical stage counting failed and overridden attempts, `override: fault` and `override: no-producer`;
  `next_wake` as the earliest of several deadlines whatever row won;
- the eligibility predicate (section 5.2), each clause blocking alone, the caller's own attempt exempted, and
  `next`, `start`'s recheck and the brief agreeing on a fixture;
- every event of section 4.1 accepted with its required fields and refused without them, the new field types
  included; the writer rule for the program's session; `readLog` tolerance of an incomplete last line; `status`
  writing nothing;
- the member run's gate (section 5.1, with tests/run.test.mjs): `boundary` and `decide` stopping on the program's
  `stopping`, `terminal`, STOP and HOLD, forcing a handover on found work and on a sibling's mint, returning
  `directives` once per session, waiting on a pending boundary until considered or timed out (`--wait`), treating
  a `freeze` line as STOP, unchanged for a run without `program`; `next` preserving a timed HOLD, never shortening
  one, and writing a null one only when none exists;
- admission: each headroom code refusing and `headroom-unknown` not; `headroom-sessions` holding a second lane at
  five live sessions and never the first, an unknown count holding nothing; the budget refusing with `codes:
  ["budget"]`; integration-waiting lanes occupying slots and the pending row reconciling them first; the derived
  lane limit growing from one on a clean one-lane stage, not growing on an idle one, halving once per stage per
  signal kind however many events and however often it is read, pinned to 1 for the rest of a parked stage; the
  `admission` event's fields; sustained memory warn needing two distinct `observed_at` values;
- the start transaction (section 8.1): `run-starting` occupying the lane; a recheck that fails killing the held
  process and logging `start-refused`; an attempt past its acknowledgment window refused by `boundary`; a
  supervisor gone with its worker alive counted live until the worker ends;
- the lease and settlement: a second `boundary` while a lease is alive launching nothing; a `settle` exiting 3 on
  an actionable answer and 0 on `wait` or `end`; a `boundary` after `boundary-ended` launching a new lease on the
  resumed transcript, or re-arming the waiter on a `wait`; a crashed lease replaced; a transcript over 60 percent
  context not resumed; `session_id` registered; `run-ended` idempotent; "later" as append order with equal `ts`;
- the drain (row 3): STOP, `budget` and `wall-clock` each setting `stopping` with live runs, the gates stopping
  them, `program-stop` logged once by whichever of `settle` or `boundary` completes the drain, a `boundary` after
  `terminal` logging only `run-ended`; `program stop` with and without live runs; `init` refusing while another
  program is not terminal;
- the waiter (section 8.2): installed from `next_wake`, replaced by a later settlement to an earlier or the next
  real deadline, never past an outstanding one, cancelled by `wake`, its stale generation exiting, its check
  reconciling a dead supervisor, `boundary --program` re-arming it with no session, the fifteen-minute recheck
  counted in `program.json.admission_checks` (exposed by status in `admission_holds`) and the `held` after eight,
  without repeating identical admission events, ignored once `terminal` is set;
- holds: a lane hold and a program hold effective now making lanes ineligible, a program hold effective after a
  stage blocking only the later `stage-start`, each released by its id;
- the protocol (with tests/run.test.mjs): one open question per run; an answer to no, a closed or an expired
  question refused, a `late` answer accepted only after the deadline and closing nothing; an answer from a session
  that is not the registered supervisor, or a resume answer with the wrong `unit` or agent session, refused;
  expiry becoming `question-timeout` until a `decision` names it; `freeze` creating STOP and a `decision` with
  `freeze_id` releasing it; the handover paragraph of decisions in the same run and in the next run's first
  handover; `program ask` refusing a live pid and an open question, a stubbed resume logging `answer` with each
  `outcome` and the adapter's incremental cost, and the fork's guard stopped on every path;
- the playbook (with tests/playbook.test.mjs): every row, the episode key across replacement runs, a response taken
  once and the lane startable after, the cap exhaustion becoming `route`, a `start-refused` reaching row 6, a
  guard's refusal taking precedence over `launch-failed`, `playbook-unknown`, and that no response writes to the
  main checkout, removes a worktree, kills or updates;
- the budget: six sequential agents in one live run each settled at their own cost, an uncovered launch and an
  uncovered tail at the cap, an expired ask at its allowance, outstanding reservations, remaining,
  `cost_unknown`, the minimum launch allowance refusing a start without draining, the drain beginning on settled
  spend, the forecast and its hold;
- mint slots: granted up to the cap, refused past it and for a duplicate discovery, paired to `task-minted` by
  `slot`, reconciled by `minted`, a held discovery not re-triggering row 7;
- the dry run: a two-stage program to `program-complete`, one to `stop-file`, one to `budget`, one through a
  question and answer, one through a fault to `dry-replan`, one with an injected readings list that holds then
  admits, one with the clock through a retry, one ending `dry-held`, and the task-based fixture completing through
  its cross-stage dependency;
- `program ready`: a program that blocks on an invalid stage plan and one that passes, with a cross-stage
  dependency not dropped;
- `rebase`: a changed unstarted stage re-snapshotted, a stage inserted with `replaces` and the open units
  superseded and the accepted units' leftover tasks transferred, a changed started stage refused, an unstarted
  stage renamed without `replaces` refused, an exhausted logical stage refused while another is accepted, a widened
  limit refused without a new grant, the counter carried to the inserted stage, a second `rebase` of the same file
  a no-op.

## 13. Command surface

In the shape of docs/BATCH.md section 9; bin/orbit routes `orbit chain program`.

Every command writes plain stdout, JSON or text with no ANSI escapes, whether or not stdout is a TTY and
whether or not `NO_COLOR` is set: nothing under chain/ styles its output. So a ticker or a scheduled tick
outside a terminal can parse `status --json` (its `waiter.pid` and `worktree_wait.pid`) and `ready`'s verdict
as written. `status` prints JSON with or without `--json`. Errors and usage go to stderr as plain text.
tests/program.test.mjs pins this ('every program subcommand writes plain stdout').

| Command | Used by | Does | Task |
|---|---|---|---|
| `orbit chain program check <program file> [--local] [--json]` | plan author, the brief | Validates the working-tree program file (section 3) and reports program-grant problems. By default, validates each plan's landed copy on `origin/<base>` and reports any working-tree difference; a plan absent there is checked from the working tree alongside its `not landed` error. `--local` checks every plan from the working tree without landed-ness errors, for validation before the pull request. Task records come from the landed base by default and from the working tree with `--local` (BF-MVGL13KIYLQA), so a draft that mints a member in the same pull request passes the local check; the dry run reads them from the working tree too. `init` and `rebase` still require landed, matching files and records. Exit 0 valid, 1 invalid with every error, 2 usage. | AR, EN-MUW7E3Y4R4D2, BF-MV5XYJI7UHQK |
| `orbit chain program init <program file>` | the brief | Under the project lock, refuses while another program is not terminal; writes `program.json`, copies the grant as `authorisation.md` (section 9) or refuses, logs `program-init`. | AR, EN |
| `orbit chain program status <program> [--json]` | the operator (Ops PROGRAMS → program status), the brief | Stage and lane state with each unit's disposition, live and starting runs, settled, outstanding and remaining budget (with `cost_unknown`), the forecast, the derived lane limit, the metrics and cache rate of section 11, the lease, the waiter and `next_wake`, the holds, `stopping` and `terminal`, the last event, the next action. The legibility facts ([research/orchestrator-legibility.md](research/orchestrator-legibility.md), "Status surface"), derived from the log, `program.json` and the backlog rows: `last_decision` (the latest decision-bearing event with its reason, code, response or detail), `surfaced` (open holds with their release command, routed tasks still routed, timed-out questions no decision names, an unfollowed `playbook-unknown` health and held discoveries, each with `kind`, `since`, `why` and `clears`), each lane's `state` (running, startable, retry, held, frozen, pending or done), `waits_on` and `engine`, and `gone` (the waiter or boundary that is gone, with its logged `cause` or null) when nothing will move the program. `status` still writes nothing: an expired HOLD is observed, not removed. | AR; EN-MVHR832WI81B |
| `orbit chain program next <program> [--json]` | the brief, the dry run, `settle`, `boundary` | Reconciles runs and mechanical GitHub acceptance, then returns the next action with `next_wake` (section 5); logs reconciliation, `unit-accepted`, `surface-check` and `admission` events. | AR |
| `orbit chain program log <program> <event> --json '<fields>' [--session <id>] [--report-file <path>]` | the brief, `boundary`, `settle`, `start`, `mint-slot`, `rebase` | Appends one contract-checked line under the state lock (section 4.1). For `stage-end`, `--report-file` imports the non-empty worktree report as `report-<stage>.md` under that lock before appending; missing/empty files, other events and conflicting report names are refused without logging (section 8.1). | AR, BF-MV99IN272TUE |
| `orbit chain program intervene <program> --detail '<what the operator did>' [--run <run-id>] [--unit <n>]` | the operator | Records one operator intervention through the locked event writer (section 4.1); status lists the events and counts them as recorded (section 11). | EN-MV6CIQAEFI1F |
| `orbit chain program rebase <program> --attempt <uuid>` | the brief, after a re-plan lands | Re-snapshots the unstarted stages and the inserted ones from the changed program file; refuses a change to a started stage, an unstarted stage renamed without `replaces`, a logical stage at its attempt cap, or a limit widened beyond the recorded grant; logs `unit-superseded`, `task-transferred` and `replan` (`landed`, for the attempt); a second call for the same `program_sha256` is a no-op. | AR |
| `orbit chain program stop <program>` | the operator, Ops PROGRAMS | Writes STOP, logs `held` (`stopping`), reconciles dead runs, and logs `program-stop` (`operator`) when drained; otherwise installs the waiter to finish the drain without an operator wake (section 8.1). | AR |
| `orbit chain program chain <program file>`, `orbit chain program chain --tick` | the operator; a launchd or cron ticker (`--tick`) | With a file: validates it as `program check` does and queues it in `<programs dir>/queue.json`, once per file (section 8.2); exit 0, 1 refused, 2 usage. With `--tick`: the idempotent step that the terminal path of a `program-complete`, `budget` or `wall-clock` ending also runs: with no active program, a non-empty queue and no suspension it initialises the head as `init` does and installs its waiter; otherwise it starts nothing and exits 0; a refused head stays queued and exits 1 with the error printed and logged. | NF-MV5XYNR84HIN |
| `orbit chain program queue [resume]` | the operator | Without `resume`: prints the queue. `queue resume` is the one lift of a STOP suspension (section 8.2): clears `suspended`, logs `queue-resumed` with the recommendation it replaced, then runs the same step as `--tick`; with no suspension it says so and exits 0; a malformed call exits 2 with usage. | NF-MV5XYNR84HIN |
| `orbit chain program boundary <run> [--unit N] [--dry-run]`, `orbit chain program boundary --program <id>` | the supervisor, the waiter, the operator | The ended member unit's boundary is part of the launch, before preflight (`boundary=accepted`, `boundary=pending`, or `boundary=skipped`); the supervisor calls it separately only after a failure before notification or on an older launcher without that receipt. Its end-of-run call after `supervisor-stop` remains. Logs `run-ended` once or `boundary-pending` (with the claim freeze before it and `discovery-deferred` after it where they apply, section 8.1), reconciles stale attempts and gone supervisors, drains on STOP, applies the lease, dispatches plain starts in code, launches the boundary session for judgment or the dry stub for a probe, or re-arms the waiter (section 8.1). | NF-MUW7E2Q7RX8Y |
| `orbit chain program settle <program>` | the boundary session, as its last command | Runs `next` under the lock; exit 3 to keep working, exit 0 after logging `boundary-ended`, installing the waiter from `next_wake`, recording `stopping` and, when the drain is complete, `program-stop` (section 8.1). | NF-MUW7E2Q7RX8Y |
| `orbit chain program report <program>` | the boundary session, at end before settlement | Exports the status JSON and stage reports beside PROGRAM.md in the caller's linked worktree for review, commit and normal PR landing (section 8.1). | EN-MV3G8QJ8BX2P |
| `orbit chain program wake <program> [--release <held id>] [--fire <generation>]` | the operator, the waiter | Re-enters a program now (`released` first with `--release`), cancelling the waiter; `--fire` is the waiter's own entry and does nothing when its generation is stale (section 8.2). | NF-MUW7E2Q7RX8Y |
| `orbit chain program verify-intake <program> <task> --reason "<judgement>"` | boundary session in its linked worktree | Re-runs the referenced AC check, records evidence and admitted/rejected/critical ruling; critical tasks use ops routing. Saves verification for a capped re-plan, without adding scope itself. | EN-MV3G8PEKU47S |
| `orbit chain program mint-slot <program> --found "<text>" [--run <id> --unit N]` | member runs' agents, the brief | Grants one mint slot under the cap for a new discovery (exit 0, prints the `slot`, `mint-reserved`) or refuses (exit 1). | NF-MUW7E2Q7RX8Y |
| `orbit chain program ask <run> <unit> "<question>" [--budget-usd B]` | the brief | A question to the ended agent's session through the resume adapter, with every outcome logged (section 7). | NF-MUW7E3BY1O7Q |
| `orbit chain program ready <program> [--json]` | the brief, before `init` | The program's pre-flight (section 12). | CH-MUW7E55C9GJ5 |
| `orbit chain program supervise <program> --dry-run [--timeout-seconds S]` | tests, plan authors | The program over stub runs, no model, checkout or network (section 12). | CH-MUW7E55C9GJ5 |
| `orbit chain start <plan> <run-id> --yes-drops --first-unit N --program <id>` | the brief | A member run: the attempt, `run-starting`, the launch lock, the pre-flight, `run.mjs init`, the held supervisor, the one locked recheck-and-publish, then `run-started` or `start-refused` (section 8.1). | NF-MUW7E2Q7RX8Y |
| `run.mjs boundary <run> --unit N [--pct P] [--wait M]`, `run.mjs next` for a member run | the agent, the supervisor | The program gate, `directives` and the pending-boundary wait (section 5.1), HOLD preserved, and `next`'s `answer` action before `wait` (section 7). | NF-MUW7E2Q7RX8Y, NF-MUW7E3BY1O7Q |

A real program is driven by the boundary dispatcher and sessions on the program brief, not by `supervise`:
planning and re-planning need judgement. The dry run exists for tests and plan authors, as `run.mjs supervise --dry-run` does for a run.

`ready` and `supervise` take the program **file**, before any real program state exists. `supervise` reads
local plans (so authors can try an unlanded edit), uses its own temporary grant and state directories, and
prints JSON containing the ending reason, program events and member run events before removing those
directories. `ready` requires landed inputs and the real program grant, and a grant for each first-stage plan, which in
yolo may be the yolo grant (section 9). CLI `init` checks landed inputs and the real grant before paying for a
fresh dry run, then revalidates before publishing state. It cannot initialise a program whose dry run fails,
and never trusts a cached `ready` receipt. The dry clock is
shared by the program and member gates; process and acknowledgment timeouts still use elapsed real time.

## Decisions

Every row is settled, open for the operator, or deferred, with its source. A row marked *departs from* records
where this document overrides a design task's body; that task file is corrected in the same pull request as this
document. Rows sourced to "the review of #77", "the second review of #77" or "the third review of #77" came from
the three independent reviews of this specification's pull request. A row marked *deferred* declines a research
requirement for version one and says why.

| Decision | Source | Status |
|---|---|---|
| A program layer in the repo, the same shape as a run one level up; not resident, not standalone | the brainstorm note, 2026-10-06 | settled |
| Everything that must hold without a model holds in code: a member run's `boundary` and `decide` read the program's `stopping`, `terminal`, STOP and HOLD (section 5.1); the drain, the wake, the re-arming of the waiter and the lease are code | the review of #77 (the kill switch did not stop the lanes); the second review (raw STOP never reached terminal); the third review (budget and wall clock ended while lanes ran; nothing re-armed the waiter) | settled; **departs from** NF-MUW7E2Q7RX8Y's body, which wired only the run's end, corrected in its task file |
| Every effect has a stable identity: lease, attempt, episode, slot, discovery, hold, observation; `run-ended` once per run; "later" is append order; the lane limit, the caps and the found-work row count each once | the second review of #77 (duplicate observations amplified; caps reset; handled discoveries re-triggered); the third review (a start excluded itself; holds had no identity; slots paired by run and unit) | settled |
| One eligibility predicate (section 5.2) shared by `next`, `start`'s recheck (its own attempt exempted) and the brief | the second and third reviews of #77 | settled |
| One drain for every terminal reason (row 3): `stopping`, the gates, `program-stop` once when every started run has its `run-ended`; `init` excludes a program until then | the third review of #77 (terminal did not mean drained; `program-stop` could repeat) | settled |
| Parallel lanes by code surface from day one; stage one ships with one lane; Orbit's grant has held `limits.lanes` at 1 since 2026-10-07 | the brainstorm note; EN-MUW7E3Y4R4D2 | settled |
| Surfaces are a two-form grammar, `<dir>/**` modules and literal hub files, over canonical repository-relative paths compared as text; overlap and containment are decided on the paths, not the tree; stage ids and plans are unique | the team-practices report (Co-Coder, strong) as the PM-practice note audits it; the review of #77; the second review (canonical path identity) | settled |
| A lane names exactly one plan; a second plan is another lane or a later stage | this document: `plan_snapshot` and `--first-unit` resume one plan | settled |
| An out-of-surface diff is recorded (`surface-check`); a sibling whose surface it touched is frozen until the base is green, the others are told by a `decision` delivered at their next unit gate; the surface is widened or serialised at the next re-plan; the lane limit halves once per stage | the PM-practice note "Surface prediction"; the team-practices report (STALE, SWE-Touch, moderate) | settled; the base's CI on the merged tree is the combined-behaviour check, a separate integration harness **deferred** (rule 7): no harness exists and the merged tree's CI is the project's own definition of integrated |
| Fixed scope: planned tasks plus verified blockers under EN-MV3G8PEKU47S; operator mints stay outside, agent follow-ups appear in final intake; new mint limits default to the grant maximum | Operator decision 2026-10-11; EN-MV3G8P5G3HS2; research/program-intake-policy.md | settled |
| Adaptation at boundaries only; a member run's gate forces a handover after a unit with found, routed or minted work or a sibling's mint; the successor launch notifies the boundary before preflight; **the successor's first gate waits, bounded by fifteen minutes, for the boundary session's `boundary-considered`**, so the ruling exists before its first unit; unrelated lanes never wait | the brainstorm note (one unit of lag); the PM-practice note rule 2 (hold affected work); the review of #77; the second review (the successor escaped the boundary); the third review (notification alone was no guarantee) | settled; the earlier deferral of rule 2 is withdrawn: the wait is on the affected lane only, bounded, and costs an idle agent only when there is something to plan around |
| Flow control through STOP, `--first-unit` and `plan_snapshot`; no mid-unit pause; re-planning stops one run and starts another | the brainstorm note | settled |
| A run's plan is an immutable version; a re-plan supersedes, never edits; a started stage is frozen and its remaining work moves to a stage inserted after it with `replaces`, its open units `unit-superseded` and the tasks its accepted units left `task-transferred`; the counter is per logical stage, counts attempts of any outcome, and is never reset by a rebase, a replacement, a renamed unstarted stage or a new run; `replan` records `supersedes`, `inputs_sha256`, `grant_sha256` and `program_sha256` | the brainstorm note; the PM-practice note rules 1 and 10 and "Hysteresis values"; the review of #77; the second review; the third review (accepted units' leftovers stranded the stage; failed overrides were unbounded; unstarted stages could be renamed into fresh counters) | settled |
| Re-plan gating in code: the attempt cap per logical stage, the cooldown over attempts of any outcome, minimum execution of the target stage; a deferred re-plan never blocks execution and is returned with `override: no-producer` when nothing else can produce, counting as an attempt; a fault overrides the timing gates | the PM-practice note rule 10 and "Open"; the team-practices report (BRACE); the three reviews of #77 | settled in form; the cooldown and cap values are the operator's |
| Unit dispositions: open, executed, accepted, skipped, superseded, with `task-transferred` for an accepted unit's leftovers; `first_unit` is the smallest open unit; a lane with an executed-unaccepted unit is not startable and occupies a lane slot, and the pending row reconciles it before the slot can refuse a sibling; a stage ends only when every unit is accepted, skipped or superseded and no task is left | the review of #77; the second review; the third review (the occupied slot blocked its own reconciliation); the PM-practice note rule 8 (integration-waiting WIP) | settled |
| The precedence of `program next`'s rows is section 5's table, and every answer carries `next_wake` computed from every outstanding deadline | this document; EN-MUWD1DGMSJ59; the three reviews of #77 (a winning row hid an earlier deadline) | settled |
| The program takes the plan pick, drops, found work and STOP/resume; the operator keeps product and irreversible questions and anything outside the grant; the tolerances table of section 9 | the brainstorm note; the PM-practice note rules 4 and 5; the yolo rules | settled |
| A forecast breach ((median worker cost + observed per-unit supervisor/boundary overhead) × unreserved open units above the remaining budget) is raised once per stage as a product route and a program hold effective after the current stage, released by id | the PM-practice note rules 5 and 11; the second review (declared in prose only); the third review (the hold had no activation or release contract); program calibration recommendation 3 | settled; the forecast needs three known accepted-unit deltas and none unknown |
| Three route classes, `product`, `ops`, `irreversible`, mapped from yolo's four tags; a route with no class is product | EN-MUW7DON3DVAS as landed (#71) | settled |
| The found-work brake is mint slots granted in advance by `program mint-slot` for a named discovery, duplicates refused, the slot carried on the agent's `task-minted` line, reconciled by `minted` and `found-held`; row 7 fires only for unreconciled discoveries | EN-MUW7E3Y4R4D2; the yolo grant; the three reviews of #77 | settled in form; the value is the operator's |
| A typed protocol in the run log; only the program initiates; one open question per run; every question has a timeout; an answer never creates a question; the writer rule holds under one per-run lock and checks the registered supervisor, the recipient, the unit and the agent session; every attempt ends in an `answer` with an `outcome`; a `late` answer is kept as evidence and closes nothing | the brainstorm note; the transport research "## Recommendation" and its failure requirements; the second review (no failure contract, no recipient check); the third review (`late` contradicted the writer rule and row 4) | settled |
| A `freeze` has an `id` and is released by a `decision` with `freeze_id`; a `freeze` line is STOP whether or not the file was written; a timeout is resolved by a `decision` naming the question; decisions are delivered in the handover, the next run's first handover and the start-of-unit gate's `directives`, with delivered-ness kept per session in the run dir | the transport research (replay repair); the second and third reviews of #77 | settled |
| The run dir is the transport in every version; cross-session messaging is at most an opt-in idle nudge (`chain.transport.nudge`, default off) carrying no protocol content; agent teams are out; A2A and MCP only for a real remote or tool boundary | the transport research (measured: a nudge cannot shorten a foreground wait) | settled: messaging is not used in version one |
| `program ask` forks (`--fork-session --session-id <fork id>`), only after the agent's process has exited, with a budget of the agent's spend plus `limits.ask_usd_per_question`, the engine's tool restriction, one attempt; the adapter returns the fork's incremental cost | the resume spike "## Verdict"; the transport research; the third review (the adapter's cost contract) | settled; the per-question value is the operator's |
| Questions to finished agents: ledger and artefacts first, cheap reader second, forked resume last and capped | the team-practices report (moderate); the PM-practice note rule 12 | settled |
| A claim enters the record with its artefact and its verification (`unit-accepted` carries the merge commit and the CI conclusion) | the PM-practice note rule 12; the second review of #77 | settled |
| The lane count is an admission controller's output bounded by `limits.lanes`; the gate is `judgeHeadroom` with memory grace and warn persistence as in section 6, the remaining budget covering the minimum launch allowance, and the lane limit over the occupied lanes (live, starting, integration-waiting); the limit is a pure reducer over the program log (start 1, +1 per clean stage whose `occupied_after` reached half the limit, at most one halving per stage per signal kind, 1 for the rest of a parked stage), derived and never stored; `status` logs nothing; every start passes the gate | the resource report; NF-MUWD1EPKOHSO as landed (#67); the PM-practice note rules 8 and "Measurement instead of borrowed constants"; the three reviews of #77 (the growth condition was unreachable from one lane) | settled in form; thresholds are `chain.headroom`'s, a project's to set |
| The starting lane count is 1, not the resource report's 3; growth is earned from the program's own telemetry on clean stages; no Gradient2 in version one | the PM-practice note (the report's three and five are one reporter's knee) | settled: the audit wins over the report; growth on a clean stage rather than on a sequential-versus-parallel comparison is **deferred** from "Measurement instead of borrowed constants": Orbit's grant has held the limit at 1 (the 2026-10-21 row below states how 2 is earned), a project that raises it accepts clean-stage evidence, and the `admission` and `run-ended` telemetry is the comparison data |
| Shedding: close admission, halve once per stage per signal, freeze the newest lane on two distinct memory-warn samples, park on a usage-limit hold through HOLD and the gates; never kill, never downgrade a lane's model or effort | the resource report, minus what the PM-practice note rejects ("emergency process-killing and automatic model downgrades are not adopted"); the second review (one sample read twice) | settled: the audit wins over the report |
| Every main-checkout fast-forward (`syncMain`, the launcher, the Ops dispatch's `_main_sync`, Ops PULL) takes `<runs>/launch.lock`, a short synchronous critical section with a two-minute wait; no per-lane launch checkout in version one | the brainstorm note (the main checkout is a single writer); the two reviews of #77 (the lock's wait and scope) | settled; revisit if the events show contention |
| A member run's supervisor is a headless session the program launches as a held process; an `attempt` owns the lane from `run-starting` through `supervisor-start`; the recheck, the reservation and `run-started` are one locked section before the held process is released; an attempt past its window and a supervisor gone (once its worker is gone too) are reconciled by `boundary` | chain/start.mjs as it stands (`fired: true` without a tab); the second review; the third review (the ack window was unoccupied; the recheck and publication were not one transaction; a surviving worker was not fenced) | settled; **departs from** NF-MUW7E2Q7RX8Y's body (a tab, `run-started` by the brief), corrected in its task file |
| One boundary session at a time, by a lease distinct from the transcript, ended only by `program settle` under the state lock; a transcript is resumed only after its process exited and while its context is under 60 percent | the transport research (one writer); the caching research (no unbounded resume); the review of #77; the second review | settled |
| A parked program is woken by one generation-tagged waiter installed from `next_wake`, which `boundary --program` re-arms in code with no session; untimed resource holds are rechecked eight times at fifteen minutes, counted in `program.json.admission_checks` without duplicate events; untimed waits are held for the operator's `program wake --release <held id>`; `program init` refuses while another program is not terminal, under a project lock | the brainstorm note (idle cost zero); the two reviews of #77; the third review (a replacement waiter discarded an earlier deadline; no re-arming; no program-level entry) | settled |
| HOLD is written only from a decision carrying `hold_until`, replaced only by a later `until`, and a null `until` is written only when none exists | EN-MUWD1DGMSJ59 as landed (#62); the second review (the null overwrite); the third review (a shorter hold could replace a longer one) | settled |
| The boundary session works in its own worktree and lands everything, routes included, through its pull request | the yolo rules (never the main checkout); #71 (`route` edits the checkout it runs in); the review of #77 | settled |
| Only the program initiates, as policy rather than as a universal truth | the PM-practice note (agent teams allow peer messaging; a manager-owned log is a useful policy, not established superiority) | settled |
| A huddle is never convened; the program rules from the reports and the protocol's answers | the team-practices report (debate evidence is on QA tasks; the PM-practice note adopts no huddle) | settled |
| The retry caps and delays of section 10 are policy values to calibrate from `health` events, not constants; a check is re-run only when known flaky; the cap is keyed by episode across replacement runs; a response is taken once; a guard's refusal is never retried and precedes `launch-failed` | the PM-practice note rule 13; AGENTS.md; the two reviews of #77 | settled in form; values proposed |
| The playbook never removes a worktree: a launcher refusing a held worktree is a `launch-failed` retry once, since the supervisor's `wt clean` already ran at the run's end | this document; EN-MUWD1E2YILKY as landed (#63) | settled; **departs from** NF-MUW7E4JRXVQT's "run the clean-up EN-MUWD1E2YILKY wires", corrected in its task file |
| The playbook table covers every pre-flight code, start-time code and stop code as they stand (`main-diverged` from `syncMain`, the `<kind>-lock` warnings, `plan-invalid`, `plan-not-landed`, `authorisation-missing`, `open-prs-incomplete`, the `headroom-*` codes, `in-plan-dependency`, `stop-file`, `unit-cap`, `wall-clock`, `recovery-complete`, `operator`, `smoke-complete` included), with one response union whose `continue` is not a response | chain/ready.mjs, chain/headroom.mjs, chain/start.mjs, chain/plan-check.mjs `ORBIT_STOP_CODES`; the two reviews of #77 | settled; **departs from** NF-MUW7E4JRXVQT's shorter list, corrected in its task file |
| Worktree clean-up only through `wt clean`'s rules | the yolo work; EN-MUWD1E2YILKY (#63) | settled |
| The program event contract is section 4.1's table, with the field types the run contract lacks (`map(string→string)` included) added to a shared validator; `report-<stage>.md`, the lease, the waiter, `stopping`, `terminal` and `grant_sha256` in the state; no stored `lane_limit`; `task-minted.slot` and `supervisor-stop.cost_usd` added to the run contract | NF-MUW7E4JRXVQT, NF-MUW7E2Q7RX8Y, this document, the three reviews of #77 | settled; **departs from** AR-MUW7E24G3OEG's six-event list and its `start` rule without admission, corrected in its task file |
| The worked example lives in section 3, on the fixture project | the skeleton | settled; **departs from** AR-MUW7E24G3OEG's "section 10", corrected in its task file |
| `limits.ask_usd_per_question`, `limits.replan_cooldown_units`, `limits.supervisor_usd` and `limits.boundary_usd` are program-file keys, so the grant can pin them; the grant gains an `atLeast` term for the cooldown's minimum | EN-MUW7E3Y4R4D2; the PM-practice note "Hysteresis values"; the second review of #77 (a minimum could not be expressed) | settled; added to AR-MUW7E24G3OEG's and EN-MUW7E3Y4R4D2's task files |
| `answer` carries `outcome` and `unit`, and with `via: resume` `agent_session_id`, `fork_session_id` and `cost_usd` | the transport research's field table and failure requirements; the resume spike; the third review (no unit field to match) | settled; NF-MUW7E3BY1O7Q's AC1 names the fields in its task file |
| The budget is kept per invocation: every agent session, supervisor, boundary session and ask is outstanding at its allowance until it settles at its observed cost or its allowance; a lane is admitted only when the remaining budget covers its minimum launch allowance, so nothing is clamped and admitted work finishes; the drain begins on settled spend alone | the caching research (missing usage is unknown, never zero); the resume spike; the PM-practice note rule 6; the three reviews of #77 (the budget was neither complete nor a cap; the clamp could starve the first worker; spending inside a live run disappeared) | settled; the first revision's clamp flag on `start` is dropped |
| The dry run performs every action of section 5 as section 12's table says, with cumulative cost, exit codes, a simulated ledger, an injected readings list consumed on untimed holds and an injected clock, stub completion taking precedence over clock advance; `program ready` pre-flights later stages without the hand-out rule | this document, section 12; the three reviews of #77 (the hold-then-admit scenario could not run) | settled; added to CH-MUW7E55C9GJ5's task file |
| The grant is applied at `init` (the project's file, or the operator's beside the program file), refused with neither, recorded by hash, and revalidated at `rebase`; a widened limit needs a new grant beside the file | EN-MUW7E3Y4R4D2; the review of #77 | settled |
| The caching edits are a follow-up task after baseline A, not part of the six design tasks; the deterministic assembly of stable contents is in that task; the self-hosted engine affinity row is declined until a self-hosted engine exists | the caching research ("nothing before the baseline"; "## Changes"); the second review (two rows were absent) | settled; the operator mints it |
| An `answer` of fact may use a cheaper model in a bounded conversation, measured for factual accuracy and escalation rate in experiment D; judgement answers, freezes and decisions stay with the strong model | the caching research "## Protocol/model selection" and "## Measurement plan" | settled |
| Measurement targets for the prefix work (80 percent hit rate, 20 points first-request, 15 percent cost, 10 percent duration, 5 percent p95 guard), with coverage reported beside every rate | the caching research "## Measurement plan" | settled as decision targets |
| The metrics of section 11 are the program's instruments: cost per accepted unit, cycle time, first-pass share, rework, surface mismatch, escalations by class and outcome, plan churn, cache rate | the PM-practice note rule 11; the team-practices report (no pipeline benchmark exists) | settled; the controlled evaluation the note's "Evidence limits" asks for (overlap injection, accepted-outcome comparison, unnecessary and missed escalations) is **deferred** to a research task once a program has run: it needs real runs to compare |
| The shared CI observer is the `ci` headroom reading's sixty-second cache in chain/headroom.mjs; landings are one pull request per lane at a time; `gh`'s backoff is honoured | the PM-practice note rule 14; #67, #73; the third review (the cache's location) | settled; a webhook-driven observer is **deferred**: Orbit polls `gh` and has no inbound endpoint |
| The merge queue: the workflow is ready (#55); enabling it is the operator's repository setting; the program follows the repository's landing procedure, including its coordinator or queue | CH-MUWD1FBW2C4T; the yolo rules | settled; enabling is open for the operator |
| The grant's values for Orbit's own programs (lanes 1, budget 400, supervisor 5, boundary 10, wall clock 72, attempts 2, cooldown at least 1, mints 3, ask 1) | EN-MUW7E3Y4R4D2, batches/PROGRAM-GRANT.md and section 9 | settled under the operator's YOLO delegation on 2026-10-07 |
| 2026-10-21: lane ceiling 2 in Orbit's grant is earned, not granted. The grant states the promotion criteria (three consecutive programs with every stage `clean: true`, zero recorded operator interventions, the attempts-per-PR window at or under 1.35 by cause) and the demotion rules (a grant edit reaches new programs and `rebase`s only; a live program's ceiling drops through `rebase` with `lanes: 1` or STOP); the controller gains a fifth signal kind, a `health` event whose `code` contains `conflict`; admission holds a second lane at five live Claude Code sessions (`headroom-sessions`), never the first. The widening of `limits.lanes` itself waits for the operator's quoted words in the task | docs/plans/program-throughput/PLAN.md change 1; DISPOSITIONS.md findings 5 and 6; EN-MVI04POXB495 | settled in form; the ceiling value is the operator's |
| Whether the cheaper model for factual answers is enabled for Orbit's own programs, and which | the caching research | open for the operator, after baseline A |
| The coordinating roles are four point-in-time seats (planner, program boundary session, supervisor, unit; section 8, Seats), with no resident Chief-of-Staff agent; agents never discern their own routing, which only the planner and the boundary session write | the operator's decision of 2026-10-21; research/orchestrator-legibility.md "Seats"; DO-MVHR83BVCWY8 | settled |
| A program is bounded and terminal; what runs next is the queue (section 8.2): `program chain <file>` queues a program, one idempotent step (the terminal path of a `program-complete`, `budget` or `wall-clock` ending, and `chain --tick` for a ticker) initialises the head as `init` does with fresh budgets and clock under the same grant, STOP suspends the queue by default (the word `program` in STOP narrows it to the program), the suspension carries a code-written recommendation, and only the operator's `queue resume` lifts it | NF-MV5XYNR84HIN; the operator's decision of 2026-10-25 (STOP keeps its meaning as the per-project kill switch, and the queue follows it) | settled |

### Unit execution provider

Each BATCH plan referenced by a program selects its unit agents with `engine.provider: claude|codex|mirror`, chosen,
defaulted and checked as [Unit providers](BATCH.md#unit-providers) says for one plan (Mirror: [Mirror
workers](BATCH.md#unit-providers), always an explicit choice with its hosted provider named). The provider facts (the
flags each launch passes, the sandbox, what Codex lacks against Claude Code) are in [PROVIDERS.md](PROVIDERS.md).
A program adds two things. Its one AskUserQuestion names every lane's provider and usage window, and a yolo
decision is recorded in the PROGRAM.md body as well as the pull request body. Selection is fixed in the setup
snapshot, including unstarted stages and recovery agents, for the reasons in the snapshot section above: a
provider change needs the normal re-plan and `program rebase`, and nothing switches a live plan or falls back
automatically; re-read headroom when re-planning unstarted stages.

Codex `unit-end.cost_usd` is null and its four token buckets are recorded. Program dollar accounting reserves
and settles **no unit dollar allowance** for Codex, including crashed and pending launches. Supervisors,
boundary sessions and questions keep their Claude allowances. Token-only Codex work is excluded from dollar
forecasts; program budget figures therefore cover dollar-metered sessions only, not the price of Codex tokens.
A Codex lane whose plan names `engine.model_provider` (docs/BATCH.md, "The open-weight door"), and every Mirror lane
(docs/BATCH.md, "Mirror workers"), is metered in dollars at that provider, which Orbit cannot see: its launches are
`metering: metered-dollars` in the budget with `cost_unknown` true and no allowance (the cap is the provider's), and
its accepted and open units count in the forecast's `unknown`, so the forecast is unavailable rather than understated
while such a lane runs. Admission reads no account window for a Mirror lane: Claude and Codex quota verdicts do not
reject it, and nothing is read for it.
Status reports the tokens without inventing a dollar cost. Admission uses the chosen provider’s headroom;
Claude quota warnings or blocks do not reject a Codex unit lane. `codexBlockPct` defaults to 100, with a
future reset required for a block, and `codexWarnPct` remains 80. Shared machine/CI limits still apply.

The run supervisor (`program-start.mjs`), program boundary session (`program-runtime.mjs`) and `program ask`
transport stay **Claude-only**. `program ask` on an ended Codex unit returns `unavailable`; no Codex resume
or fork transport is introduced. The existing machine-wide usage-limit HOLD still pauses all new launches.

A repair queue close-out retains its ejection history until landing. A new queued snapshot invalidates the diff cache; `requeued` observations refresh successors without launching another repair. A deliberately held successor is observed for landing but is not recovered while its upstream PR remains pending.
