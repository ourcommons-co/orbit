---
id: EN-MWU26WAT7PC8
title: Place Ops-launched tabs in ordered drain, Codex and Claude groups in the project's deck window
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [RS-MWU26VSLVDHS]
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: >-
      A pure function maps a launch (its AGENT_ROLE and launch kind, never a title) to one group, drain, codex,
      claude or other, and places it in a window's tabs: after the deck's role tabs, groups in the order drain,
      codex, claude, other, each a contiguous run, a new tab last in its own run. The table in the decision page
      (drain loops, interactive Codex, interactive Claude, Mirror, seedlings, MINT, UNBLOCK, Einstein, plan
      panes, BATCH supervisors) is the fixture. Named test: 'a launch lands in its group'.
    check:
      command: "grep -q 'a launch lands in its group' tests/ops-tab-groups.test.mjs && node --test tests/ops-tab-groups.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: >-
      A tab opened through _agent_tab targets the project's deck window only when its saved role identities are
      live and the caller's own terminal is in that window; otherwise it opens as today, in the front window,
      unless that window is another project's live deck, where it opens a window of its own instead. So no tab
      Orbit opens enters another project's deck. The group is recorded for the tab's terminal UUID beside its
      existing record, and a lost record means group other. A refused move leaves the tab where it opened and
      never fails the launch. Pinned over a stub osascript: 'a second project never enters this deck', with the
      front window being the other project's deck. check: command: "grep -q 'a second project never enters this
      deck' tests/ops-tab-groups.test.mjs && node --test tests/ops-tab-groups.test.mjs" expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: >-
      Each group has its badge and pane tint in one table (AGENT_BADGE, AGENT_TINT), the drain loop's own among
      them, and no badge or tint is red or the input colour. Named test: 'no tab group is red'.
    check:
      command: "grep -q 'no tab group is red' tests/agent-tab-glyphs.test.mjs && node --test tests/agent-tab-glyphs.test.mjs tests/colour-rule.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md has a "Tab groups" section: the groups and their order, what decides a tab's group, what
      a drag does, and what is not grouped.
    check:
      command: "grep -q 'Tab groups' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes the required ci-ok run; its run id, head SHA and result are in the PR body.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: chain/start.mjs }
    - { kind: doc, ref: docs/research/ghostty-fork-decision.md }
  outputs:
    - { kind: interface, ref: "the group of a launch and its place in a window", ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: "docs/OPS-MENU.md, Tab groups", ac: [AC4] }
  effects:
    writes: ["ops/agents.zsh", "ops/ops_menu.zsh", "ops/tab_groups.mjs", "ops/tab_status.mjs", "chain/start.mjs", "tests/ops-tab-groups.test.mjs", "tests/agent-tab-glyphs.test.mjs", "docs/OPS-MENU.md", "changelog.d/*.md", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Selected by NF-MWU197UTO06S; the evidence and the reasons are in docs/research/ghostty-fork-decision.md ("Tab groups and colour").

Operator decision (2026-11-24): "I want drain tabs to live in a group, Codex sessions not running headless in another,
claude not running headless in their own. Then OPS to always be permanent in number 1 spot, ideally with a colour system
too".

Waits for the operator because stock Ghostty can order tabs but draws no group: no header, no collapse. If they choose
one window per group instead, AC1 and AC2 change to `new tab in <group window>` and `move_tab` is not needed. The wider
routing contract (package R of docs/research/launch-destinations-and-navigation.md) is not this task; this one changes a launch outside its own live deck only to keep it out of another project's.

Operator decision (2026-11-26): decision 1 of docs/research/ghostty-fork-decision.md is ordered runs in the one deck window (Ops, Agents, WORKTREES, then drain, codex, claude, other), with badges and tints and no drawn header or collapse. Unblocked; it still waits on RS-MWU26VSLVDHS, and a window per group stays the fallback if that record shows flicker or a wrong tab moved.
