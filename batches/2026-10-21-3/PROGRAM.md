---
program_version: 1
program: 2026-10-21-3
title: "Throughput, routing evidence, the affected loop's next gaps, program legibility and runtime fixes: five stages, 24 units, one lane, engines matched to the work"
outcome: "Twenty-four units land one after another across five stages, overnight and into 2026-10-22: program metrics report goodput and boundary cost per accepted unit, the planning brief plans every stage and knows the two-lane cut, found-only discoveries wait for the stage end in the next runtime, and the lane ceiling's code is in place (the grant number moves only on the operator's quoted words); actuals carry the harness, the harness registry replaces the codex literals, the open-weight door and the ledger gate runner land for the operator's trial; four more affected-test selection gaps and the one-shell worktree claim close; program status and the PROGRAMS view say what a program is doing and why; and five runtime defects close. Each stage report reads its units against its appetite share and names what waits for the next orbit update."
limits:
  lanes: 1
  budget_usd: 400
  supervisor_usd: 5
  boundary_usd: 8
  wall_clock_hours: 48
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 0.5
shared: ["backlog/**"]
stages:
  - id: throughput
    title: "Program throughput: goodput metrics, multi-stage planning and the two-lane cut in the brief, stage-end discovery review, then the lane ceiling's code"
    outcome: "Five units of docs/plans/program-throughput/PLAN.md land in its order on Fable; the stage report tabulates the two new metrics over the comparison set as unit 1 computed them, and says whether unit 5 met AC3 or routed the grant line."
    lanes:
      - plan: batches/p11-throughput/PLAN.md
        surfaces: ["chain/**", "docs/**", "tests/**", "ops/**", "lib/**", ".orbit/config.json", "batches/PROGRAM-GRANT.md", "batches/p11-throughput/**"]
  - id: routing
    title: "Routing evidence: actuals carry the harness, the harness registry, the open-weight door, then the ledger export and gate runner"
    outcome: "Four units land on Fable; the operator's open-weight trial (CH-MVHREO6SD9QN) has its door, its registry and its gate, and nothing ran through another provider."
    lanes:
      - plan: batches/p11-routing/PLAN.md
        surfaces: ["chain/**", "ops/**", "docs/**", "tests/**", "lib/**", "batches/p11-routing/**"]
  - id: affected-loop-2
    title: "The affected-test loop's next gaps: launch-lock's executors, the docs test's walk and text readers, the jev guard, then the one-shell worktree claim"
    outcome: "Five units land on Codex; each selection gap program 2026-10-21-2 found is either a row the installed reader selects from the unit's merge on or, for the jev guard's content trigger, a reader rule that acts after the next orbit update; the stage report says which, and restates the rolling attempts-per-PR window with them."
    lanes:
      - plan: batches/p11-affected-loop/PLAN.md
        surfaces: ["tests/**", "docs/**", "ops/test_affected.mjs", "plugin/hooks/**", "plugin/lib/**", "chain/briefs/AGENT.md", "lib/operator-help.mjs", "batches/p11-affected-loop/**"]
  - id: legibility
    title: "Program legibility: holds in the PROGRAMS header, read-only status holds, legibility facts in status, working/parked/held/stalled rows, the four seats, and the supervisor's permission mode"
    outcome: "Six units land on Opus 5.5; status observes an expired hold without deleting it, program status and the PROGRAMS view say what a program is doing and why, and docs/PROGRAM.md names the seats."
    lanes:
      - plan: batches/p11-legibility/PLAN.md
        surfaces: ["chain/**", "ops/**", "docs/**", "tests/**", "lib/**", "batches/p11-legibility/**"]
  - id: runtime-fixes
    title: "Program runtime fixes: a spent program id, relative report paths, a fired waiter that throws, one yolo grant rule"
    outcome: "Four units land on Codex; the final report names them among the changes that act after the next orbit update, and this program's own REPORT.md lands scan-clean by the final boundary's check (The stage reports)."
    lanes:
      - plan: batches/p11-runtime-fixes/PLAN.md
        surfaces: ["chain/**", "ops/**", "docs/**", "tests/**", "batches/p11-runtime-fixes/**"]
---

# Program 2026-10-21-3

