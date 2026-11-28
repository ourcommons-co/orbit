---
id: EN-MWU26WTU66A8
title: Show the needs-you count on Orbit's Dock icon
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
      A pure function turns FOR YOU's snapshots for every registered project into one badge: the number of items
      that need the operator, no badge at zero, and a distinct mark, never zero, when any snapshot is missing,
      failed or expired. Named test: 'a stale snapshot is never a clear badge'.
    check:
      command: "grep -q 'a stale snapshot is never a clear badge' tests/dock-badge.test.mjs && node --test tests/dock-badge.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: >-
      The app that wears the badge is the operator's choice, is built by the deck step with Orbit's mark, opens
      the deck on a click as today, reads the snapshot and writes nothing, and quits without leaving a process.
      With the feature off the compiled deck is byte for byte what it is now. Named test: 'the deck without a
      badge is unchanged'.
    check:
      command: "grep -q 'the deck without a badge is unchanged' tests/agent-deck.test.mjs && node --test tests/agent-deck.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md says what the badge counts, which app wears it, the macOS setting it needs ("Badge
      application icon"), and how to turn it off.
    check:
      command: "grep -q 'Badge application icon' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes the required ci-ok run; its run id, head SHA and result are in the PR body.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/adopt.mjs }
    - { kind: path, ref: ops/agent-deck.applescript }
    - { kind: path, ref: ops/for_you.mjs }
  outputs:
    - { kind: interface, ref: "the badge for a set of FOR YOU snapshots", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC3] }
  effects:
    writes: ["ops/dock_badge.mjs", "ops/agent-deck.applescript", "lib/adopt.mjs", "tests/dock-badge.test.mjs", "tests/agent-deck.test.mjs", "docs/OPS-MENU.md", "docs/CONFIG.md", "changelog.d/*.md", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [ops-view, config-schema]
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1584)

Routing fields only. The spec said low, but it writes lib/adopt.mjs, which is on the Router's medium severity
list: it is now `consequence: high` with a frontier tier hint. The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Its three non-suite checks fail today. It waits on RS-MWU26VSLVDHS, the live Ghostty qualification, which ends
with the operator at the machine.

Selected by NF-MWU197UTO06S; the evidence and the reasons are in docs/research/ghostty-fork-decision.md ("Feature by route", "Recommendation").

Operator decision (2026-11-24): "app icons" means Orbit's own Dock icon and a Dock badge or live status. An icon per tab
or agent was offered and not chosen.

Ghostty's own Dock badge already counts tabs with an unseen bell, which the tab watcher rings on "needs your input" and
also on finished, failed and merged, so it is not a needs-you count and covers nothing without a tab. FOR YOU's snapshot
has the count, but only an open Ops menu collects it; until something else does, the badge must say stale.

Operator decision (2026-11-26): decision 2 of docs/research/ghostty-fork-decision.md: Agent Deck stays open and wears the needs-you badge, read from FOR YOU, with a distinct stale mark; an Orbit app staying running is accepted. Unblocked; it still waits on RS-MWU26VSLVDHS.
