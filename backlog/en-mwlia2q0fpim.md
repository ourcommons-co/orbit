---
id: EN-MWLIA2Q0FPIM
title: "Clickable key hints and lens bars in the Ops pickers"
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
    text: "The shared picker (`ops_fzf` in ops/fzf_style.sh) binds fzf's click-footer and click-header events: clicking a key hint in the footer does what its key does, and clicking a lens name in BACKLOG's lens bar switches to it, through the same transform the key uses. Hints that run nothing on their own (`↑↓ move`, `type to filter`) do nothing when clicked, and a click on a hint that writes or launches (`enter run`, `d dispatch`) behaves exactly as its key, including any review the key opens. The test 'a clicked hint does what its key does' in tests/ops-ui.test.mjs drives real fzf over a pseudo-terminal with SGR clicks on the footer and the header."
    check:
      command: "grep -q 'a clicked hint does what its key does' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/OPS-MENU.md's 'Keys and glossary' says hints and lens names are clickable, and its 'Behaviour the tests pin' names the test."
    check:
      command: "grep -q 'a clicked hint does what its key does' docs/OPS-MENU.md"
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
    - { kind: path, ref: ops/fzf_style.sh }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/backlog.zsh }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/ClickSurfaces.dc.html }
  outputs:
    - { kind: interface, ref: "clickable footer and lens bar", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: ["ops/fzf_style.sh", "ops/backlog.zsh", "docs/OPS-MENU.md", "tests/ops-ui.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 90.81278, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 1374, cache_creation: 1078188, cache_read: 358763701, output: 521452 }, context_pct: 11.1 }
---

Orbit needs fzf 0.73 or later, which reports clicks on the header and footer. Every picker draws its key hints through the shared footer, so one change makes them clickable everywhere.

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.

## Agent decisions

Agent decision (2026-11-19, yolo): a clicked hint runs its key through `trigger(<key>)`, so a hint whose key accepts (`enter run`) does so on one click, as AC1 requires; writes still pass the reviews those keys open. Why: AC1 says a clicked hint behaves exactly as its key. Alternatives: clicks only select (rejected: contradicts AC1); a confirm before every clicked hint (rejected: doubles existing reviews).
Agent decision (2026-11-19, yolo): the lens-bar click falls back to the click column when fzf reports the whole tab-delimited field as the word. Why: one transform serves both cases without changing how the header is drawn. Alternatives: redraw the lens bar outside the delimiter (rejected: beyond this task); match the whole bar to one lens (rejected: cannot tell which was clicked).
