---
plan_version: 1
batch: p11-runtime-fixes
title: "Program runtime fixes: a spent program id, relative report paths, a fired waiter that throws, then one yolo grant rule"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p11-runtime-fixes/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p11-runtime-fixes-unit-{unit}"
  branch: "feat/p11-runtime-fixes-unit-{unit}"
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
  - id: spent-program-id
    title: "The program planning launch skips a spent program id: a state dir or a landed program folder"
    scope:
      tasks: [BF-MVHW7IBMSAM0]
    acceptance:
      - "Every acceptance criterion of BF-MVHW7IBMSAM0 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVHW7IBMSAM0 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/program-brief.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: report-relative-paths
    title: "Keep absolute local paths out of the committed program REPORT.md"
    scope:
      tasks: [BF-MV6XK85RAA29]
    acceptance:
      - "Every acceptance criterion of BF-MV6XK85RAA29 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV6XK85RAA29 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Every REPORT.md already committed under batches/ still passes tests/scan.test.mjs unchanged; no committed report is rewritten."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/program-brief.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: waiter-wake-throws
    title: "A fired waiter whose wake throws leaves a waiter or a logged reason"
    scope:
      tasks: [BF-MVGHVB6CKJTP]
    acceptance:
      - "Every acceptance criterion of BF-MVGHVB6CKJTP holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVGHVB6CKJTP is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/program-brief.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: one-yolo-grant-rule
    title: "One yolo grant rule shared by chain start, program start and program ready"
    scope:
      tasks: [T-MV8MN3WS0FPS]
    acceptance:
      - "Every acceptance criterion of T-MV8MN3WS0FPS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MV8MN3WS0FPS is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "A behaviour-preserving refactor: the existing yolo and grant cases in tests/start.test.mjs and tests/program.test.mjs pass unchanged, and the pull request lists the three call sites it replaced. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/program-brief.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p11-runtime-fixes

Stage plan of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): 4 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
