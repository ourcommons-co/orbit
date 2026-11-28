---
program_version: 1
program: 2026-10-23-1
title: "Clear the backlog: every bug fix first, then the affected loop, the fixtures, the runtime, the Ops docs, the tooling, the design map, the Ops features, the project map and Aristotle; ten stages, 83 units, Codex for the grunt work"
outcome: "Every one of the 22 open BF tasks is closed or routed with evidence, the 61 other ready agent-owned tasks land behind them in dependency order, and the backlog's TODO rows are the operator's own, the BLOCKED and DEFERRED rows and whatever this program minted. Codex runs 66 units and counts nothing against the dollar budget; Opus 5.5 runs the seven operator-facing features and Fable the ten design units, after Claude's weekly window resets. Each stage report reads its units against its appetite share, and the final report names what waits for the next orbit update."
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
  - id: bf-ops
    title: "Bug fixes in the Ops layer: colour, the MINT prompt, the PROGRAMS pane, fzf producers, helper facts, REFRESH holds, Einstein isolation, the hold scan, the ops-backlog flake and the worktree claim"
    outcome: "Ten units of batches/p12-bf-ops/PLAN.md land in order on Codex; nine BF tasks close and BF-MVFC51PRDC2J closes or ends routed with its ruled-out causes recorded; the stage report says which, and whether the stage ended clean so the second lane is earned."
    lanes:
      - plan: batches/p12-bf-ops/PLAN.md
        surfaces: ["ops/**", "plugin/**", "docs/**", "tests/**", "bin/orbit", "batches/p12-bf-ops/**"]
  - id: bf-seedling-chain
    title: "Bug fixes in two lanes: the seedling backlog worktree and the backlog CLI's locks; the chain's capacity code, base-verdict, the backlog-only CI path, the CI evidence collector and the memory guard"
    outcome: "Ten BF tasks close across two Codex lanes whose surfaces do not overlap (the Ops side and the chain side); the stage report records each lane's surface check, the pair's conflicts (none expected) and clean."
    lanes:
      - plan: batches/p12-bf-seedling/PLAN.md
        surfaces: ["ops/**", "plugin/lib/**", "docs/CONFIG.md", "docs/OPS-MENU.md", "tests/ops-brainstorm.test.mjs", "tests/ops-worktrees.test.mjs", "tests/brainstorm-brief.test.mjs", "tests/backlog-cli.test.mjs", "tests/ops-backlog.test.mjs", "tests/activity-safety.test.mjs", "tests/state-safety.test.mjs", "tests/load-forecast.test.mjs", "tests/ops-tooling.test.mjs", "batches/p12-bf-seedling/**"]
      - plan: batches/p12-bf-chain/PLAN.md
        surfaces: ["chain/**", "plugin/hooks/**", ".github/**", "docs/PROGRAM.md", "docs/research/**", "docs/MEMORY.md", "docs/BATCH.md", "tests/usage-limit.test.mjs", "tests/run.test.mjs", "tests/playbook.test.mjs", "tests/base-verdict.test.mjs", "tests/ci-workflow.test.mjs", "tests/program-spec.test.mjs", "tests/program-pm-practice.test.mjs", "tests/ci-evidence.test.mjs", "tests/helpers/ci-evidence.mjs", "tests/fixtures/ci-evidence/**", "tests/hooks/**", "tests/memory-init.test.mjs", "tests/memory-swap.test.mjs", "tests/program.test.mjs", "tests/program-brief.test.mjs", "tests/operator-docs.test.mjs", "batches/p12-bf-chain/**"]
  - id: affected-fixtures
    title: "Two lanes: the affected-test loop's next seven selection gaps, and the eight fixture flakes and probes"
    outcome: "Fifteen units land across two Codex lanes: each affected-selection gap is a row the installed reader selects from the unit's merge on or a reader rule that acts after the next orbit update (the pull request says which), and each fixture flake has its cause named and fixed, or ends routed with the evidence; the stage report restates the rolling attempts-per-PR window."
    lanes:
      - plan: batches/p12-affected-loop/PLAN.md
        surfaces: ["ops/test_affected.mjs", "tests/fixtures/review-coverage.json", "tests/fixtures/review-coverage-extra.json", "tests/fixtures/review-coverage-extra/**", "tests/ops-test-affected.test.mjs", "tests/test-affected.test.mjs", "tests/headroom.test.mjs", "tests/batch-briefs.test.mjs", "tests/review-inventory.test.mjs", "tests/operator-docs.test.mjs", "tests/static-safety.test.mjs", "tests/launch-agent.test.mjs", "docs/BATCH.md", "docs/REVIEW.md", "docs/PROGRAM.md", "batches/p12-affected-loop/**"]
      - plan: batches/p12-fixtures/PLAN.md
        surfaces: ["tests/handoff.test.mjs", "tests/ops-codex.test.mjs", "tests/ops-open-file.test.mjs", "tests/ops-ui.test.mjs", "tests/ops-load.test.mjs", "tests/program-dry-launch.test.mjs", "tests/ops-backlog.test.mjs", "tests/acceptance-evidence.test.mjs", "tests/program.test.mjs", "tests/run.test.mjs", "tests/worktree-claim.test.mjs", "tests/hooks.test.mjs", "tests/helpers/**", "ops/tab_status.mjs", "ops/load.mjs", "ops/agent_holds.mjs", "ops/agents.zsh", "ops/ops_menu.zsh", "plugin/hooks/**", "plugin/scripts/**", "chain/launch-agent.sh", "chain/transports/**", "chain/briefs/AGENT.md", "batches/p12-fixtures/**"]
  - id: program-runtime
    title: "The program runtime's five defects and three small features, one lane"
    outcome: "Eight units land on Codex; every unit's pull request says it acts after the next orbit update."
    lanes:
      - plan: batches/p12-program-runtime/PLAN.md
        surfaces: ["chain/**", "ops/**", "docs/**", "tests/**", "lib/**", "batches/p12-program-runtime/**"]
  - id: ops-docs
    title: "The Ops docs, the vared prompts, the unblock queue and the memory tooling, one lane"
    outcome: "Six units land on Codex; the Ops docs stop offering what does not exist, every vared prompt asks through _ops_vared, and the memory swap refuses while a lane is live."
    lanes:
      - plan: batches/p12-ops-docs/PLAN.md
        surfaces: ["ops/**", "plugin/**", "docs/**", "tests/**", "lib/**", "chain/**", "batches/p12-ops-docs/**"]
  - id: briefs-tooling
    title: "Run tooling on its own: backlog lint's check strength, the actuals report's git overhead, Codex tokens in the session log, the worktree warning in every brief, base-verdict's exit agreement, the agent brief's CI failure path, then the feature template and unit brief"
    outcome: "Seven units land one lane, one at a time, each read live by the next: lint keeps its default output, the briefs and templates gain their rules additively, and tests/batch-briefs.test.mjs pins each."
    lanes:
      - plan: batches/p12-briefs-tooling/PLAN.md
        surfaces: ["ops/**", "chain/**", "codex/**", "lib/**", "templates/**", "plugin/**", "docs/**", "tests/**", "package.json", "batches/p12-briefs-tooling/**"]
  - id: briefs-tooling-2
    replaces: briefs-tooling
    title: "base-verdict's exit agreement, retried from the original sessions' transcripts"
    outcome: "One unit lands on Codex: the failed one-shell start after a printed green verdict (program 2026-10-21-3's two session transcripts) is reproduced with each command's exit captured and fixed where it fails, closing T-MVIBO5UDCNG2; or, with no runtime change, the capture and each ruled-out cause are recorded and the task ends routed product."
    lanes:
      - plan: batches/p12-briefs-tooling-2/PLAN.md
        surfaces: ["chain/**", "bin/orbit", "docs/**", "tests/**", "batches/p12-briefs-tooling-2/**"]
  - id: design-map
    title: "The design map: the brief pointer, MCP search rows, the linter intake, one provisioning command, the hygiene pass, then five measurements on the dev set and the RFC entries"
    outcome: "Ten units land on Codex: five features proved on fixtures, then five research reports under docs/research/, each with its measurement or its recorded refusal and route."
    lanes:
      - plan: batches/p12-design-map/PLAN.md
        surfaces: ["ops/**", "chain/**", "docs/**", "tests/**", "plugin/**", "lib/**", ".orbit/config.json", "package.json", "batches/p12-design-map/**"]
  - id: ops-features
    title: "Operator-facing features on Opus 5.5: the Markdown viewer, the wordmark and the deck icon, headless dispatch, the seedling's second opinion, spoken tab cues, then the ended-program view"
    outcome: "Seven units land on Opus 5.5 once Claude's weekly window allows admission; the brand follows docs/STYLE.md and the ended-program view shows the routed list first."
    lanes:
      - plan: batches/p12-ops-features/PLAN.md
        surfaces: ["ops/**", "lib/**", "bin/**", "assets/**", "ghostty/**", "install.sh", "README.md", "docs/**", "tests/**", "plugin/**", "chain/**", ".orbit/config.json", "package.json", "batches/p12-ops-features/**"]
  - id: project-map
    title: "The project knowledge map on Fable: intake, serving, refresh, its headroom pilot, the test-reliability study, then chaining programs durably"
    outcome: "Six units land on Fable in dependency order; Orbit's own project map is built as the intake unit's acceptance run with its size, cost and refusals recorded, served and refreshed on fixtures, its pilot is pre-registered, and the chained-program design keeps the grant and the one-program lock's meaning."
    lanes:
      - plan: batches/p12-project-map/PLAN.md
        surfaces: ["ops/**", "chain/**", "docs/**", "tests/**", "plugin/**", "lib/**", "templates/**", ".orbit/config.json", "package.json", "batches/p12-project-map/**"]
  - id: project-map-2
    replaces: project-map
    title: "Chaining programs durably, the project-map stage's remaining unit, moved to Codex gpt-6-astra at high effort"
    outcome: "NF-MV5XYNR84HIN lands on Codex gpt-6-astra (reasoning effort high): the chained-program design keeps the grant and the one-program lock's meaning; its pull request says it acts after the next orbit update."
    lanes:
      - plan: batches/p12-project-map-2/PLAN.md
        surfaces: ["ops/**", "chain/**", "docs/**", "tests/**", "plugin/**", "lib/**", "templates/**", ".orbit/config.json", "package.json", "batches/p12-project-map-2/**"]
  - id: aristotle
    title: "Aristotle on Codex gpt-6-astra at high effort: the voice worker, the session boundary, the teaching command, then the Ops row"
    outcome: "Four units land on Codex gpt-6-astra (reasoning effort high) in dependency order from the landed design (RS-MVFZNDSK9SZE); the voice worker is optional and stubbed in tests, the teaching unit keeps its AC7 file restriction, and the Ops row opens a session in a new tab."
    lanes:
      - plan: batches/p12-aristotle/PLAN.md
        surfaces: ["ops/**", "chain/**", "docs/**", "tests/**", "plugin/**", "lib/**", "templates/**", "bin/**", "workers/**", ".orbit/config.json", "package.json", "batches/p12-aristotle/**"]
