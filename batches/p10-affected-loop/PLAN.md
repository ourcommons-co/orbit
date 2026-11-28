---
plan_version: 1
batch: p10-affected-loop
title: "The affected-test loop's gaps and the ops-ui fixture's isolation: the launch wrapper's rows, the docs test's rows and guard, docs selection, three ops-ui fixture fixes, then the merge-friendly extra map"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p10-affected-loop/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p10-affected-loop-unit-{unit}"
  branch: "feat/p10-affected-loop-unit-{unit}"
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
  - id: launch-wrapper-rows
    title: "orbit test affected selects the run and readiness tests that execute chain/launch.mjs"
    scope:
      tasks: [BF-MVHQWA9652XJ]
    acceptance:
      - "Every acceptance criterion of BF-MVHQWA9652XJ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVHQWA9652XJ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The rows are added to tests/fixtures/review-coverage-extra.json in its current form (one JSON object whose value is a test path or a list of them), the file the installed copy's `orbit test affected` (ops/test_affected.mjs at cc922c5) reads from the worktree, so the selection is live for the stage's later units; nothing under ops/ changes. The new form is unit 7's."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: docs-test-rows-and-guard
    title: "The runtime files tests/operator-docs.test.mjs reads or imports select it, and a guard refuses an unrecorded one"
    scope:
      tasks: [T-MVHB6MHIH3OW]
    acceptance:
      - "Every acceptance criterion of T-MVHB6MHIH3OW holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVHB6MHIH3OW is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The rows are added to tests/fixtures/review-coverage-extra.json in its current form, as unit 1's line says, so the installed copy's reader selects tests/operator-docs.test.mjs for those files from this unit's merge on; the guard lives in tests/operator-docs.test.mjs beside its claim-check attribution test. Runtime files only: docs/** paths the docs test reads are unit 3's (BF-MVHPZWXCYKXP), and the unit says so in the pull request if it finds them cheap and leaves them anyway."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: docs-selection
    title: "A docs/** or brief-text change selects the suite tests that assert that text"
    scope:
      tasks: [BF-MVHPZWXCYKXP]
    acceptance:
      - "Every acceptance criterion of BF-MVHPZWXCYKXP holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVHPZWXCYKXP is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Of the task's two forms (a map row per asserted doc in tests/fixtures/review-coverage-extra.json, or a rule in ops/test_affected.mjs), rows the installed copy's reader already reads are preferred, because they select in-stage. If the unit also changes ops/test_affected.mjs, the pull request body's first paragraph says which part of the docs selection is live in-stage from the rows and which part waits for the operator's `orbit update`, so the stage report can name the update point. The chain/briefs/*.md rows are checked against the tests that assert their text, as the task says."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: pty-teardown-eperm
    title: "The PTY teardown probe treats EPERM on a reused PID as absence"
    scope:
      tasks: [BF-MVGE7RU9ONX8]
    acceptance:
      - "Every acceptance criterion of BF-MVGE7RU9ONX8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVGE7RU9ONX8 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is confined to tests/ops-ui.test.mjs (the fixture's probe), so the standing decision's ops-ui rerun rule does not apply to this unit: an ops-ui red on CI is a fix round or follows the agent brief, and the pull request says which."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: zsh-runs-tracked
    title: "Every zsh a zshFixture test spawns is ended at teardown, including the two outside fx.run"
    scope:
      tasks: [BF-MVHDYJIS5B1X]
    acceptance:
      - "Every acceptance criterion of BF-MVHDYJIS5B1X holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVHDYJIS5B1X is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is confined to tests/ops-ui.test.mjs (the fixture and its two call sites), so the standing decision's ops-ui rerun rule does not apply to this unit: an ops-ui red on CI is a fix round or follows the agent brief, and the pull request says which. Unit 4's probe change is in the base this unit starts from."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: stubs-survive-resource
    title: "zshFixture's stubs hold across ops re-sourcing agents.zsh, so no real claude agents --json runs in tests"
    scope:
      tasks: [BF-MVHDYJN6V8F4]
    acceptance:
      - "Every acceptance criterion of BF-MVHDYJN6V8F4 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVHDYJN6V8F4 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The task's AC1 uses a fake `claude` on the fixture's PATH as the detector (it logs its argv, and no `agents --json` call may be logged), so the fake binary is not the fix: the stubs must stay in force across `ops` re-sourcing ops/agents.zsh. The two shapes the task names for that (a fixture hook ops/agents.zsh sources after it loads, named by an environment variable; or a test variable under which ops/ops_menu.zsh skips the re-source) each edit one zsh file, both inside the lane's surfaces; the unit runs `zsh -n` on the file it edits and says in the pull request which shape it took and why, and the hook or variable is inert outside tests."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: extra-map-merge-friendly
    title: "The coverage map's extra rows take a form concurrent pull requests can add to without conflict, which the installed reader still reads"
    scope:
      tasks: [CH-MVHVEQ9A9D2D]
    acceptance:
      - "Every acceptance criterion of CH-MVHVEQ9A9D2D holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVHVEQ9A9D2D is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The installed copy's reader keeps selecting the extra rows from the merged tree: the form the unit chooses is one that ops/test_affected.mjs at cc922c5 reads unchanged (a single JSON object at tests/fixtures/review-coverage-extra.json, whatever its layout), or the unit keeps that file as a reader-compatible artefact of the new form (generated or a union, checked by a test), so no window opens between this merge and the operator's `orbit update` in which a dispatched unit selects fewer tests. The unit proves it from its worktree with the installed `orbit test affected` on a scratch change to a path that has an extra row, and the pull request body's first paragraph quotes that selection. A form the installed reader cannot read is outside the unit's choice; if the task's AC1 and AC2 cannot both be met inside that constraint, the unit routes CH-MVHVEQ9A9D2D as product with the two shapes it tried rather than landing either. This unit runs last so units 1 to 3's rows are in the base it carries over."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p10-affected-loop

