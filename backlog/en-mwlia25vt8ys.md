---
id: EN-MWLIA25VT8YS
title: "BACKLOG multi-dispatch: mark ready tasks by key or click and dispatch them from one review"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
tags: [ui]
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: "BACKLOG's ready lens runs the shared picker in multi mode: Tab marks a row, ctrl-a marks all, a click on a row's mark column toggles it, and the footer counts the marks. `d` with one or more marks opens one review built by a pure function: each task with its provider and model as the Router would choose, how many start now under the project's admission ceiling and how many wait, and any that `ready` refuses (named with its reason and never launched). Confirming dispatches each through `orbit dispatch --headless` under the shared admission lock, so a live run, a drain or Morse holding a task is still refused for it; Escape dispatches nothing. A task not in the ready lens cannot be marked. The test 'marked ready tasks dispatch from one review and respect the ceiling' in tests/ops-backlog.test.mjs covers the review text, the ceiling split, a refused task and Escape."
    check:
      command: "grep -q 'marked ready tasks dispatch from one review and respect the ceiling' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/OPS-MENU.md's BACKLOG section describes marking, `d` with marks, the review and what waits, and says this is the operator's own dispatch (AGENTS.md), not a drain; its 'Behaviour the tests pin' names the test."
    check:
      command: "grep -q 'marked ready tasks dispatch from one review' docs/OPS-MENU.md"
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
    - { kind: path, ref: ops/backlog.zsh }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: path, ref: ops/fzf_style.sh }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/morse/admission.mjs }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/ClickPickers.dc.html }
  outputs:
    - { kind: interface, ref: "BACKLOG marks and the dispatch review", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: ["ops/backlog.zsh", "ops/backlog_view.mjs", "docs/OPS-MENU.md", "tests/ops-backlog.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 75.0909, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 1206, cache_creation: 918068, cache_read: 292385561, output: 463221 }, context_pct: 88.7 }
---

Dispatching several ready tasks today is one at a time. Marking them and confirming once keeps dispatch the operator's act (AGENTS.md) while removing the repetition. It is a one-off launch of what was marked, not a drain, and it leaves the drain and Morse's coordinate stage as they are.

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.
