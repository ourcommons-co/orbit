---
id: EN-MWLIA2KXVLJT
title: "OSC 8 links on task ids, pull requests and file paths in Orbit views"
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
    text: "A shared helper in ops/style.mjs wraps a task id (to its file on the project's remote, or a file:// link to the main checkout when no remote is known), a pull request number (to its GitHub URL) and a repository path (file://) in an OSC 8 hyperlink, only when colour is on and stdout is a terminal; under NO_COLOR, a pipe or `--json` the text is plain. Only https and file links are produced, from Orbit's own data (never a URL taken from worker, agent or task text), and the visible text and its cell width are unchanged, so fitRow and every width test hold. HOME, BACKLOG's preview, FOR YOU's detail and the Morse console use it. The test 'Orbit links ids, pull requests and paths without changing their width' in tests/ops-ui.test.mjs covers the three kinds, NO_COLOR, a pipe, a hostile task title holding a URL and cell widths."
    check:
      command: "grep -q 'Orbit links ids, pull requests and paths without changing their width' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/STYLE.md says when Orbit emits OSC 8 links, what they point to and that Cmd+click opens them in Ghostty, and docs/OPS-MENU.md names the views that carry them."
    check:
      command: "grep -q 'OSC 8' docs/STYLE.md"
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
    - { kind: path, ref: ops/style.mjs }
    - { kind: path, ref: ops/menu_sections.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/ClickSurfaces.dc.html }
  outputs:
    - { kind: interface, ref: "OSC 8 link helper", ac: [AC1] }
    - { kind: doc, ref: "docs/STYLE.md", ac: [AC2] }
  effects:
    writes: ["ops/style.mjs", "ops/for_you.mjs", "ops/backlog_view.mjs", "ops/morse_home.mjs", "docs/STYLE.md", "docs/OPS-MENU.md", "tests/ops-ui.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 56.907988, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 1002, cache_creation: 796118, cache_read: 213618582, output: 390566 }, context_pct: 76.4 }
---

Ghostty's regex `link` setting cannot be set yet, but it opens OSC 8 hyperlinks on Cmd+click and previews them on hover. Emitting them for what Orbit already prints saves copying ids and numbers into a browser or editor.

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.
