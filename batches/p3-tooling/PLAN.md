---
plan_version: 1
batch: p3-tooling
title: "The flaky ops-ui test first, then backlog records and actuals, program reports, the bugfix method, the kind templates, the review_once fix, and one readiness verdict"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p3-tooling/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p3-tooling-unit-{unit}"
  branch: "feat/p3-tooling-unit-{unit}"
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
  - id: find-and-fix-the
    title: "Find and fix the intermittent live tab status (Codex rollout) failure in tests/ops-ui.test.mjs"
    scope:
      tasks: [BF-MV3PAEWTUNU6]
    acceptance:
      - "Every acceptance criterion of BF-MV3PAEWTUNU6 holds and its check commands pass."
      - "BF-MV3PAEWTUNU6 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The fix names the race it found in the pull request body, and `node --test tests/ops-ui.test.mjs` passes ten times in a row on the unit's tree."
    checks:
      - "npm test"
      - "for i in 1 2 3 4 5 6 7 8 9 10; do node --test tests/ops-ui.test.mjs >/dev/null || exit 1; done"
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
  - id: review-once-refuses-when
    title: "review_once refuses when a Codex plugin registers an MCP server: disable plugin servers too"
    scope:
      tasks: [BF-MV3J578AFR93]
    acceptance:
      - "Every acceptance criterion of BF-MV3J578AFR93 holds and its check commands pass."
      - "BF-MV3J578AFR93 is closed in the unit's pull request."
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
      - "Every dependency-free task of the next stage's plan (batches/p3-docs-seedling/PLAN.md: DO-MV3FHHSSV6TF, DO-MV3FHHBJWU04, DO-MV3FHHOIOJHG, RS-MV3GIZOBQST7, EN-MV3G8QWSWHJZ, EN-MV3G8PNPWKN9, EN-MV3G8Q5KY5XI) exits 0 from `ops/backlog_cli.mjs ready <id>` on the merged tree, so AGENT.md's new not-ready drop does not drop them."
    checks:
      - "npm test"
      - "for id in DO-MV3FHHSSV6TF DO-MV3FHHBJWU04 DO-MV3FHHOIOJHG RS-MV3GIZOBQST7 EN-MV3G8QWSWHJZ EN-MV3G8PNPWKN9 EN-MV3G8Q5KY5XI; do node ops/backlog_cli.mjs ready \"$id\" >/dev/null || exit 1; done"
---

# p3-tooling

Stage `tooling` of program 2026-10-11-3 (batches/2026-10-11-3/PROGRAM.md). 10 units, one task each, in dependency order, on Codex `gpt-6.1-sol`.
