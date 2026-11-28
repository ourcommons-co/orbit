---
plan_version: 1
batch: p12-affected-loop
title: "The affected-test loop's next gaps: headroom for a registry row, batch-briefs for the grant, the docs walk, the R16 guard, the extra-map readers, static-safety for a new file, and the launcher's tests"
engine:
  provider: codex
  model: "gpt-6.1-sol"
  reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-affected-loop/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-affected-loop-unit-{unit}"
  branch: "feat/p12-affected-loop-unit-{unit}"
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
  - id: bf-mviv6walsd7e
    title: "orbit test affected misses tests/headroom.test.mjs for a model row added to chain/harnesses.mjs"
    scope:
      tasks: [BF-MVIV6WALSD7E]
    acceptance:
      - "Every acceptance criterion of BF-MVIV6WALSD7E holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVIV6WALSD7E is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "A row or a reader rule in ops/test_affected.mjs or the extra map, whichever the fix needs; the pull request says which, and whether it acts from the unit's merge (a row read from each worktree by the installed reader) or only after the next `orbit update` (a reader rule)."
    checks:
      - "node --test tests/ops-test-affected.test.mjs tests/headroom.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvk4ji81658d
    title: "orbit test affected misses tests/batch-briefs.test.mjs for a change to the program grant or .orbit/config.json"
    scope:
      tasks: [BF-MVK4JI81658D]
    acceptance:
      - "Every acceptance criterion of BF-MVK4JI81658D holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVK4JI81658D is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Fix the mapping rather than run batch-briefs on every change, as the task's agent decision says; the same row-or-rule statement in the pull request as the unit before."
    checks:
      - "node --test tests/test-affected.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvi0vh8pmw1s
    title: "orbit test affected misses tests/operator-docs.test.mjs for a doc its docs/ link walk reads"
    scope:
      tasks: [T-MVI0VH8PMW1S]
    acceptance:
      - "Every acceptance criterion of T-MVI0VH8PMW1S holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVI0VH8PMW1S is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "A reader rule or a config-named docs test, as the task says, not a row per walked doc; the pull request says whether it acts after the next `orbit update`."
    checks:
      - "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvi0vhgsixun
    title: "orbit test affected misses tests/review-inventory.test.mjs for a test-file change its R16 doc guard checks"
    scope:
      tasks: [T-MVI0VHGSIXUN]
    acceptance:
      - "Every acceptance criterion of T-MVI0VHGSIXUN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVI0VHGSIXUN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvi3jwqz7fet
    title: "orbit test affected misses the extra-map readers for a new file in tests/fixtures/review-coverage-extra/"
    scope:
      tasks: [T-MVI3JWQZ7FET]
    acceptance:
      - "Every acceptance criterion of T-MVI3JWQZ7FET holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVI3JWQZ7FET is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "A reader rule for the directory, as the task says."
    checks:
      - "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvih59caztx8
    title: "orbit test affected selects tests/static-safety.test.mjs for an added runtime file"
    scope:
      tasks: [T-MVIH59CAZTX8]
    acceptance:
      - "Every acceptance criterion of T-MVIH59CAZTX8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVIH59CAZTX8 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "node --test tests/ops-test-affected.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvihggwjv3ov
    title: "orbit test affected misses launcher execution tests for chain/launch.mjs"
    scope:
      tasks: [T-MVIHGGWJV3OV]
    acceptance:
      - "Every acceptance criterion of T-MVIHGGWJV3OV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVIHGGWJV3OV is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-affected-loop

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `affected-fixtures`: 7 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
