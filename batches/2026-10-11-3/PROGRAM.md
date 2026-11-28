---
program_version: 1
program: 2026-10-11-3
title: "The whole open backlog, on Codex: tooling, docs and seedling access, Ops surfaces, the program and yolo rules, then Socrates and Einstein"
limits:
  lanes: 1
  budget_usd: 400
  supervisor_usd: 5
  boundary_usd: 5
  wall_clock_hours: 72
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 0.5
stages:
  - id: tooling
    title: "The flaky ops-ui test first, then backlog records and actuals, program reports, the bugfix method, the kind templates, the review_once fix, and one readiness verdict"
    lanes:
      - plan: batches/p3-tooling/PLAN.md
        surfaces: ["chain/**", "ops/**", "templates/**", "plugin/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p3-tooling/**"]
  - id: docs-seedling
    title: "Doc corrections, the Einstein method, the memory gate, resuming worktrees and seedling access with its second opinion"
    lanes:
      - plan: batches/p3-docs-seedling/PLAN.md
        surfaces: ["ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p3-docs-seedling/**"]
  - id: ops-surfaces
    title: "One style module, then the Markdown view, the wordmark, the deck icon, the open key, the MEMORY and UNBLOCK views, the install spinner, bootstrap.sh and the docs index"
    lanes:
      - plan: batches/p3-ops-surfaces/PLAN.md
        surfaces: ["ops/**", "lib/**", "plugin/**", "bin/orbit", "install.sh", "bootstrap.sh", "README.md", "assets/**", "docs/**", "tests/**", "backlog/**", "batches/p3-ops-surfaces/**"]
  - id: program-yolo
    title: "The dispatch environment and program pane fixes, the yolo scoping role and the decisions it governs, the lesson step, the idea-note decisions log, dropped-discovery sweeps, fixed program scope and mid-program admission"
    lanes:
      - plan: batches/p3-program-yolo/PLAN.md
        surfaces: ["chain/**", "ops/**", "plugin/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/PROGRAM-GRANT.md", "batches/p3-program-yolo/**"]
  - id: socrates-einstein
    title: "Socrates: the provider research, the rename, profiles and their comparison; then Einstein: the run, its schedule and its Ops row"
    lanes:
      - plan: batches/p3-socrates-einstein/PLAN.md
        surfaces: ["ops/**", "plugin/**", "chain/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p3-socrates-einstein/**"]
  - id: socrates-einstein-2
    replaces: socrates-einstein
    title: "Socrates and Einstein, with the second opinion's triggers first: socrates-einstein's units plus EN-MV3G8R5VERFG"
    lanes:
      - plan: batches/p3-socrates-einstein-2/PLAN.md
        surfaces: ["ops/**", "plugin/**", "chain/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p3-socrates-einstein-2/**"]
  - id: socrates-einstein-3
    replaces: socrates-einstein-2
    title: "Einstein: the run, its schedule and its Ops row, left by socrates-einstein-2"
    lanes:
      - plan: batches/p3-socrates-einstein-3/PLAN.md
        surfaces: ["ops/**", "plugin/**", "chain/**", "templates/**", "lib/**", "bin/orbit", "docs/**", "tests/**", "backlog/**", "batches/p3-socrates-einstein-3/**"]
---

# Program 2026-10-11-3

Every open task in the backlog: five stages, one lane each, 47 units, every lane on Codex (`gpt-6.1-sol`).
Planned at `origin/main` 794fcad, after #168 (/unblock) turned the three BLOCKED Socrates and Einstein rows into
`depends_on` edges and handed EN-MV3G8REXSNH5 to agents; revised at df1f9ad to take in BF-MV3QT28J3033, minted
by #171 while the previous program drained. Program 2026-10-11-2 was stopped by the operator to make
way for this one; its two accepted units (BF-MV3FHH31U321, EN-MV3G8P9YASX6) are DONE and not in this program. Its
third unit (EN-MV3G8QA2MB3H) was in flight when it stopped: if it lands first, this program's unit 2 of `tooling`
drops at fire time.

Stage `tooling`, `batches/p3-tooling/PLAN.md`, 10 units: BF-MV3PAEWTUNU6 (the flaky live-tab test in
tests/ops-ui.test.mjs) first, because every unit of the program gates on `npm test`; then the eight remaining
units of program 2026-10-11-2's reviewed `backlog-tooling` plan, with BF-MV3J578AFR93 (review_once and a Codex
plugin's MCP server) before NF-MV3FHHK85F9K (one readiness verdict), which stays last. BF-MV3J578AFR93 lands here
so the fix precedes EN-MV3G8R5VERFG, which widens review_once, and EN-MV3GIZSVRK3O, which renames it.

