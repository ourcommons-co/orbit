---
plan_version: 1
batch: p4-ops-docs
title: "The Ops surfaces left over from ops-surfaces, on the landed style module: the wordmark, the deck icon, the Markdown view, the PROGRAMS pane scroll position, Ops helper facts, the unblock queue marks, Git overhead in the actuals report, and the mint-task docs"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p4-ops-docs/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p4-ops-docs-unit-{unit}"
  branch: "feat/p4-ops-docs-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 8
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 90
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: add-a-text-wordmark
    title: "Add a text wordmark and a mark for Orbit, and show them on the Ops header, orbit help and install"
    scope:
      tasks: [NF-MV3IAFK5FX90]
    acceptance:
      - "Every acceptance criterion of NF-MV3IAFK5FX90 holds and its check commands pass."
      - "NF-MV3IAFK5FX90 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: give-agent-deck-app
    title: "Give Agent Deck.app Orbit's icon and tell the operator how to open it at the end of install"
    scope:
      tasks: [EN-MV3IAFOHJG2B]
    acceptance:
      - "Every acceptance criterion of EN-MV3IAFOHJG2B holds and its check commands pass."
      - "EN-MV3IAFOHJG2B is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "No test or check builds or installs an app bundle outside a temporary directory, and nothing touches ~/Applications."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: render-markdown-low-fi
    title: "Render Markdown low-fi in every Ops text view through one module"
    scope:
      tasks: [EN-MV3IAG6AWQ82]
    acceptance:
      - "Every acceptance criterion of EN-MV3IAG6AWQ82 holds and its check commands pass."
      - "EN-MV3IAG6AWQ82 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: keep-the-programs-panes
    title: "Keep the PROGRAMS pane's scroll position across its refresh"
    scope:
      tasks: [BF-MV5WC82KXAMK]
    acceptance:
      - "Every acceptance criterion of BF-MV5WC82KXAMK holds and its check commands pass."
      - "BF-MV5WC82KXAMK is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The fix covers both the PROGRAMS pane rebuilt by _ops_chain_watch and the program browser ops/program_watch.mjs renders."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: reload-ops-helper-facts
    title: "Reload Ops helper facts when an explicit repository differs from inherited ORBIT_MAIN"
    scope:
      tasks: [BF-MV5A62U4NP7V]
    acceptance:
      - "Every acceptance criterion of BF-MV5A62U4NP7V holds and its check commands pass."
      - "BF-MV5A62U4NP7V is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: unblock-queue-mark-holds
    title: "Unblock queue: mark holds already answered and unchanged, so /unblock stops re-asking them"
    scope:
      tasks: [EN-MV53FFUF5L20]
    acceptance:
      - "Every acceptance criterion of EN-MV53FFUF5L20 holds and its check commands pass."
      - "EN-MV53FFUF5L20 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: reduce-git-subprocess-overhead
    title: "Reduce Git subprocess overhead across tasks in the actuals report"
    scope:
      tasks: [EN-MV3XVRCS9H9H]
    acceptance:
      - "Every acceptance criterion of EN-MV3XVRCS9H9H holds and its check commands pass."
      - "EN-MV3XVRCS9H9H is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: stop-the-docs-offering
    title: "Stop the docs offering /mint-task and a Codex mint-task skill, which do not exist"
    scope:
      tasks: [DO-MV4DWZQNE2IM]
    acceptance:
      - "Every acceptance criterion of DO-MV4DWZQNE2IM holds and its check commands pass."
      - "DO-MV4DWZQNE2IM is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p4-ops-docs

Stage `ops-docs` of program 2026-10-13-1 (batches/2026-10-13-1/PROGRAM.md). 8 units, one task each, in dependency order, on Codex `gpt-6.1-sol`, with `agent_minutes` 90: four units of program 2026-10-11-3 reached the 60-minute cap with their pull request already green. Handover stays at 60% because the standing grant caps it there. The plan's checks are the fast guards (scan, review inventory, backlog lint); the one full `npm test` is the task's suite-green criterion, which CI repeats, so a unit no longer runs the suite twice on a loaded box.
