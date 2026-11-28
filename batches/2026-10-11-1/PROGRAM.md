---
program_version: 1
program: 2026-10-11-1
title: "Backlog records and tooling, then docs, the Einstein method, memory and worktree resume"
limits:
  lanes: 1
  budget_usd: 300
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
---

# Program 2026-10-11-1

**Never initialised; superseded by program 2026-10-11-2** (batches/2026-10-11-2/PROGRAM.md), which runs
this program's two reviewed plans as its first two stages. Do not initialise this file.

Two stages, one lane each, 18 units, all on Claude (`claude-opus-5-5[1m]`). Planned at `origin/main` c328ecc, after
PRs #157 and #158 minted the triage brainstorm's drafts and the Einstein and Socrates tasks. No program state, live
run, open pull request or worktree claims any task in this program. Before landing, the plan was reviewed by a
Fable subagent and by Codex (`gpt-6-astra`); what changed is under "Review".

Stage `tooling`, plan `batches/backlog-tooling/PLAN.md` (the backlog CLI, the chain engine, the briefs and the kind
templates the runs read):

1. BF-MV3FHH31U321: watch PR checks once a minute in backlog refresh. First, since the playbook's `refresh` runs it.
2. EN-MV3G8P9YASX6: stamp each task's origin when it is minted.
3. EN-MV3G8QA2MB3H: write actuals into a task's file when it closes.
4. EN-MV3G8QEMXMRP: `backlog_cli actuals`, estimate against actuals (depends on unit 3).
5. EN-MV3G8RABVFCR: a method for bugfix tasks in the kind template.
6. EN-MV3G8QJ8BX2P: commit each program's end metrics and stage reports.
7. EN-MV3G8QNSBZ72: Program status says what the program, its stages and its units are for.
8. EN-MV3G8QSBO9V3: list past programs from their committed records (depends on units 6 and 7).
9. EN-MV3FHHFWML4D: point every criteria- and test-writing brief at the kind templates, after unit 5's template.
10. NF-MV3FHHK85F9K: one readiness verdict across every dispatch path. Last, as its task asks: it adds a not-ready
    drop to AGENT.md that every later agent applies, so the unit also checks that stage `docs-memory`'s
    dependency-free tasks pass the new `ready` command.

Stage `docs-memory`, plan `batches/docs-memory/PLAN.md`:

1. DO-MV3FHHSSV6TF: drop the missing tools/plan-debate reference from OPS-MENU (EN-MV3GIZSVRK3O, the Socrates
   rename, waits on it).
2. DO-MV3FHHBJWU04: mark the yolo design spec as built.
3. DO-MV3FHHOIOJHG: program-plan covers both subjects and marks proposed claims.
4. RS-MV3GIZOBQST7: the Einstein method (research; opens the Einstein chain).
5. EN-MV3G8QWSWHJZ: gate memory capture at inbox-add.
6. EN-MV3G8PNPWKN9: resume a worktree from its previous conversation, handoff or task record.
7. EN-MV3G8PS98Q9W: act on rows in the WORKTREES view (depends on unit 6).
8. EN-MV3G8PWSIK5U: label BRAINSTORM as SEEDLING and let a seedling resume (depends on unit 6).

## Appetite

- Stage `tooling`: 10 of 18 units, 300 × 10 / 18 = USD 166.67.
- Stage `docs-memory`: 8 of 18 units, 300 × 8 / 18 = USD 133.33.
- Forecast: docs/research/program-calibration.md records USD 2.70 to 6.85 for the units it measured in program
  2026-10-08-1, rising with unit order; program 2026-10-08-2's file quotes USD 4.59 to 8.39 per accepted unit. At
  4.59 to 8.39, 18 units are USD 83 to 151, plus two to four supervisors (USD 5 each at most) and about 20 boundary
  sessions (USD 0.10 to 1.04 each): USD 95 to 192. One crashed or killed session settles at its USD 50 allowance
  and admission needs USD 55 left to start a member run, so USD 300 leaves room for one such loss and still starts
  the second stage. If the forecast breaches at the `docs-memory` start, the brief holds after that stage and
  routes the appetite; units 7 and 8 of `docs-memory` are deferred first, then unit 4.
- Wall clock: the calibration observed 40 to 127 minutes per unit and about 2 h 10 min elapsed per unit including
  the gaps between units, so 18 units is about 39 hours, inside 72. Stage `tooling` at that rate is about 22 hours
  against its plan's 24-hour run limit; a run that reaches it stops at a unit boundary and the lane resumes in a
  new run with `--first-unit`.
- Claude usage: the `7d` window was at 56% at planning and resets 2026-10-12T18:00Z, about 35 hours in. Program
  2026-10-08-1 ran at 45 to 49% of that window (calibration). Admission warns at 80% and blocks at 100%, so a
  window that fills parks the program until its reset rather than failing a unit.

## Surfaces

Cut from the module import graph and the backlog's edges (`map --json`: 20 edges, no cycles). ops/backlog_cli.mjs
is the hub: chain/run.mjs, chain/plan-check.mjs, chain/program-check.mjs, chain/backlog_records.mjs and eight ops/
modules import it, and ops/templates.mjs is imported by ops/backlog_cli.mjs, ops/task_brief.mjs and
ops/backlog_mint_brief.mjs. chain/run.mjs is imported by the program runtime and by ops/program_watch.mjs,
ops/load_state.mjs and ops/batch_claims.mjs. So chain/, ops/ and templates/ are one community, and every task's
tests land in tests/ beside the shared fixtures. Stage `tooling`'s tasks name nothing under plugin/, so its
surfaces leave plugin/ out; stage `docs-memory`'s tasks name nothing under chain/ (the memory gate is under
plugin/scripts/), so its surfaces leave chain/ out. With `limits.lanes` 1 the stages run one after the other, so
nothing runs beside the tooling stage.

