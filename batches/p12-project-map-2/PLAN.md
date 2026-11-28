---
plan_version: 1
batch: p12-project-map-2
title: "Chaining programs durably, the project-map stage's remaining unit, on Codex"
engine:
  provider: codex
  model: "gpt-6-astra"
  reasoning_effort: high
  reason: "operator: move the remaining Fable load onto Codex's frontier model at high effort (the operator, 2026-10-25), since Claude's 7d window is at 87% and Codex's at 10%"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-project-map-2/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-project-map-2-unit-{unit}"
  branch: "feat/p12-project-map-2-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 60
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: nf-mv5xynr84hin
    title: "Chain programs durably: start the next program when this one ends, under the same grant and caps"
    scope:
      tasks: [NF-MV5XYNR84HIN]
    acceptance:
      - "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV5XYNR84HIN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
      - "The chained program runs under the same recorded grant and caps and never widens them: the design keeps the one-program-per-project lock's meaning (the next program starts only when this one is terminal), records the chain in the program log, and routes a product question if the design needs a grant term that does not exist."
    checks:
      - "node --test tests/program.test.mjs"
      - "grep -q 'program chain' docs/PROGRAM.md && grep -q 'queue' docs/OPS-MENU.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-project-map-2

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `project-map-2`, which replaces `project-map`: its one remaining unit, NF-MV5XYNR84HIN, moved from Fable to Codex `gpt-6-astra` at high effort at the operator's direction on 2026-10-25. The program file holds the why.
