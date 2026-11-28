---
id: EN-MWLIA2G5GUJL
title: "Morse desktop notifications: one click-to-focus notification per new question, rate limited"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "The Ops menu's existing ten-second collection emits one OSC 777 notification (`Morse · <asker> · <task>: <question>`, plus `Morse suggests <answer>` when it has one, both cut to 120 characters, control characters removed) to the Ops pane's own terminal for each Morse question that newly needs the operator and has waited at least `morse.notify.afterSeconds` (default 30), so clicking it focuses the Ops pane. At most `morse.notify.perHour` (default 6) are sent an hour; the rest are summed into the next one (`and 3 more`). A question answered before its delay is never notified, a restart does not repeat one already sent (recorded in the menu cache), and `morse.notify.enabled: false` turns them off. No other process writes a notification, and no worker-written text is sent unless it is the question itself. The test 'a new Morse question notifies once, after its delay, within the hourly limit' in tests/for-you.test.mjs covers delay, dedupe across restart, the limit and its summary, and the off switch, with an injected clock."
    check:
      command: "grep -q 'a new Morse question notifies once, after its delay, within the hourly limit' tests/for-you.test.mjs && node --test tests/for-you.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/MORSE.md's 'Operator surfaces' and docs/CONFIG.md describe the notification, its delay, limit and switch, and note that Ghostty shows it even while its window is focused."
    check:
      command: "grep -q 'notify.perHour' docs/CONFIG.md"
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
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: lib/morse/attention.mjs }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/ClickSurfaces.dc.html }
  outputs:
    - { kind: interface, ref: "Morse OSC 777 notifications", ac: [AC1] }
    - { kind: doc, ref: "docs/CONFIG.md", ac: [AC2] }
  effects:
    writes: ["ops/for_you.mjs", "ops/ops_menu.zsh", "docs/MORSE.md", "docs/CONFIG.md", "tests/for-you.test.mjs"]
    changes: [config-schema]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 64.695851, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 1096, cache_creation: 843913, cache_read: 247411517, output: 422893 }, context_pct: 81.3 }
---

Ghostty shows OSC 9 and OSC 777 notifications, and clicking one focuses the terminal that sent it. Sending from the Ops pane's own collection makes that click land on the Ops menu, where FOR YOU and the console are. The delay and the hourly limit keep it from becoming noise; an open Ghostty discussion asks for focused windows to suppress notifications, which it does not yet.

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.
