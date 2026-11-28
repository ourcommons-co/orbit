---
id: EN-MWK1WL0D7XVX
title: "WORKTREES shows a worktree with a pending Morse transfer and who it is going to"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on:
  - T-MWER8SVF7PY4
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "A worktree with a pending transfer ticket shows a transfer marker with the successor and the ticket's state, built by a pure function over fixture rows; a worktree with none is unchanged. The test 'a worktree row shows its pending transfer' in tests/ops-worktrees.test.mjs covers pending, released and aborted tickets."
    check:
      command: "grep -q 'a worktree row shows its pending transfer' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's WORKTREES section describes the transfer marker and names the test, and docs/MORSE.md's operator-surfaces line about the pane is true."
    check:
      command: "grep -q 'pending transfer' docs/OPS-MENU.md"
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
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: lib/morse/transfer.mjs }
  outputs:
    - { kind: interface, ref: "WORKTREES pane", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: ["ops/agents.zsh", "ops/worktrees.mjs", "docs/OPS-MENU.md", "tests/ops-worktrees.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 4.720336, session: a8d7d599-5120-4fdb-ba8e-82533d7185f4, usage: { input: 1190, cache_creation: 116733, cache_read: 3838904, output: 28281 }, context_pct: 12.9 }
---

docs/MORSE.md ('Operator surfaces') says the worktrees pane shows transfers; it shows nothing. Runs after the lock hand-over task because both edit ops/agents.zsh.

Agent decision (2026-11-18, yolo): the transfer marker's pure function (`transferMarker`) lives in `ops/clean_view.mjs`, the WORKTREES renderer, and the renderer's CLI reads the tickets through `lib/morse/attention.mjs` for the MAIN record's path; `ops/agents.zsh` is unchanged. Why: the spec's `ops/worktrees.mjs` does not exist, the view's other row decisions already live in clean_view.mjs, and a new runtime file needs inventory rows; the facts stream already carries MAIN, so the zsh needs no new record. Alternatives: a new `ops/worktrees.mjs` module (rejected: a one-function file plus inventory and coverage rows for no gain); a TRANSFER record emitted by `_wt_facts` in zsh (rejected: an extra node spawn in the fact gatherer to print what the renderer can read itself).
