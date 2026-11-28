---
plan_version: 1
batch: p12-briefs-tooling
title: "The tooling every later unit reads live: the backlog CLI, the session log, the briefs and the templates, one unit at a time"
engine:
  provider: codex
  model: "gpt-6.1-sol"
  reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-briefs-tooling/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-briefs-tooling-unit-{unit}"
  branch: "feat/p12-briefs-tooling-unit-{unit}"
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
  - id: en-mvixigrmylht
    title: "Backlog lint can run each non-suite criterion check before the work exists and warn when it already passes"
    scope:
      tasks: [EN-MVIXIGRMYLHT]
    acceptance:
      - "Every acceptance criterion of EN-MVIXIGRMYLHT holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVIXIGRMYLHT is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The strength check is opt-in or advisory as the task's criteria say: `lint` with no flag keeps its current output and exit code for every task under backlog/."
    checks:
      - "node --test tests/backlog-lint.test.mjs"
      - "grep -q 'run-checks' docs/CONFIG.md && grep -q 'run-checks' plugin/skills/orbit-mint/SKILL.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mv3xvrcs9h9h
    title: "Reduce Git subprocess overhead across tasks in the actuals report"
    scope:
      tasks: [EN-MV3XVRCS9H9H]
    acceptance:
      - "Every acceptance criterion of EN-MV3XVRCS9H9H holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV3XVRCS9H9H is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The actuals report's semantics are unchanged: the existing tests/backlog-cli.test.mjs actuals cases pass unchanged and the pull request names the measured before and after times on the archived tasks."
    checks:
      - "node --test tests/backlog-cli.test.mjs"
      - "grep -q 'backlog_cli.mjs actuals' docs/CONFIG.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mv6ciqjhurds
    title: "Record Codex token usage in the session log from the rollout, as tokens never dollars, so the roll-up stops reading every Codex session as no-usage"
    scope:
      tasks: [EN-MV6CIQJHURDS]
    acceptance:
      - "Every acceptance criterion of EN-MV6CIQJHURDS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV6CIQJHURDS is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "codex/orbit-notify.sh is a sh file: `shellcheck -S warning` on it. Tokens, never dollars, as the task says."
    checks:
      - "node --test tests/codex-notify.test.mjs"
      - "node --test tests/session-rollup.test.mjs"
      - "grep -q 'rollout' docs/OPS-MENU.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: do-mvfy8eb7vjzi
    title: "Tell every agent not to cd into or git -C another worktree, and that dispatch is the operator's"
    scope:
      tasks: [DO-MVFY8EB7VJZI]
    acceptance:
      - "Every acceptance criterion of DO-MVFY8EB7VJZI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "DO-MVFY8EB7VJZI is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Every brief this unit edits is read live by the next unit of this lane and every later stage; the text is additive and names no project, person or home folder (tests/scan.test.mjs)."
    checks:
      - "node --test tests/autonomy.test.mjs tests/ops-tooling.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvibo5udcng2
    title: "base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree"
    scope:
      tasks: [T-MVIBO5UDCNG2]
    acceptance:
      - "Every acceptance criterion of T-MVIBO5UDCNG2 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVIBO5UDCNG2 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
      - "chain/briefs/AGENT.md's one-shell start is the reader of the verdict; the fix makes the status and the exit code agree in chain/base-verdict.mjs and leaves the brief's rule as it is unless the task says otherwise."
    checks:
      - "node --test tests/base-verdict.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mvixign5e16s
    title: "Agent brief's CI failure path reproduces locally first, tags the fix-round layer, routes a premise diagnosis and stops a repeated diagnosis"
    scope:
      tasks: [EN-MVIXIGN5E16S]
    acceptance:
      - "Every acceptance criterion of EN-MVIXIGN5E16S holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVIXIGN5E16S is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "chain/briefs/AGENT.md is read live by every later unit: the failure path stays within yolo rule 4's two fix rounds, and tests/batch-briefs.test.mjs pins the new text."
    checks:
      - "grep -q 'fix round (code|test|env|premise)' chain/briefs/AGENT.md && grep -q 'diagnosis' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs"
      - "grep -q 'premise' docs/BATCH.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mvixigittprc
    title: "Feature template and unit brief carry the red-commit rule, a failure-mode test, assertions through the named surface and one named test per rule"
    scope:
      tasks: [EN-MVIXIGITTPRC]
    acceptance:
      - "Every acceptance criterion of EN-MVIXIGITTPRC holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVIXIGITTPRC is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "templates/kinds/feature.md and chain/briefs/BACKLOG-UNIT.md are read live by every later unit and by the planning brief's mints: the new rules are additive, and tests/batch-briefs.test.mjs and tests/operator-docs.test.mjs pin them."
    checks:
      - "grep -q 'happy path' templates/kinds/feature.md && grep -q 'process boundary' templates/kinds/feature.md && grep -q 'one named test' templates/kinds/feature.md"
      - "grep -q 'failing output' chain/briefs/BACKLOG-UNIT.md && grep -q 'files not to change' chain/briefs/BACKLOG-UNIT.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-briefs-tooling

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `briefs-tooling`: 7 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
