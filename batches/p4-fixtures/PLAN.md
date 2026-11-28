---
plan_version: 1
batch: p4-fixtures
title: "Test fixtures and CI determinism first, because every later unit gates on npm test: the Codex watcher, context-pct and live-tab fixtures, the loaded-suite watcher rows, the phase-progress cancellation handshake, fixtures kept off the live run directory, the map render speed test and the NO_COLOR colour pins"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p4-fixtures/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p4-fixtures-unit-{unit}"
  branch: "feat/p4-fixtures-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 90
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: make-the-context-pct
    title: "Make the context-pct CLI tests pass when CHAIN_PROVIDER=codex is set"
    scope:
      tasks: [BF-MV3UXFSPDEY4]
    acceptance:
      - "Every acceptance criterion of BF-MV3UXFSPDEY4 holds and its check commands pass."
      - "BF-MV3UXFSPDEY4 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The regression test runs with CHAIN_PROVIDER=codex exported in its own environment, and `env -u CHAIN_PROVIDER npm test` is no longer needed by any later unit."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: synchronise-the-codex-watcher
    title: "Synchronise the Codex watcher startup in tests/ops-codex.test.mjs before its rollout is written"
    scope:
      tasks: [BF-MV3UXFVZRZ6B]
    acceptance:
      - "Every acceptance criterion of BF-MV3UXFVZRZ6B holds and its check commands pass."
      - "BF-MV3UXFVZRZ6B is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: reproduce-and-fix-intermittent
    title: "Reproduce and fix intermittent Codex watcher fixture readiness timeout"
    scope:
      tasks: [BF-MV3YEARP2C7F]
    acceptance:
      - "Every acceptance criterion of BF-MV3YEARP2C7F holds and its check commands pass."
      - "BF-MV3YEARP2C7F is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: reproduce-and-fix-codex
    title: "Reproduce and fix Codex live-tab first-title timeout after watcher readiness"
    scope:
      tasks: [BF-MV6LQO9HM6GW]
    acceptance:
      - "Every acceptance criterion of BF-MV6LQO9HM6GW holds and its check commands pass."
      - "BF-MV6LQO9HM6GW is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: make-ops-watcher-fixtures
    title: "Make Ops watcher fixtures reliably publish changed rows under suite load"
    scope:
      tasks: [BF-MV4Z6C15JNX9]
    acceptance:
      - "Every acceptance criterion of BF-MV4Z6C15JNX9 holds and its check commands pass."
      - "BF-MV4Z6C15JNX9 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: make-phase-progress-cancellation
    title: "Make phase-progress cancellation fixtures deterministic under CI load"
    scope:
      tasks: [BF-MV5HTLZP288V]
    acceptance:
      - "Every acceptance criterion of BF-MV5HTLZP288V holds and its check commands pass."
      - "BF-MV5HTLZP288V is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: keep-ops-menu-test
    title: "Keep Ops menu test fixtures off the live run directory when CHAIN_RUNS_DIR is inherited"
    scope:
      tasks: [BF-MV66IOVUMQMJ]
    acceptance:
      - "Every acceptance criterion of BF-MV66IOVUMQMJ holds and its check commands pass."
      - "BF-MV66IOVUMQMJ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: stop-the-backlog-map
    title: "Stop the backlog map render speed test failing CI on a shared runner"
    scope:
      tasks: [BF-MV6JEY8ZSEHG]
    acceptance:
      - "Every acceptance criterion of BF-MV6JEY8ZSEHG holds and its check commands pass."
      - "BF-MV6JEY8ZSEHG is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: pin-token-color-fixtures
    title: "Pin token color fixtures independently of inherited NO_COLOR"
    scope:
      tasks: [BF-MV4W0O4DCB86]
    acceptance:
      - "Every acceptance criterion of BF-MV4W0O4DCB86 holds and its check commands pass."
      - "BF-MV4W0O4DCB86 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: pin-ops-menu-and
    title: "Pin Ops menu and UI color fixtures independently of inherited NO_COLOR"
    scope:
      tasks: [BF-MV5ALKJGR946]
    acceptance:
      - "Every acceptance criterion of BF-MV5ALKJGR946 holds and its check commands pass."
      - "BF-MV5ALKJGR946 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p4-fixtures

Stage `fixtures` of program 2026-10-13-1 (batches/2026-10-13-1/PROGRAM.md). 10 units, one task each, in dependency order, on Codex `gpt-6.1-sol`, with `agent_minutes` 90: four units of program 2026-10-11-3 reached the 60-minute cap with their pull request already green. Handover stays at 60% because the standing grant caps it there. The plan's checks are the fast guards (scan, review inventory, backlog lint); the one full `npm test` is the task's suite-green criterion, which CI repeats, so a unit no longer runs the suite twice on a loaded box.
