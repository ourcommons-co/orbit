---
plan_version: 1
batch: p12-ops-docs
title: "Ops docs and small tooling: the mint-task offer, the outside design map's repository, the vared prompts, the unblock queue's answered holds, the memory swap's live refusal, then inbox-add priority"
engine:
  provider: codex
  model: "gpt-6.1-sol"
  reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-ops-docs/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-ops-docs-unit-{unit}"
  branch: "feat/p12-ops-docs-unit-{unit}"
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
  - id: do-mv4dwzqne2im
    title: "Stop the docs offering /mint-task and a Codex mint-task skill, which do not exist"
    scope:
      tasks: [DO-MV4DWZQNE2IM]
    acceptance:
      - "Every acceptance criterion of DO-MV4DWZQNE2IM holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "DO-MV4DWZQNE2IM is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "! git grep -n -e '/mint-task' -e 'mint-task skill' -- docs chain plugin ops templates README.md"
      - "grep -q 'mintBrief' docs/CONFIG.md && git grep -q -e 'wt mint' -- ops && git grep -q 'MINT' -- ops/ops_menu.zsh"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: do-mv8pxakbyik7
    title: "Document keeping an outside design map as its own git repository, cloned and pointed at on each machine"
    scope:
      tasks: [DO-MV8PXAKBYIK7]
    acceptance:
      - "Every acceptance criterion of DO-MV8PXAKBYIK7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "DO-MV8PXAKBYIK7 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "grep -q 'its own git repository' docs/DESIGN-MAP.md && grep -q 'design-map lint' docs/DESIGN-MAP.md && grep -q \"lint\" ops/design_map.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: ch-mv9lq8jdtx5f
    title: "The Ops shell layer's other vared prompts ask through _ops_vared"
    scope:
      tasks: [CH-MV9LQ8JDTX5F]
    acceptance:
      - "Every acceptance criterion of CH-MV9LQ8JDTX5F holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MV9LQ8JDTX5F is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "test $(grep -cE '^ *vared ' ops/agents.zsh ops/ops_menu.zsh ops/backlog.zsh ops/einstein.zsh | awk -F: '{s+=$2} END {print s}') -eq 1"
      - "node --test tests/ops-backlog.test.mjs tests/ops-tooling.test.mjs tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mv53ffuf5l20
    title: "Unblock queue: mark holds already answered and unchanged, so /unblock stops re-asking them"
    scope:
      tasks: [EN-MV53FFUF5L20]
    acceptance:
      - "Every acceptance criterion of EN-MV53FFUF5L20 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV53FFUF5L20 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
    checks:
      - "node --test tests/unblock.test.mjs"
      - "grep -q 'answered' plugin/commands/unblock.md && node --test tests/unblock.test.mjs"
      - "grep -rq 'answered:' docs && grep -q 'answered:' plugin/commands/unblock.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mv8px6zorv5o
    title: "Refuse a memory swap while a program lane or dispatched agent is live, with a typed live override"
    scope:
      tasks: [EN-MV8PX6ZORV5O]
    acceptance:
      - "Every acceptance criterion of EN-MV8PX6ZORV5O holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV8PX6ZORV5O is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The live-ness facts come from ops/agent_holds.mjs and the program and run state readers as they are; chain/run.mjs is read, not changed, by this unit."
    checks:
      - "node --test tests/memory-swap.test.mjs tests/ops-memory-view.test.mjs"
      - "grep -q 'quiet point' docs/MEMORY.md && grep -q 'quiet point' docs/OPS-MENU.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mv8px9in6rzi
    title: "Let memory inbox-add carry a priority that orders rows under the index cap at consolidation"
    scope:
      tasks: [EN-MV8PX9IN6RZI]
    acceptance:
      - "Every acceptance criterion of EN-MV8PX9IN6RZI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MV8PX9IN6RZI is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "node --test tests/memory-inbox-add.test.mjs tests/memory-index-lint.test.mjs tests/memory-workflow-contract.test.mjs tests/ops-memory-view.test.mjs"
      - "grep -q -- '--priority' docs/MEMORY.md && grep -q 'retention' docs/MEMORY.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-ops-docs

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `ops-docs`: 6 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
