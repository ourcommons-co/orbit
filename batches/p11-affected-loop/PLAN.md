---
plan_version: 1
batch: p11-affected-loop
title: "The affected-test loop's next gaps: launch-lock's executors, the docs test's text and walk readers, the jev guard, then the worktree claim for the one-shell start"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p11-affected-loop/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p11-affected-loop-unit-{unit}"
  branch: "feat/p11-affected-loop-unit-{unit}"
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
  - id: launch-lock-rows
    title: "orbit test affected selects the tests that execute plugin/lib/launch-lock.mjs through chain/launch.mjs"
    scope:
      tasks: [T-MVHYZZDWNKQQ]
    acceptance:
      - "Every acceptance criterion of T-MVHYZZDWNKQQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVHYZZDWNKQQ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The rows go in tests/fixtures/review-coverage-extra.json in the form `main` holds at the unit's base (program 2026-10-21-2's unit 7, CH-MVHVEQ9A9D2D, may have changed it), the form the installed copy's `orbit test affected` reads after the operator's update before this program; the unit proves its rows with `orbit test affected` from its worktree and names the selection in the pull request. A rule in ops/test_affected.mjs is used only where a row cannot express the selection, and the pull request then says that part waits for the next `orbit update`."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: docs-test-walk-rows
    title: "orbit test affected selects tests/operator-docs.test.mjs for a chain module its readdirSync walk reads"
    scope:
      tasks: [T-MVHZZW3LYFCV]
    acceptance:
      - "Every acceptance criterion of T-MVHZZW3LYFCV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVHZZW3LYFCV is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The rows go in tests/fixtures/review-coverage-extra.json in the form `main` holds at the unit's base (program 2026-10-21-2's unit 7, CH-MVHVEQ9A9D2D, may have changed it), the form the installed copy's `orbit test affected` reads after the operator's update before this program; the unit proves its rows with `orbit test affected` from its worktree and names the selection in the pull request. A rule in ops/test_affected.mjs is used only where a row cannot express the selection, and the pull request then says that part waits for the next `orbit update`."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: docs-test-text-rows
    title: "orbit test affected selects tests/operator-docs.test.mjs for a change to a test file whose text it asserts"
    scope:
      tasks: [T-MVHZZVVCI9F5]
    acceptance:
      - "Every acceptance criterion of T-MVHZZVVCI9F5 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVHZZVVCI9F5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The rows go in tests/fixtures/review-coverage-extra.json in the form `main` holds at the unit's base (program 2026-10-21-2's unit 7, CH-MVHVEQ9A9D2D, may have changed it), the form the installed copy's `orbit test affected` reads after the operator's update before this program; the unit proves its rows with `orbit test affected` from its worktree and names the selection in the pull request. A rule in ops/test_affected.mjs is used only where a row cannot express the selection, and the pull request then says that part waits for the next `orbit update`."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: jev-guard-rows
    title: "orbit test affected selects tests/jev-retrieval.test.mjs for a change that names the jev experiment"
    scope:
      tasks: [T-MVHZZWJZPAE1]
    acceptance:
      - "Every acceptance criterion of T-MVHZZWJZPAE1 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVHZZWJZPAE1 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The task's trigger is the changed text, not the changed path, so a path row cannot express it: the selection is a content rule in ops/test_affected.mjs with the pattern shared with or pinned against tests/jev-retrieval.test.mjs, as the task says. It acts for unit agents only after the next `orbit update`; the pull request's first paragraph says so, and its tests prove the rule from the worktree's own reader."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: one-shell-claim
    title: "worktree-claim locks the worktree AGENT.md's one-shell start creates"
    scope:
      tasks: [T-MVHZZWBQU840]
    acceptance:
      - "Every acceptance criterion of T-MVHZZWBQU840 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVHZZWBQU840 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The hook reaches sessions only through the plugin the operator's `orbit update` refreshes, so this program's units still enter their worktree with EnterWorktree (path) as the cursor says; the pull request says so. If the fix changes chain/briefs/AGENT.md, which every later unit reads live, the change only adds what the new hook needs and removes no step a unit on the older plugin still relies on."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p11-affected-loop

Stage plan of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): 5 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
