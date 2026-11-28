---
plan_version: 1
batch: p13-ops-fixes
title: "Ops bug fixes and PTY fixture flakes: piped colour, ACTIVITY fzf modes, UNBLOCK ORBIT_WT, speech readiness, stdin imports, PTY registry and teardown, BACKLOG deadlines"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p13-ops-fixes/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p13-ops-fixes-unit-{unit}"
  branch: "fix/p13-ops-fixes-unit-{unit}"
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
  - id: t-mvkbj48kmohe
    title: "ops/style.sh emits SGR escapes to piped stdout unless NO_COLOR is set"
    scope:
      tasks: [T-MVKBJ48KMOHE]
    acceptance:
      - "Every acceptance criterion of T-MVKBJ48KMOHE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVKBJ48KMOHE is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "test -z \"$(env -u NO_COLOR -u FORCE_COLOR sh -c '. ./ops/style.sh; printf %s \"$OPS_OK$OPS_RESET\"')\" && test -n \"$(env -u NO_COLOR FORCE_COLOR=1 sh -c '. ./ops/style.sh; printf %s \"$OPS_OK$OPS_RESET\"')\" && grep -q 'ops/style.sh piped stdout is plain unless colour is forced' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      - "node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvkemzvu3kwt
    title: "Isolate ACTIVITY's streaming rows from fzf terminal modes"
    scope:
      tasks: [T-MVKEMZVU3KWT]
    acceptance:
      - "Every acceptance criterion of T-MVKEMZVU3KWT holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVKEMZVU3KWT is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvkfjwnqj2h4
    title: "UNBLOCK dry run retains a foreign ORBIT_WT for an explicit repository"
    scope:
      tasks: [T-MVKFJWNQJ2H4]
    acceptance:
      - "Every acceptance criterion of T-MVKFJWNQJ2H4 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVKFJWNQJ2H4 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/unblock.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvoyjj4wsh0u
    title: "Wait for tab speech watcher readiness before emitting cues"
    scope:
      tasks: [BF-MVOYJJ4WSH0U]
    acceptance:
      - "Every acceptance criterion of BF-MVOYJJ4WSH0U holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVOYJJ4WSH0U is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/tab-speech.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvoup2i44mi1
    title: "Make the operations-routing research module safe for stdin imports"
    scope:
      tasks: [T-MVOUP2I44MI1]
    acceptance:
      - "Every acceptance criterion of T-MVOUP2I44MI1 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVOUP2I44MI1 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "test -f tests/operations-routing-stdin.test.mjs && node --test tests/operations-routing-stdin.test.mjs tests/operations-list.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvqdhn20f4nj
    title: "Wait for complete PTY registry publication in the ownership race test"
    scope:
      tasks: [T-MVQDHN20F4NJ]
    acceptance:
      - "Every acceptance criterion of T-MVQDHN20F4NJ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVQDHN20F4NJ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "grep -q 'PTY ownership waits for a complete registry record' tests/ops-ui.test.mjs && node --test --test-name-pattern='PTY ownership' tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvq64tr85vyv
    title: "Keep unrelated process exits from stalling owned PTY teardown"
    scope:
      tasks: [T-MVQ64TR85VYV]
    acceptance:
      - "Every acceptance criterion of T-MVQ64TR85VYV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVQ64TR85VYV is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "After T-MVQDHN20F4NJ in this lane (both change tests/helpers/open_view_processes.py)."
    checks:
      - "test -f tests/open-view-processes.test.mjs && node --test tests/open-view-processes.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: bf-mvoob8pgiolp
    title: "Contain all owned groups in the Ops menu onTty fixture teardown"
    scope:
      tasks: [BF-MVOOB8PGIOLP]
    acceptance:
      - "Every acceptance criterion of BF-MVOOB8PGIOLP holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVOOB8PGIOLP is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "After T-MVQ64TR85VYV in this lane (both change tests/helpers/open_view_processes.py)."
    checks:
      - "test -f tests/ops-menu-pty-teardown.test.mjs && node --test tests/ops-menu-pty-teardown.test.mjs tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvob8moj54ip
    title: "Reproduce and fix cumulative BACKLOG PTY deadline exhaustion"
    scope:
      tasks: [T-MVOB8MOJ54IP]
    acceptance:
      - "Every acceptance criterion of T-MVOB8MOJ54IP holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVOB8MOJ54IP is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test --test-name-pattern='BACKLOG.*(cumulative|slow progressing)' tests/ops-ui.test.mjs"
      - "node --test --test-name-pattern='BACKLOG PTY|BACKLOG.*(cumulative|slow progressing)' tests/ops-ui.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p13-ops-fixes

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), stage `ops-fixes`: 9 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