The one stage of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md). Seven units, one task each, on Claude
`claude-opus-5-5[1m]` with `agent_minutes` 60, one after another. Each unit runs `orbit test affected` and the
listed files, the plan's checks below, and its task's non-suite checks; the pull request's `ci-ok` run on the
final head is its suite-green evidence, and no unit runs the local full suite (EN-MV9GSKJYWB8L). The checks keep
the fast guards (scan, review inventory, backlog lint) and add the test file each unit's change selects. Handover
stays at 60%, the standing grant's cap.

**Order.** The installed copy's `orbit test affected` reads the coverage maps from each unit's worktree but its
own code from the installed copy, which is why the extra map's new form is last and must stay readable:

1. BF-MVHQWA9652XJ adds rows for chain/launch.mjs's run and readiness execution tests. Rows only, current form.
2. T-MVHB6MHIH3OW adds rows for the runtime files tests/operator-docs.test.mjs reads or imports, and a guard that
   refuses an unrecorded one. Rows only, current form; runtime files only.
3. BF-MVHPZWXCYKXP makes a docs/** or brief-text change select the tests that assert that text. Rows preferred;
   a reader change is allowed if the pull request says what waits for `orbit update`.
4. BF-MVGE7RU9ONX8, 5. BF-MVHDYJIS5B1X, 6. BF-MVHDYJN6V8F4: three fixes in tests/ops-ui.test.mjs's zshFixture
   and PTY-teardown probe, the isolation holes BF-MVHBIAXJUL0X's landing (#490) and the managing session's local
   suite found. They share the file, so they are serial, probe first (a one-line change), then the two tracking
   fixes. Unit 6's fix edits one of ops/agents.zsh or ops/ops_menu.zsh beside the test.
7. CH-MVHVEQ9A9D2D moves the extra rows to a merge-friendly form the installed reader still reads, carrying units
   1 to 3's rows with it.

**Strictly one unit at a time.** No unit has `scope.paths`, so the queued-handover gate falls back to the lane's
surfaces, and every pull request touches `backlog/` and `tests/` inside them: each successor waits for its
predecessor's merge. Units 1 to 3 and 7 edit tests/fixtures/review-coverage-extra.json, units 4 to 6 edit
tests/ops-ui.test.mjs.

**No configuration freeze, and no CI configuration change.** No unit edits `.github/**` or
tests/helpers/ci-shard.mjs. `.github/**` is outside the lane's surfaces, so a touch shows as
`surface-check.outside`; tests/helpers/ci-shard.mjs is inside `tests/**`, so the stage-end session checks every
unit's `gh pr diff --name-only` for it by name (the program file's stage report says so). BF-MVFC51L7AQ49, whose
suggested fix edits the workflow, is left out for that reason, and BF-MVHE11ZMV1D6 because #523 changed the
collector under it (the program file says both).

**What each unit records.** Its pull request body's "CI attempts" list, and for units 3 and 7 the first
paragraph's statement of what the installed copy's reader selects. The stage-end session reads per-job timings
and the collector's table from GitHub, so no unit spends a commit on them.

**BF-MVFC51PRDC2J or BF-MVHBIAXJUL0X on CI** (standing decision 1 of the program file). If a unit's CI attempt
fails only on ops-backlog `view writes nothing`, or only on ops-ui's zshFixture teardown `ENOTEMPTY` on macOS, and
the unit's diff leaves that file alone, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists
the rerun under "CI attempts" as a flaky retry, and writes the run, the job and the path the assertion printed in
the pull request body. The stage-end session appends those notes to the task in its own pull request. The rerun is
not one of the two CI fix rounds. Units 4 to 6 change tests/ops-ui.test.mjs, so the ops-ui half of the rule never
applies to them. Any other red, on CI or in a targeted test, follows the agent brief.
