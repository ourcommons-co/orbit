---
program_version: 1
program: 2026-10-27-1
title: "Clear the ready backlog, bug fixes first: the chain engine, the affected-test loop, the Ops fixes and the test guards, then the features and the research; six stages, 37 units on Opus 5.5"
outcome: "Every one of the 37 ready agent-owned tasks (all but RS-MVNHYCNU96A6, which waits on BLOCKED RS-MV7VMKP250RA, and NF-MVPWU8SQ5NVB, which the operator keeps) is closed or routed with evidence: the 21 bug fixes of the first three stages land before any feature or research unit starts; from the re-plan of 2026-10-28 the five test-reliability guards run beside two research units, the two design-map fixes run first in a lane beside the features, and the last two research reports land side by side. Each stage report reads its units against its appetite share, and the final report names what waits for the next orbit update."
limits:
  lanes: 2
  budget_usd: 1200
  supervisor_usd: 5
  boundary_usd: 10
  wall_clock_hours: 240
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 1
shared: ["backlog/**"]
stages:
  - id: chain-fixes
    title: "Chain engine bug fixes: plan-complete at the unit cap, usage limits in queue repairs, dropped units, boundary latency, waiter back-off, unknown config keys, claim read failures, the CLI-version probe"
    outcome: "Eight bug fixes in the run and program engine land one at a time on Opus 5.5; each closes its task or ends routed with evidence, and each pull request says it acts after the next orbit update."
    lanes:
      - plan: batches/p13-chain-fixes/PLAN.md
        surfaces: ["ops/**","chain/**","plugin/**","lib/**","bin/**","codex/**","templates/**","docs/**","tests/**",".github/**","package.json","batches/p13-chain-fixes/**"]
  - id: affected-loop
    title: "The affected-test loop: four selection gaps (standing grant, operator-docs walk, design-map dev set, task-kind templates)"
    outcome: "Four selection gaps in ops/test_affected.mjs close, each with a row or rule that selects the missed test; the agents of later stages read the fixed loop from the merged base."
    lanes:
      - plan: batches/p13-affected-loop/PLAN.md
        surfaces: ["ops/**","chain/**","plugin/**","lib/**","bin/**","codex/**","templates/**","docs/**","tests/**",".github/**","package.json","batches/p13-affected-loop/**"]
  - id: ops-fixes
    title: "Ops bug fixes and PTY fixture flakes: piped colour, ACTIVITY fzf modes, UNBLOCK ORBIT_WT, speech readiness, stdin imports, PTY registry and teardown, BACKLOG deadlines"
    outcome: "Nine Ops-layer bugs and fixture flakes close or end routed with their causes named; the pull requests that change the shell layer say they act after the next orbit update."
    lanes:
      - plan: batches/p13-ops-fixes/PLAN.md
        surfaces: ["ops/**","chain/**","plugin/**","lib/**","bin/**","codex/**","templates/**","docs/**","tests/**",".github/**","package.json","batches/p13-ops-fixes/**"]
  - id: test-guards
    title: "Two lanes: the test-reliability guards R1-R5; beside them the design-map test-validity audit and the Jev reranker arm"
    outcome: "Lane 0 lands the five test-reliability rules as static guards with their helpers (probe, owned processes, child environments, hermetic git, no wall-clock coordination); lane 1 lands the test-validity audit and the Jev reranker report, or the Jev unit ends routed access without a key. The stage report records each lane's surface check and whether the pair merged clean."
    lanes:
      - plan: batches/p14-test-guards/PLAN.md
        surfaces: ["tests/**","ops/**","chain/**","plugin/**","lib/**","bin/**","codex/**","templates/**",".github/**","package.json","docs/DESIGN-MAP.md","docs/BATCH.md","docs/REVIEW.md","docs/CONFIG.md","docs/OPS-MENU.md","docs/PROGRAM.md","docs/AGENT-REFERENCE.md","docs/TEMPLATES.md","docs/PROVIDERS.md","docs/research/test-reliability.md","batches/p14-test-guards/**"]
      - plan: batches/p14-research-audit/PLAN.md
        surfaces: ["docs/README.md","docs/research/design-map-test-validity.md","docs/research/design-map-test-validity/**","docs/research/design-map-jev-rerank.md","docs/research/design-map-jev-rerank/**","docs/research/design-map-dev/**","docs/research/design-map-dev.md","docs/research/design-map-rerank-inputs.md","docs/research/jev-results.md","docs/research/design-map-consultation.md","docs/research/design-map-pilot.md","docs/research/design-map-measurement.md","docs/research/design-map-build-batch4.md","docs/research/design-map-rfc-value.md","docs/research/project-knowledge-value.md","batches/p14-research-audit/**"]
  - id: features
    title: "Two lanes: chained programs then the native Mirror adapter, dispatch and BATCH workers; beside them the two design-map bug fixes then the entries file"
    outcome: "Lane 0 lands programs that chain through a queue STOP suspends, then Mirror as an adapter, a dispatch target and a BATCH worker, a Mirror unit whose native interface is unavailable ending routed with the specific constraint and its dependants dropped at refresh; lane 1 lands the design-map subprocess and query-log fixes, then record-validated reads that skip the YAML parse."
    lanes:
      - plan: batches/p14-features/PLAN.md
        surfaces: ["chain/**","plugin/**","bin/**","codex/**","templates/**",".github/**","package.json","lib/operator-help.mjs","lib/is-main.mjs","ops/program_watch.mjs","ops/agents.zsh","ops/backlog.zsh","ops/stranded_resume.mjs","ops/stranded_tasks.mjs","ops/task_actuals.mjs","ops/dispatch_headless.mjs","ops/backlog_cli.mjs","ops/batch_claims.mjs","ops/ops_menu.zsh","ops/tab_status.mjs","ops/chain_watch.mjs","ops/backlog_view.mjs","ops/task_brief.mjs","ops/backlog_refresh.mjs","ops/agent_holds.mjs","ops/program_claims.mjs","ops/program_record.mjs","ops/menu_programs.mjs","ops/status.mjs","ops/activity.mjs","ops/help_view.mjs","ops/help.zsh","ops/readiness.mjs","ops/plan-limits.mjs","ops/hand_out.mjs","docs/PROGRAM.md","docs/OPS-MENU.md","docs/PROVIDERS.md","docs/BATCH.md","docs/CONFIG.md","docs/AGENT-REFERENCE.md","docs/README.md","docs/research/program-intake-policy.md","tests/program.test.mjs","tests/program-boundary.test.mjs","tests/program-state.test.mjs","tests/program-spec.test.mjs","tests/program-brief.test.mjs","tests/program-check.test.mjs","tests/program-runtime.test.mjs","tests/program-dry-launch.test.mjs","tests/program-pm-practice.test.mjs","tests/program-pty-teardown.test.mjs","tests/ops-program-watch.test.mjs","tests/ops-program-refresh.test.mjs","tests/operator-docs.test.mjs","tests/operator-help.test.mjs","tests/mirror-adapter.test.mjs","tests/mirror-dispatch.test.mjs","tests/mirror-workers.test.mjs","tests/harnesses.test.mjs","tests/dispatch-headless.test.mjs","tests/ops-tooling.test.mjs","tests/ops-tooling-agent-holds.test.mjs","tests/ops-backlog.test.mjs","tests/backlog-cli.test.mjs","tests/plan-check.test.mjs","tests/run.test.mjs","tests/batch-briefs.test.mjs","tests/yolo-briefs.test.mjs","tests/yolo.test.mjs","tests/yolo-grant.test.mjs","tests/launch-agent.test.mjs","tests/chain-launch.test.mjs","tests/chain-isolation.test.mjs","tests/chain-env-isolation.test.mjs","tests/ops-ui.test.mjs","tests/helpers/ops-fixture.mjs","tests/helpers/provider-launch.mjs","tests/helpers/program-fixture.mjs","tests/helpers/program-test-fixture.mjs","tests/helpers/chain-project.mjs","tests/helpers/ops-chain-run.mjs","tests/helpers/yolo.mjs","tests/helpers/no-chain-env.mjs","tests/fixtures/project/**","tests/fixtures/base-verdict/**","tests/fixtures/ci-evidence/**","tests/fixtures/backlog-map/**","batches/p14-features/**"]
      - plan: batches/p14-design-map/PLAN.md
        surfaces: ["ops/design_map.mjs","ops/design_map_assemble.mjs","ops/design_map_build.mjs","ops/design_map_check_pr.mjs","ops/design_map_confined.mjs","ops/design_map_dedup.mjs","ops/design_map_distill.mjs","ops/design_map_embed.py","ops/design_map_embeddings.mjs","ops/design_map_eval.mjs","ops/design_map_eval_queries.mjs","ops/design_map_execution.mjs","ops/design_map_lint.mjs","ops/design_map_lint_config.mjs","ops/design_map_log.mjs","ops/design_map_maps.mjs","ops/design_map_mcp.mjs","ops/design_map_merge.mjs","ops/design_map_project.mjs","ops/design_map_provider.mjs","ops/design_map_refresh.mjs","ops/design_map_repair.mjs","ops/design_map_rerank.mjs","ops/design_map_rerank.py","ops/design_map_resident.mjs","ops/design_map_rfc.mjs","ops/design_map_segment.mjs","ops/design_map_setup.mjs","ops/design_map_setup.py","ops/design_map_shorten.mjs","ops/design_map_sources.mjs","ops/design_map_study.mjs","ops/design_map_vectors.mjs","lib/design-map-brief.mjs","tests/design-map-assemble.test.mjs","tests/design-map-brief.test.mjs","tests/design-map-check-pr.test.mjs","tests/design-map-combined.test.mjs","tests/design-map-dedup.test.mjs","tests/design-map-dev.test.mjs","tests/design-map-eval.test.mjs","tests/design-map-faithfulness.test.mjs","tests/design-map-mcp.test.mjs","tests/design-map-project.test.mjs","tests/design-map-repair.test.mjs","tests/design-map-retrieval.test.mjs","tests/design-map-rfc-citation-ranges.test.mjs","tests/design-map-rfc-procedure-repair.test.mjs","tests/design-map-rfc-value.test.mjs","tests/design-map-setup.test.mjs","tests/design-map-study.test.mjs","tests/design-map-ui-spec-coverage.test.mjs","tests/design-map-ui-spec-intake.test.mjs","tests/design-map.test.mjs","tests/helpers/count-readmap-hook.mjs","tests/helpers/dispatch-brief-benchmark.mjs","tests/helpers/project-map-benchmark.mjs","tests/helpers/project-map-corpus.mjs","tests/helpers/resident-cleanup.mjs","tests/helpers/jev-fixtures.mjs","tests/helpers/jev-project.mjs","tests/fixtures/design-map-pilot/**","tests/fixtures/jev/**","docs/DESIGN-MAP.md","docs/research/dispatch-brief-latency.md","batches/p14-design-map/**"]
  - id: research
    title: "Two lanes of one unit: the short-query brief-retrieval measurement, and the Jev injection gate"
    outcome: "Two research reports land, each with its pre-registered rule and results, or a recorded refusal and route; the gate unit is dropped at refresh if the Jev reranker unit ended routed."
    lanes:
      - plan: batches/p14-research-short-queries/PLAN.md
        surfaces: ["docs/research/design-map-brief-retrieval.md","docs/research/design-map-brief-retrieval/**","tests/design-map-brief-retrieval.test.mjs","docs/research/design-map-consultation.md","batches/p14-research-short-queries/**"]
      - plan: batches/p14-research-jev-gate/PLAN.md
        surfaces: ["docs/README.md","docs/research/design-map-brief-gate.md","docs/research/design-map-brief-gate/**","docs/research/design-map-jev-rerank/**","docs/research/design-map-dev/**","docs/research/bounded-model-routing.md","docs/research/program-caching.md","batches/p14-research-jev-gate/**"]