---

# Program 2026-10-23-1

Planned on 2026-10-23 by the planning session opened for it, in the worktree `<worktrees>/program-2026-10-23-1`
on `chore/program-2026-10-23-1`, from `main` at 82fdc1e (#594). The operator's words that shape it, in order:

- On the grant widening landed the same day (batches/PROGRAM-GRANT.md): "I want this next program to clear the
  entire backlog- budgets constrained only by token allowance remaining in the period. We have heaps of unused
  Codex tokens", then "Adjust the limits as per item 3" (`limits.budget_usd` up to 1200, `limits.wall_clock_hours`
  up to 240).
- To this session: "Your plan should include every single 'BF' (bug fix) item on the backlog."
- Then: "If BF is excluded, find out why. We will remove / unblock exclusion cause. Also lift any dollar budgets that
  would prevent all BF items from being included in the program. Codex should be used to run all the grunt work."

So the program is the whole ready, agent-owned backlog, with every BF task in its first three stages, the budget
and wall clock at the grant's ceilings, and Codex `gpt-6.1-sol` on every unit that is implementation against a
written criterion. Ten stages, twelve lane plans, 83 units, 193 points: 66 Codex units, 7 Opus 5.5, 10 Fable.
Stage one runs one lane, as the brief says; stages two and three each hold two lanes with disjoint surfaces, which
the controller admits once a stage has ended clean (docs/PROGRAM.md section 6); the rest run one lane because their
units depend on each other, share every hub, or (the runtime and the Ops docs) would need a hub-level cut the
Socrates critique judged too fine for the installed runtime's conflict safeguard (Decisions).

