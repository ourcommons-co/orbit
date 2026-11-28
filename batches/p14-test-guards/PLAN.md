---
plan_version: 1
batch: p14-test-guards
title: "Test-reliability guards R5, R3, R1, R2, R4"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p14-test-guards/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p14-test-guards-unit-{unit}"
  branch: "fix/p14-test-guards-unit-{unit}"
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
  - id: t-mvnf9majrl1d
    title: "One tri-state process probe for tests and a rule against raw pgrep (R5)"
    scope:
      tasks: [T-MVNF9MAJRL1D]
      paths: ["tests/**","docs/research/test-reliability.md","backlog/t-mvnf9majrl1d.md"]
    acceptance:
      - "Every acceptance criterion of T-MVNF9MAJRL1D holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVNF9MAJRL1D is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
    checks:
      - "test -f tests/helpers/probe.mjs && grep -rq 'an unreadable process list is unknown, not dead' tests && node --test tests/static-safety.test.mjs"
      - "node --test --test-name-pattern='mint not landed:' tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvnf9m2sdeni
    title: "Own and reap every process a test starts before its folder is removed (R3)"
    scope:
      tasks: [T-MVNF9M2SDENI]
      paths: ["tests/**","docs/research/test-reliability.md","backlog/t-mvnf9m2sdeni.md"]
    acceptance:
      - "Every acceptance criterion of T-MVNF9M2SDENI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVNF9M2SDENI is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "After T-MVNF9MAJRL1D in this lane (the probe helper it may use)."
    checks:
      - "grep -rq 'a spawning test reaps its groups before rmSync' tests && node --test tests/static-safety.test.mjs"
      - "test -f tests/helpers/owned-processes.mjs && node --test tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvnf9ln4dl0q
    title: "Guard that every test child environment is built by a helper, not inherited (R1)"
    scope:
      tasks: [T-MVNF9LN4DL0Q]
      paths: ["tests/**","docs/research/test-reliability.md","backlog/t-mvnf9ln4dl0q.md"]
    acceptance:
      - "Every acceptance criterion of T-MVNF9LN4DL0Q holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVNF9LN4DL0Q is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
    checks:
      - "test -f tests/env-isolation.test.mjs && node --test tests/env-isolation.test.mjs"
      - "ORBIT_MAIN=\"$PWD\" ORBIT_BASE=main node --test --test-name-pattern='stranded tasks: every task file' tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvnf9miccbnd
    title: "Guard that fixture git repositories are hermetic: maintenance off, no hardlinked clones (R2)"
    scope:
      tasks: [T-MVNF9MICCBND]
      paths: ["tests/**","docs/research/test-reliability.md","backlog/t-mvnf9miccbnd.md"]
    acceptance:
      - "Every acceptance criterion of T-MVNF9MICCBND holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVNF9MICCBND is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
    checks:
      - "grep -rq 'fixture git is hermetic' tests && node --test tests/static-safety.test.mjs"
      - "node --test --test-name-pattern='view writes nothing' tests/ops-backlog.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvnf9luwjebu
    title: "Guard that no test coordinates by the wall clock (R4)"
    scope:
      tasks: [T-MVNF9LUWJEBU]
      paths: ["tests/**","docs/research/test-reliability.md","backlog/t-mvnf9luwjebu.md"]
    acceptance:
      - "Every acceptance criterion of T-MVNF9LUWJEBU holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVNF9LUWJEBU is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
    checks:
      - "test -f tests/no-clock-coordination.test.mjs && node --test tests/no-clock-coordination.test.mjs"
      - "node --test tests/no-clock-coordination.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p14-test-guards

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), re-plan of 2026-10-28: 5 units, one task each, in order. Each unit's `scope.paths` lists the files it is expected to change so the queued-pull-request handover can judge overlap. The program file holds the why, the order's reasons, the surfaces and the appetite.
