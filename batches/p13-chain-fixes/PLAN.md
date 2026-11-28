---
plan_version: 1
batch: p13-chain-fixes
title: "Chain engine bug fixes: plan-complete at the unit cap, usage limits in queue repairs, dropped units, boundary latency, waiter back-off, unknown config keys, claim read failures, the CLI-version probe"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p13-chain-fixes/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p13-chain-fixes-unit-{unit}"
  branch: "fix/p13-chain-fixes-unit-{unit}"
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
  - id: t-mvkkonfktt2k
    title: "A run whose plan has exactly unit_cap units ends unit-cap instead of plan-complete"
    scope:
      tasks: [T-MVKKONFKTT2K]
    acceptance:
      - "Every acceptance criterion of T-MVKKONFKTT2K holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVKKONFKTT2K is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "grep -q 'a plan exactly as long as its unit cap ends plan-complete' tests/run.test.mjs && node --test tests/run.test.mjs"
      - "node --test tests/program.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvkwcne3kloq
    title: "A queue-ejected unit's repair that ends on a usage limit is read as second-crash"
    scope:
      tasks: [T-MVKWCNE3KLOQ]
    acceptance:
      - "Every acceptance criterion of T-MVKWCNE3KLOQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVKWCNE3KLOQ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "After T-MVKKONFKTT2K in this lane (both change chain/run.mjs)."
    checks:
      - "grep -q 'queue-ejection repair usage limits precede second-crash' tests/run.test.mjs && node --test tests/run.test.mjs"
      - "node --test tests/run.test.mjs tests/usage-limit.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvmhttqi4rg8
    title: "A unit whose every task drops at refresh ends with no PR and blocks its lane until a boundary skips it"
    scope:
      tasks: [T-MVMHTTQI4RG8]
    acceptance:
      - "Every acceptance criterion of T-MVMHTTQI4RG8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVMHTTQI4RG8 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "grep -rq 'a unit whose every task drops is resolved without a boundary' tests/run.test.mjs tests/program.test.mjs && node --test tests/run.test.mjs tests/program.test.mjs"
      - "node --test tests/batch-briefs.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvmhtthm2jnq
    title: "Program status reports a live boundary session dead when its process starts over 2 s after the lease"
    scope:
      tasks: [T-MVMHTTHM2JNQ]
    acceptance:
      - "Every acceptance criterion of T-MVMHTTHM2JNQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVMHTTHM2JNQ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "grep -q 'boundary_alive tolerates the launch latency between lease and process start' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "node --test tests/run.test.mjs tests/program.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvndefowdirf
    title: "A failed waiter wake retries every 15 seconds forever, flooding the program log"
    scope:
      tasks: [T-MVNDEFOWDIRF]
    acceptance:
      - "Every acceptance criterion of T-MVNDEFOWDIRF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVNDEFOWDIRF is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "grep -q 'a repeatedly failing waiter wake backs off and holds' tests/program-boundary.test.mjs && node --test tests/program-boundary.test.mjs"
      - "node --test tests/program-boundary.test.mjs tests/program-state.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvndhdigbev5
    title: "Keep the installed runtime running when a merged change adds a config key it does not know yet"
    scope:
      tasks: [BF-MVNDHDIGBEV5]
    acceptance:
      - "Every acceptance criterion of BF-MVNDHDIGBEV5 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVNDHDIGBEV5 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/config.test.mjs"
      - "node --test tests/program.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvqbs29nwsaf
    title: "Report batch runs-root read failures instead of returning empty claims"
    scope:
      tasks: [T-MVQBS29NWSAF]
    acceptance:
      - "Every acceptance criterion of T-MVQBS29NWSAF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVQBS29NWSAF is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "grep -q 'batch claims report runs-root read failures' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      - "grep -q 'REFRESH refuses unreadable batch roots' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvlhwqvf83i6
    title: "CLI-version fixture assumes its fake CLI records a call before the two-second probe deadline"
    scope:
      tasks: [BF-MVLHWQVF83I6]
    acceptance:
      - "Every acceptance criterion of BF-MVLHWQVF83I6 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVLHWQVF83I6 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test --test-name-pattern='CLI version probe' tests/run.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p13-chain-fixes

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), stage `chain-fixes`: 8 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
