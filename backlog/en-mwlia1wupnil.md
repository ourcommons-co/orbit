---
id: EN-MWLIA1WUPNIL
title: "Morse options: number keys, click to select and double-click to review in the answer picker"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
tags: [ui]
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: "The shared answer picker (`pick` in ops/morse_terminal.mjs, used by FOR YOU, the MORSE panel and the console's answer lane) takes number keys 1–9 for the first nine options, takes Tab to the next option, and reads SGR mouse reports: a click moves the selection to a row, a double-click (two presses within 500 ms on one row) acts as Enter, a click on a divider or the hint line does nothing. Morse's suggestion stays preselected and is never submitted by a click; saving still happens only on the review screen. Mouse reporting is switched on only while the picker draws and always switched off on exit, Escape and Ctrl-C. The test 'number keys and clicks pick an option without saving it' in tests/morse-operator.test.mjs covers keys, single and double clicks, a click outside the rows and the mouse mode reset."
    check:
      command: "grep -q 'number keys and clicks pick an option without saving it' tests/morse-operator.test.mjs && node --test tests/morse-operator.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/MORSE.md's 'Operator surfaces' and docs/OPS-MENU.md's Morse section list the number keys, Tab and the click and double-click behaviour, and the key hints show `1-9 pick`."
    check:
      command: "grep -q '1-9 pick' docs/MORSE.md && grep -q '1-9 pick' docs/OPS-MENU.md"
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
    - { kind: path, ref: ops/morse_terminal.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/ClickPickers.dc.html }
  outputs:
    - { kind: interface, ref: "answer picker keys and mouse", ac: [AC1] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC2] }
  effects:
    writes: ["ops/morse_terminal.mjs", "docs/MORSE.md", "docs/OPS-MENU.md", "tests/morse-operator.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 48.735979, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 902, cache_creation: 747159, cache_read: 178179193, output: 355963 }, context_pct: 71.3 }
---

Picking one of Morse's options today means arrowing to it. Number keys follow Claude Code agent view, where a multiple-choice question is answered with a number key; clicks follow the Aristotle bar's SGR mouse handling (ops/aristotle_bar.mjs).

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.
