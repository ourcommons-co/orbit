---
id: EN-MWU26VYHTANH
title: Hold Ops at tab 1 while its Agent Deck window is open
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [RS-MWU26VSLVDHS]
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: >-
      A pure decision over {tabs in order, selected tab, saved Ops identity} returns nothing, or one relative
      move of the selected tab that puts Ops back at tab 1: Ops selected and displaced moves Ops left; another
      selected tab that stands before Ops moves to just after it; any other case waits. Fixtures cover several
      tabs before Ops, where each is moved only once it is selected. It never returns a move of a tab that is
      not selected, and never selects one. Identity is the deck state's tab ID and terminal UUID, never a title.
      Named test: 'the Ops hold moves only the selected tab'.
    check:
      command: "grep -q 'the Ops hold moves only the selected tab' tests/agent-deck.test.mjs && node --test tests/agent-deck.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: >-
      The Ops menu's ten-second collection runs the decision on the snapshot it already takes, re-reads the
      selected tab at the moment of the move, and does nothing when the deck state is missing, stale, a symlink
      or split across windows, or when osascript fails. A failed hold never fails the collection. An opt-out in
      configuration turns it off. Pinned over a stub osascript: 'the Ops hold does nothing on a stale deck'.
    check:
      command: "grep -q 'the Ops hold does nothing on a stale deck' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md, "Agent Deck recovery", says what holds Ops first while the menu is open, what it cannot
      do (a displaced Ops waits, for as long as the operator stays on a tab behind it), and how to turn it off.
    check:
      command: "grep -q 'Ops hold' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes the required ci-ok run; its run id, head SHA and result are in the PR body.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/agent-deck.applescript }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: tests/agent-deck.test.mjs }
  outputs:
    - { kind: interface, ref: "the Ops hold decision over a deck snapshot", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/OPS-MENU.md, Agent Deck recovery", ac: [AC3] }
  effects:
    writes: ["ops/ops_menu.zsh", "ops/agents.zsh", "ops/deck_hold.mjs", "tests/agent-deck.test.mjs", "tests/ops-ui.test.mjs", "docs/OPS-MENU.md", "docs/CONFIG.md", "changelog.d/*.md", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Selected by NF-MWU197UTO06S; the evidence and the reasons are in docs/research/ghostty-fork-decision.md ("Tab groups and colour", "Ops first").

Operator decision (2026-11-24): "OPS to always be permanent in number 1 spot". Today Ops takes slot 1 only when Agent
Deck recovery runs (ops/agent-deck.applescript `recoverDeck`), and `window-new-tab-position = end` keeps new tabs behind
it; a drag is never undone until the deck is relaunched. Waits for the operator because a repair that can wait is less than "permanent". Stop and report if the qualification record contradicts the
selected-tab rule.

Operator decision (2026-11-26): decision 7 of docs/research/ghostty-fork-decision.md: the repair is accepted for Ops first (undone within one collection of most drags, waiting while the operator stays on a tab behind a displaced Ops, only while Ops runs, with a config opt-out). Unblocked; it still waits on RS-MWU26VSLVDHS.
