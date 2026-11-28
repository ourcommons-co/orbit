---
plan_version: 1
batch: p12-bf-seedling
title: "Seedling and backlog-CLI bug fixes: the live seedling's worktree, the home-relative note path, the Markdown-only deny, the brief's landing text, then signal-safe locks"
engine:
  provider: codex
  model: "gpt-6.1-sol"
  reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-bf-seedling/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-bf-seedling-unit-{unit}"
  branch: "feat/p12-bf-seedling-unit-{unit}"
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
  - id: bf-mv66myoab4xk
    title: "A live seedling loses its untouched backlog worktree to another process's wt clean before it mints anything"
    scope:
      tasks: [BF-MV66MYOAB4XK]
    acceptance:
      - "Every acceptance criterion of BF-MV66MYOAB4XK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV66MYOAB4XK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "Fix on the clean-up side (keep while live), as the task's agent decision says; re-cutting on first mint is not required here."
    checks:
      - "node --test tests/ops-brainstorm.test.mjs"
      - "zsh -n ops/agents.zsh"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv66qpsc224t
    title: "A seedling mint on Orbit's own backlog writes the idea note's absolute home path into origin, which the scan refuses"
    scope:
      tasks: [BF-MV66QPSC224T]
    acceptance:
      - "Every acceptance criterion of BF-MV66QPSC224T holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV66QPSC224T is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "`~` for the home folder, as the task's agent decision says. The operator's 2026-10-15 freeze on plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs and .github/workflows/test.yml was for other agents' pull requests then open, all merged since (BF-MV8UWCMR0QBK's 2026-10-15 note records the lift for ops/brainstorm_brief.mjs); this program reads the freeze as lifted for the same reason, and a unit that edits one of those files says so in its pull request's first paragraph."
    checks:
      - "node --test tests/brainstorm-brief.test.mjs"
      - "grep -q 'home-relative' docs/CONFIG.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv8rzejad9hu
    title: "A Claude seedling cannot mint or change status in its backlog worktree: the Markdown-only deny refuses the backlog CLI's temp folder and status lock"
    scope:
      tasks: [BF-MV8RZEJAD9HU]
    acceptance:
      - "Every acceptance criterion of BF-MV8RZEJAD9HU holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV8RZEJAD9HU is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The fix keeps a seedling unable to leave a non-Markdown file in the backlog folder, as AC1's last sentence says; where the exception lives (deny patterns, scratch names or scratch paths outside the folder) is the implementer's, recorded in the task body."
    checks:
      - "node --test tests/ops-brainstorm.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv8uwcmr0qbk
    title: "The brainstorm brief tells the operator to land the backlog worktree by hand, though the host lands it when the seedling exits"
    scope:
      tasks: [BF-MV8UWCMR0QBK]
    acceptance:
      - "Every acceptance criterion of BF-MV8UWCMR0QBK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV8UWCMR0QBK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "NF-MV8UWCMR8ZO6 landed in #594 (merge 82fdc1e, 2026-10-23), so the host lands a seedling's backlog worktree on exit and the brief's \"land it by hand\" text is wrong today. The operator's 2026-10-15 freeze on plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs and .github/workflows/test.yml was for other agents' pull requests then open, all merged since (BF-MV8UWCMR0QBK's 2026-10-15 note records the lift for ops/brainstorm_brief.mjs); this program reads the freeze as lifted for the same reason, and a unit that edits one of those files says so in its pull request's first paragraph."
    checks:
      - "node --test tests/brainstorm-brief.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvgk7cxmim66
    title: "Release mkdir state locks on SIGINT/SIGTERM/SIGHUP in the other CLI writers (activity log rotate, backlog status writes)"
    scope:
      tasks: [BF-MVGK7CXMIM66]
    acceptance:
      - "Every acceptance criterion of BF-MVGK7CXMIM66 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVGK7CXMIM66 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Check each CLI entry for an existing signal listener before changing it (chain/run.mjs has one), and keep `withLock`'s refusal to steal a possibly live lock, as the task says."
    checks:
      - "node --test tests/activity-safety.test.mjs tests/ops-backlog.test.mjs tests/state-safety.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-bf-seedling

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `bf-seedling-chain`: 5 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
