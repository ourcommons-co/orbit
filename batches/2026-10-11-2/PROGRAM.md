---
program_version: 1
program: 2026-10-11-2
title: "Backlog records and tooling, then docs, memory and worktree resume, then the Ops style module and the surfaces built on it"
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
    title: "Backlog records, program reports, the briefs that read the kind templates, and one readiness verdict"
    lanes:
      - plan: batches/backlog-tooling/PLAN.md
        surfaces: ["chain/**", "ops/**", "templates/**", "docs/**", "tests/**", "backlog/**", "batches/backlog-tooling/**"]
  - id: docs-memory
    title: "Doc corrections, the Einstein method, the memory gate and resuming worktrees"
    lanes:
      - plan: batches/docs-memory/PLAN.md
        surfaces: ["ops/**", "plugin/**", "templates/**", "docs/**", "tests/**", "backlog/**", "batches/docs-memory/**"]
  - id: ops-surfaces
    title: "One style module, then the Markdown view, the wordmark, the deck icon, the open key, the MEMORY view and the docs index"
    lanes:
      - plan: batches/ops-surfaces/PLAN.md
        surfaces: ["ops/**", "lib/**", "bin/orbit", "install.sh", "README.md", "assets/**", "docs/**", "tests/**", "backlog/**", "batches/ops-surfaces/**"]
---

# Program 2026-10-11-2

Three stages, one lane each, 25 units, all on Claude (`claude-opus-5-5[1m]`). Planned at `origin/main` 25bd24b.