---
# Program 2026-10-27-1: clear the ready backlog, bug fixes first

The operator, on 2026-10-27: "just dont take NF-MVPWU8SQ5NVB. Otherwise, create a plan to clear the backlog in its
entirety of 'ready' tasks. Sequence the work logically, but prioritise bugfixes and errors first to clear the way for
new features or research." Then: "Once you finish designing this plan, move straight into execution." This program is
that plan, and those words are the operator's approval of it; its limits are inside the program grant
(batches/PROGRAM-GRANT.md) and every stage plan inside the standing grant (batches/STANDING-GRANT.md).

## Survey (2026-10-27)

- Backlog: 52 rows; 38 TODO agent-owned without a route, all passing `ops/backlog_cli.mjs ready`; 10 TODO
  operator-owned, 2 BLOCKED, 2 DEFERRED. `map --json`: six edges, no cycles.
- Left out: RS-MVNHYCNU96A6 (depends on RS-MV7VMKP250RA, BLOCKED on the operator's adjudication) and
  NF-MVPWU8SQ5NVB (operator-owned, and excluded by the operator's words; a live session holds its branch).
  Every operator-owned, routed, BLOCKED or DEFERRED row is out.
- In flight: no live member run, no program initialised since 2026-10-23-1 ended `program-complete`; one open pull
  request, #806 (T-MVQLMIA31EJQ, not a backlog row on main), touches none of this program's tasks. No worktree or
  claim holds a planned task.
- inputs_sha256 (task ids, statuses, owners, route classes and the map's edges):
  `e0ce9e3ffb883a38eeef301fddacbfde33c5582e21b88c08d25128b7f41c7b73`.
- Headroom (`orbit chain headroom --json`, 2026-10-27): `models.prefer` null. Claude windows: 5h 8% (resets
  2026-10-27T12:10:00Z), 7d 12% (resets 2026-11-02T18:00:00Z). Codex window: 7d 54% (resets
  2026-11-02T06:08:29Z). No block, no warn; two Claude sessions live.

## Stages and order

Bug fixes first, as the operator asked, and run tooling before what runs on it: the chain engine's defects are fixed
first, so every later run uses the fixed engine from the freshly pulled base once the operator updates; the
affected-test loop next, since every later unit's agent selects its tests with it; then the Ops-layer bugs and PTY
fixture flakes; then the test-reliability guards, after the fixture fixes so each new guard is written against the
fixed fixtures, with the two design-map bug fixes behind them. Features follow: chained programs and the design-map
entries file, then the Mirror adapter, dispatch and BATCH workers in their dependency order
(NF-MVOJ06M8FWHS → EN-MVOJ0ANQA7FO → EN-MVOJ0ATHSDVY, edges from `map --json`). Research last, with the Jev gate
after the Jev reranker arm (edge T-MVQBNLWO24T9 → T-MVQBNM05YQEK). Every dependency is an earlier unit of the same
plan. Stages are cut at those boundaries: tooling (chain-fixes, affected-loop, and features, which change the program
runtime and the harness registry), the Ops shell layer, the test suite's own rules, then features and research.

Lanes: one per stage. The members share hub files the cut cannot split (tests/ops-ui.test.mjs and
tests/helpers/open_view_processes.py across the Ops fixes and the guards; chain/run.mjs, chain/program-runtime.mjs and
tests/program.test.mjs across the engine fixes; ops/test_affected.mjs and its fixtures across the selection gaps), and
three stages are run tooling, which stands alone. Each lane's surfaces are the repository's code directories plus its
own plan folder, with `backlog/**` shared.

## Appetite

`limits.budget_usd` 1200 over 37 units; each stage's share is 1200 × its units / 37: (as planned on 2026-10-27; the re-plan of 2026-10-28 below changes the last three rows)

| Stage | Units | Tasks, in order | Appetite share (USD) |
|---|---|---|---|
| `chain-fixes` | 8 | T-MVKKONFKTT2K, T-MVKWCNE3KLOQ, T-MVMHTTQI4RG8, T-MVMHTTHM2JNQ, T-MVNDEFOWDIRF, BF-MVNDHDIGBEV5, T-MVQBS29NWSAF, BF-MVLHWQVF83I6 | 259.46 |
| `affected-loop` | 4 | T-MVKXJZQ2138Y, T-MVKYS8COSVC5, T-MVNF9LEZUQLE, T-MVNSUQS6JGV7 | 129.73 |
| `ops-fixes` | 9 | T-MVKBJ48KMOHE, T-MVKEMZVU3KWT, T-MVKFJWNQJ2H4, BF-MVOYJJ4WSH0U, T-MVOUP2I44MI1, T-MVQDHN20F4NJ, T-MVQ64TR85VYV, BF-MVOOB8PGIOLP, T-MVOB8MOJ54IP | 291.89 |
| `test-guards` | 7 | T-MVNF9MAJRL1D, T-MVNF9M2SDENI, T-MVNF9LN4DL0Q, T-MVNF9MICCBND, T-MVNF9LUWJEBU, BF-MVPRL0IMCCQM, T-MVOB2KHYX0DE | 227.03 |
| `features` | 5 | NF-MV5XYNR84HIN, T-MVP7HQFGBQ6A, NF-MVOJ06M8FWHS, EN-MVOJ0ANQA7FO, EN-MVOJ0ATHSDVY | 162.16 |
| `research` | 4 | RS-MVQIICEVFRR7, RS-MVNGQRVXFXTJ, T-MVQBNLWO24T9, T-MVQBNM05YQEK | 129.73 |

Units run on Claude (`claude-opus-5-5[1m]`) and count against the budget, as do supervisors (`opus`, at most 5 USD
each) and boundary sessions (at most 10 USD each). History: program 2026-10-23-1's Opus 5.5 stage (ops-features)
averaged USD 6.58 of agent time per accepted unit, and its forecast read USD 7.05 per accepted unit (interval 5.57 to
7.61, six samples) (batches/2026-10-23-1/report-ops-features.md). At that rate 37 units cost about USD 260 of
agent time, plus supervisors and boundary sessions, well inside 1200; the plans' USD 50 per agent is a ceiling, not a
forecast. The forecast from `program status` is the check once samples exist (it reads unknown before then); a breach
holds the next stage for the operator.

## When the fixes take effect

Member runs, `orbit test` and the chain commands execute from the installed copy (`ORBIT_HOME`), which changes only
when the operator runs `orbit update`; no program may run it. No later stage depends on a fix from an earlier one
to run: each stage runs on the installed engine as it stands, and the affected-test loop's extra-map rows are read
from the unit's worktree. So the order is a priority, not an activation gate: the fixes help each later stage once
the operator updates, and every chain, Ops or brief change says so in its pull request's first paragraph. The final
report names what waits for the next `orbit update`.

## Agent decisions

Agent decision (2026-10-27, yolo): one program of six one-lane stages, all units on Claude `claude-opus-5-5[1m]`,
bug fixes in the first four stages. Why: the operator asked for bug fixes first and the whole ready backlog; the
program brief takes `models.prefer` (null, so `claude`), and Claude's windows have room (5h 8% resetting
2026-10-27T12:10:00Z, 7d 12% resetting 2026-11-02T18:00:00Z) while Codex's 7d window is at 54% (resetting
2026-11-02T06:08:29Z); one lane per stage because the members share hub test files and three stages are run tooling.
Alternatives: Codex `gpt-6.1-sol` for the bug-fix stages (rejected: `models.prefer` is null and the brief then
names Claude; Codex's window is the more used of the two); two lanes in the Ops and guard stages (rejected: both
stages' tasks meet on tests/ops-ui.test.mjs and tests/helpers/open_view_processes.py, so the cut would split a hub, and
the controller starts every program at one lane anyway); one stage per kind regardless of tooling boundaries
(rejected: run tooling stands alone so each agent reads it from the base).

Agent decision (2026-10-27, yolo): the ask for candidate programs is skipped. Why: the operator gave the plan's
shape in their own words and asked to move straight into execution, and in yolo the ask guard refuses it.
Alternatives: ask with two or three candidates (rejected: refused in yolo and already answered); plan only the bug
fixes (rejected: the operator asked for the whole ready backlog).

Agent decision (2026-10-27, yolo): each unit's checks are its task's own criterion commands without `npm test`,
plus tests/scan.test.mjs and backlog lint; suite-green comes from the final head's `ci-ok` run. Why: AGENTS.md keeps
the full suite off unit agents. Alternatives: run `npm test` in checks (rejected: AGENTS.md forbids it for unit
agents); checks of test files only (rejected: drops the named-test greps that prove the regression exists).

Agent decision (2026-10-27, yolo): the Mirror and Jev units may end routed. Why: NF-MVOJ06M8FWHS rests on a native
CLI interface the seedling has not qualified, and T-MVQBNLWO24T9 needs an OpenRouter key from the environment;
each routes with the specific constraint (`access:` for a missing key), and its successor routes on the same
dependency. Alternatives: leave them out (rejected: they are ready and the operator asked for all of it); order
them first to learn early (rejected: the operator put bug fixes first).

## Socrates (Codex), 2026-10-27

The critique of this file (Codex, one turn, snapshot sha256 4492a790…) and each finding's disposition:

Agent decision (2026-10-27, yolo): finding 1 (bug fixes first is justified; backlog clearing measures disposition)
accepted, no change. Why: each stage outcome already reads closure or a route with evidence. Alternatives: add
reliability metrics per stage (rejected: section 11's metrics in each stage report cover it); drop the claim
(rejected: the operator asked for disposition).

Agent decision (2026-10-27, yolo): finding 2 (T-MVNF9LEZUQLE's selection row already exists) accepted. Its unit now
proves the row with the named regression test, records that the row predates it, and changes the selector only if
the test shows a gap. Alternatives: drop the unit (rejected: the named regression is still missing); keep the unit
as written (rejected: it would promise a fix that exists).

Agent decision (2026-10-27, yolo): findings 3a and 4 (fixes are not loaded until `orbit update`) accepted as a
recorded constraint, not a gate; see "When the fixes take effect". Why: no later stage needs a new runtime to run,
and an operator-update gate would park the program on a step only the operator can take, against "move straight into
execution". Alternatives: hold after chain-fixes for an update (rejected: stalls unattended work on nothing it needs);
run `orbit update` (rejected: the grant forbids it).

Agent decision (2026-10-27, yolo): finding 3b (routed ends contradict unconditional acceptance) accepted. The five
routable units carry separate implemented and routed ends, no unmet criterion is marked, and a successor whose
dependency ended routed is dropped at refresh and re-planned, as chain/briefs/AGENT.md does. Alternatives: keep one
acceptance line (rejected: contradictory); route successors by hand (rejected: refresh already drops them).

Agent decision (2026-10-27, yolo): finding 3c (no forecast evidence) accepted; the Appetite section now cites the
last Opus stage's per-unit cost and forecast. Alternatives: lower the budget (rejected: scope flexes to appetite and
1200 is the operator's widened ceiling); leave it (rejected: the share table alone is no forecast).

Agent decision (2026-10-27, yolo): finding 3d (Jev headings prove no pre-registration or replay) accepted; the
unit's acceptance requires the question set and rule committed before the first request and an offline replay that
recomputes every figure, named with its output in the pull request. Alternatives: add the replay as a plan check
(rejected: the script's arguments are the unit's to define); leave it to the task body (rejected: acceptance is what
the boundary verifies).

Agent decision (2026-10-27, yolo): finding 5 (Claude chosen by rule, not evidence of sufficiency) accepted, no change.
Why: the brief names Claude when `models.prefer` is null, and headroom shows room; the forecast and a re-plan cover
the cost risk. Alternatives: move units to Codex (rejected: against the brief's rule without the operator's
preference); split providers by stage (rejected: same reason).

## Landing

`orbit chain program check --local batches/2026-10-27-1/PROGRAM.md` and `orbit chain plan-check` on each of the six
plans in the planning worktree; `ready` and `init` run after the merge.

## Re-plan of 2026-10-28: file lists per unit, and a second lane where the surfaces allow it

The operator, on 2026-10-28, after 12 accepted units in 11 hours (1.10 accepted units an hour against the last
program's 1.41): "Replan it as recommended." The recommendation came from the program log and the run logs. Of the
10.9 hours from `program-init` to the ops-fixes start, agents worked about 3.8 hours; the sum over the 12 accepted
units of `unit-end` minus `pr-opened` in their run logs (chain-fixes units 1 to 8: 30, 16, 20, 19, 30, 17, 13 and
18 minutes; affected-loop units 1 to 4: 19, 27, 17 and 18) is 245 minutes, 4.1 hours, spent waiting for each
unit's own CI and merge with nothing else running; the two stage ends took about an hour. No unit used the
queued-pull-request handover of chain/briefs/AGENT.md section 3, because the plans gave no `scope.paths` and every
lane's surfaces covered the repository, so every successor read as overlapping; and every stage ran one lane
although both finished stages ended clean and earned the second. Nothing in this re-plan changes the runtime: the
gate (chain/run.mjs `queuedGate`) and the two-lane grant already exist, and the two ended stages and the started one
stay exactly as they were.

Attempt `5f85c126-f81b-43ed-9b28-9032e0092512`, reason `rebase` (the operator's direction; no trigger of
section 5 fired), logical stages `test-guards`, `features`, `research`, first attempt of each. Stages `chain-fixes`
and `affected-loop` are ended and `ops-fixes` is started: all three stay as they were. inputs_sha256 of the re-read
backlog (task ids, statuses, owners, route classes and `map --json` edges)
`b96bff6040bf7e6df70f77372973ceae5bc1f85fe835abc22667c747ea7b9621`: the 16 remaining planned tasks are all still
TODO, agent-owned, unrouted and `ready`; the program's own 13 mints stay intake (agent mints are never admitted
mid-program) and RS-MVNHYCNU96A6 still waits on BLOCKED RS-MV7VMKP250RA. Headroom re-read: `models.prefer` null;
Claude 5h 3% (resets 2026-10-28T03:10:00Z), 7d 18% (resets 2026-11-02T18:00:00Z); Codex 7d 54% (resets
2026-11-02T06:08:29Z); seven live Claude Code sessions.

What changes, in new plan files (the superseded `batches/p13-test-guards`, `p13-features` and `p13-research` plans
stay on disk, unreferenced, so the live snapshot never points at a deleted file if the rebase were refused):

| Stage | Lane | Plan | Units |
|---|---|---|---|
| `test-guards` | 0 | batches/p14-test-guards/PLAN.md | T-MVNF9MAJRL1D, T-MVNF9M2SDENI, T-MVNF9LN4DL0Q, T-MVNF9MICCBND, T-MVNF9LUWJEBU |
| `test-guards` | 1 | batches/p14-research-audit/PLAN.md | RS-MVNGQRVXFXTJ, T-MVQBNLWO24T9 |
| `features` | 0 | batches/p14-features/PLAN.md | NF-MV5XYNR84HIN, NF-MVOJ06M8FWHS, EN-MVOJ0ANQA7FO, EN-MVOJ0ATHSDVY |
| `features` | 1 | batches/p14-design-map/PLAN.md | BF-MVPRL0IMCCQM, T-MVOB2KHYX0DE, T-MVP7HQFGBQ6A |
| `research` | 0 | batches/p14-research-short-queries/PLAN.md | RS-MVQIICEVFRR7 |
| `research` | 1 | batches/p14-research-jev-gate/PLAN.md | T-MVQBNM05YQEK |

This changes the sequencing the original outcome promised. The 21 bug fixes of the first three stages still land
before any feature or research unit starts; the five guards then run beside two research units, and the two
design-map fixes run beside the features, first in their own lane. The front-matter `outcome` says so now; the
sections above this one describe the plan as landed on 2026-10-27 and this section supersedes them for the three
stages. Appetite shares, unchanged per unit: `limits.budget_usd` 1200 over 37 units; test-guards 7 units
(227.03 USD), features 7 (227.03), research 2 (64.86). Spent at the re-plan: 143.62 USD settled and outstanding, 12
units accepted at 6.89 USD each (interval 3.42 to 7.98, 12 samples); forecast 165.35 USD for the 24 open units.

- Every unit carries `scope.paths`: the files its task names, its own backlog file, and `tests/**` for the five
  guards, which convert test files the rule names only when it runs. The run gate compares a successor's declared
  paths with the queued pull request's diff, so a successor whose files are untouched starts while the predecessor's
  CI runs; one whose files overlap, or whose task depends on the predecessor's, waits for MERGED as before. The gate
  sees declared paths only: a unit that changes a file it did not declare merges origin/main before its pull request
  lands, and every unit's acceptance says so.
- Where that helps, counted transition by transition: of the 14 remaining transitions inside lanes, four can hand
  over early (NF-MV5XYNR84HIN to NF-MVOJ06M8FWHS, whose program files and adapter files are disjoint; the five
  guards' only non-overlapping neighbour is none, since each declares `tests/**`; T-MVOB2KHYX0DE to T-MVP7HQFGBQ6A
  overlaps on the design-map modules; the Mirror successors and the Jev gate depend on their predecessors; the audit
  and the Jev arm both touch docs/README.md). The larger gain is the second lane: two research units beside the
  guards, three design-map units beside the features, and the last two research units side by side. Expected
  remaining wall clock, at the observed 45 minutes a unit and 30 minutes a stage end: about 15 hours (ops-fixes 8
  units serial, then 5 + 4 + 1 unit-slots with the lanes in parallel and one early handover), against about 19 for
  the plan as it stood (8 + 7 + 5 + 4 slots). The stage-end reports record the measured CI wait, conflicts and
  accepted units an hour so the next plan can read the real gain.
- The research tasks are cut by what they touch. RS-MVNGQRVXFXTJ and T-MVQBNLWO24T9 edit only docs/README.md and
  files under docs/research/, and read inputs their own pre-registration freezes (the frozen map hash, the fixed
  question set and candidate sets), so they run beside the guards, whose lane owns `tests/**` and the code
  directories. RS-MVQIICEVFRR7 extends tests/design-map-brief-retrieval.test.mjs, which `tests/**` contains, so it
  cannot sit beside the guards; it and the Jev gate (which depends on T-MVQBNLWO24T9) form the final `research`
  stage, as two one-unit lanes on disjoint research files.
- The design-map community (the two fixes and T-MVP7HQFGBQ6A, which share ops/design_map*.mjs and the design-map
  tests) leaves the guards' lane, where it waited behind five units it does not overlap, and runs as lane 1 of
  `features`, its two bug fixes first. Lane 0 of `features` enumerates its ops, lib, docs, tests and fixtures hubs
  instead of `ops/**`, `lib/**`, `docs/**` and `tests/**`, since lane 1 owns files under each; tests/helpers/ops-fixture.mjs
  is lane 0's, and T-MVP7HQFGBQ6A uses it without changing it. The five guard files of stage test-guards belong to
  neither lane of `features`: a feature or design-map unit that adds an allow-list entry there is logged as
  outside its surfaces, no sibling is frozen for it, and the second pull request to touch one merges origin/main
  first.
- The `research` stage keeps its id: `rebase` retains every unstarted stage as history, so its work moves out and the
  two units that could not join an earlier lane stay in it.

Pair-merge rehearsals (docs/PROGRAM.md section 3), run in a scratch clone of the planning worktree at `6f7c8180`
(origin/main): test-guards, lane 0 edit tests/static-safety.test.mjs on branch test-guards-a, lane 1 edit
docs/research/design-map-consultation.md on test-guards-b, `git merge test-guards-a` into test-guards-b clean;
features, lane 0 edit chain/harnesses.mjs on features-a, lane 1 edit ops/design_map.mjs on features-b, `git merge
features-a` into features-b clean; research, lane 0 edit docs/research/design-map-brief-retrieval.md on research-a,
lane 1 edit docs/README.md on research-b, `git merge research-a` into research-b clean. The rehearsal proves only
that those edits merge; the Socrates critique below and the stage-end reports judge the cut.

### Socrates (Codex) on the re-plan, 2026-10-28

The critique (batches/2026-10-27-1/PROGRAM.replan-2026-10-28.socrates-codex.md, one turn on the first draft of this
section, which had the design-map fixes in the guards' lane and no features second lane) and each finding's disposition:

Agent decision (2026-10-28, yolo): finding 1 (the 3.9-hour wait needs reproducible log references) accepted; the
figure above is now the sum of `unit-end` minus `pr-opened` per unit from the two run logs, 245 minutes, with the
per-unit values, and the text says which part a re-plan can recover. Alternatives: keep the estimate (rejected: not
reproducible); drop the figure (rejected: it is the reason for the re-plan).

Agent decision (2026-10-28, yolo): finding 2 (the mechanisms exist; do not imply the re-plan creates them) accepted;
the first paragraph says the gate and the grant already exist and that the ended and started stages stay as they
were. Alternatives: none needed.

Agent decision (2026-10-28, yolo): finding 3a (the outcome promised every fix before research; stale counts)
accepted; the front-matter `outcome` records the sequencing change under the operator's direction, and this section
restates the stage count, plan count and shares, with the earlier sections marked as the 2026-10-27 plan.
Alternatives: keep research after every fix (rejected: it forgoes the parallel lane the operator asked for);
rewrite the earlier sections (rejected: they are the record of the plan as landed).

Agent decision (2026-10-28, yolo): finding 3b (narrow paths unlock few transitions; estimate per transition)
accepted, and it changed the cut: the transition count above shows one early handover among the guards' and
features' lanes as first drafted, so the design-map community moved into a second `features` lane, which is where
the time is; the expected wall clock is stated against the observed unit and stage-end times. Alternatives: keep
the first draft (rejected: its gain was two transitions); a third lane (rejected: the grant's ceiling is two).

Agent decision (2026-10-28, yolo): finding 3c (the gate sees declared paths only) accepted; the scope.paths
acceptance line now says so and what the unit does when origin/main changed an undeclared file. Alternatives: claim
safety (rejected: false, as chain/run.mjs `queuedOverlap` reads).

Agent decision (2026-10-28, yolo): finding 3d (the Jev gate needs its own missing-key route, the replay, the hash and
the split in acceptance) accepted; the unit's acceptance names each. Alternatives: leave them to the task body
(rejected: acceptance is what the boundary verifies).

Agent decision (2026-10-28, yolo): finding 3e ("never slower" is unproven) accepted; the text now says a held
second lane starts when the session count drops or after the first lane ends, and that CI contention is shared,
with the stage-end report measuring the result. Alternatives: keep the claim (rejected: unproven).

Agent decision (2026-10-28, yolo): finding 4 (disjoint write paths are not independence; pin research inputs,
measure before expanding) accepted in part: the research units' inputs are frozen by their own pre-registration,
and the stage-end reports measure CI wait, conflicts and accepted units an hour; the second lane is kept in all
three stages rather than one, because each pair's surfaces were cut from the files the tasks name and rehearsed, and
a conflict demotes the lane limit by the controller's own rule. Alternatives: one two-lane stage first (rejected:
the stages are short and the controller already measures each; waiting a stage to learn what it will record costs
the parallel time of the others).

Agent decision (2026-10-28, yolo): finding 5 (revise, do not reject) accepted; the critique was run once on the
first draft and the revision answers it; the stage-end reports are the second owner of the cut's judgment.
Alternatives: a second critique turn (rejected: the brief asks for one, and the changes answer named findings).

Agent decision (2026-10-28, yolo): the second lane is a free option under the sessions rule. Why: admission holds a
second lane while five or more Claude Code sessions are live and a lane already runs (chain/headroom.mjs,
`sessionsHoldCount` 5; seven live at the re-plan); a held lane starts when the count drops, or after the first lane
ends, so the stage is not expected to be slower than one lane, though CI capacity is shared. Alternatives: one lane
everywhere (rejected: gives up the parallel case); ask the operator to close sessions (rejected: a note in the
handover suffices).

Agent decision (2026-10-28, yolo): the operator's direction is recorded as an `intervention` event with their words,
and the re-plan's reason is `rebase`. Why: section 5 fired no trigger; the record should say the operator changed
the program's course, and `rebase` is the reason the event contract gives a re-plan without a trigger.
Alternatives: no intervention event (rejected: hides an operator action from the promotion evidence); reason
`tasks-left` (rejected: false, the stages had not run).
