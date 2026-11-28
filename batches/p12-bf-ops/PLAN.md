---
plan_version: 1
batch: p12-bf-ops
title: "Ops-layer bug fixes, in order from the smallest shared surface to the largest"
engine:
  provider: codex
  model: "gpt-6.1-sol"
  reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-bf-ops/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-bf-ops-unit-{unit}"
  branch: "feat/p12-bf-ops-unit-{unit}"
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
  - id: bf-mv60oawalz9t
    title: "ops/style.mjs colours output piped to a file or a process unless NO_COLOR is set"
    scope:
      tasks: [BF-MV60OAWALZ9T]
    acceptance:
      - "Every acceptance criterion of BF-MV60OAWALZ9T holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV60OAWALZ9T is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "BF-MV4W0O4DCB86 and BF-MV5ALKJGR946, which the task body names as fixtures to land after, are DONE; the unit re-reads tests/ops-ui.test.mjs and tests/ops-tooling.test.mjs for any fixture that still relies on escapes under a piped stdout and makes it select colour explicitly, as AC2 says."
    checks:
      - "env -u NO_COLOR -u FORCE_COLOR node --input-type=module -e \"import('./ops/style.mjs').then(m => process.stdout.write(m.roles.ok + m.reset))\" | od -An -c | grep -qv 033 && node --test tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv9k6ki91djr
    title: "MINT's description prompt names only alt-enter for a new line, which a terminal without Option-as-Alt cannot send"
    scope:
      tasks: [BF-MV9K6KI91DJR]
    acceptance:
      - "Every acceptance criterion of BF-MV9K6KI91DJR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV9K6KI91DJR is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv5wc82kxamk
    title: "Keep the PROGRAMS pane's scroll position across its refresh"
    scope:
      tasks: [BF-MV5WC82KXAMK]
    acceptance:
      - "Every acceptance criterion of BF-MV5WC82KXAMK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV5WC82KXAMK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The refresh task the body names (the view reloads only when the program or its runs changed) is DONE (BF-MVHR4ZHST9PG and its siblings); this unit keeps the offset across the refreshes that remain, as the body says."
    checks:
      - "node --test tests/ops-program-watch.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvgbtj7mx432
    title: "Isolate remaining Ops view producers from fzf terminal modes"
    scope:
      tasks: [BF-MVGBTJ7MX432]
    acceptance:
      - "Every acceptance criterion of BF-MVGBTJ7MX432 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVGBTJ7MX432 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "Survey the TOKENS, LOAD, PROGRAMS and MERGE QUEUE producers before choosing caller fixes, as the task says; the shared fzf helper and the already isolated producers are not rewritten."
    checks:
      - "node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv5a62u4np7v
    title: "Reload Ops helper facts when an explicit repository differs from inherited ORBIT_MAIN"
    scope:
      tasks: [BF-MV5A62U4NP7V]
    acceptance:
      - "Every acceptance criterion of BF-MV5A62U4NP7V holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV5A62U4NP7V is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
    checks:
      - "node --test tests/review-chain.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv8px8d3pz8w
    title: "REFRESH closes or unblocks a task that a live agent, worktree or run holds, so its unit's pull request conflicts"
    scope:
      tasks: [BF-MV8PX8D3PZ8W]
    acceptance:
      - "Every acceptance criterion of BF-MV8PX8D3PZ8W holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV8PX8D3PZ8W is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Reuse the live records the BACKLOG view already computes (`_backlog_live`'s WT, AGENT and HOLD records and batch_claims.mjs), as the operator's 2026-10-15 decision in the body says; no new probe."
    checks:
      - "node --test tests/backlog-refresh.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv8r7pvw9e7u
    title: "Isolate malformed Einstein runs so healthy proposals remain readable and qualifiable"
    scope:
      tasks: [BF-MV8R7PVW9E7U]
    acceptance:
      - "Every acceptance criterion of BF-MV8R7PVW9E7U holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV8R7PVW9E7U is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "AC5's check uses `rg`; if `rg` is absent on the unit's machine the agent runs the equivalent `grep -q` checks and says so in the pull request, and leaves the criterion's check text as the task wrote it."
    checks:
      - "node --test tests/ops-einstein.test.mjs"
      - "node --test tests/ops-einstein.test.mjs tests/einstein-schedule.test.mjs"
      - "node --test tests/ops-einstein.test.mjs tests/einstein-schedule.test.mjs tests/einstein-brief.test.mjs"
      - "rg -q 'INVALID' docs/OPS-MENU.md && rg -q 'ops-einstein.test.mjs' docs/OPS-MENU.md && rg -q 'one backpressure item' docs/EINSTEIN.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvfy8eg09gcy
    title: "The hold scan counts a read-only git -C (status, log, show, diff) as working in that worktree"
    scope:
      tasks: [BF-MVFY8EG09GCY]
    acceptance:
      - "Every acceptance criterion of BF-MVFY8EG09GCY holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVFY8EG09GCY is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Fail closed: an explicit allow-list of read-only git subcommands with no write flags, as the task says; `cd <path> && <anything>` still holds. The dispatch guard and `wt clean` read the same holds."
    checks:
      - "node --test tests/ops-tooling-agent-holds.test.mjs tests/ops-backlog.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvfc51prdc2j
    title: "ops-backlog 'view writes nothing' failed once on hosted Ubuntu: the fixture tree digest changed"
    scope:
      tasks: [BF-MVFC51PRDC2J]
    acceptance:
      - "Every acceptance criterion of BF-MVFC51PRDC2J holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVFC51PRDC2J is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The diagnostic half of AC1 (changed paths reported, not digests) landed with #438; this unit's job is the cause. Reproduce on Linux where it can (a container, or the hosted runner through a draft pull request's CI run of the one test file, which the agent lists under \"CI attempts\" as a flaky retry only if it is a rerun, otherwise as a fix round). If after a bounded attempt (the unit's `agent_minutes`) the cause cannot be reproduced, the unit lands what it confirmed (ruled-out causes recorded in the task body, any regression it did prove) and routes the task `ops` with the evidence and the next step, instead of widening what the digest ignores. The unit then ends routed, not closed, and the stage report says so."
    checks:
      - "node --test tests/ops-backlog.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mv5xypv4losm
    title: "The worktree-owner guard locks a session continued in a new process out of its own worktree"
    scope:
      tasks: [BF-MV5XYPV4LOSM]
    acceptance:
      - "Every acceptance criterion of BF-MV5XYPV4LOSM holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MV5XYPV4LOSM is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
      - "The change is a Claude plugin hook: it reaches sessions only after the operator's next `orbit update` (and new sessions after it). The pull request's first paragraph says so."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The operator's 2026-10-23 decision in the task body removes the historical-evidence requirement; AC1 stands on the controlled reproduction already recorded, and AC3's `orbit wt claim <path>` is the fix. `standing()` keeps its liveness clause: the claim refuses a worktree whose lock holder is a live process that is not the operator's own session and prints the holder. bin/orbit's `wt` entry today accepts only `clean`; the unit widens it to `claim` beside the Ops-only `stranded`. The pull request's closure evidence says plainly that the originally reported same-session bug is not reproduced (the same-id promise already holds) and that the delivered change is the recovery command and the guard's text."
    checks:
      - "node --test tests/worktree-owner.test.mjs tests/worktree-claim.test.mjs"
      - "grep -q 'successor' docs/PROGRAM.md && grep -q 'wt claim' plugin/lib/rule-guard.mjs && grep -q 'wt claim' docs/OPS-MENU.md && grep -q 'claim' bin/orbit"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-bf-ops

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `bf-ops`: 10 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