## Out of scope

- Routed product (left out of this program by the review; the routes land in this pull request):
  CH-MV3FHH7CKFAA (AC1's check over the whole archive file contradicts the body's "text stays": the archived file
  names docs/folio in prose on lines 18, 40 and 41); BF-MV3FHHWZD479 (AC3 asks for ShellCheck on ops/agents.zsh,
  which fails today on zsh syntax the repository's harness excludes from ShellCheck); EN-MV3G8REXSNH5 (the lesson's
  memory write is outside the unit's worktree, which chain/briefs/AGENT.md section 6 forbids).
- The Socrates chain and the rest of Einstein (RS-MV3HHV8ZFTH5, EN-MV3GIZSVRK3O, NF-MV3GIZXE2PNQ and their
  dependants): two are BLOCKED on tasks minted the same day. A later program, after stage `docs-memory` clears
  DO-MV3FHHSSV6TF and lands the Einstein method.
- Seedling access and the yolo scoping role (EN-MV3G8Q5KY5XI, NF-MV3G8ORUXYLF) and the tasks that depend on them:
  five-point design-weight work that changes what yolo sessions may do. A later program.
- EN-MV3G8P5G3HS2 and EN-MV3G8PEKU47S (fixed program scope, the intake report, mid-program admission): they change
  the program grant and the program brief, so they go in a program of their own rather than under a running one.
- EN-MV3G8PJ55TNX (ready): it changes AGENT.md and the cursor format, so it belongs in a tooling stage, and stage
  `tooling` is at the standing grant's 10-unit cap. NF-MV3G8R1GG03D (ready, five points): left out on appetite.

## Review

Fable (subagent) and Codex `gpt-6-astra` (read-only `codex exec`) reviewed the first version of this plan with
the same brief. Both said not to start it as written. Accepted, and changed:

- Both found that EN-MV3G8REXSNH5's memory write conflicts with AGENT.md section 6: routed product.
- Codex found CH-MV3FHH7CKFAA's check contradicts its body, and BF-MV3FHHWZD479's ShellCheck criterion fails on
  ops/agents.zsh today: both verified and routed product. Fable had run CH-MV3FHH7CKFAA's checks with the prose
  rewritten too, which the body forbids.
- Both found NF-MV3FHHK85F9K's task asks to be last in its plan: now unit 10, with a check that the next stage's
  dependency-free tasks pass `ready`.
- Codex and Fable found `done` runs before `unit-end` exists: the `close-actuals` unit must keep `done` working
  with no `CHAIN_*` environment and with no `unit-end` yet.
- Codex found `CHAIN_UNIT` is the launch unit: the `task-origin` unit must record the unit a continued session is on.
- Both found the wall clock undercounted and the budget margin thin: `wall_clock_hours` 48 → 72 and `budget_usd`
  200 → 300, both inside the program grant.
- Both found the surfaces too broad: plugin/ is out of `tooling`, chain/ out of `docs-memory`.
- Codex and Fable corrected the out-of-scope reasons; RS-MV3GIZOBQST7, EN-MV3G8PS98Q9W and EN-MV3G8PWSIK5U take the
  three routed units' places.

Not changed, with reasons:

- Codex asked for fuller contracts in EN-MV3G8QA2MB3H (post-merge backfill, per-unit cost attribution), EN-MV3G8P9YASX6
  (program-boundary mints) and EN-MV3G8QJ8BX2P (the export trigger at program end). Those would change what the tasks
  deliver, which is the operator's (docs/PROGRAM.md section 9); the plan adds only the non-regression checks above.
  Each unit's agent meets its task's criteria and lists the rest as found work.
- Fable's note that EN-MV3G8QNSBZ72 teaches the program brief an `outcome:` key the installed program-check rejects:
  this program's re-plans keep the program file inside the installed engine's schema until `orbit update`, and the
  program never runs `orbit update` itself.

## Decisions

Inputs: inputs_sha256 f533e01c510d77a907e20ed84f8a89ead061674cdc0b71de405917d18fe7ac7b (38 open task ids, statuses and
owners after the three routes, the 20 `map --json` edges and its cycles, on c328ecc).

Headroom at planning (2026-10-11T07:16Z, `orbit chain headroom --json`): `models.prefer` null. Claude: `5h` 7%,
resets 2026-10-11T09:00:00Z; `7d` 56%, resets 2026-10-12T18:00:00Z. Codex: `7d` 0%, resets
2026-10-18T06:53:31Z. No reading was unknown.

Agent decision (2026-10-11, yolo): candidate A, revised after review: two stages (`tooling` 10 units, then
`docs-memory` 8 units), one lane each, USD 300, 72 hours, every lane on Claude `claude-opus-5-5[1m]`. Why:
`models.prefer` is null, so the brief's yolo rule is Claude; its `7d` window resets inside the wall clock and admission
parks rather than fails if it fills; the 18 tasks are ready, every criterion has a check, and their dependencies fall
in earlier units of the same plan. Alternatives: candidate B, stage `tooling` alone (10 units, USD 160, 36 hours,
Claude), rejected as leaving the ready doc fixes and worktree resume for another planning session; candidate C, A plus
a third stage with seedling access, the yolo scoping role and the Socrates research (about 28 units, USD 400, 72
hours, Claude), rejected as heavier than the Claude `7d` window's remaining 44% and carrying design-weight work;
Codex for the units (its `7d` window is at 0%), rejected because the yolo rule follows `models.prefer`, which falls
back to Claude.
