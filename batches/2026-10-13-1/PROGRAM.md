---
program_version: 1
program: 2026-10-13-1
title: "The work found while 2026-10-11-3 ran, on Codex: test fixtures, the program runtime gaps and features, program chaining, seedling fixes and research, then the Ops and docs leftovers"
limits:
  lanes: 1
  budget_usd: 250
  supervisor_usd: 5
  boundary_usd: 8
  wall_clock_hours: 72
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 0.5
stages:
  - id: fixtures
    title: "Test fixtures and CI determinism first, because every later unit gates on npm test: the Codex watcher, context-pct and live-tab fixtures, the loaded-suite watcher rows, the phase-progress cancellation handshake, fixtures kept off the live run directory, the map render speed test and the NO_COLOR colour pins"
    lanes:
      - plan: batches/p4-fixtures/PLAN.md
        surfaces: ["chain/**", "ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p4-fixtures/**"]
  - id: fixtures-2
    title: "The remaining fixture and guard fixes: style output piped to a file, the two long-path brief tests, the launcher guard pgrep error and the member boundary directive race"
    lanes:
      - plan: batches/p4-fixtures-2/PLAN.md
        surfaces: ["chain/**", "ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p4-fixtures-2/**"]
  - id: program-runtime
    title: "The program gaps the 2026-10-11-3 boundaries hit: the retry blocked by the unit's own open PR, a unit at its time cap with a finished PR, the headless supervisor losing its waiter, a headless boundary that must wait in the foreground, program stop with a dead lease, program ready ignoring the yolo grant, the worktree-owner guard on a continued session, Codex capacity as a transient block, duplicated surfaces errors, and the launch-failed naming"
    lanes:
      - plan: batches/p4-program-runtime/PLAN.md
        surfaces: ["chain/**", "ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p4-program-runtime/**"]
  - id: program-runtime-2
    title: "Program runtime features: the surfaces grammar's dynamic route segment and shared-surface class, the CLI version on agent-launched, the operator intervention event, supervisor and boundary overhead in the forecast, Codex token usage in the session log, the report path redaction, and handing over once the pull request is queued"
    lanes:
      - plan: batches/p4-program-runtime-2/PLAN.md
        surfaces: ["chain/**", "ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p4-program-runtime-2/**"]
  - id: program-chain
    title: "The waiter research note, then chaining programs durably so the next program starts when this one ends"
    lanes:
      - plan: batches/p4-program-chain/PLAN.md
        surfaces: ["chain/**", "ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p4-program-chain/**"]
  - id: seedling-research
    title: "Seedling fixes and the research notes: the seedling worktree and absolute-path mints, an authenticated second opinion, the delivery baseline and test reliability notes, then the design map pilot on Orbit's own record"
    lanes:
      - plan: batches/p4-seedling-research/PLAN.md
        surfaces: ["chain/**", "ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "docs/research/**", "batches/p4-seedling-research/**"]
  - id: ops-docs
    title: "The Ops surfaces left over from ops-surfaces, on the landed style module: the wordmark, the deck icon, the Markdown view, the PROGRAMS pane scroll position, Ops helper facts, the unblock queue marks, Git overhead in the actuals report, and the mint-task docs"
    lanes:
      - plan: batches/p4-ops-docs/PLAN.md
        surfaces: ["chain/**", "ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "assets/**", "README.md", "batches/p4-ops-docs/**"]
---

# Program 2026-10-13-1

Every agent-owned task open after program 2026-10-11-3 ended: seven stages, one lane each, 49 units, every lane on Codex (`gpt-6.1-sol`). First planned on 2026-10-13 while 2026-10-11-3 ran its last stage (#247: 30 units in four stages), then reworked at its end as the operator asked: one planned task had landed meanwhile (RS-MV5XYS00903K, #246) and nineteen more were minted by its last units and boundaries, by the program session, and by the program-findings sweeps. NF-MV3IAFT1A2SV (bootstrap.sh) is the operator's and is not in it.

Stage `fixtures`, `batches/p4-fixtures/PLAN.md`, 10 units: the test flakes first, because every unit gates on `npm test` and the loaded box made 2026-10-11-3 retry on them five times. The Codex fixture tasks and the two watcher timeouts (BF-MV3UXFSPDEY4, BF-MV3UXFVZRZ6B, BF-MV3YEARP2C7F, BF-MV6LQO9HM6GW), the loaded-suite watcher rows (BF-MV4Z6C15JNX9), the phase-progress cancellation handshake (BF-MV5HTLZP288V), fixtures kept off the live run directory (BF-MV66IOVUMQMJ), the map render speed test (BF-MV6JEY8ZSEHG) and the two NO_COLOR colour pins (BF-MV4W0O4DCB86, BF-MV5ALKJGR946).

Stage `fixtures-2`, `batches/p4-fixtures-2/PLAN.md`, 5 units: style output piped to a file (BF-MV60OAWALZ9T), the two long-path brief tests (BF-MV4TRZX0YARL, BF-MV61L4CHCQKC, the same symptom seen twice and kept as two tasks so the second verifies the first), the launcher guard's pgrep error (T-MV46V1SL0M3S) and the member boundary directive race (BF-MV6A8E55ZZS4).

Stage `program-runtime`, `batches/p4-program-runtime/PLAN.md`, 10 units: the gaps the boundaries hit, in the order they bit: the retry blocked by the unit's own open pull request (BF-MV5ILF35PXD3), a unit at its time cap with a finished pull request (BF-MV552KQA5NE6), the headless supervisor losing its waiter (BF-MV5XYLMUIW82) and a headless boundary waiting in the foreground (BF-MV6M3S1L7B6R), program stop with a dead lease (BF-MV5XYMOPTC68), program ready ignoring the yolo grant (BF-MV5XYH2A7U8P), the worktree-owner guard on a continued session (BF-MV5XYPV4LOSM), Codex capacity as a transient block (BF-MV6EFCUNNS40), duplicated surfaces errors (BF-MV5XYJI7UHQK) and the launch-failed naming (DO-MV5Y9CQNO7TY).

Stage `program-runtime-2`, `batches/p4-program-runtime-2/PLAN.md`, 8 units: the surfaces grammar features (EN-MV5XYKLJ9AE8, EN-MV5XYOVRE0ZZ), the CLI version on agent-launched (EN-MV6CIQ5VHRPR), the operator intervention event (EN-MV6CIQAEFI1F), overhead in the forecast (EN-MV6CIQEYYNCM), Codex token usage in the session log (EN-MV6CIQJHURDS), the report path redaction (BF-MV6XK85RAA29) and handing over once the pull request is queued (NF-MV6MG0V3W85G), which changes the unit flow and so comes last in its stage.

Stage `program-chain`, `batches/p4-program-chain/PLAN.md`, 2 units: the waiter research note (RS-MV5XYQXD91FS) before NF-MV5XYNR84HIN, which chains programs durably on the runtime fixes above.

Stage `seedling-research`, `batches/p4-seedling-research/PLAN.md`, 6 units: the two seedling fixes (BF-MV66MYOAB4XK, BF-MV66QPSC224T), the authenticated second opinion (NF-MV64MQQ8N2H1), the delivery baseline and test reliability notes (RS-MV6CIPWHJBYB, RS-MV6CIQ15LUIL), then the design map pilot (NF-MV66KDY2QYDS), which depends on the baseline note and on the Socrates profiles and comparison that 2026-10-11-3 landed.

Stage `ops-docs`, `batches/p4-ops-docs/PLAN.md`, 8 units: the Ops leftovers on the landed style module (#214): the wordmark (NF-MV3IAFK5FX90) before the deck icon (EN-MV3IAFOHJG2B) which depends on it, the Markdown view (EN-MV3IAG6AWQ82), the PROGRAMS pane scroll position (BF-MV5WC82KXAMK), Ops helper facts (BF-MV5A62U4NP7V), the unblock queue marks (EN-MV53FFUF5L20), Git overhead in the actuals report (EN-MV3XVRCS9H9H) and the mint-task docs (DO-MV4DWZQNE2IM). Every prerequisite outside a stage is DONE on main or lands in an earlier stage.

## Appetite

- Stage `fixtures`: 10 of 49 units, 250 × 10 / 49 = USD 51.
- Stage `fixtures-2`: 5 of 49 units, USD 26.
- Stage `program-runtime`: 10 of 49 units, USD 51.
- Stage `program-runtime-2`: 8 of 49 units, USD 41.
- Stage `program-chain`: 2 of 49 units, USD 10.
- Stage `seedling-research`: 6 of 49 units, USD 31.
- Stage `ops-docs`: 8 of 49 units, USD 41.
- Forecast: program 2026-10-11-3 settled its 48 Codex units at USD 0 (token-only) and its 32 boundaries at USD 0.4 to 7.5 each (about USD 95 in all, with the two re-plans the dearest). 49 units with about 55 boundaries is USD 80 to 180, inside 250. `boundary_usd` is 8 because re-plan boundaries ran to 7.5. If the forecast breaches at a stage start, the brief holds after that stage and routes the appetite; stage `ops-docs` is deferred first.
- Wall clock: 2026-10-11-3 ran 48 units in about 43 hours on one lane, including holds and re-plans, so 49 units is about 45 hours, inside 72. Each run's limit is 24 hours; each agent's is 90 minutes.

## Surfaces

With `limits.lanes` 1 the stages run one after the other and nothing runs beside any stage, so each stage's surfaces are the union of the directories its tasks' criteria name; bin/orbit, lib/ and plugin/ are hubs. The fixture and program-runtime stages change the tools the runs read and are stages of their own.

## Out of scope

NF-MV3IAFT1A2SV (bootstrap.sh), routed to the operator by 2026-10-11-3's ops-surfaces lane. Tasks minted while this program runs go through `program mint-slot` and a later re-plan or program.

## Decisions

Agent decision (2026-10-13, yolo): one lane, Codex `gpt-6.1-sol` for every unit, `agent_minutes` 90. Why: the operator asked for Codex tokens wherever possible and for the backlog to drain unattended; 2026-10-11-3 showed a second lane would multiply the shared-checkout and CI races its boundaries spent their budget on, and four units hit the 60-minute cap with green pull requests. Readings at planning: Codex 7-day window 1% at 2026-10-13 13:03Z, Claude 7-day window 21%. Alternatives: two lanes (rejected: races, headroom holds); Claude for the research units (rejected: the Codex window has the room, and the boundaries already use Claude).

Agent decision (2026-10-13, yolo): the plan checks reduced to the fast guards; handover left at 60%. Why: in 2026-10-11-3 a unit took about 53 minutes (median 40 from agent start to its pull request, 10 to 25 for CI and merge, 3 per boundary) and the full `npm test` (10+ minutes on the loaded box) ran twice per unit, once for the task's suite-green criterion and once for the plan's check, with CI running it a third time. Handover at 80% would have saved seven restarts but the standing grant caps it at 60 and a program never widens its grant; the operator can raise it in batches/STANDING-GRANT.md. Alternatives: keep the checks (rejected: measured waste); drop the suite-green criterion (rejected: it is the task's, and CI is the second run).

Agent decision (2026-10-14, yolo): reworked at 2026-10-11-3's end from the live backlog rather than started as first planned. Why: the operator asked for it ("the plan will probably require a rework before it commences as many tasks will have landed since it was first prepared"); one planned task had landed and nineteen were minted since. The stage order is kept: fixtures first, program runtime and chaining in the middle, seedling research and the Ops leftovers last. Alternatives: start the four-stage plan and sweep the rest into a later program (rejected: a second hand-off for work that is already known).

Agent decision (2026-10-14, yolo): the program was stopped by the operator at 2026-10-13T22:34Z, at a unit boundary: unit 4 of the fixtures stage was past its start gate and ran to its end; nothing launched after it. Its remaining units and the six later stages return to the backlog as TODO, and the next program is planned fresh from the live backlog once the program-speed changes land, as 2026-10-11-3 was planned after 2026-10-11-2 stopped. Why: a healthy unit here took 55 to 65 minutes of which 15 to 20 was coding, so the 45 remaining units were two to three days of mostly waiting on test runs; the operator chose to land the delivery baseline, the design-map pilot and the speed work first, so those units run under the faster regime. Alternatives: let the program run to its end (rejected: about two more days at the measured pace, and every unit would pay the waits the speed work removes); re-plan the stopped stages inside this program with `program rebase` (rejected: rebase refuses once a program is stopping, and a started stage's remainder would still run under the old briefs). Unit 4's pull request #288 reached green after the run ended and was merged by the operator's session under the standing grant's unit-merge approval; it closes BF-MV6LQO9HM6GW and its actuals were refilled by hand (`backlog_cli.mjs done --run --unit`), outside the program's own accounting, which records three accepted units.