Program 2026-10-11-1 (#159) landed stages `tooling` and `docs-memory` after a Fable and a Codex review, and its
own `orbit chain program ready` still passes, but it was never initialised: there is no state dir for it, no member
run, and its planning session's process is gone. This program takes those two reviewed plans unchanged as its
first two stages (their review is under "Review" in batches/2026-10-11-1/PROGRAM.md) and adds stage
`ops-surfaces` for seven ready tasks #160 minted after that program was planned. No program state, live run, open
pull request or worktree claims any task in this program.

Stage `tooling`, plan `batches/backlog-tooling/PLAN.md` (the backlog CLI, the chain engine, the briefs and the kind
templates the runs read), 10 units: BF-MV3FHH31U321, EN-MV3G8P9YASX6, EN-MV3G8QA2MB3H, EN-MV3G8QEMXMRP (after
unit 3), EN-MV3G8RABVFCR, EN-MV3G8QJ8BX2P, EN-MV3G8QNSBZ72, EN-MV3G8QSBO9V3 (after units 6 and 7),
EN-MV3FHHFWML4D, NF-MV3FHHK85F9K (last, as its task asks).

Stage `docs-memory`, plan `batches/docs-memory/PLAN.md`, 8 units: DO-MV3FHHSSV6TF, DO-MV3FHHBJWU04,
DO-MV3FHHOIOJHG, RS-MV3GIZOBQST7, EN-MV3G8QWSWHJZ, EN-MV3G8PNPWKN9, EN-MV3G8PS98Q9W (after unit 6),
EN-MV3G8PWSIK5U (after unit 6).

Stage `ops-surfaces`, plan `batches/ops-surfaces/PLAN.md`, 7 units:

1. EN-MV3IAFFWEXJ0: one style module for every Ops surface, and docs/STYLE.md. First: units 2 and 3 depend on it.
2. EN-MV3IAG6AWQ82: render Markdown low-fi in every Ops text view (depends on unit 1).
3. NF-MV3IAFK5FX90: the wordmark and mark on the Ops header, `orbit help` and install (depends on unit 1).
4. EN-MV3IAFOHJG2B: Agent Deck.app carries Orbit's mark; install says how to open it (depends on unit 3).
5. NF-MV3IAG1W4DDN: `o` opens the file behind an Ops row; after unit 2, which changes the same zsh views.
6. NF-MV3G8R1GG03D: the MEMORY view; after stage `docs-memory`'s memory gate, which it complements.
7. DO-MV3IAGAMDF5C: the docs index by audience. Last, so it links every guide the earlier units add.

## Appetite

- Stage `tooling`: 10 of 25 units, 400 × 10 / 25 = USD 160.
- Stage `docs-memory`: 8 of 25 units, 400 × 8 / 25 = USD 128.
- Stage `ops-surfaces`: 7 of 25 units, 400 × 7 / 25 = USD 112.
- Forecast: program 2026-10-08-2's file quotes USD 4.59 to 8.39 per accepted unit, and docs/research/
  program-calibration.md records USD 2.70 to 6.85 for the units it measured. At 4.59 to 8.39, 25 units are USD 115
  to 210, plus three to six supervisors (USD 5 each at most) and about 28 boundary sessions (USD 0.10 to 1.04
  each): USD 133 to 269. One crashed or killed session settles at its USD 50 allowance and admission needs USD 55
  left to start a member run, so USD 400 leaves room for two such losses. If the forecast breaches at a stage start,
  the brief holds after that stage and routes the appetite; stage `ops-surfaces` units 6 and 4 are deferred first.
- Wall clock: the calibration observed about 2 h 10 min elapsed per unit including the gaps between units, so 25
  units is about 54 hours, inside 72. Each plan's run limit is 24 hours; a run that reaches it stops at a unit
  boundary and the lane resumes in a new run with `--first-unit`. If the wall clock runs out first, the drain stops
  at a unit boundary and what is left of `ops-surfaces` goes to a later program.
- Claude usage: the `7d` window is at 57% and resets 2026-10-12T18:00Z, about 33 hours in. Program 2026-10-08-1
  moved that window by about 4 points (45 to 49%, calibration). Admission holds new runs at 80% and HOLD parks the
  program at 100% until the reset, so a filled window delays stage starts rather than failing a unit.

## Surfaces

Cut from the module import graph and the backlog's edges (`map --json`: 23 edges, no cycles). Stages `tooling` and
`docs-memory` keep the surfaces their reviewed program gave them (ops/backlog_cli.mjs is the hub joining chain/, ops/
and templates/; `tooling` leaves plugin/ out, `docs-memory` leaves chain/ out). Stage `ops-surfaces`: raw escape
sequences sit in eleven ops/ files today (ops/activity.mjs, ops/progress.sh, ops/ops_menu.zsh, ops/load.mjs,
ops/ops_view.sh, ops/tokens.mjs, ops/clean_view.mjs, ops/backlog_view.mjs, ops/agents.zsh, ops/backlog_refresh.mjs,
ops/chain_watch.mjs) and none under bin/, lib/, zsh/ or plugin/, so the style module's community is ops/; the
wordmark and deck icon add lib/operator-help.mjs and lib/adopt.mjs (imported by bin/orbit), the hubs bin/orbit,
install.sh and README.md, and the new assets/; every task's tests land in tests/ and its docs in docs/. With
`limits.lanes` 1 the stages run one after the other, so nothing runs beside the tooling stage.

## Out of scope

- Operator-owned: EN-MV3G8REXSNH5 (routed product by program 2026-10-11-1's review).
- BLOCKED, and the chains behind them: EN-MV3GIZSVRK3O, NF-MV3GIZXE2PNQ, NF-MV3GJ01WXBJB, and NF-MV3GJ06DWUC9,
  NF-MV3HDH37V1T5, NF-MV3HDH7EKTWV, which wait on them. RS-MV3HHV8ZFTH5 (Socrates research) goes with that chain.
- Seedling access, the yolo scoping role and their dependants (EN-MV3G8Q5KY5XI, EN-MV3G8R5VERFG, NF-MV3G8ORUXYLF,
  EN-MV3G8OWFKNEZ, EN-MV3G8P0X9CBE): design-weight work that changes what yolo sessions may do and the briefs every
  agent reads. A later program, with a tooling stage of its own.
- EN-MV3G8P5G3HS2 and EN-MV3G8PEKU47S (fixed program scope, the intake report, mid-program admission): they change
  the program grant and the program brief, so not under a running program. EN-MV3G8Q15H3WU (the idea note's
  decisions log) waits on EN-MV3G8P9YASX6 in stage `tooling` and on the same brainstorm briefs; a later program.
- EN-MV3G8PJ55TNX: it changes AGENT.md and the cursor format, so it belongs in a tooling stage, and stage `tooling`
  is at the standing grant's 10-unit cap.
- BF-MV3K4HKXAPYN (dispatched sessions inherit another project's ORBIT_* environment) and BF-MV3J578AFR93
  (review_once and a Codex plugin's MCP server): dispatch and review tooling, minted after the plans; a later
  tooling stage. NF-MV3IAFT1A2SV (bootstrap.sh) and EN-MV3IAFXG0HKL (install spinner) change install.sh's whole
  flow, which no unit may run but in --check form; a later program, after the wordmark's first line lands.

## Decisions

Inputs: inputs_sha256 68d37b912a4548ad779e7a64981ce44590cced1e47f9490e83f8279e68445c5c (46 open task ids, statuses
and owners, the 23 `map --json` edges and its cycles, on 25bd24b).

Headroom at planning (2026-10-11T09:12Z, `orbit chain headroom --json`): `models.prefer` null. Claude: `5h` 1%,
resets 2026-10-11T14:00:00Z; `7d` 57%, resets 2026-10-12T18:00:00Z. Codex: `7d` 0%, resets
2026-10-18T07:22:05Z. No reading was unknown. Memory normal, CPU 40% idle, GitHub 5000/5000, CI idle.

Agent decision (2026-10-11, yolo): candidate A: three stages (`tooling` 10 units, `docs-memory` 8, `ops-surfaces`
7), one lane each, USD 400, 72 hours, every lane on Claude `claude-opus-5-5[1m]`. Why: `models.prefer` is null, so
the brief's yolo rule is Claude; its `7d` window resets inside the wall clock and admission parks rather than fails
if it fills; the first two stages are program 2026-10-11-1's reviewed plans, which pass `ready` and were never run;
the seven `ops-surfaces` tasks are ready, every criterion has a check, and their dependencies fall in earlier units
of the same plan. Alternatives: candidate B, the two reviewed stages alone (18 units, USD 300, 72 hours, Claude),
rejected as leaving seven ready, fully specified tasks for another planning session when the grant's budget and
wall clock cover them; candidate C, candidate A with stage `ops-surfaces` on Codex `gpt-6.1-sol` (its `7d` window
is at 0%), rejected because the yolo rule follows `models.prefer`, which falls back to Claude; initialising program
2026-10-11-1 itself, rejected because this session's entry reserves 2026-10-11-2 and its planning worktree, and
the other planner's worktree belongs to that session.
