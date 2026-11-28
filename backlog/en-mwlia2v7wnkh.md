---
id: EN-MWLIA2V7WNKH
title: "Ghostty: Orbit command palette entries and an opt-in focus-follows-mouse"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "ghostty/config.ghostty adds `command-palette-entry` lines for 'Orbit: Ops (HOME)', 'Orbit: Claude', 'Orbit: Codex' and 'Orbit: focus the other split', each a navigation action only (goto_tab, goto_split): none uses `text:`, `csi:` or `esc:`, which type into whatever is focused, a Claude or Codex session included. `focus-follows-mouse` stays off in the shipped config, and docs/OPS-MENU.md gives the one line to add to `local.ghostty` to turn it on for the split deck. The test 'palette entries only navigate' in tests/ops-ui.test.mjs reads the shipped config and fails on any palette entry whose action sends input."
    check:
      command: "grep -q 'palette entries only navigate' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/OPS-MENU.md's 'Agent Deck' notes list the palette entries (Cmd+Shift+P) and the opt-in line, with the trade-off: hover moves focus, so a mouse drift while typing moves keystrokes to the other split."
    check:
      command: "grep -q 'focus-follows-mouse' docs/OPS-MENU.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ghostty/config.ghostty }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/ClickSurfaces.dc.html }
  outputs:
    - { kind: interface, ref: "palette entries and the opt-in", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: ["ghostty/config.ghostty", "docs/OPS-MENU.md", "tests/ops-ui.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 60.434469, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 1046, cache_creation: 817859, cache_read: 229077263, output: 403598 }, context_pct: 78.6 }
---

Ghostty 1.2's command palette takes custom entries bound to any keybind action. Navigation-only entries are safe; an entry that types text would type it into a running agent if that pane had focus. Hover focus is useful in the split deck but costly by accident, so it is the operator's opt-in.

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.