Planned on 2026-10-21 by the planning session of program 2026-10-21-2, at the operator's request, while that
program's stage `affected-loop` was at unit 3 of 7. The operator asked for a program that starts as soon as
2026-10-21-2 finishes and covers enough work to last the night, starting from the five program-throughput tasks
(EN-MVI04P87CVFC, EN-MVI04PCHPZOI, DO-MVI04PGQ559M, DO-MVI04PKUHINR, EN-MVI04POXB495), adding the routing
ledger's tasks (EN-MVHPYZ2OF657, EN-MVHRENGU7JFE, NF-MVHPYZ7FAHYF; CH-MVHREO6SD9QN is the operator's own) and
any other backlog items that align. The operator also set the engines: Fable for high-complexity design, Opus 5.5
where it is needed, Codex for grunt work and implementation. And the operator authorised this session, once
2026-10-21-2 is terminal, to pull, run `orbit update` and start this program, then went hands-free until the
morning.

One lane, as the grant pins it. Five stages, cut at engine and dependency boundaries, each a coherent cluster that
fits the standing grant's ten-unit plan cap. Every member is TODO, agent-owned, passes `ops/backlog_cli.mjs
ready`, is not held by an open pull request or a live run, and has its open dependencies in an earlier unit of its
own plan. **In yolo the planning session lands and starts it** (`orbit chain program ready`, then `init`, then
`orbit chain start` on `next`'s answer) once the launch conditions hold; `init` records consent to everything this
file says, the standing decision included.

## Launch conditions

Checked by the planning session, in this order, before `init`:

1. **Program 2026-10-21-2 is terminal.** One program per project: `init` refuses while another program's state
   dir is not terminal. The planning session polls `orbit chain program status 2026-10-21-2 --json` in the
   foreground until `terminal` is set, and checks its stage-end report landed.
2. **`orbit update`, on the operator's words.** "once it finishes, youre authorised to PULL, update orbit and then
   start your plan" (the operator, 2026-10-21). The update runs only after condition 1, when no program and no
   member run is live, so it changes no runtime under a running supervisor; `orbit update --check` first, and a
   refusal stops the start and is reported, not worked around. After it the installed copy's `main` equals
   `origin/main`, which then holds 2026-10-21-2's seven units (the affected-test rows and the extra map's new
   form that stage 3's units add rows to).
3. **No open pull request edits a member's files or closes a member.** `gh pr list` and the BACKLOG in-flight rows
   are read again; a member claimed elsewhere is dropped at start (`--yes-drops`) and re-planned.

## Start conditions

- **CI is idle**: none queued, at most one in progress, so the first unit's run is ordinary.
- **Headroom**: no `block` in `orbit chain headroom --json`. Claude's 7d window is the one this program draws on
  most (fifteen Fable and Opus units); admission reads it at each start.
- **No `orbit update` during the program.** The supervisors, the boundaries and `orbit chain` run from the
  installed copy; every runtime change this program lands waits for the operator's next update (Operator update
  points).

## Why

The record says boundary sessions are the overhead that scales with units and that a planner plans one stage
where several were ready (docs/plans/program-throughput/PLAN.md, "What the record shows"); program 2026-10-21-2
itself is one stage of seven whose two unchosen candidates were the next stages. This program is the shape the
throughput plan asks for: every coherent cluster the appetite covers, in one program, in critical-path order.

- **Stage 1, throughput**, first because the operator named it first and because its metrics (unit 1) are the
  measure the plan's later changes are kept or reversed on. Its order is the plan's: metrics, the two brief
  changes, the stage-end discovery review, then the lane ceiling, which depends on the other three.
- **Stage 2, routing**, the operator's second set: actuals carry the harness (EN-MVHPYYXR8AG7, a dependency of the
  ledger), the registry (EN-MVHPYZ2OF657), the door that depends on it (EN-MVHRENGU7JFE), then the ledger and gate
  (NF-MVHPYZ7FAHYF). Together they are what CH-MVHREO6SD9QN, the operator's trial, waits on.
- **Stage 3, the affected loop's next gaps**: the five found items program 2026-10-21-2's units 1 and 2 minted.
  Each is a selection gap of the kind that costs a unit a CI fix round, the last two programs' lever on the
  attempts-per-PR window. Rows, not design: Codex.
- **Stage 4, legibility**: the follow-ons of RS-MVHOHVEIEM87 that the operator relies on to read an overnight
  program in the morning (holds in the header, status's legibility facts, the four states, the seats), plus the
  read-only hold fix the status criterion needs (Socrates 3c) and the supervisor's permission-mode fix, which needs a Claude session to read `claude --help`. Feature design in the
  Ops view and the status contract: Opus 5.5.
- **Stage 5, runtime fixes**: three small, well-specified defects and one behaviour-preserving refactor in the
  program runtime. Implementation: Codex.

## Engines

The plan engine is one per lane plan, so the engine boundaries are stage boundaries.

| Stage | Units | Engine | Why |
|---|---|---|---|
| throughput | 5 | Claude `claude-fable-5-1[1m]` | EN-MVI04PCHPZOI (`effort: hard`) and EN-MVI04POXB495 are runtime and admission design; the two brief units are short |
| routing | 4 | Claude `claude-fable-5-1[1m]` | a 5-point registry refactor across metering, headroom and plan limits, and a 5-point gate runner |
| affected-loop-2 | 5 | Codex `gpt-6.1-sol` | map rows and one hook fix, each with its detector written in the task |
| legibility | 6 | Claude `claude-opus-5-5[1m]` | two 3-point features on the status contract and the Ops view, the read-only hold fix their criterion needs, a seats doc, and a Claude CLI check |
| runtime-fixes | 4 | Codex `gpt-6.1-sol` | 1 and 2 point bugfixes and a refactor with fixed tests |

`claude-fable-5-1[1m]` was probed with `claude -p --model 'claude-fable-5-1[1m]'` at planning (one turn, USD 0.39,
reported model `claude-fable-5-1`); plan-check accepts it. Supervisors (`chain.supervisorModel`, `opus`) and
boundary sessions stay as configured.

## The candidates

Yolo refuses the choice question, so the recommended candidate is taken and recorded as the first agent decision.

1. **This program: five stages, 24 units, 46 points, engines as above** (recommended). Claude 5h window 10%
   (resets 2026-10-21T14:50:00Z), 7d window 35% (resets 2026-10-26T18:00:00Z); Codex 7d window 9% (resets
   2026-10-27T06:32:25Z). Budget USD 400, 48 hours. Chosen: it holds every set the operator named and the aligned
   clusters behind them, about 14 to 18 hours of units at 25 to 40 minutes each, which covers the night with the
   morning to spare, and it follows the operator's engine rule.
2. **The operator's two sets only: stages 1 and 2, nine units on Fable.** Same windows. Not chosen: about five to
   seven hours of units, so the lane would idle from the early morning, the opposite of the request.
3. **All 24 units on Opus 5.5, the brief's null-preference default.** Same windows. Not chosen: the operator's
   reminder sets the engines by the work, and Opus on the row units spends Claude's 7d window where Codex's has
   91% left.

## Scope

24 members, one task per unit.

1. **throughput** (`batches/p11-throughput/PLAN.md`): EN-MVI04P87CVFC (2), DO-MVI04PGQ559M (1), DO-MVI04PKUHINR
   (1), EN-MVI04PCHPZOI (3, after EN-MVI04P87CVFC), EN-MVI04POXB495 (3, after all three it names).
2. **routing** (`batches/p11-routing/PLAN.md`): EN-MVHPYYXR8AG7 (3), EN-MVHPYZ2OF657 (5), EN-MVHRENGU7JFE (3,
   after EN-MVHPYZ2OF657), NF-MVHPYZ7FAHYF (5, after EN-MVHPYYXR8AG7). Their shared prerequisite NF-MVHOH10JWQDR
   is DONE.
3. **affected-loop-2** (`batches/p11-affected-loop/PLAN.md`): T-MVHYZZDWNKQQ (1), T-MVHZZW3LYFCV (1),
   T-MVHZZVVCI9F5 (2), T-MVHZZWJZPAE1 (2), T-MVHZZWBQU840 (2, last: a hook, and it may touch chain/briefs/AGENT.md,
   which every later unit reads live).
4. **legibility** (`batches/p11-legibility/PLAN.md`): T-MV96CYLRJKBE (1), BF-MVHR4ZHST9PG (2, before EN-MVHR832WI81B,
   whose "status writes nothing" criterion it makes true for an expired HOLD), EN-MVHR832WI81B (3),
   EN-MVHR837F612R (3, after it and T-MV96CYLRJKBE), DO-MVHR83BVCWY8 (1), BF-MVHRAIPG6W8N (1).
5. **runtime-fixes** (`batches/p11-runtime-fixes/PLAN.md`): BF-MVHW7IBMSAM0 (1), BF-MV6XK85RAA29 (1),
   BF-MVGHVB6CKJTP (2), T-MV8MN3WS0FPS (2).

**EN-MVI04POXB495 and the grant.** Its AC3 widens `limits.lanes` to 2 in the grant and config, and its own
"Operator approval" section says that needs the operator's dated words quoted there. The operator's message naming
it for this program is a request to schedule the task, not the widening (the task's own agent decision drew the
same line at mint), so this file writes nothing into that section. The unit lands the code (the conflict signal and
the session-count hold) and the ceiling-independent docs, and routes the grant line unless the operator has landed
the quote by the time unit 5 starts. The grant change would reach only later programs either way: this program's
snapshot pins one lane.

## Appetite

| Limit | Value | Grant ceiling |
|---|---|---|
| `limits.budget_usd` | 400 | 400 |
| `limits.boundary_usd` | 8 | 10 |
| `limits.supervisor_usd` | 5 | 5 |
| `limits.wall_clock_hours` | 48 | 72 |
| `limits.lanes` | 1 | 1 |
| `limits.replan_cycles_per_stage`, cooldown | 2, 1 unit | 2, at least 1 |
| `limits.unattended_mints` | 50 | 50 |
| `limits.ask_usd_per_question` | 0.5 | 1 |
| Run: `unit_cap`, `wall_clock_hours`, `budget_usd_per_agent` | 10, 24, 50 | 10, 24, 50 |
| Unit: `agent_minutes`, CI fix rounds, known-flake reruns | 60, 2, 1 | none, 2 (yolo rule 4), none |

Appetite shares, `budget_usd` × stage units / program units:

- **throughput:** 5 of 24 units, USD 83.33 (400 × 5 / 24).
- **routing:** 4 of 24 units, USD 66.67 (400 × 4 / 24).
- **affected-loop-2:** 5 of 24 units, USD 83.33 (400 × 5 / 24).
- **legibility:** 6 of 24 units, USD 100 (400 × 6 / 24).
- **runtime-fixes:** 4 of 24 units, USD 66.67 (400 × 4 / 24).

**Forecast.** Program 2026-10-21-2's Opus units settled USD 2.28 and 4.98 (units 1 and 2; unit 3 was at USD 7.44
when this was written). Fable's list rates are twice Opus's, and stages 1 and 2 hold the largest tasks, so USD 8 to
25 a Fable unit: USD 70 to 225 for nine. Opus units USD 3 to 9: USD 18 to 54 for six. Codex units are
token-metered: their dollars are unknown, never zero, and the stage reports print their tokens. Five supervisors at
up to USD 5 (25). Boundary sessions: five stage ends, plus one per unit end with found work while the installed
runtime still reviews discoveries per unit end (EN-MVI04PCHPZOI acts only after the next update); programs
2026-10-20-1 to 2026-10-21-2 ran 2 to 6 sessions per 5 to 8 units, so 10 to 20 here, at USD 1 to 4 each as
2026-10-21-2's were (1.13, 0.96), capped at 8: USD 10 to 80. Expected in all: USD 123 to 384 in known dollars,
before retries. The appetite is the foreseen bad path at the grant's ceiling; a forecast breach is the operator's signal.
The shares are uneven on purpose in cost (Fable stages spend more per unit, Codex stages less in dollars), so a
stage's variance against its share is read with its engine beside it.

**Wall clock.** 25 to 40 minutes a unit with the 30-second merge poll, plus a stage-end session per stage: 12 to
18 hours. Start expected when 2026-10-21-2 ends (about three hours after planning), so the program runs through the
night of 2026-10-21 and into 2026-10-22. The 48 hours cover a retry run and a hold released in the morning.

## Standing decision

One decision, kept from programs 2026-10-21-1 and 2026-10-21-2 unchanged. It is the operator's, recorded here so
`init` records consent to it. The program applies it as written and never extends it.

1. **BF-MVFC51PRDC2J or BF-MVHBIAXJUL0X, if either recurs on CI.** If a unit's CI attempt fails only on
   tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's
   zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff leaves that file
   alone, the agent reruns the failed jobs once (`gh run rerun <run> --failed`) as a known-flake rerun and records
   one more attempt by cause, a flaky retry. It writes the run, the job and the path the assertion printed in the
   pull request body, and the stage-end session adds that note to the task in its own pull request. The rerun is
   not a CI fix round.

No CI configuration change: no member edits `.github/**` or tests/helpers/ci-shard.mjs. `.github/**` is outside
every lane's surfaces, so a touch shows in `surface-check.outside`; tests/helpers/ci-shard.mjs is inside `tests/**`,
so each stage report checks it by name in every unit's `gh pr diff --name-only`.

## The stage reports

Each stage-end boundary session writes `report-<stage>.md` after `git fetch origin && git merge origin/main` in
its boundary worktree, as the brief's "Boundaries and pending units" says, and carries:

- **Units**: id, task, pull request, merge SHA, `ci-ok` result, publications by cause, cycle, disposition, engine;
  skipped, superseded, routed or unfinished units named (stage 1's unit 5 says closed or routed, and why).
- **Cost and time against the stage's appetite share**, the engine beside the variance; Codex units in tokens.
- **The CI configuration check** (above) and the collector's table, `node tests/helpers/ci-evidence.mjs --last
  <N> --json` from the merged worktree, over the stage's pull request runs.
- **The turnaround reading**, `node chain/turnaround.mjs <run-id> --baseline
  tests/fixtures/turnaround-baseline-2026-10-20-2.json`, per run.
- **The rolling attempts-per-PR window** over the ten most recently accepted units, with this stage's units in
  it, by cause.
- **For the final boundary, a scan-clean REPORT.md.** The installed exporter at `init` predates BF-MV6XK85RAA29
  (stage 5), so `orbit chain program report` may embed absolute worktree paths. Before landing the final report,
  the session runs `node --test tests/scan.test.mjs` on the tree with the report in it and replaces any absolute
  path with its `<worktrees>/<name>` form, as batches/2026-10-21-1/REPORT.md shows, then lands it before settle.
- **What waits for `orbit update`**: every unit whose pull request says its change is runtime, hook or Ops view
  and so acts only after the operator's next update.
- **From stage 2 on, the two goodput metrics** if stage 1's unit 1 landed: read with the merged worktree's code over
  this program's own log, printed as observations, not as the benefit gate (which needs runs on the new runtime).

The final report (`orbit chain program report`) adds the program metrics, accounting and Intake.

## Surfaces

One lane, so the surfaces predict merged diffs; nothing is checked for overlap. Cut from the files each member's
task names (its criteria, check commands and body), not from titles:

- **throughput**: the chain runtime (`chain/**`: program-model, program-runtime, program-events, run, headroom and
  the brief), `docs/**`, `tests/**`, and `ops/**` and `lib/**` for the session-count reader EN-MVI04POXB495 asks the
  implementer to source from the listing Ops uses; .orbit/config.json and batches/PROGRAM-GRANT.md as hubs for its
  AC3.
- **routing**: `chain/**` (harnesses, codex, plan-check, program-model, headroom, launch-agent), `ops/**`
  (backlog_cli, plan-limits, agents.zsh, brainstorm, tab_status, tokens), `docs/**`, `tests/**`, `lib/**`.
- **affected-loop-2**: `tests/**` (the extra map, tests), `docs/**`, ops/test_affected.mjs and lib/operator-help.mjs
  as hubs, `plugin/hooks/**` and `plugin/lib/**` for the worktree claim, chain/briefs/AGENT.md as a hub.
- **legibility**: `chain/**` (program.mjs, usage-limit, program-runtime, start.mjs), `ops/**` (program_watch.mjs, agents.zsh),
  `docs/**`, `tests/**`, `lib/**`.
- **runtime-fixes**: `chain/**` (program_brief, program-paths, program-records, program-runtime, start,
  program-start, program-ready), `ops/**` (agents.zsh), `docs/**`, `tests/**`.

Each lane adds its own `batches/<plan>/**` for its cursor; `backlog/**` is shared. Out on purpose: `.github/**`,
`bin/**`, `plugin/**` outside stage 3, `install.sh`.

## Operator update points

- **Before `init`**: the operator's authorised `orbit update` (Launch conditions, 2).
- **After this program**: every runtime, hook and Ops view change it lands. The final report lists them by unit
  from the pull requests' first paragraphs. None is needed during the program, and no unit depends on one: the
  rows stage 3 adds are read from each worktree by the installed reader, and every runtime unit's tests run its
  own code.

## Open risks

- **Fable on a program for the first time.** Its cost per unit is unmeasured on this backlog; the forecast's range
  is wide and the budget is at the grant's ceiling. A Fable unit that runs past `agent_minutes` 60 ends and the
  supervisor's retry applies.
- **Hub files across stages.** chain/program-model.mjs, chain/program-runtime.mjs and docs/PROGRAM.md are edited in
  stages 1, 2, 4 and 5. One lane and in-order units mean each unit starts from the merged base, so the risk is a
  unit reshaping more than its task asks, not a conflict.
- **docs/PROGRAM.md claim checks.** tests/program-spec.test.mjs and tests/operator-docs.test.mjs pin sentences many
  units reword; a unit's targeted runs must include them when it edits the file (the affected selection maps
  docs/** since program 2026-10-21-2's unit 3).
- **EN-MVI04POXB495 routes.** Without the operator's quote it is accepted routed, and the stage report says so.
- **Codex units' dollars are unknown.** The budget's known-dollar view understates spend on stages 3 and 5; the
  reports print their tokens.

## Out of scope

CH-MVHREO6SD9QN (operator-owned; a grant and a provider key only the operator holds), NF-MV5XYNR84HIN (chain
programs durably: a 5-point design that changes the one-program-per-project rule, which should follow the
throughput plan's benefit gate), BF-MVHE11ZMV1D6 (a premise to settle first, per its note), BF-MVFC51L7AQ49 (a CI
workflow change), BF-MVGK7CXMIM66 (lock release across five CLI writers, outside these clusters), the local-suite
flakes (T-MVG44YQFNNVZ, T-MVG44YUNBBCO, T-MVG580GJALGW, T-MVG3L1RLO06J), RS-MV5XYQXD91FS and BF-MV5XYPV4LOSM
(routed to the operator), every BLOCKED row, and the design-map, Aristotle, seedling and project-map clusters.
Tasks minted while this program runs go through `program mint-slot` and a later program.

## Planning inputs

Surveyed on 2026-10-21 at `main` af30102 (#532): 429 backlog records, 95 not DONE or WONTFIX (92 TODO, 2
DEFERRED, 1 BLOCKED). `inputs_sha256` over the sorted (id, depends_on, status) rows of the working tree, as `program
rebase` computes it: 77342f4cdb56e0912219165c3e2dc1e0e1c4abbc3239db86a56dbbe9813fc88f. `map --json`: 21 edges, no
cycle. `kind --untagged`: every open task covers its kind. `ops/batch_claims.mjs`: no claim. Open pull requests:
#533 only (program 2026-10-21-2's unit 3, BF-MVHPZWXCYKXP, not a member). Live: run
2026-10-21-2-affected-loop-0-1 at unit 3 of 7, units 1 and 2 accepted (#527, #530). The installed copy is at
8d3ec8a (#526), ten commits behind `origin/main`. Headroom at planning (`orbit chain headroom --json`,
2026-10-21T11:17Z):

| Reading | Value | Resets |
|---|---|---|
| Claude 5h window | 10% | 2026-10-21T14:50:00Z |
| Claude 7d window | 35% | 2026-10-26T18:00:00Z |
| Codex 7d window | 9% | 2026-10-27T06:32:25Z |
| GitHub pool | 4856 of 5000 | 2026-10-21T11:21:17Z |
| CI | 0 queued, 1 in progress | |
| Memory, CPU | normal, 80% idle | |

`models.prefer` was null; no reading was unknown.

## Landing note

`orbit chain program check` reads each lane plan from `origin/main`, so before this lands the planning session runs
`orbit chain program check --local batches/2026-10-21-3/PROGRAM.md` and `orbit chain plan-check` on each plan in
the planning worktree `<worktrees>/program-2026-10-21-3`; `ready` and `init` run after the merge and after the
launch conditions.

## Decisions

Agent decision (2026-10-21, yolo): candidate 1 is taken: five stages, 24 units, Fable for throughput and routing, Codex `gpt-6.1-sol` for the affected loop and the runtime fixes, Opus 5.5 for legibility, `budget_usd` 400, `wall_clock_hours` 48. Why: the operator asked for enough work to last the night starting from the throughput and routing sets, and set the engines by the work (Fable for high-complexity design, Opus where needed, Codex for grunt work); readings Claude 5h 10% resets 2026-10-21T14:50:00Z, 7d 35% resets 2026-10-26T18:00:00Z, Codex 7d 9% resets 2026-10-27T06:32:25Z, none unknown. Alternatives: the two named sets only (rejected: five to seven hours of units, idle by early morning); all units on Opus by the null-preference default (rejected: the operator's engine rule overrides it, and Codex's window has the room).

Agent decision (2026-10-21, yolo): the program is planned now and started by this session after program 2026-10-21-2 is terminal and the operator's authorised `orbit update` has run. Why: `init` refuses while another program is not terminal, the operator said "once it finishes, youre authorised to PULL, update orbit and then start your plan", and an update between programs changes no runtime under a live supervisor. Alternatives: a re-plan of 2026-10-21-2 adding stages (rejected: re-plans happen only when its `next` says so, and this tab settled its planning tenure); land the plan and leave the start to the operator (rejected: the operator asked for it to start unattended overnight).

Agent decision (2026-10-21, yolo): the planning worktree is `<worktrees>/program-2026-10-21-3` on `chore/program-2026-10-21-3`, created by this session from `origin/main`. Why: the brief's entry worktree for a program is `program-<id>`, and settlement releases the planning holder only from there; the 2026-10-21-2 worktree's tenure is settled. Alternatives: plan from the program-2026-10-21-2 worktree (rejected: its settlement record names that program, and this program's settle would not release a holder there); ask Ops to open a New program tab (rejected: the operator is hands-free).

Agent decision (2026-10-21, yolo): EN-MVI04POXB495 is a member with its AC3 conditional on the operator's quote, which this session does not write. Why: the program brief says never to widen a grant's limits, the task says the widening needs the operator's dated words in its section, and the operator's message names the task for the program without granting the number. Alternatives: quote the operator's scheduling message as the approval (rejected: it reads a widening into words that do not say one); leave the task out (rejected: the operator named it, and its code and docs land usefully without AC3).

Agent decision (2026-10-21, yolo): CH-MVHREO6SD9QN is left out and the routing stage's door is proved with fixtures only. Why: the task is operator-owned, needs a prepaid provider key and a grant only the operator signs, and the brief plans nothing operator-owned. Alternatives: include it as a routed unit (rejected: a unit cannot hold the key); run a fixture trial in its place (rejected: the trial's terms are the operator's).

Agent decision (2026-10-21, yolo): BF-MVHRAIPG6W8N goes in the Opus legibility stage, not the Codex fixes stage. Why: its fix needs `claude --help` and the Claude permission-modes documentation read in a Claude session. Alternatives: the Codex stage (rejected: a Codex session reading Claude's CLI help is a weaker check of the same fact); leave it out (rejected: a one-point defect that would break every non-yolo BATCH start when the hidden value goes).

Agent decision (2026-10-21, yolo): the standing decision is kept from programs 2026-10-21-1 and 2026-10-21-2 unchanged. Why: both named flakes are still open tasks, and the rule's own precondition excludes units that change those files. Alternatives: drop the ops-ui half after 2026-10-21-2's fixture fixes (rejected: they land after planning and their effect on CI is unmeasured); widen it to any red (rejected: that turns real fix rounds into reruns).

Agent decision (2026-10-21, yolo): Socrates (Codex reviewer, default profile, one turn, 2026-10-21 11:27 UTC) made seven findings on the first draft; batches/2026-10-21-3/PROGRAM.socrates-codex.md holds the critique and batches/2026-10-21-3/PROGRAM.socrates-dispositions.md one disposition per finding. Six are accepted: the door unit owns the model rows the registry task does not specify (3a), the jev unit is a reader rule that acts after the update and the stage outcome says so (3b), BF-MVHR4ZHST9PG moves before EN-MVHR832WI81B with an expired-HOLD fixture in its no-write test (3c), the forecast is recomputed for fifteen Claude units and a boundary count from the record (3d), the final boundary checks the report scan-clean before settle (4), the lane-ceiling unit's acceptance exempts AC3 when its condition is unmet (5), and the throughput units keep the prior dispositions (2). One is rejected: the smaller first delivery (4), because the operator set the scope and the engines. Why: each accepted finding was checked against the task files, chain/program.mjs, chain/program-records.mjs and the landed reports before it was taken. Alternatives: a Claude reviewer (rejected: the brief asks for the other provider); a second critique round (rejected: each change answers a finding directly, and the pull request carries the result).
