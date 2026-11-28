---
program_version: 1
program: 2026-10-08-2
title: "Make program runs reliable"
limits:
  lanes: 1
  budget_usd: 100
  supervisor_usd: 5
  boundary_usd: 5
  wall_clock_hours: 48
  replan_cycles_per_stage: 2
  replan_cooldown_units: 1
  unattended_mints: 50
  ask_usd_per_question: 0.5
stages:
  - id: tooling
    title: "Test isolation, Codex exit, supervisor ends, admission readings, counts and template"
    lanes:
      - plan: batches/program-tooling/PLAN.md
        surfaces: ["chain/**", "ops/**", "templates/**", "plugin/lib/**", "docs/**", "tests/**", "backlog/**", "batches/program-tooling/**"]
  - id: tooling-2
    title: "Tooling's remaining five units, without the task claimed elsewhere"
    replaces: tooling
    lanes:
      - plan: batches/program-tooling-2/PLAN.md
        surfaces: ["chain/**", "ops/**", "templates/**", "plugin/lib/**", "docs/**", "tests/**", "backlog/**", "batches/program-tooling-2/**"]
---

# Program 2026-10-08-2

One stage, one lane, six units, all on Codex. Re-planned before `init` at `origin/main` b5f6c4f, after program
2026-10-08-1 completed (9/9, `program-complete`). Seven tasks of the earlier versions of this plan landed through
separate dispatches before this program could start, and they left the plan: BF-MUYXRBTQ5DO9, BF-MUZ3K8GI8I0Z,
BF-MUYZQOFHBGWA, EN-MUYZQOJKB3MQ, NF-MUYUQUZVAGED, BF-MUYZQOBK12P7 and EN-MUYZUZPSEUV0. With them went the
`views` stage and its plan.

Stage `tooling`, plan `batches/program-tooling/PLAN.md`:

1. BF-MUZFXCGZSR2F: tests/program.test.mjs isolated from the session's CHAIN_* environment (still 9 failures
   at b5f6c4f with the variables set, checked by this session). First, so every
   later unit's `npm test` is fast and true inside a member session.
2. BF-MUZGL5UNO17J: the intermittent Codex monitor process-exit failure on Linux CI. These units run on Codex.
3. BF-MUZFXCV0UCXG: `supervisor-stop` when a member supervisor exits, and its real cost settled.
4. BF-MUZFXD8FC0IW: an age bound on the cached CI reading admission uses.
5. EN-MUZFXDNNBUHD: question and answer counts in program status.
6. EN-MUZFXE4Y5PMF: review-only criteria labelled in the docs task template.

Every remaining task is the chain engine, its tests or the mint template the runs use, so there is no second
stage beside the tooling one.

## Re-plan 1 (attempt a1279dfb-997c-41cd-b2df-58353ed592f8)

The first start of stage `tooling` (run 2026-10-08-2-tooling-0-1) was refused with `plan-invalid`: BF-MUZGL5UNO17J
is claimed by another session's worktree and its PR #143. `--yes-drops` does not drop a program task claimed
elsewhere. Stage `tooling` has a `stage-start`, so it is frozen, and its open units move to stage `tooling-2`
(`replaces: tooling`, plan `batches/program-tooling-2/PLAN.md`). That stage has the same five free units in the same
order, without BF-MUZGL5UNO17J, which stays with its own session.

## Appetite

- Stage `tooling-2` (replacing `tooling`): 5 of 5 units, 100 × 5 / 5 = USD 100.
- Forecast: units run on Codex, so their cost comes out of the Codex plan's usage window, and the program's USD
  accounting may record it as unknown. Claude spend is one supervisor (USD 5 at most) and about six boundary
  sessions (USD 0.10 to 1.04 each in program 2026-10-08-1). Priced like program 2026-10-08-1's Claude units
  instead (USD 4.59 to 8.39 per accepted unit), six units would be USD 28 to 50: inside USD 100.

## Surfaces

Cut from the module import graph and the backlog's edges (`map --json`: no edges among the six, no cycles).
chain/program-runtime.mjs, chain/program-events.mjs and chain/program-model.mjs form one hub community:
chain/program.mjs imports all of them, and ops/program_watch.mjs imports chain/program.mjs. chain/headroom.mjs is
read by admission and by the Ops pane (ops/load.mjs). The Codex monitor is chain/codex-agent.mjs and
chain/launch-agent.sh, tested in tests/run.test.mjs and tests/chain-isolation.test.mjs. Every task's tests touch
tests/program.test.mjs or tests/run.test.mjs, and the shared hub tests/fixtures/review-coverage.json.
EN-MUZFXE4Y5PMF changes templates/kinds/docs.md. All of it is one community, so one lane. Each unit also edits
its own task under backlog/ and its run's cursor.

## Out of scope

- EN-MUZ4ALB2RK16 (Jev hardening): it waits on RS-MUY1K1B03Y5Y and has no kind template yet. The Jev tasks send
  repository text to an external paid provider.

## Decisions

Inputs: inputs_sha256 e313e559abca55ad419c5240b450ec63185cb541bdd92041c61923a07436b09b (7 open task ids and
statuses, `map --json` edges and cycles, at b5f6c4f).

Operator decision (2026-10-08): `limits.unattended_mints` is raised to 50 in the program grant and in this
program, so found follow-ups are minted rather than held when a count is reached. Program 2026-10-08-1 reached
its 3 slots and held five discoveries; this planning session minted them (BF-MUZFXCGZSR2F, BF-MUZFXCV0UCXG,
BF-MUZFXD8FC0IW, EN-MUZFXDNNBUHD, EN-MUZFXE4Y5PMF), and all five are in this program.

Operator decision (2026-10-08): unit work runs on Codex. The plan sets `engine: { provider: codex }` (default
model `gpt-6.1-sol`, codex-cli 0.160.1 installed) and `limits.agent_minutes: 90` per Codex invocation. The program
brief and the member run's supervisor stay on Claude.

Operator decision (2026-10-08): this program starts only after program 2026-10-08-1 is done. It completed on
2026-10-08 at 19:02Z.

Agent decision (2026-10-09, yolo): one stage of six units, USD 100. Why: what is left is all tooling in one
dependency community, and the brief's small-job rule is one stage and one lane. USD 100 keeps the per-unit
appetite of the earlier versions. Alternatives: keep a `views` stage for EN-MUZFXDNNBUHD and EN-MUZFXE4Y5PMF (both
read or change what the runs use, so they are tooling too).

Agent decision (2026-10-09, yolo): BF-MUZGL5UNO17J joins as unit 2. Why: it is ready, has executable checks, and
is a Codex monitor flake on Linux CI, which every Codex unit here could hit. Alternatives: a later program.
