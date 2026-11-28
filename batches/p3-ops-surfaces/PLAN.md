---
plan_version: 1
batch: p3-ops-surfaces
title: "One style module, then the Markdown view, the wordmark, the deck icon, the open key, the MEMORY and UNBLOCK views, the install spinner, bootstrap.sh and the docs index"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p3-ops-surfaces/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p3-ops-surfaces-unit-{unit}"
  branch: "feat/p3-ops-surfaces-unit-{unit}"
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
  - id: style-module
    title: "Share one style module across every Ops surface, and write the style guide"
    scope:
      tasks: [EN-MV3IAFFWEXJ0]
    acceptance:
      - "Every acceptance criterion of EN-MV3IAFFWEXJ0 holds and its check commands pass."
      - "EN-MV3IAFFWEXJ0 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "No existing assertion in the test files AC1 names is edited: the unit's diff under tests/ only adds test files or test cases, and the pull request body says so."
    checks:
      - "npm test"
  - id: markdown-view
    title: "Render Markdown low-fi in every Ops text view through one module"
    scope:
      tasks: [EN-MV3IAG6AWQ82]
    acceptance:
      - "Every acceptance criterion of EN-MV3IAG6AWQ82 holds and its check commands pass."
      - "EN-MV3IAG6AWQ82 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: wordmark
    title: "Add a text wordmark and a mark for Orbit, and show them on the Ops header, orbit help and install"
    scope:
      tasks: [NF-MV3IAFK5FX90]
    acceptance:
      - "Every acceptance criterion of NF-MV3IAFK5FX90 holds and its check commands pass."
      - "NF-MV3IAFK5FX90 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "install.sh is changed and tested only through tests/install.test.mjs and its --check form; the unit never runs install.sh without --check (AGENTS.md)."
    checks:
      - "npm test"
  - id: deck-icon
    title: "Give Agent Deck.app Orbit's icon and tell the operator how to open it at the end of install"
    scope:
      tasks: [EN-MV3IAFOHJG2B]
    acceptance:
      - "Every acceptance criterion of EN-MV3IAFOHJG2B holds and its check commands pass."
      - "EN-MV3IAFOHJG2B is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "install.sh and `orbit deck` are exercised only through their tests and --check forms; the unit never compiles a deck into the operator's ~/Applications or runs install.sh without --check (AGENTS.md)."
    checks:
      - "npm test"
  - id: open-file
    title: "Open the file behind an Ops row in the system's Markdown viewer with o"
    scope:
      tasks: [NF-MV3IAG1W4DDN]
    acceptance:
      - "Every acceptance criterion of NF-MV3IAG1W4DDN holds and its check commands pass."
      - "NF-MV3IAG1W4DDN is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "Tests run the opener through ORBIT_OPENER set to a stub; no test or check opens a real viewer."
    checks:
      - "npm test"
  - id: memory-view
    title: "A MEMORY view: the loaded index, the inbox and what needs attention, in lenses under a cap band"
    scope:
      tasks: [NF-MV3G8R1GG03D]
    acceptance:
      - "Every acceptance criterion of NF-MV3G8R1GG03D holds and its check commands pass."
      - "NF-MV3G8R1GG03D is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: give-unblock-its-own
    title: "Give /unblock its own Ops row and full-screen view, with a dry run"
    scope:
      tasks: [EN-MV3M1YA48GO5]
    acceptance:
      - "Every acceptance criterion of EN-MV3M1YA48GO5 holds and its check commands pass."
      - "EN-MV3M1YA48GO5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: show-a-spinner-and
    title: "Show a spinner and elapsed time for each long install.sh step"
    scope:
      tasks: [EN-MV3IAFXG0HKL]
    acceptance:
      - "Every acceptance criterion of EN-MV3IAFXG0HKL holds and its check commands pass."
      - "EN-MV3IAFXG0HKL is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "install.sh is changed and tested only through its tests and its --check form; the unit never runs install.sh without --check (AGENTS.md)."
    checks:
      - "npm test"
  - id: add-bootstrap-sh-one
    title: "Add bootstrap.sh: one line puts a fresh Mac on Orbit"
    scope:
      tasks: [NF-MV3IAFT1A2SV]
    acceptance:
      - "Every acceptance criterion of NF-MV3IAFT1A2SV holds and its check commands pass."
      - "NF-MV3IAFT1A2SV is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "install.sh is changed and tested only through its tests and its --check form; the unit never runs install.sh without --check (AGENTS.md)."
      - "No test or check fetches from the network or installs onto the operator's machine: bootstrap.sh is exercised against a fixture HOME and stubbed commands."
    checks:
      - "npm test"
  - id: docs-index
    title: "Index the docs by audience in docs/README.md and pin every guide to it"
    scope:
      tasks: [DO-MV3IAGAMDF5C]
    acceptance:
      - "Every acceptance criterion of DO-MV3IAGAMDF5C holds and its check commands pass."
      - "DO-MV3IAGAMDF5C is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "docs/README.md links every docs/*.md on the unit's base, docs/STYLE.md from unit 1 included."
    checks:
      - "npm test"
---

# p3-ops-surfaces

Stage `ops-surfaces` of program 2026-10-11-3 (batches/2026-10-11-3/PROGRAM.md). 10 units, one task each, in dependency order, on Codex `gpt-6.1-sol`.
