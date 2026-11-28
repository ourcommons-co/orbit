---
plan_version: 1
batch: p12-program-runtime
title: "Program runtime: relative report paths, the boundary-pending reason, stageClean's conflict signal, actuals' first_pass, verify-intake on suite-green, the dynamic-segment surface, the CLI version, then the brief hashes"
engine:
  provider: codex
  model: "gpt-6.1-sol"
  reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-program-runtime/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-program-runtime-unit-{unit}"
  branch: "feat/p12-program-runtime-unit-{unit}"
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
  - id: t-mvi3yb5zds78
    title: "orbit chain program report writes the boundary's absolute worktree path into REPORT.md"
    scope:
      tasks: [T-MVI3YB5ZDS78]
    acceptance:
      - "Every acceptance criterion of T-MVI3YB5ZDS78 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVI3YB5ZDS78 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
      - "Every REPORT.md already committed under batches/ still passes tests/scan.test.mjs unchanged; no committed report is rewritten."
    checks:
      - "node --test tests/program-state.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mviaadd8la9h
    title: "boundary-pending names the trigger that launched the session: handoverReason prefers routed and minted over found"
    scope:
      tasks: [T-MVIAADD8LA9H]
    acceptance:
      - "Every acceptance criterion of T-MVIAADD8LA9H holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVIAADD8LA9H is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/program-boundary.test.mjs tests/program-runtime.test.mjs tests/run.test.mjs"
      - "grep -n 'boundary-pending' docs/PROGRAM.md | grep -q 'routed, minted, found' && node --test tests/operator-docs.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvibo5mm77qi
    title: "stageClean counts a conflict health event, so a stage whose lanes conflicted ends unclean"
    scope:
      tasks: [T-MVIBO5MM77QI]
    acceptance:
      - "Every acceptance criterion of T-MVIBO5MM77QI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVIBO5MM77QI is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/program.test.mjs tests/program-state.test.mjs"
      - "node --test tests/program-state.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mviczo3zwzck
    title: "actualsOf clears first_pass for the unit a test-failure health line was about, not only its restart unit"
    scope:
      tasks: [T-MVICZO3ZWZCK]
    acceptance:
      - "Every acceptance criterion of T-MVICZO3ZWZCK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVICZO3ZWZCK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "ops/backlog_cli.mjs `actualsOf` is read by `done --run --unit` at stage ends; the unit's change keeps `done`'s output for the existing fixtures identical except for the corrected first_pass."
    checks:
      - "node --test tests/program-state.test.mjs tests/backlog-cli.test.mjs"
      - "node --test tests/program-state.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mvg4ofu8mlyq
    title: "verify-intake can confirm a blocks claim on a suite-green criterion"
    scope:
      tasks: [NF-MVG4OFU8MLYQ]
    acceptance:
      - "Every acceptance criterion of NF-MVG4OFU8MLYQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MVG4OFU8MLYQ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/program.test.mjs"
      - "grep -n -i 'suite-green' docs/PROGRAM.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mv5xyklj9ae8
    title: "Let the surfaces grammar name a route module with a dynamic segment"
    scope:
      tasks: [EN-MV5XYKLJ9AE8]
    acceptance:
      - "Every acceptance criterion of EN-MV5XYKLJ9AE8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV5XYKLJ9AE8 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
      - "The grammar change is additive: every surface this program's own file names still parses, and tests/program-check.test.mjs keeps its existing refusals (a `*` or `?` anywhere is still refused)."
    checks:
      - "node --test tests/program-check.test.mjs"
      - "grep -q '\\[id\\]' docs/PROGRAM.md && grep -q '\\[id\\]' chain/briefs/PROGRAM.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mv6ciq5vhrpr
    title: "Record the CLI version on agent-launched"
    scope:
      tasks: [EN-MV6CIQ5VHRPR]
    acceptance:
      - "Every acceptance criterion of EN-MV6CIQ5VHRPR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV6CIQ5VHRPR is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/run.test.mjs"
      - "grep -q 'cli_version' docs/BATCH.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mvixigw4wvg9
    title: "Chain launch records the brief blob hashes on agent-launched and a report groups unit outcomes by brief version"
    scope:
      tasks: [EN-MVIXIGW4WVG9]
    acceptance:
      - "Every acceptance criterion of EN-MVIXIGW4WVG9 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVIXIGW4WVG9 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/chain-launch.test.mjs"
      - "node --test tests/chain-turnaround.test.mjs"
      - "grep -q 'briefs-report' docs/BATCH.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-program-runtime

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `program-runtime`: 8 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
