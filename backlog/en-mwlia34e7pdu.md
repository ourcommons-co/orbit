---
id: EN-MWLIA34E7PDU
title: "Pretype operator-only commands at the prompt wherever a view would ask for a paste"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
tags: [ui]
depends_on:
  - EN-MWK1WMD4O20O
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: "A pure function lists, per view, the commands a view tells the operator to run by hand (for example NOT LANDED's `wt stranded`, UNBLOCK's answer command, MERGE QUEUE's fix, WORKTREES' `orbit morse transfer abort <ticket>`, Morse's grant, run and stop once EN-MWK1WMD4O20O has landed), each built from the row's own ids, never from worker or task text. A `p` key in those views leaves the menu and places the command on the next prompt with `print -z` for the operator to read, edit and submit; nothing is run. A row with no such command shows no `p` hint. The test 'p pretypes the row command and runs nothing' in tests/ops-ui.test.mjs covers each listed view, a hostile id refused by the id pattern, and that the shell history and the project are unchanged."
    check:
      command: "grep -q 'p pretypes the row command and runs nothing' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/OPS-MENU.md's 'Keys and glossary' and each listed view's section name `p` and the command it places."
    check:
      command: "grep -q 'p pretype' docs/OPS-MENU.md"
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
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/ops_view.sh }
    - { kind: path, ref: ops/menu_sections.mjs }
  outputs:
    - { kind: interface, ref: "p pretype in Ops views", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: ["ops/ops_menu.zsh", "ops/ops_view.sh", "ops/pretype.mjs", "docs/OPS-MENU.md", "tests/ops-ui.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 107.552671, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 1918, cache_creation: 1319566, cache_read: 419048256, output: 658941 }, context_pct: 35.4 }
---

Orbit already pretypes (`_agent_pretype` and `print -z` in ops/agents.zsh), and EN-MWK1WMD4O20O pretypes Morse's grant, run and stop. Operator-only commands must stay typed by the operator, so placing them at the prompt is the most this can do; it removes the copy and paste, not the decision.

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.

Carried from EN-MWLIA2ZWJSCA (2026-11-19): a row with a pretype command also copies it with y (ops/copy.mjs `copy`, the same toast and credential refusal); the test covers one such row.

## Agent decisions

Agent decision (2026-11-19, yolo): UNBLOCK and MERGE QUEUE get no p command. Why: UNBLOCK prints no hand-run command (its questions are answered inside /unblock, which u opens), and MERGE QUEUE's fix is the project's merge-status text, which AC1 forbids building a command from. Alternatives: pretype `claude /unblock` (rejected: u already opens it in its own tab with the day's worktree, which a bare command would skip); parse the merge-status advisory (rejected: not Orbit's own ids).
Agent decision (2026-11-19, yolo): the p hint comes from a table built once when the menu opens (one node start), read by an awk focus transform; p itself checks its row when pressed. Why: no node start on every move (docs/research/ops-latency.md), and p is always right even for a row that arrived later. Alternatives: a node transform on every focus (rejected: a node start per move); always show p (rejected: AC1 says a row with no command shows no p hint).
Agent decision (2026-11-19, yolo): WORKTREES pretypes a transfer abort only while exactly one transfer waits. Why: the row is one line for the whole view, so with two the command could name the wrong ticket. Alternatives: the newest transfer (rejected: may not be the one the operator reads); a picker (rejected: a second act for a command that is only placed).
