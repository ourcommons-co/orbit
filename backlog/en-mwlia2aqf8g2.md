---
id: EN-MWLIA2AQF8G2
title: "Morse console in the quick terminal: pull it down from any tab, answer, dismiss"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
tags: [ui]
depends_on:
  - EN-MWLHOZK9WX26
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: "In a project with `morse.enabled`, the quick terminal (ctrl+` in ghostty/config.ghostty) opens on the Morse console for the project of the focused Agent Deck window, or the last project's when none is focused, and returns to it on every pull-down instead of starting a new shell each time; with Morse not set up it opens the console's 'not started' state. Investigate first how the quick terminal can run a command (it inherits the default command); if it cannot without changing every new terminal, say so in the PR, ship `orbit morse console` as the documented quick-terminal command for `local.ghostty`, and mint the rest. A source-level test 'the quick terminal opens the Morse console' in tests/ops-ui.test.mjs pins the command and its fallback."
    check:
      command: "grep -q 'the quick terminal opens the Morse console' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/OPS-MENU.md's Morse section and docs/MORSE.md's 'Operator surfaces' say how to pull the console down and what it shows when Morse is not set up."
    check:
      command: "grep -q 'quick terminal' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ghostty/config.ghostty }
    - { kind: path, ref: ops/morse_console.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/ClickSurfaces.dc.html }
  outputs:
    - { kind: interface, ref: "quick terminal Morse console", ac: [AC1] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC2] }
  effects:
    writes: ["ghostty/config.ghostty", "ops/agents.zsh", "docs/OPS-MENU.md", "docs/MORSE.md", "tests/ops-ui.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 100.603511, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 1740, cache_creation: 1242205, cache_read: 392087553, output: 612070 }, context_pct: 27.6 }
---

The quick terminal is already configured (top, 40%). Putting the console there lets the operator answer Morse from any tab without the split deck, and does not depend on Ghostty's split scripting, which failed qualification on Ghostty 1.4.0 (docs/ARISTOTLE.md).

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.

## Agent decisions

Agent decision (2026-11-19, yolo): the shell layer opens the console when Ghostty marks the shell GHOSTTY_QUICK_TERMINAL=1, rather than shipping a local.ghostty command. Why: Ghostty 1.4 has no quick-terminal command (`command` applies to every new terminal), but its macOS QuickTerminalController sets that variable on each quick-terminal surface, so only the quick terminal changes. Alternatives: `command = orbit morse console` in local.ghostty (rejected: changes every new terminal, the case AC1 says to avoid); a keybind that opens a new window running the console (rejected: not the quick terminal, and a new window on every press).
Agent decision (2026-11-19, yolo): the console opens only where the resolved project has morse.enabled; any other project keeps a plain shell. Why: AC1 scopes it to a project with morse.enabled, and adopters who do not use Morse keep their quick terminal. Alternatives: always open the console (rejected: takes over the quick terminal for every adopter); a separate config key (rejected: morse.enabled already says whether the project uses Morse).
Agent decision (2026-11-19, yolo): live verification in Ghostty is minted as T-MWMGMZT4GYLI rather than done here. Why: it needs the operator's Ghostty pulled down over their own windows, and the focused-window lookup is unobserved. Alternatives: pull the quick terminal down from this session (rejected: takes over the operator's screen without asking); claim it verified from the source (rejected: unobserved).