**In yolo the planning session lands and starts it** (`orbit chain program ready`, then `init`, then
`orbit chain start` on `next`'s answer); `init` records consent to everything this file says, the standing
decisions included.

## The BF exclusions, and what removed them

The survey found 22 open BF tasks. Twenty passed `ops/backlog_cli.mjs ready` and belonged to no one else. Two
had an exclusion cause:

1. **BF-MV5XYPV4LOSM** was operator-owned and routed `ops` (`access`): its AC1 demanded the original incident's
   lock reason, hook `session_id` and old pid, which no record on this machine holds, and the 2026-10-16
   investigation showed the same-id promise already holds and only a changed session id with the old process alive
   is refused, which no successor rule can prove. On the operator's words above the planning session cleared the
   route (`route --undo`), set `owner: agent`, restated AC1 on the controlled reproduction already in the body and
   made AC3, `orbit wt claim <path>` with a live-holder refusal, the fix (points 2 to 3). The operator's decision
   and the agent's are recorded in the task body; the unit's closure evidence says the originally reported bug is
   not reproduced and the delivered change is the recovery command. It is unit 10 of stage `bf-ops`.
2. **BF-MV8UWCMR0QBK** depended on NF-MV8UWCMR8ZO6, whose pull request #594 was open and waiting on CI at
   survey. #594 merged at 82fdc1e during planning and closed the task, so the dependency is DONE and the unit is
   ordinary; it is unit 4 of lane `p12-bf-seedling`.

Two more BF tasks had been left out of earlier programs for reasons the planner settled rather than carried:
**BF-MVHE11ZMV1D6** (a premise to settle: #523 changed the collector under it) is narrowed, not closed, with AC1
restated against #523's collector and the adds-only rule allowed only to narrow the unverified class (its closure
evidence says #523 already stopped counting unstated republications and this is the refinement); and
**BF-MVFC51L7AQ49** (a CI workflow change) is in, as the one unit of this program allowed to edit
`.github/workflows/test.yml` (Standing decisions, 2).

## Launch conditions

Checked by the planning session, in this order, before `init`:

1. **No other program is live.** `init` takes the project lock and refuses while another program's state dir is
   not terminal; programs 2026-10-21-1 to 2026-10-21-3 are terminal.
2. **The installed copy is current.** `~/orbit` is at 82fdc1e, equal to `origin/main` at planning, so no
   `orbit update` is needed and none runs during the program (every runtime change this program lands waits for the
   operator's next update: Operator update points).
3. **No open pull request edits a member's files or closes a member.** `gh pr list` and the BACKLOG in-flight rows
   are read again at each `start`; a member claimed elsewhere is dropped (`--yes-drops`) and re-planned.

## Start conditions

- **CI is idle**: none queued, at most one in progress, so the first unit's run is ordinary.
- **Headroom**: no `block` in `orbit chain headroom --json`. Admission judges each lane on its own provider's
  windows (chain/program-runtime.mjs passes the lane's engine provider to `judgeHeadroom`): Codex lanes on Codex's
  7d window (26% at planning), Claude lanes on Claude's (71% at planning, resets 2026-10-26T18:00Z).

## Why this shape

- **BF first, in three stages**, because the operator named them and because each is a defect the record already
  cost a CI round, an operator unlock or a stopped lane. Stage `bf-ops` is the Ops layer (one shared surface family,
  ops/agents.zsh and ops/ops_menu.zsh, so one lane); stage `bf-seedling-chain` splits the rest into the seedling
  and backlog-CLI side and the chain and plugin side, whose named files share nothing; the two affected-map BFs go
  with their five sibling gaps in stage `affected-fixtures`, since the fix mechanism may be shared
  (BF-MVIV6WALSD7E's body says so).
- **The affected loop and the fixtures** next: every selection gap and flake is a CI round or a rerun the later
  stages would otherwise pay; the two lanes' files are disjoint (the map and its readers; the fixture tests and the
  Ops helpers they drive).
- **The runtime, then the Ops docs**, one lane each. The first draft cut them as one two-lane stage at the chain/Ops
  boundary; three units straddle it (EN-MV3XVRCS9H9H and T-MVICZO3ZWZCK on ops/backlog_cli.mjs, EN-MV6CIQJHURDS on
  chain/codex.mjs and docs/OPS-MENU.md), the Ops lane needed a dozen hubs, and the Socrates critique's finding on
  the conflict safeguard (Decisions) made that the pair to serialise. The backlog CLI's actuals unit stays with the
  runtime; the other two straddlers go to the tooling stage.
- **Tooling on its own**, one lane: the backlog CLI, the session log, the briefs and the templates, which every
  later unit reads live from the freshly pulled base.
- **The design map** after them: features first, then the measurements that read the runtime those features
  provision.
- **Opus and Fable last.** Claude's 7d window is at 71% and resets on 2026-10-26T18:00Z; with the Codex stages
  taking the first thirty to forty hours, the Claude stages begin near or after the reset, and admission parks them
  at the reset otherwise. Their order is dependency order: the brand before the icon that uses it; intake before
  serving and refresh before the pilot; voice before session before the teaching command before the Ops row.

## Engines

The plan engine is one per lane plan. Every engine line carries a routing reason (chain/plan-check.mjs
`ROUTING_REASONS`).

| Stage | Lane plan | Units | Engine | Why |
|---|---|---|---|---|
| bf-ops | p12-bf-ops | 10 | Codex `gpt-6.1-sol` | bug fixes against written reproductions and tests; the operator: Codex for the grunt work |
| bf-seedling-chain | p12-bf-seedling | 5 | Codex `gpt-6.1-sol` | same |
| bf-seedling-chain | p12-bf-chain | 5 | Codex `gpt-6.1-sol` | same |
| affected-fixtures | p12-affected-loop | 7 | Codex `gpt-6.1-sol` | map rows and reader rules, each with its detector written in the task |
| affected-fixtures | p12-fixtures | 8 | Codex `gpt-6.1-sol` | fixture fixes with recorded reproductions |
| program-runtime | p12-program-runtime | 8 | Codex `gpt-6.1-sol` | 1 to 3 point runtime fixes and additive features with fixed tests |
| ops-docs | p12-ops-docs | 6 | Codex `gpt-6.1-sol` | docs and small tooling |
| briefs-tooling | p12-briefs-tooling | 7 | Codex `gpt-6.1-sol` | brief and template text with pinned tests, two tooling features |
| design-map | p12-design-map | 10 | Codex `gpt-6.1-sol` | scripted measurements and fixture-proved features |
| ops-features | p12-ops-features | 7 | Claude `claude-opus-5-5[1m]` | operator-facing features with design judgement (the brand, the viewer, spoken cues, the ended-program view) |
| project-map | p12-project-map | 6 | Claude `claude-fable-5-1[1m]` | the project map's design (a 5-point intake with a real acceptance run, two 3-point steps), a pre-registered pilot, a research study, and the chained-program design |
| project-map-2 (replaces project-map, 2026-10-25) | p12-project-map-2 | 1 | Codex `gpt-6-astra`, effort high | the operator moved the remaining Fable load to Codex's frontier model on 2026-10-25 (Re-plan of 2026-10-25) |
| aristotle | p12-aristotle | 4 | Codex `gpt-6-astra`, effort high (re-planned 2026-10-25; planned as Claude `claude-fable-5-1[1m]`) | three 8-point design units from one landed research design; the operator's move to Codex's frontier model |

`claude-fable-5-1[1m]` has a model row in chain/harnesses.mjs and ran program 2026-10-21-3's first two stages;
`gpt-6.1-sol` is Codex's default model. Supervisors (`chain.supervisorModel`, `opus`) and boundary sessions stay
as configured.

## The candidates

Yolo refuses the choice question, so the recommended candidate is taken and recorded as the first agent decision.

1. **This program: ten stages, 83 units, every BF in the first three stages, Codex on 66 units, Opus on 7, Fable
   on 10, two lanes in the two stages whose file communities are disjoint** (recommended). Claude 5h window 12%
   (resets 2026-10-23T03:00:00Z), 7d window 71% (resets 2026-10-26T18:00:00Z); Codex 7d window 26% (resets
   2026-10-29T17:09:33Z); none unknown; `models.prefer` null. Budget USD 1200, 240 hours, the grant's ceilings.
   Chosen: it is what the operator asked for (the whole backlog, every BF, Codex for the grunt work, budgets
   lifted), and Codex's window has the room.
2. **The 22 BF tasks only, three stages, Codex.** Same windows. Not chosen: the operator's grant words name the
   entire backlog, and the brief plans every stage the appetite covers in one program rather than leaving the rest
   for another planning session.
3. **The same scope with every stage one lane.** Same windows. Not chosen for stages two and three: their lanes'
   named files share nothing, the pair-merge rehearsals merge clean, and the second lane the operator earned on
   2026-10-22 is otherwise unused; chosen for the runtime and Ops-docs pair, on the Socrates finding below.

## Scope

83 members, one task per unit, in the order the plans list them.

1. **bf-ops** (`batches/p12-bf-ops/PLAN.md`, 20 points): BF-MV60OAWALZ9T (1), BF-MV9K6KI91DJR (1), BF-MV5WC82KXAMK
   (2), BF-MVGBTJ7MX432 (3), BF-MV5A62U4NP7V (2), BF-MV8PX8D3PZ8W (2), BF-MV8R7PVW9E7U (2), BF-MVFY8EG09GCY (2),
   BF-MVFC51PRDC2J (2), BF-MV5XYPV4LOSM (3).
2. **bf-seedling-chain**, lane `p12-bf-seedling` (8 points): BF-MV66MYOAB4XK (2), BF-MV66QPSC224T (1),
   BF-MV8RZEJAD9HU (2), BF-MV8UWCMR0QBK (1), BF-MVGK7CXMIM66 (2); lane `p12-bf-chain` (7 points): BF-MV6EFCUNNS40
   (2), BF-MVG370I0IZ3D (1), BF-MVFC51L7AQ49 (1), BF-MVHE11ZMV1D6 (2), BF-MV9K2JO7RYGX (1).
3. **affected-fixtures**, lane `p12-affected-loop` (9 points): BF-MVIV6WALSD7E (1), BF-MVK4JI81658D (1),
   T-MVI0VH8PMW1S (2), T-MVI0VHGSIXUN (1), T-MVI3JWQZ7FET (1), T-MVIH59CAZTX8 (2), T-MVIHGGWJV3OV (1); lane
   `p12-fixtures` (15 points): T-MVG3L1RLO06J (3), T-MVG44YQFNNVZ (2), T-MVG44YUNBBCO (2), T-MVG580GJALGW (1),
   T-MVI1H7UM0BMM (2), T-MVI2SJI3UX20 (1), T-MVI5X8OOE3AN (2), T-MVI8KFKHNEDC (2, last: a hook that may touch
   chain/briefs/AGENT.md).
4. **program-runtime** (`batches/p12-program-runtime/PLAN.md`, 14 points): T-MVI3YB5ZDS78 (1), T-MVIAADD8LA9H (1),
   T-MVIBO5MM77QI (1), T-MVICZO3ZWZCK (2), NF-MVG4OFU8MLYQ (2), EN-MV5XYKLJ9AE8 (3), EN-MV6CIQ5VHRPR (1),
   EN-MVIXIGW4WVG9 (3).
5. **ops-docs** (`batches/p12-ops-docs/PLAN.md`, 10 points): DO-MV4DWZQNE2IM (1), DO-MV8PXAKBYIK7 (1),
   CH-MV9LQ8JDTX5F (1), EN-MV53FFUF5L20 (3), EN-MV8PX6ZORV5O (2), EN-MV8PX9IN6RZI (2).
6. **briefs-tooling** (`batches/p12-briefs-tooling/PLAN.md`, 13 points): EN-MVIXIGRMYLHT (2), EN-MV3XVRCS9H9H (2),
   EN-MV6CIQJHURDS (2), DO-MVFY8EB7VJZI (1), T-MVIBO5UDCNG2 (2), EN-MVIXIGN5E16S (2), EN-MVIXIGITTPRC (2).
7. **design-map** (`batches/p12-design-map/PLAN.md`, 25 points): EN-MV8S57WOV4AV (2), EN-MVIX28BVLXCC (2),
   NF-MV7VML6J6AQS (2), NF-MV8S56YKIKB1 (3), NF-MVIX28HAS241 (3), RS-MVIX27UPZMT1 (2), RS-MVIX27PJWTAO (3),
   RS-MVIX280KQR8R (3), RS-MVIX286BB6JA (3), RS-MV8S57I9WI22 (2).
8. **ops-features** (`batches/p12-ops-features/PLAN.md`, 24 points): EN-MV3IAG6AWQ82 (3), NF-MV3IAFK5FX90 (3),
   EN-MV3IAFOHJG2B (2, after NF-MV3IAFK5FX90), NF-MV8S57RUSFLF (3), NF-MV64MQQ8N2H1 (3), NF-MVFZLFHGDP7F (5),
   T-MVIS4RQR05C7 (5).
9. **project-map** (`batches/p12-project-map/PLAN.md`, 22 points): NF-MV8S9J43MM98 (5), NF-MV8S9JGBZ5OK (3, after
   it), NF-MV8S9JXFTIHN (3, after it), RS-MV8S9JQ05ZLW (3, after NF-MV8S9JGBZ5OK), RS-MV6CIQ15LUIL (3),
   NF-MV5XYNR84HIN (5).
10. **aristotle** (`batches/p12-aristotle/PLAN.md`, 26 points): NF-MVK74LDR6TKU (8), NF-MVK74O9GRDIT (8, after it),
    NF-MV8RZEJAF8X2 (8, after both), NF-MV8RZEJA9Y3W (2, after it).

Every member is TODO, agent-owned, passes `ops/backlog_cli.mjs ready`, covers its kind (`kind --untagged` names
none), is held by no open pull request or live run, and has its open dependencies in an earlier unit of its own
plan or in an earlier stage (the dependency edges in `map --json`: EN-MV3IAFOHJG2B after NF-MV3IAFK5FX90, the
project-map chain, the Aristotle chain; every other edge points at a DONE task).

## Surfaces

Cut from the files each member's task names (its criteria, check commands and body), never from titles; the
program's import structure is the one those files draw (ops/agents.zsh and ops/ops_menu.zsh are the Ops hubs,
chain/program-*.mjs and chain/run.mjs the runtime's, ops/test_affected.mjs and the two review-coverage maps the
affected loop's, ops/brainstorm*.mjs and ops/backlog_cli.mjs the seedling's). `backlog/**` is the one shared
surface; each lane adds its own `batches/<plan>/**` for its cursor. Stage `ops-features` names `assets/**` (the
wordmark and mark NF-MV3IAFK5FX90 and EN-MV3IAFOHJG2B write) and `ghostty/**` (the bell flash NF-MVFZLFHGDP7F
configures), which the Socrates critique found missing from the first draft.

One-lane stages (`bf-ops`, `program-runtime`, `ops-docs`, `briefs-tooling`, `design-map`, `ops-features`,
`project-map`, `aristotle`) predict the merged diffs with module surfaces; nothing is checked for overlap there,
and the surface check reads them.

**Two-lane stages**, each lane's list disjoint from its sibling's by the grammar's rule (a module never contains
the other lane's module or hub; no hub is in both):

- **bf-seedling-chain**: lane A (`p12-bf-seedling`) owns `ops/**`, `plugin/lib/**` (state.mjs's lock primitive),
  docs/CONFIG.md and docs/OPS-MENU.md, and the Ops-side test hubs; lane B (`p12-bf-chain`) owns `chain/**`,
  `plugin/hooks/**`, `.github/**` (BF-MVFC51L7AQ49 only), docs/PROGRAM.md, docs/BATCH.md, docs/MEMORY.md,
  `docs/research/**`, the chain-side test hubs, tests/helpers/ci-evidence.mjs and `tests/fixtures/ci-evidence/**`.
- **affected-fixtures**: lane A (`p12-affected-loop`) owns ops/test_affected.mjs, the two review-coverage maps and
  the extra-map folder, the selection tests and the tests the gaps name (headroom, batch-briefs, review-inventory,
  operator-docs, static-safety, launch-agent), docs/BATCH.md, docs/REVIEW.md, docs/PROGRAM.md; lane B
  (`p12-fixtures`) owns the fixture tests it fixes, `tests/helpers/**`, the Ops helpers they drive (tab_status,
  load, agent_holds, agents.zsh, ops_menu.zsh), `plugin/hooks/**`, `plugin/scripts/**`, chain/launch-agent.sh,
  `chain/transports/**` and chain/briefs/AGENT.md.

**Pair-merge rehearsal** (docs/PROGRAM.md section 3), run on 2026-10-23 in a scratch clone at 82fdc1e, two
branches from the base with one representative edit each, then `git merge` of one into the other:

| Stage | Lane A edit | Lane B edit | Result |
|---|---|---|---|
| bf-seedling-chain | ops/brainstorm.mjs | chain/usage-limit.mjs | clean merge 14a08a9 |
| affected-fixtures | ops/test_affected.mjs | tests/ops-load.test.mjs | clean merge 588c3c4 |
| runtime and Ops docs (first draft, now two one-lane stages) | chain/program-records.mjs | ops/ops_menu.zsh | clean merge 3621fb0 |

The rehearsal proves only that those edits merge; whether the lanes' real changes compose is judged twice, by
the Socrates critique below and by each stage-end report (per-lane conflicts, surface mismatches, `clean`).
A unit that touches a file outside its lane's surfaces shows in `surface-check.outside`, freezes a sibling whose
surfaces hold that file, and ends the stage unclean, halving the lane limit: the controller's own signal.

**The conflict safeguard this runtime lacks.** `stageClean` (chain/program-model.mjs:60, installed at 82fdc1e)
does not read `health` events, so a stage whose lanes' pull requests conflicted can still end `clean: true` and earn
back at stage-end the lane the conflict halved; with `shared` set, the event writer derives the recorded `clean`
from `stageClean`, so a boundary session cannot record it otherwise. T-MVIBO5MM77QI fixes it in stage
`program-runtime`, after the two two-lane stages, and acts only after the next `orbit update`. The exposure is
therefore bounded by construction: only stages two and three hold two lanes, a conflict in stage two can be
amplified at most into stage three, whose lanes are the most file-disjoint of the program, and a conflict in stage
three has no later two-lane stage to amplify into. The stage-end reports for both stages name any `health` event
whose code contains `conflict` beside the recorded `clean`, so the record shows the gap if it fires.

Out on purpose in every lane: `install.sh` except stage `ops-features` (EN-MV3IAFOHJG2B's closing lines, run
only as `install.sh --check`), `.github/**` except lane `p12-bf-chain`, `bin/**` except stages `bf-ops`
(`orbit wt claim`), `ops-features` and `aristotle`.

## Appetite

| Limit | Value | Grant ceiling |
|---|---|---|
| `limits.budget_usd` | 1200 | 1200 |
| `limits.boundary_usd` | 10 | 10 |
| `limits.supervisor_usd` | 5 | 5 |
| `limits.wall_clock_hours` | 240 | 240 |
| `limits.lanes` | 2 | 2 |
| `limits.replan_cycles_per_stage`, cooldown | 2, 1 unit | 2, at least 1 |
| `limits.unattended_mints` | 50 | 50 |
| `limits.ask_usd_per_question` | 1 | 1 |
| Run: `unit_cap`, `wall_clock_hours`, `budget_usd_per_agent` | 10, 24, 50 | 10, 24, 50 |
| Unit: `agent_minutes`, CI fix rounds, known-flake reruns | 60, 2, 1 | none, 2 (yolo rule 4), none |

Appetite shares, `budget_usd` × stage units / program units (1200 × units / 83):

- **bf-ops:** 10 units, USD 144.58.
- **bf-seedling-chain:** 10 units, USD 144.58.
- **affected-fixtures:** 15 units, USD 216.87.
- **program-runtime:** 8 units, USD 115.66.
- **ops-docs:** 6 units, USD 86.75.
- **briefs-tooling:** 7 units, USD 101.20.
- **briefs-tooling-2** (inserted 2026-10-24, `replaces: briefs-tooling`): 1 unit, USD 14.46 (1200 × 1 / 83), taken from briefs-tooling's unspent share; the program's 83 planned units stay the denominator.
- **design-map:** 10 units, USD 144.58.
- **ops-features:** 7 units, USD 101.20.
- **project-map:** 6 units, USD 86.75.
- **aristotle:** 4 units, USD 57.83 (Codex since the 2026-10-25 re-plan: token-metered, so its dollar share is supervisor and boundary overhead only).
- **project-map-2** (inserted 2026-10-25, `replaces: project-map`): 1 unit, USD 14.46 (1200 × 1 / 83), taken from project-map's unspent share; Codex, token-metered.

**Forecast.** Codex units (66) are token-metered and count nothing against `budget_usd` (chain/harnesses.mjs); the
stage reports print their tokens. Opus 5.5 units in program 2026-10-21-3's legibility stage settled USD 2.1 to
5.4 (deltas), so USD 2 to 7 a unit: USD 14 to 49 for seven. Fable units there settled USD 7.6 to 26.0: USD 8 to 26
a unit, USD 80 to 260 for ten; the project-map intake unit's real acceptance run is a provider cost inside its
USD 50 cap. Twelve lane runs plus retries, each supervisor at most USD 5 (observed 0.5 to 1.1): USD 10 to 100.
Boundary sessions: ten stage ends plus one per unit end with routed or minted work and per run end (found-only
unit ends are deferred to the stage end by the installed runtime, which is at 82fdc1e and holds EN-MVI04PCHPZOI);
programs 2026-10-20-1 to 2026-10-21-3 ran 2 to 6 sessions per 5 to 8 units before the deferral, so 25 to 45 here
at USD 0.5 to 5 each (2026-10-21-2's were 0.45 to 4.8): USD 15 to 225. Expected in all: USD 120 to 635 in known
dollars before retries, against the USD 1200 ceiling; the shares above are uneven in cost on purpose (the Codex
stages spend only overhead dollars), so a stage's variance is read with its engine beside it.

**Wall clock.** 83 units at 25 to 40 minutes with the 30-second merge poll: 35 to 55 hours of units one lane at a
time; the two two-lane stages hold 25 units and, admitted, run them in about half the time, so 30 to 50 hours of
units, plus ten stage-end sessions and the holds. The Claude stages (17 units) start near 2026-10-25 and may park
until Claude's 7d window resets on 2026-10-26T18:00Z. The 240 hours cover that park, a re-plan and retries.

## Standing decisions

Three decisions, recorded here so `init` records consent to them. The program applies them as written and never
extends them.

1. **BF-MVFC51PRDC2J or T-MVI5X8OOE3AN, if either recurs on CI.** Kept from programs 2026-10-21-1 to 2026-10-21-3
   with the second flake replaced: BF-MVHBIAXJUL0X is DONE, and T-MVI5X8OOE3AN (tests/ops-load.test.mjs `final
   caller retains ownership when release cannot read the process table`, run 39607617411) is the open third flake
   the record names. If a unit's CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as
   BF-MVFC51PRDC2J records it, or only on that ops-load test as T-MVI5X8OOE3AN records it, and the unit's diff
   leaves that file alone, the agent reruns the failed jobs once (`gh run rerun <run> --failed`) as a known-flake
   rerun and records one more attempt by cause, a flaky retry. It writes the run, the job and the path or assertion
   the failure printed in the pull request body, and the stage-end session adds that note to the task in its own
   pull request. The rerun is not a CI fix round. The units that fix those two tasks change those files, so the
   rule's precondition excludes them.
2. **No CI configuration change but one.** No member edits `.github/**` or tests/helpers/ci-shard.mjs, except
   BF-MVFC51L7AQ49's unit (lane `p12-bf-chain`, stage `bf-seedling-chain`), whose fix runs the doc-to-task
   integrity tests in the workflow's backlog job from one list defined in chain/base-verdict.mjs; its pull request's
   first paragraph names the workflow change. `.github/**` is in that lane's surfaces only, so any other touch shows
   in `surface-check.outside`; tests/helpers/ci-shard.mjs is inside `tests/**` or `tests/helpers/**` in several
   lanes, so each stage report checks it by name in every unit's `gh pr diff --name-only`.
3. **The 2026-10-15 coordination freeze is read as lifted; a task's own restriction stands.** The operator froze
   plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs and .github/workflows/test.yml on
   2026-10-15 for other agents' pull requests then open; BF-MV8UWCMR0QBK's 2026-10-15 note records that those
   merged (#342 the last) and the freeze on ops/brainstorm_brief.mjs lifted. This program reads the same for the
   other three, for the same reason, and the units that edit one of them (BF-MV66QPSC224T and BF-MV8UWCMR0QBK on
   ops/brainstorm_brief.mjs, BF-MVFC51L7AQ49 on the workflow) say so in their pull requests' first paragraphs. A
   restriction written into a task's own criteria is not the freeze and is not lifted: NF-MV8RZEJAF8X2's AC7 forbids
   that unit those four files, and its plan unit says so. If the operator's freeze stands, the operator says so and
   the boundary routes the three units.

## The stage reports

Each stage-end boundary session writes `report-<stage>.md` after `git fetch origin && git merge origin/main` in
its boundary worktree, as the brief's "Boundaries and pending units" says, and carries:

- **Units**: id, task, pull request, merge SHA, `ci-ok` result, publications by cause, cycle, disposition, engine;
  skipped, superseded, routed or unfinished units named (BF-MVFC51PRDC2J, T-MVG44YQFNNVZ, NF-MV8S9J43MM98 and the
  five design-map measurements say closed or routed, and why).
- **Cost and time against the stage's appetite share**, the engine beside the variance; Codex units in tokens.
- **For a two-lane stage**, the pair's judgment: each lane's `surface-check`, any `health` event whose code
  contains `conflict` beside the recorded `clean` (the installed `stageClean` ignores it), the files each lane's
  units touched outside its surfaces.
- **The CI configuration check** (standing decision 2) and the collector's table, `node tests/helpers/ci-evidence.mjs
  --last <N> --json` from the merged worktree, over the stage's pull request runs.
- **The turnaround reading**, `node chain/turnaround.mjs <run-id> --baseline
  tests/fixtures/turnaround-baseline-2026-10-20-2.json`, per run.
- **The rolling attempts-per-PR window** over the ten most recently accepted units, by cause.
- **The two goodput metrics** from `program status --json` (`accepted_units_per_hour`,
  `boundary_usd_per_accepted_unit`, with `coverage`), per stage and for the program so far.
- **What waits for `orbit update`**: every unit whose pull request says its change is runtime, hook or Ops view
  and so acts only after the operator's next update.
- **For the final boundary, a scan-clean REPORT.md**: the installed exporter at `init` (82fdc1e) predates
  T-MVI3YB5ZDS78 (stage `program-runtime`), so `orbit chain program report` may embed the boundary's absolute
  worktree path. Before landing the final report the session runs `node --test tests/scan.test.mjs` on the tree
  with the report in it and replaces any absolute path with its `<worktrees>/<name>` form, as
  batches/2026-10-21-3/REPORT.md shows, then lands it before settle.

The final report (`orbit chain program report`) adds the program metrics, accounting and Intake.

## Operator update points

- **Before `init`**: none. The installed copy equals `origin/main` at 82fdc1e.
- **After this program**: every runtime, hook and Ops view change it lands (most of stages `bf-ops`,
  `bf-seedling-chain`, `program-runtime`, `ops-docs`, `ops-features`, `project-map` and `aristotle`, and the reader
  rules of `affected-fixtures`). The final report lists them by unit from the pull requests' first paragraphs. None
  is needed during the program and no unit depends on one: map rows are read from each worktree by the installed
  reader, every runtime unit's tests run its own code, and the one runtime safeguard the program would have liked
  (T-MVIBO5MM77QI) is bounded as the Surfaces section says rather than relied on.

## Open risks

- **Claude's 7d window at 71%.** Supervisors and boundary sessions draw on it through the Codex stages; if it
  reaches the 80% warn before stage `ops-features`, admission refuses the Claude lanes and the program parks until
  2026-10-26T18:00Z, inside the wall clock. If it reaches 100%, the member runs' supervisors cannot launch either:
  `start` is refused on `headroom-quota` and the playbook parks the program at the reset. Either way nothing is
  lost but time.
- **Two-lane stages are new on this backlog.** The surfaces are hubs for the test files, which a Codex agent may
  stray from (a helper it did not expect to edit, a map row for a new test). A mismatch is logged, freezes the
  sibling if it holds the file, and ends the stage unclean; the controller then halves the limit. The conflict
  signal's gap in the installed runtime is bounded as the Surfaces section says. The record is the point.
- **Codex and the design-map runtime.** The measurements read a Python runtime and a map outside the repository
  (`designMap.dir`); a sandbox refusal routes the unit rather than being worked around, and five units could end
  routed. NF-MV8S56YKIKB1's command, two units earlier, is the operator's path to a reproducible runtime.
- **The project-map intake's real acceptance run** needs a provider and a location outside the repository from a
  Fable unit; a refusal routes the task with the exact refusal rather than substituting the fixture run.
- **Hub files across stages.** ops/agents.zsh, ops/ops_menu.zsh, docs/OPS-MENU.md, docs/PROGRAM.md and
  ops/backlog_cli.mjs are edited in several stages. In-order units start from the merged base, so the risk is a
  unit reshaping more than its task asks, not a conflict; the two-lane stages keep each hub in one lane.
- **docs/PROGRAM.md claim checks.** tests/program-spec.test.mjs and tests/operator-docs.test.mjs pin sentences many
  units reword; the lanes that own docs/PROGRAM.md carry those tests as hubs so a unit's targeted runs include them.
- **Codex units' dollars are unknown.** The budget's known-dollar view understates spend on nine Codex lanes; the
  reports print their tokens, and Codex's own window (26% at planning, resets 2026-10-29T17:09:33Z) is the real cap.
- **Three large design units on Fable** (8 points each) may run past `agent_minutes` 60; the supervisor's retry
  resumes the unit, and the plan's `handover.pct` 60 hands over before the context fills.

## Out of scope

CH-MVHREO6SD9QN (operator-owned: the open-weight trial needs a prepaid provider key and a grant only the operator
signs), NF-MV3IAFT1A2SV (operator-owned, routed product: bootstrap.sh's distribution source is the operator's
choice), RS-MV5XYQXD91FS (operator-owned, routed ops: the adopting project's logs are not on this machine),
RS-MV7VMKP250RA (BLOCKED on the operator's adjudication sign-off), T-MVI3JWIGDX6E (BLOCKED until every installed
copy is past #541), CH-MV9F0FMXJBYP and NF-MV8N8UDDCJGF (DEFERRED), and NF-MV8UWCMR8ZO6 (closed by #594 during
planning). Tasks minted while this program runs go through `program mint-slot` and a later program or a re-plan.

## Planning inputs

Surveyed on 2026-10-23 at `main` 82fdc1e (#594): 464 backlog records, 90 not DONE or WONTFIX (86 TODO, 2
DEFERRED, 2 BLOCKED) after the two task edits above. `inputs_sha256` over the sorted (id, depends_on, status) rows
of the working tree, as `program rebase` computes it:
5f7d09594c84d6621b1cc455a6b511e8df874ac5f37419a44140dfeb96728a81. `map --json`: 11 edges, no cycle. `kind
--untagged`: every open task covers its kind. `ops/batch_claims.mjs`: no claim. Open pull requests: #594 only at
survey (merged during planning; a member's dependency, not a member). Live runs: none; programs 2026-10-21-1,
2026-10-21-2 and 2026-10-21-3 terminal (`program-complete`). The installed copy is at 82fdc1e, equal to
`origin/main`. Headroom at planning (`orbit chain headroom --json`, 2026-10-23T00:29Z):

| Reading | Value | Resets |
|---|---|---|
| Claude 5h window | 12% | 2026-10-23T03:00:00Z |
| Claude 7d window | 71% | 2026-10-26T18:00:00Z |
| Codex 7d window | 26% | 2026-10-29T17:09:33Z |
| GitHub pool | 4879 of 5000 | 2026-10-23T00:58:39Z |
| CI | 0 queued, 1 in progress | |
| Memory, CPU, sessions | normal, 81% idle, 2 live | |

`models.prefer` was null; no reading was unknown.

## Landing note

`orbit chain program check` reads each lane plan from `origin/main`, so before this lands the planning session runs
`orbit chain program check --local batches/2026-10-23-1/PROGRAM.md` and `orbit chain plan-check` on each of the
twelve plans in the planning worktree; `ready` and `init` run after the merge and after the launch conditions.

## Re-plan of 2026-10-25: the remaining Fable units move to Codex

The operator, on 2026-10-25, after reading that the five remaining units (project-map's unit 6, NF-MV5XYNR84HIN,
and the four Aristotle units) were all Fable and held by admission on Claude's 7d window (87% used, warn at 80%,
resets 2026-10-26T18:00:00Z) while Codex's 7d window stood at 10% (resets 2026-10-30T17:40:57Z): "Yeah move the
load onto Codex and use frontier model (Astra) on high effort."

- **Stage `project-map-2`** replaces the started stage `project-map` (frozen, as a started stage is): its open unit
  6 is superseded, and NF-MV5XYNR84HIN runs as the one unit of `batches/p12-project-map-2/PLAN.md`, its acceptance
  lines copied unchanged from the old unit.
- **Stage `aristotle`**, unstarted, keeps its id and its four units and acceptance unchanged; only its plan's engine
  changes.
- **The engine** for both: Codex `gpt-6-astra` (Codex's frontier model, `GPT-6-Astra` in the Codex model list) with
  `reasoning_effort: high`. The re-plan's pull request adds `gpt-6-astra` as a Codex model row in chain/harnesses.mjs
  (provider `openai`, as `gpt-6.1-sol` has), since tests/harnesses.test.mjs requires every plan's engine model to be
  on the rows; plan-check, in the installed copy too, already accepts it through the Codex harness's `gpt-*` pattern,
  so the row changes no launch. Token-metered, so the units add nothing to `budget_usd`; supervisors and
  boundary sessions stay on Claude (`opus`) and draw on Claude's window as before.
- **Admission** judges each lane on its unit provider's windows (chain/program-runtime.mjs passes the lane's engine
  provider to `judgeHeadroom`; the start pre-flight, chain/ready.mjs, checks the unit provider's quota), so the two
  Codex lanes are no longer held by Claude's `headroom-quota` warn. The control plane stays on Claude: every member
  run's supervisor and every boundary session is a Claude (`opus`) session, and no separate guard admits them on
  Claude's window. If Claude's 7d window reaches 100% before the reset, those sessions fail to launch or stop, and
  the playbook's usage-limit handling parks the program until 2026-10-26T18:00:00Z. That is the residual Claude
  dependency of this re-plan; the units themselves no longer need Claude.
- **Cooldown and cap, checked by hand** (the direct attempt and `rebase` check the attempt record and the counter,
  not `gateReplan`'s cooldown, chain/program-model.mjs:409): `limits.replan_cooldown_units` is 1; the latest `replan`
  in the log is attempt 05656efd (briefs-tooling, landed 2026-10-24T03:56:40Z), and well over one unit has ended since
  (stages design-map, ops-features and project-map ran after it); neither `project-map` nor `aristotle` has a landed
  re-plan, so the execution gate is 0. Counters before this attempt: `project-map` 0, `aristotle` 0, cap 2.
- **Model availability**: `codex exec -m gpt-6-astra -c model_reasoning_effort="high"` answered a one-turn probe on
  2026-10-25 (13,574 tokens), so the model is served at that effort on this account, beyond plan-check's pattern
  match.
- **Live qualification in Aristotle**: NF-MVK74LDR6TKU's AC4 (a manual Mac probe of actual Kokoro playback) and
  NF-MVK74O9GRDIT's AC3 (a live Mac qualification of real provider permissions and audio) cannot be discharged by
  stubs or a green CI run. Each plan unit now says: run it if the sandbox allows and record the evidence; otherwise
  land the fixture-proved parts, record the exact refusal and route the task `ops` (`access`) for the operator's
  probe. Two routed ends are possible here.
- **Workers surface**: NF-MVK74LDR6TKU's worker package lives under `workers/aristotle-kokoro/`, so `workers/**`
  joins the Aristotle stage's surfaces (Socrates, 3a).

**Current state at this re-plan.** Of 84 unit slots (83 planned and briefs-tooling-2), 77 are accepted and 2
skipped (tasks closed outside the program before init); 5 remain, all now on Codex. The Scope, Engines,
Appetite and Forecast sections above are the plan as landed on 2026-10-23 and its 2026-10-24 re-plan, kept as the
historical baseline: its "66 Codex, 7 Opus, 10 Fable" now reads 71 Codex (66 `gpt-6.1-sol`, 5 `gpt-6-astra`),
7 Opus, 5 Fable (project-map units 1 to 5, of which unit 1 was skipped). The stage reports hold the accepted units.
- **Counters**: the logical stage `project-map` takes its first re-plan attempt (cap 2); `aristotle` its first.

## Decisions

Agent decision (2026-10-23, yolo): candidate 1 is taken: ten stages, 83 units, every BF task in stages one to three, Codex `gpt-6.1-sol` on 66 units, Opus 5.5 `claude-opus-5-5[1m]` on the seven Ops features, Fable `claude-fable-5-1[1m]` on the ten design units, `budget_usd` 1200 and `wall_clock_hours` 240 at the grant's ceilings, `limits.lanes` 2 with two lanes in the two stages whose file communities are disjoint. Why: the operator asked for the entire backlog with every BF item, budgets lifted and Codex on the grunt work; readings Claude 5h 12% resets 2026-10-23T03:00:00Z, 7d 71% resets 2026-10-26T18:00:00Z, Codex 7d 26% resets 2026-10-29T17:09:33Z, none unknown, `models.prefer` null. Alternatives: the 22 BF tasks only (rejected: the grant's words name the entire backlog and the brief plans every stage the appetite covers); every stage one lane (rejected for stages two and three: their named files share nothing and the rehearsals merge clean; taken for the runtime and Ops-docs pair on the Socrates finding).

Agent decision (2026-10-23, yolo): BF-MV5XYPV4LOSM's exclusion cause is removed by clearing its route, setting `owner: agent` and restating AC1 on the recorded controlled reproduction, with AC3's `orbit wt claim <path>` as the fix. Why: the operator said "If BF is excluded, find out why. We will remove / unblock exclusion cause", the historical inputs do not exist on this machine, and the 2026-10-16 investigation already established the refused case. Alternatives: leave it routed and out of the program (rejected: the operator's instruction); loosen `standing()` to admit a changed id while the old pid lives (rejected: a live session's worktree could be taken over).

Agent decision (2026-10-23, yolo): BF-MVHE11ZMV1D6's premise is settled by narrowing AC1 against #523's collector, with the adds-only rule allowed only to narrow the unverified class, never to upgrade an unverified republication to a counted flake. Why: #523's stated-cause rule stays the authority and the one mislabelled case (#494) is a modified backlog file, which adds-only tells apart with no extra API call. Alternatives: close it as superseded by #523 (rejected: unverified rows still need the boundary's hand check); read the failed test names from the run log (rejected: an extra API call for a heuristic the stated cause outranks).

Agent decision (2026-10-23, yolo): BF-MVFC51L7AQ49 is in, as the one unit allowed to edit `.github/workflows/test.yml` (standing decision 2), in lane `p12-bf-chain` whose surfaces alone hold `.github/**`. Why: the operator put every BF in the program, and the task's fix is a workflow pin from one list defined in chain/base-verdict.mjs. Alternatives: leave it out as earlier programs did (rejected: the operator's instruction); have the two tests name their ids in tests/ instead (rejected: the task body says the doc and the list would then have to agree by hand, and the choice is the implementer's to confirm with evidence).

Agent decision (2026-10-23, yolo): EN-MV3XVRCS9H9H and EN-MV6CIQJHURDS move from the runtime stage to the one-lane briefs-tooling stage. Why: they straddle the chain/Ops cut (ops/backlog_cli.mjs and docs/CONFIG.md; chain/codex.mjs and docs/OPS-MENU.md), and the tooling stage already holds the backlog CLI's lint unit. Alternatives: hub-level surfaces for every chain file in a runtime lane (rejected: a dozen hubs a Codex agent would stray from); a third lane (rejected: `limits.lanes` is 2).

Agent decision (2026-10-23, yolo): the five design-map measurements run on Codex with a routed end allowed when the sandbox refuses the runtime outside the repository. Why: they are scripted measurements against written criteria, the operator's grunt-work rule, and the runtime's location is the operator's machine fact that a route reports rather than a sandbox a unit works around. Alternatives: Opus for the measurements (rejected: Claude's window is the scarce one and the work is scripted); leave them out (rejected: they are ready and the appetite covers them).

Agent decision (2026-10-23, yolo): the three standing decisions above are recorded by this session, the first carried from the last three programs with T-MVI5X8OOE3AN replacing the closed BF-MVHBIAXJUL0X, the second and third new. Why: each is a rule a unit's agent needs at the moment it reads a red CI run or a frozen file, and `init` records consent to this file. Alternatives: widen the rerun rule to any red (rejected: it would turn fix rounds into reruns); keep the freeze and route the three units that touch frozen files (rejected: the freeze's recorded reason has ended, and routing would hold two BFs the operator asked for).

Agent decision (2026-10-23, yolo): the planning worktree is `<worktrees>/program-2026-10-23-1` on `chore/program-2026-10-23-1`, reserved for this session by Orbit's launch, with program id 2026-10-23-1 as the Entry facts name it. Why: the brief's entry worktree for a program is `program-<id>`, and settlement releases the planning holder only from there. Alternatives: plan in the main checkout (rejected: never); another id (rejected: the Entry facts reserve this one).

Agent decision (2026-10-23, yolo): Socrates (Codex reviewer, default profile, one turn, 2026-10-23 00:56 UTC, 2.8 minutes) made five findings on the first draft; batches/2026-10-23-1/PROGRAM.socrates-codex.md holds the critique and batches/2026-10-23-1/PROGRAM.socrates-dispositions.md one disposition per finding. Four are accepted: the arithmetic (66 Codex units, 193 points) is corrected everywhere (3a); `assets/**` and `ghostty/**` join stage `ops-features`' surfaces (3b); NF-MV8S9J43MM98's unit builds Orbit's own project map as its acceptance run and records size, cost and refusals, routing on a refusal rather than substituting the fixture run (3c); NF-MV8RZEJAF8X2's AC7 restriction stands and standing decision 3 now says a task's own restriction is not the freeze (3d); and the closure evidence of BF-MV5XYPV4LOSM and BF-MVHE11ZMV1D6 says what the original premise was and what is delivered (2). One is accepted in part: the conflict safeguard's gap (4) is real and is bounded by serialising the runtime and Ops-docs pair, leaving two two-lane stages whose exposure the Surfaces section states; the serial-first execution it suggests is not taken for stages two and three (5). Why: each accepted finding was checked against the task files, chain/program-model.mjs, chain/program.mjs and chain/program-events.mjs before it was taken; the installed runtime derives `clean` from `stageClean` when `shared` is set, so the boundary cannot record a conflict as unclean, and bounding the exposure to the two most file-disjoint pairs is the honest middle between the operator's throughput request and the critique. Alternatives: a Claude reviewer (rejected: the brief asks for the other provider); every stage one lane as the critique suggests (rejected: the operator earned the second lane for throughput, and the two kept pairs share no named file); keep the runtime and Ops docs as a two-lane stage (rejected: its Ops lane needed a dozen hubs, the cut most likely to produce the mismatch the safeguard would not see).

Agent decision (2026-10-24, yolo): re-plan briefs-tooling by repair, inserting `briefs-tooling-2` (`replaces: briefs-tooling`) with one Codex unit for T-MVIBO5UDCNG2, the task briefs-tooling's accepted unit 5 left unfinished after the boundary undid its false-premise ops route (#660); no unstarted stage changes. Why: `next` returned `replan` (`tasks-left`), the order is retry then repair, and a one-unit insert keeps every later stage, its ids and its plan as they are. Headroom at the re-plan: Codex 7d 5 % (resets 2026-10-30T17:40:57Z), Claude 5h 3 % (resets 2026-10-24T03:59:59Z) and 7d 75 % (resets 2026-10-26T17:59:59Z), `models.prefer` null; Codex `gpt-6.1-sol` under the operator's grunt-work rule. Alternatives: re-route the task to the operator (rejected: the route's premise is false and the evidence is on the machine); add the task to design-map, the next unstarted stage (rejected: it is chain runtime outside design-map's community, and a moved task in an unrelated lane hides the transfer); regenerate the remaining program (rejected: the critical path is unchanged).

Socrates on the re-plan (Codex, one turn, 2026-10-24 03:43 UTC; batches/2026-10-23-1/PROGRAM.replan-briefs-tooling.socrates-codex.md), each finding's disposition:

Agent decision (2026-10-24, yolo): finding 1 (the transcripts establish a failed start shell, not a nonzero base-verdict exit) accepted: the stage outcome and the unit's acceptance now say so. Why: the transcripts carry no per-command exit codes. Alternatives: keep "green with a nonzero exit" as the premise (rejected: it is the claim the unit must test); drop the transcripts as evidence (rejected: they hold the invocation and its output).

Agent decision (2026-10-24, yolo): finding 2 (part already exists) accepted: the unit reads the previous unit's child-process, large-payload and late-finalisation work first, extends it, and may not reintroduce the rejected output-callback change without answering its counterexample. Why: repeating characterisation spends the retry. Alternatives: let the unit start fresh (rejected: it would redo landed tests); forbid any change to the finalisation path (rejected: a reproduced failure there must be fixable).

Agent decision (2026-10-24, yolo): finding 3a (EN-MVIXIGN5E16S and EN-MVIXIGITTPRC unfinished) rejected: both are DONE on main, closed by briefs-tooling units 6 and 7 (#661, #662); the reviewed worktree predated those merges. Why: the replacement must carry only unfinished tasks. Alternatives: carry them into briefs-tooling-2 (rejected: they are closed); defer the rebase until a fresh review (rejected: the fact is checked on main).

Agent decision (2026-10-24, yolo): finding 3b (the acceptance contradicts itself) accepted: the unit now has two completion paths, reproduced and fixed with every AC met, or not reproduced with no runtime change, the capture and ruled-out causes recorded, AC1 and AC2 unmarked and a product route. Why: a routed end must not require a speculative runtime change. Alternatives: require AC2 hardening on both paths (rejected: it changes exit behaviour without a reproduction); forbid a routed end (rejected: a bounded unit can fail to reproduce).

Agent decision (2026-10-24, yolo): finding 3c (stale remaining-work forecast) accepted in part: NF-MV8S9J43MM98, project-map's unit 1, was closed outside this program on 2026-10-23 (55d2134), so project-map runs five units and its first is dropped at fire time by `chain start` (as the affected-fixtures retry dropped its closed units); project-map is not edited here, and the appetite's 83-unit denominator stays the planned count, briefs-tooling-2 being a retry execution of a planned task. Why: an unstarted stage is changed only when the change matters, and the drop already handles a closed task. Alternatives: remove the unit from project-map now (rejected: a second edit for what the start's drop does); recompute every share on 84 units (rejected: it would move every reported variance for one retry).

Agent decision (2026-10-24, yolo): finding 4 (biggest risk: changing exit behaviour on an unproven explanation) accepted: the unit's first step is a bounded capture of the actual one-shell start with each command's exit recorded separately, and a runtime change is allowed only at the boundary a failing regression names. Why: the consumer runs several commands after capture that can each fail. Alternatives: fix base-verdict's output path now (rejected: unproven); route without investigating (rejected: the evidence is available).

Agent decision (2026-10-25, yolo): Socrates (Codex reviewer, default profile, one turn, 2026-10-25 05:30 UTC, 1.7 minutes) made five findings on the re-plan; batches/2026-10-23-1/PROGRAM.replan-astra.socrates-codex.md holds the critique. All corrections are taken: `workers/**` joins Aristotle's surfaces (3a); the admission text now says supervisors and boundaries stay on Claude with no separate guard (3b); the cooldown and cap are checked by hand and recorded, since the direct path does not run `gateReplan` (3c); a current-state paragraph labels the original scope and forecast historical (3d); the two Aristotle units that need live Mac qualification say how it is evidenced or routed (4); and the model is probed live, not only pattern-matched (5). The suggested smaller delivery (the chaining unit first, Aristotle's components without the Ops row) is already the order the lanes run in, project-map-2 before aristotle and the Ops row last. Why: each finding was checked against chain/ready.mjs, chain/program-model.mjs, chain/program.mjs and the task files before it was taken. Alternatives: a Claude reviewer (rejected: the brief asks for the other provider when planning with Claude); skip the critique for an engine-only change (rejected: the brief runs Socrates on re-plans too, and it found a surface gap).

Agent decision (2026-10-25, yolo): re-plan at the operator's direct instruction rather than waiting for `next` to return `replan`; the attempt is logged with reason `tasks-left` (project-map's unit 6 and the unstarted Aristotle stage are the tasks left) and an `intervention` event quoting the operator. Why: the operator's words are the authority for a change of engine, and the attempt cap, cooldown and rebase checks in code still apply. Alternatives: wait for the Claude reset on 2026-10-26T18:00Z (rejected: the operator asked to move the load now); a new reason value (rejected: the event schema's enum has no operator reason, and the `intervention` event is where operator actions are recorded).

Agent decision (2026-10-25, yolo): the engine is Codex `gpt-6-astra` at `reasoning_effort: high`, with a model row added to chain/harnesses.mjs in the re-plan's pull request. Why: the operator named Astra at high effort, the Codex model list's slug is `gpt-6-astra`, and tests/harnesses.test.mjs (the first CI run of this pull request) requires every plan's engine model on the rows; the installed plan-check accepts it by pattern, so the row changes no launch. Alternatives: no row (rejected: the suite pins the rows, and the first CI run failed on it); keep `gpt-6.1-sol` (rejected: the operator asked for the frontier model).

