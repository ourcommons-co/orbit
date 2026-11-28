---
plan_version: 1
batch: p12-bf-chain
title: "Chain and plugin bug fixes: Codex capacity as a transient block, base-verdict's repository, the backlog-only CI path's doc-cited tasks, the CI evidence collector's republication rule, then the memory guard's heredoc"
engine:
  provider: codex
  model: "gpt-6.1-sol"
  reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-bf-chain/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-bf-chain-unit-{unit}"
  branch: "feat/p12-bf-chain-unit-{unit}"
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
  - id: bf-mv6efcunns40
    title: "Treat a Codex model-at-capacity failure as a transient vendor block, not a crash"
    scope:
      tasks: [BF-MV6EFCUNNS40]
    acceptance:
      - "Every acceptance criterion of BF-MV6EFCUNNS40 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV6EFCUNNS40 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
      - "docs/PROGRAM.md section 10's health table gains the new code with a bounded wait-and-retry, never `route` with `hold`, as AC2 says; tests/program-spec.test.mjs and tests/operator-docs.test.mjs run whenever docs/PROGRAM.md is edited."
    checks:
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvg370i0iz3d
    title: "base-verdict's configured-base reader prefers an inherited CHAIN_REPO_ROOT over the repository it is given"
    scope:
      tasks: [BF-MVG370I0IZ3D]
    acceptance:
      - "Every acceptance criterion of BF-MVG370I0IZ3D holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVG370I0IZ3D is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "List sibling `process.env.CHAIN_REPO_ROOT ||` reads as found work, as the task says; this unit changes `configuredBase`'s order only after reading the CLI entry and the run gate's base check."
    checks:
      - "env CHAIN_REPO_ROOT=/ node --test --test-name-pattern='configured integration branch' tests/base-verdict.test.mjs"
      - "node --test tests/base-verdict.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvfc51l7aq49
    title: "Two tests check task files whose ids come from docs, which a backlog-only change can break"
    scope:
      tasks: [BF-MVFC51L7AQ49]
    acceptance:
      - "Every acceptance criterion of BF-MVFC51L7AQ49 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVFC51L7AQ49 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "This unit is the one place this program edits `.github/workflows/test.yml` (the backlog job runs the doc-to-task integrity tests from one list defined in chain/base-verdict.mjs), so the program's \"no CI configuration change\" rule exempts it; the pull request's first paragraph names the workflow change and the list. The operator's 2026-10-15 freeze on plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs and .github/workflows/test.yml was for other agents' pull requests then open, all merged since (BF-MV8UWCMR0QBK's 2026-10-15 note records the lift for ops/brainstorm_brief.mjs); this program reads the freeze as lifted for the same reason, and a unit that edits one of those files says so in its pull request's first paragraph."
    checks:
      - "node --test tests/ci-workflow.test.mjs tests/base-verdict.test.mjs tests/program-spec.test.mjs tests/program-pm-practice.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvhe11zmv1d6
    title: "The CI evidence collector calls a backlog-content failure fixed by a backlog edit a flaky red by republication"
    scope:
      tasks: [BF-MVHE11ZMV1D6]
    acceptance:
      - "Every acceptance criterion of BF-MVHE11ZMV1D6 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVHE11ZMV1D6 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The premise is settled by this program's planning session (the task's 2026-10-23 agent decision): AC1 is stated against #523's collector, the adds-only rule narrows the unverified class and never upgrades an unverified republication to a counted flaky red. The unit does not reopen the choice, and its pull request's closure evidence says that #523 already stopped counting unstated republications as flakes and that this change is the classification refinement."
    checks:
      - "node --test tests/ci-evidence.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv9k2jo7rygx
    title: "memory-index-guard blocks a Bash heredoc that writes Orbit's own test source naming the index under a fake memory path"
    scope:
      tasks: [BF-MV9K2JO7RYGX]
    acceptance:
      - "Every acceptance criterion of BF-MV9K2JO7RYGX holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV9K2JO7RYGX is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is a Claude plugin hook: it reaches sessions only after the operator's next `orbit update` (and new sessions after it). The pull request's first paragraph says so."
      - "The fix stays fail-open and conservative, as the task says: only a single redirect of a quoted heredoc onto a non-index path is read as text; anything else keeps the current matching. `npm run test:memory-guard` is AC1's check and runs locally."
    checks:
      - "npm run test:memory-guard"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-bf-chain

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `bf-seedling-chain`: 5 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
