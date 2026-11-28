---
id: EN-MWLIA2ZWJSCA
title: "Copy without selecting: y copies a body, an id or a command through OSC 52"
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
    text: "A shared helper writes text to the clipboard with OSC 52 (bounded at 64 KB, control characters removed), only to a terminal. `y` copies the selected row's main value: the task id in BACKLOG, the command a pretyped action would place, the message body in Morse's MESSAGES view where it exists, and the question text in FOR YOU; each confirms with a one-line toast (`✓ copied T-MW1Q`) and never copies a credential-shaped value (the existing redaction rule refuses it with a toast). The test 'y copies the row value and refuses a secret' in tests/ops-ui.test.mjs covers the views, the bound, the toast and the refusal, capturing the escape sequence."
    check:
      command: "grep -q 'y copies the row value and refuses a secret' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/OPS-MENU.md's 'Keys and glossary' lists `y` and what each view copies; docs/STYLE.md names the toast."
    check:
      command: "grep -q 'y copy' docs/OPS-MENU.md"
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
    - { kind: path, ref: ops/style.mjs }
    - { kind: path, ref: ops/fzf_style.sh }
    - { kind: path, ref: ops/backlog.zsh }
    - { kind: path, ref: ops/ops_view.sh }
  outputs:
    - { kind: interface, ref: "y copy helper and bindings", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: ["ops/style.mjs", "ops/fzf_style.sh", "ops/backlog.zsh", "docs/OPS-MENU.md", "docs/STYLE.md", "tests/ops-ui.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 95.857375, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 1594, cache_creation: 1175195, cache_read: 375063397, output: 571838 }, context_pct: 20.9 }
---

Ghostty lets programs write the clipboard by default (`clipboard-write`), so copying needs no mouse selection.

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.

## Agent decisions

Agent decision (2026-11-19, yolo): BACKLOG copies with ctrl-y, not a bare y. Why: the list filters on typed text, and the repository test forbids bare printable keys there (as ctrl-d for dispatch). Alternatives: bare y (rejected: fires while typing a filter); copy only from the full task view (rejected: needs an extra step for the common case).
Agent decision (2026-11-19, yolo): copying the command a pretyped action would place lands with EN-MWLIA34E7PDU, which creates those commands; this task ships the helper it will use. Why: no view has such a command before that task. Alternatives: invent per-view commands here (rejected: duplicates and pre-empts that task's pure command list); reorder the tasks (rejected: the programme fixes the order).
Agent decision (2026-11-19, yolo): the Ops menu footer gains no y hint; y is listed in the KEYS lens. Why: y copies only on FOR YOU Morse question rows, and the footer is fitted to narrow widths. Alternatives: always show y copy (rejected: promises a copy on rows with none); a per-row footer (rejected: a transform per move for one key).
