---
plan_version: 1
batch: backlog-tooling
title: "Backlog records, program reports, the briefs that read the kind templates, and one readiness verdict"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/backlog-tooling/CURSOR.md
workspace:
  worktree: ".claude/worktrees/backlog-tooling-unit-{unit}"
  branch: "feat/backlog-tooling-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: refresh-watch-interval
    title: "Watch PR checks once a minute in backlog refresh"
    scope:
      tasks: [BF-MV3FHH31U321]
    acceptance:
      - "Every acceptance criterion of BF-MV3FHH31U321 holds and its check commands pass."
      - "BF-MV3FHH31U321 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: task-origin
    title: "Stamp each task's origin when it is minted"
    scope:
      tasks: [EN-MV3G8P9YASX6]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8P9YASX6 holds and its check commands pass."
      - "EN-MV3G8P9YASX6 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "A mint from a session that has continued past its launch unit records the unit it is on, not `CHAIN_UNIT`, and a test pins it (chain/run.mjs warns a continuing agent may be past its launch unit)."
    checks:
      - "npm test"
  - id: close-actuals
    title: "Write actuals into a task's file when it closes"
    scope:
      tasks: [EN-MV3G8QA2MB3H]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8QA2MB3H holds and its check commands pass."
      - "EN-MV3G8QA2MB3H is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "`ops/backlog_cli.mjs done <id>` still succeeds with no `CHAIN_*` environment and with a run log that has no `unit-end` for the unit yet (AGENT.md closes the task before the unit ends), and tests pin both."
    checks:
      - "npm test"
  - id: actuals-command
    title: "Add backlog_cli actuals: estimate at mint against the final task and its actuals"
    scope:
      tasks: [EN-MV3G8QEMXMRP]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8QEMXMRP holds and its check commands pass."
      - "EN-MV3G8QEMXMRP is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: bugfix-method
    title: "Give bugfix tasks a method: reproduce, localise, hypothesise, fix, test, sibling search"
    scope:
      tasks: [EN-MV3G8RABVFCR]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8RABVFCR holds and its check commands pass."
      - "EN-MV3G8RABVFCR is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: program-records
    title: "Commit each program's end metrics and stage reports"
    scope:
      tasks: [EN-MV3G8QJ8BX2P]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8QJ8BX2P holds and its check commands pass."
      - "EN-MV3G8QJ8BX2P is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: program-purpose
    title: "Make Program status say what the program, its stages and its units are for"
    scope:
      tasks: [EN-MV3G8QNSBZ72]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8QNSBZ72 holds and its check commands pass."
      - "EN-MV3G8QNSBZ72 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: past-programs
    title: "List past programs from their committed records"
    scope:
      tasks: [EN-MV3G8QSBO9V3]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8QSBO9V3 holds and its check commands pass."
      - "EN-MV3G8QSBO9V3 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: briefs-kind-templates
    title: "Point every criteria- and test-writing brief at the kind templates"
    scope:
      tasks: [EN-MV3FHHFWML4D]
    acceptance:
      - "Every acceptance criterion of EN-MV3FHHFWML4D holds and its check commands pass."
      - "EN-MV3FHHFWML4D is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: shared-readiness
    title: "Share one readiness verdict across every dispatch path"
    scope:
      tasks: [NF-MV3FHHK85F9K]
    acceptance:
      - "Every acceptance criterion of NF-MV3FHHK85F9K holds and its check commands pass."
      - "NF-MV3FHHK85F9K is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "Every dependency-free task of the next stage's plan (batches/docs-memory/PLAN.md: DO-MV3FHHSSV6TF, DO-MV3FHHBJWU04, DO-MV3FHHOIOJHG, RS-MV3GIZOBQST7, EN-MV3G8QWSWHJZ, EN-MV3G8PNPWKN9) exits 0 from `ops/backlog_cli.mjs ready <id>` on the merged tree, so AGENT.md's new not-ready drop does not drop them."
    checks:
      - "npm test"
      - "for id in DO-MV3FHHSSV6TF DO-MV3FHHBJWU04 DO-MV3FHHOIOJHG RS-MV3GIZOBQST7 EN-MV3G8QWSWHJZ EN-MV3G8PNPWKN9; do node ops/backlog_cli.mjs ready \"$id\" >/dev/null || exit 1; done"
---

# backlog-tooling

Stage `tooling` of program 2026-10-11-2 (planned and reviewed for program 2026-10-11-1, which was never initialised). The backlog CLI, the chain engine, the briefs and the kind templates
the runs read, in dependency order: the refresh's check interval first (the playbook's `refresh` runs it); the
origin stamp and the two actuals units (EN-MV3G8QEMXMRP depends on EN-MV3G8QA2MB3H); the bugfix method template
before the unit that points every brief at the kind templates; the program's committed records and status, with
EN-MV3G8QSBO9V3 after both of the tasks it depends on; and the shared readiness verdict last, as its task asks
(BACKLOG-UNIT.md, "Traps"), since it adds a drop rule to AGENT.md that every later agent applies.
