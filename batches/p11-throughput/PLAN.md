---
plan_version: 1
batch: p11-throughput
title: "Program throughput: the goodput metrics, multi-stage planning and the two-lane cut in the brief, stage-end discovery review, then the lane ceiling"
engine:
  provider: claude
  model: "claude-fable-5-1[1m]"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p11-throughput/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p11-throughput-unit-{unit}"
  branch: "feat/p11-throughput-unit-{unit}"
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
  - id: goodput-metrics
    title: "Program metrics carry accepted units per hour and boundary cost per accepted unit, with coverage"
    scope:
      tasks: [EN-MVI04P87CVFC]
    acceptance:
      - "Every acceptance criterion of EN-MVI04P87CVFC holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVI04P87CVFC is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "AC4's comparison table is computed by the unit's own code, run from its worktree, over the operator-local logs under the main checkout's `.orbit/programs/`; program 2026-10-21-2, terminal before this program's init, is a sixth row printed apart from the five-program comparison set the task names. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: multi-stage-brief
    title: "The planning brief plans every stage the appetite covers in one program and re-plans only on trigger"
    scope:
      tasks: [DO-MVI04PGQ559M]
    acceptance:
      - "Every acceptance criterion of DO-MVI04PGQ559M holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "DO-MVI04PGQ559M is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "chain/briefs/PROGRAM.md is read from the main checkout by every later boundary session of this program, so the change stays inside the planning text the task names and changes no instruction a boundary, stage-end or settlement step follows; a content-size pin in tests/program-brief.test.mjs is kept by compacting wording, never by dropping an instruction."
    checks:
      - "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: two-lane-cut-brief
    title: "The planning brief cuts a two-lane stage from the dependency graph, with a pair-merge rehearsal and named review owners"
    scope:
      tasks: [DO-MVI04PKUHINR]
    acceptance:
      - "Every acceptance criterion of DO-MVI04PKUHINR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "DO-MVI04PKUHINR is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "chain/briefs/PROGRAM.md is read from the main checkout by every later boundary session of this program, so the change stays inside the planning text the task names and changes no instruction a boundary, stage-end or settlement step follows; a content-size pin in tests/program-brief.test.mjs is kept by compacting wording, never by dropping an instruction."
    checks:
      - "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: stage-end-discoveries
    title: "Found-only discoveries wait for the stage-end boundary, and a blocks claim freezes its target lane atomically"
    scope:
      tasks: [EN-MVI04PCHPZOI]
    acceptance:
      - "Every acceptance criterion of EN-MVI04PCHPZOI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVI04PCHPZOI is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "docs/plans/program-throughput/DISPOSITIONS.md's accepted findings (the atomic freeze, the separate event, unknown cost as null, the windows to stage-end) are the task's design; the unit implements them and does not reopen them. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it. The chain/briefs/PROGRAM.md lines of AC5 describe the new runtime's behaviour as conditional on it (\"a runtime that writes `discovery-deferred`\"), so this program's own boundary sessions, on the older runtime, still review found work per unit end as the brief said before."
    checks:
      - "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: lane-ceiling
    title: "Lane ceiling 2 in Orbit's program grant, earned by the controller, with the conflict signal and the session-count hold"
    scope:
      tasks: [EN-MVI04POXB495]
    acceptance:
      - "Every acceptance criterion of EN-MVI04POXB495 other than AC3 holds and its check commands pass; AC3 and its check hold only when its condition below is met, and otherwise are reported unmet in the pull request, not failed. Its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVI04POXB495 is closed in the unit's pull request when AC3 is met; otherwise it is routed as its \"Operator approval\" section says, in the same pull request, and the unit is accepted with the task routed."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "docs/plans/program-throughput/DISPOSITIONS.md's accepted findings (the atomic freeze, the separate event, unknown cost as null, the windows to stage-end) are the task's design; the unit implements them and does not reopen them. AC3 applies only if the task's \"Operator approval\" section on `main` quotes the operator's dated words granting `limits.lanes` at most 2 when the unit starts. The operator's 2026-10-21 message naming this task for the program is a request to schedule it, not that widening, and the planner wrote nothing into the section. Without the quote the unit lands AC1, AC2 and AC4's ceiling-independent text, leaves .orbit/config.json and batches/PROGRAM-GRANT.md at 1, and routes the task (`access: the grant widening is the operator's`). The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p11-throughput

Stage plan of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): 5 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
