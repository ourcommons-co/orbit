---
plan_version: 1
batch: p11-legibility
title: "Program legibility: the PROGRAMS header counts holds, status leaves expired holds alone and carries the legibility facts, the PROGRAMS rows say working, parked, held or stalled, the four seats in the docs, and the supervisor's listed permission mode"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p11-legibility/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p11-legibility-unit-{unit}"
  branch: "feat/p11-legibility-unit-{unit}"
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
  - id: header-holds
    title: "PROGRAMS header and menu row count a program's logged holds among waiting reasons"
    scope:
      tasks: [T-MV96CYLRJKBE]
    acceptance:
      - "Every acceptance criterion of T-MV96CYLRJKBE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MV96CYLRJKBE is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: status-read-only-holds
    title: "Chain status commands observe expired holds without deleting them"
    scope:
      tasks: [BF-MVHR4ZHST9PG]
    acceptance:
      - "Every acceptance criterion of BF-MVHR4ZHST9PG holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVHR4ZHST9PG is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "It lands before unit 3 (EN-MVHR832WI81B), whose \"status writes nothing\" criterion depends on it. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: status-legibility
    title: "Program status carries the legibility facts: per-lane state and wait, the last decision and its reason, what surfaced, and what is gone"
    scope:
      tasks: [EN-MVHR832WI81B]
    acceptance:
      - "Every acceptance criterion of EN-MVHR832WI81B holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVHR832WI81B is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The \"status writes nothing\" test's fixture includes an expired HOLD (unit 2, BF-MVHR4ZHST9PG, made status observe it without deleting it), so a clean fixture cannot hide that write. The new status fields are additive: every existing `program status --json` key keeps its name and meaning, so the installed watcher and the brief's survey read it as before. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: programs-states
    title: "PROGRAMS rows and Program status say working, parked, held or stalled, each with its why"
    scope:
      tasks: [EN-MVHR837F612R]
    acceptance:
      - "Every acceptance criterion of EN-MVHR837F612R holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVHR837F612R is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "It reads the fields unit 3 (EN-MVHR832WI81B) added, from the merged `main`; the Ops view reaches the operator's shell after `orbit update`, which the pull request says."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: four-seats
    title: "docs/PROGRAM.md names the four point-in-time seats, what each reads and decides, and the proposed ledger reading at the planner seat"
    scope:
      tasks: [DO-MVHR83BVCWY8]
    acceptance:
      - "Every acceptance criterion of DO-MVHR83BVCWY8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "DO-MVHR83BVCWY8 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The seats section describes the boundary session as it is on `main` at the unit's base, including EN-MVI04PCHPZOI's stage-end discovery review if stage 1 landed it, and says which behaviour waits for the runtime the next `orbit update` installs."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: supervisor-permission-mode
    title: "The BATCH supervisor passes a listed --permission-mode, or none"
    scope:
      tasks: [BF-MVHRAIPG6W8N]
    acceptance:
      - "Every acceptance criterion of BF-MVHRAIPG6W8N holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVHRAIPG6W8N is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The unit checks the installed `claude --help` and the permission-modes documentation for the listed equivalent and quotes both in the pull request; the yolo supervisor start is unchanged. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p11-legibility

Stage plan of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): 6 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