Stage `docs-seedling`, `batches/p3-docs-seedling/PLAN.md`, 10 units: all eight of program 2026-10-11-2's `docs-memory` units,
plus EN-MV3G8Q5KY5XI (seedling access) and EN-MV3G8R5VERFG (the second opinion
on triggers), which the Socrates rename and Einstein's run wait on.

Stage `ops-surfaces`, `batches/p3-ops-surfaces/PLAN.md`, 10 units: program 2026-10-11-2's seven `ops-surfaces`
units, plus EN-MV3M1YA48GO5 (the UNBLOCK row), EN-MV3IAFXG0HKL (the install spinner) and NF-MV3IAFT1A2SV
(bootstrap.sh) after the wordmark, with DO-MV3IAGAMDF5C (the docs index) last.

Stage `program-yolo`, `batches/p3-program-yolo/PLAN.md`, 10 units: BF-MV3K4HKXAPYN (dispatched sessions inherit
another project's ORBIT_* environment; it touches Ops dispatch, not chain runs, so nothing earlier waits on it)
and BF-MV3QT28J3033 (the Ops program pane never says a program is stopping) first, then NF-MV3G8ORUXYLF (the yolo scoping role) and its dependants EN-MV3G8OWFKNEZ and EN-MV3G8P0X9CBE, EN-MV3G8REXSNH5
(the lesson step), EN-MV3G8Q15H3WU (the decisions log), EN-MV3G8PJ55TNX (dropped-discovery sweeps), then
EN-MV3G8P5G3HS2 and EN-MV3G8PEKU47S (fixed program scope, mid-program admission) last.

Stage `socrates-einstein`, `batches/p3-socrates-einstein/PLAN.md`, 7 units: RS-MV3HHV8ZFTH5, EN-MV3GIZSVRK3O,
NF-MV3HDH37V1T5, NF-MV3HDH7EKTWV, NF-MV3GIZXE2PNQ, NF-MV3GJ06DWUC9, NF-MV3GJ01WXBJB, in dependency order. Every
prerequisite outside the stage lands in an earlier stage.

## Appetite

- Stage `tooling`: 10 of 47 units, 400 × 10 / 47 = USD 85.
- Stage `docs-seedling`: 10 of 47 units, USD 85.
- Stage `ops-surfaces`: 10 of 47 units, USD 85.
- Stage `program-yolo`: 10 of 47 units, USD 85.
- Stage `socrates-einstein`: 7 of 47 units, USD 60. Replaced by `socrates-einstein-2` (8 units, USD 68 at the same
  rate, inside the program's USD 400: about USD 339 unspent at the 2026-10-12 re-plan).
- Stage `socrates-einstein-3`: the 3 units `socrates-einstein-2` left (USD 26 at the same rate; about USD 294 unspent at
  the 2026-10-13 re-plan).
- Forecast: docs/research/program-calibration.md records USD 2.70 to 6.85 per measured unit, and program
  2026-10-11-2 settled at USD 2.60 per accepted unit. At that range 47 units are USD 122 to 322, plus five to ten
  supervisors (USD 5 each at most) and about 52 boundary sessions (USD 0.10 to 1.04 each). If the forecast
  breaches at a stage start, the brief holds after that stage and routes the appetite; stage `socrates-einstein`
  is deferred first.
- Wall clock: program 2026-10-11-2's first two units took about 40 minutes each, so 47 units is about 32 hours plus
  boundaries, inside 72. Each run's limit is 24 hours.

## Surfaces

With `limits.lanes` 1 the stages run one after the other and nothing runs beside any stage, so each stage's
surfaces are the union of the directories its tasks' criteria name (ops/backlog_cli.mjs joins chain/, ops/ and
templates/; bin/orbit, lib/ and plugin/ are hubs). Stages that change the tools the runs read (`tooling`,
`program-yolo`) are stages of their own, as every stage is.

## Out of scope

Nothing open. Tasks minted while the program runs go through `program mint-slot` and a later re-plan or program.

## Decisions

Inputs: inputs_sha256 96f35a443d42553d637107202c71d13dff7e2cbc6e2817256e64461ce2148aed (47 open task ids,
statuses and owners, the 25 `map --json` edges and no cycles, on df1f9ad; the first version was
10c7982667b4b740c6ba8b991ae9d5a9621e6b834963be67c2d3690f67bb0c3b over 46 tasks on 794fcad).

Headroom at planning (2026-10-11T11:00Z, `orbit chain headroom --json`): `models.prefer` null. Claude: `5h` 3%,
resets 2026-10-11T14:00:00Z; `7d` 58%, resets 2026-10-12T18:00:00Z. Codex: `7d` 0%, resets
2026-10-18T07:22:05Z. No reading was unknown.

Operator decision (2026-10-11): stop program 2026-10-11-2, run /unblock, and plan one program for the whole backlog
that uses Codex wherever possible. The operator: "create a new program that uses Codex for appropriate jobs and as
much as possible, and make the plan all-encompassing".

Agent decision (2026-10-11, yolo): every lane on Codex `gpt-6.1-sol`, five stages in dependency order, one lane, the
grant's USD 400 and 72 hours. Why: the operator asked for Codex as much as possible, its `7d` window is at 0% and
Codex lanes ran program 2026-10-08-2; one lane is the grant's cap. EN-MV3G8P5G3HS2 and EN-MV3G8PEKU47S change the
program grant and brief, so they land last in stage `program-yolo`, where a regression can hurt only the units
after them. Alternatives: Claude for the tooling stages (rejected: the operator's instruction, and Claude's `7d`
window at 58%); leaving the program-grant tasks to a later program (rejected: the operator asked for all of it).

Review (2026-10-11, Fable 5.1, at the operator's request): every one of the backlog's 25 `depends_on` edges is
satisfied by the unit order (a script checked each edge against stage and unit index: 0 violations), and every
forward mention in a task body without an edge is "X builds on this" prose, the right direction. One change:
BF-MV3PAEWTUNU6 moved from `program-yolo` unit 1 to `tooling` unit 1, since a flaky `npm test` can fail any of the
45 units after it, and BF-MV3K4HKXAPYN took its slot to keep `tooling` at the 10-unit cap. Checked and left alone:
the boundary's grant check hashes the state directory's `authorisation.md`, not batches/PROGRAM-GRANT.md, so a unit
editing the grant file cannot break a boundary; `gpt-6.1-sol` is chain/plan-check.mjs's `DEFAULT_CODEX_MODEL`;
units never call review_once, so BF-MV3J578AFR93 is not harness-critical.

## Re-plans

Agent decision (2026-10-12, yolo): replace stage `socrates-einstein` with `socrates-einstein-2`
(`replaces: socrates-einstein`, batches/p3-socrates-einstein-2/PLAN.md): the same seven units with EN-MV3G8R5VERFG
inserted as unit 2, before EN-MV3GIZSVRK3O. The first landing edited the stage's own plan; `program rebase` refused it
(a stage with `stage-start` is started and frozen), so the plan is restored and the work moves to the inserted stage. Why: run 2026-10-11-3-socrates-einstein-0-1 was refused at start (`plan-invalid:
EN-MV3GIZSVRK3O: EN-MV3G8R5VERFG TODO: outside the plan`). EN-MV3G8R5VERFG had left stage `docs-seedling` as a drop
while it waited on EN-MV3G8Q5KY5XI's premise question; that landed in #212 and #217 cleared its route, so it is ready.
Units 2 to 7 of this stage depend on it. Alternatives: drop the six dependent units and run unit 1 alone (rejected: the
program's goal is the whole backlog, and the claims check refuses non-DONE drops anyway); regenerate the remaining
program (rejected: the critical path is unchanged apart from this one task). Not added: EN-MV3IAG6AWQ82,
NF-MV3IAFK5FX90 and EN-MV3IAFOHJG2B, left TODO by stage `ops-surfaces`'s skips. They depend on nothing here, and adding
them would widen this lane's surfaces (assets/**, install.sh). They are left for a later run.

Agent decision (2026-10-13, yolo): insert stage `socrates-einstein-3` (`replaces: socrates-einstein-2`) with the three tasks that stage left: NF-MV3GIZXE2PNQ, then NF-MV3GJ06DWUC9 and NF-MV3GJ01WXBJB, which depend on it. Why: `next` asked for a tasks-left re-plan; NF-MV3GIZXE2PNQ's product route was answered at the boundary (#262), so all three pass `backlog_cli ready`, and units 7 and 8 had dropped their tasks only because unit 6's was routed. Codex `7d` was at 1% (Claude `5h` 18%, `7d` 21%; `models.prefer` null), so the lane stays on Codex `gpt-6.1-sol`. This is the logical stage's second and last re-plan attempt. Alternatives: route the three to the operator and end the stage (rejected: nothing blocks them now); move them to the follow-up program 2026-10-13-1 (rejected: this program's grant and wall clock cover them, about 23 hours left).
