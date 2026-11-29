---
id: T-MWMGMZT4GYLI
title: Verify the quick terminal's Morse console live in Ghostty
type: T
status: WONTFIX
owner: operator
stream: needs_operator
kind: feature
points: 2
tags: [ui]
depends_on:
  - EN-MWLIA2AQF8G2
  - BF-MWSJTA6Z1CKD
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "On Ghostty 1.4 with the shipped config, the quick terminal (ctrl+`) is pulled down from a disposable Agent Deck window of a fixture project with `morse.enabled` (never the operator's own tabs) and observed: whether its shell has `GHOSTTY_QUICK_TERMINAL=1` (ps eww of the shell), which project `_ops_quick_project` resolved and why (whether `front window` named the deck window or the quick terminal itself), that `orbit morse console` ran there, and that hiding and pulling it down again returns to the same console. The run records these, the Ghostty version, the commit and any failing step's exact stderr in docs/research/quick-terminal-console-qualification.json; a test 'the quick terminal qualification record says what was observed' in tests/ops-ui.test.mjs reads it and pins its fields."
    check:
      command: "grep -q 'the quick terminal qualification record says what was observed' tests/ops-ui.test.mjs && node --test --test-name-pattern='the quick terminal qualification record says what was observed' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: docs-updated
    text: "docs/MORSE.md's 'Pull it down' states the live status from that record. If `front window` names the quick terminal rather than the deck window, the focused-window lookup is changed to one that names the deck (or removed, leaving the last project), and that change is made or minted."
    check:
      command: "grep -q 'quick-terminal-console-qualification' docs/MORSE.md"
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
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: tests/ops-ui.test.mjs }
    - { kind: path, ref: ghostty/config.ghostty }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: fixture, ref: "docs/research/quick-terminal-console-qualification.json, read by 'the quick terminal qualification record says what was observed' in tests/ops-ui.test.mjs", ac: [AC1] }
    - { kind: doc, ref: "docs/MORSE.md, 'Pull it down': the live status from the record, and the focused-window lookup as the record leaves it", ac: [AC2] }
  effects:
    writes: ["docs/research/quick-terminal-console-qualification.json", "tests/ops-ui.test.mjs", "docs/MORSE.md", "docs/OPS-MENU.md", "ops/agents.zsh", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: ops, detail: "access: a person at the machine to pull the quick terminal down in a live Ghostty 1.4 and read it. Swept by DO-MWXJLF7QVFTQ." }
---

## Review note (2026-11-27, checked at the head after #1582)

Still wanted; nothing is done. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. Its spec block was already complete. One
check changed.

AC1 ran the whole of tests/ops-ui.test.mjs after its grep, which takes over three minutes and cannot finish inside
the check's 300 s on a busy machine. It now runs only the named test. Both checks fail today.

**What an agent writes first, with nobody at the machine:** the run script (it opens a disposable window, runs the
function, reads the terminals' sizes and writes the version, the commit, the sizes and any error output to the
record), the record's shape, and the named test, which should hold docs/MORSE.md to what the record says, as the
Aristotle qualification test does for its document. **The operator's step** is the live run in a real Ghostty
window. AC2's check passes on a mere mention of the record's name (`quick-terminal-console-qualification`); the named test is what
ties the document to the record, and that is reviewed in the pull request.

Needs a person at the machine: AC1's run pulls the quick terminal down in a real Ghostty 1.4 on macOS and reads what it shows, which no headless run or CI runner can do (the catalogue's nearest capability is `macos-only`; it has none for a live window). An agent prepares the steps, the record's shape, the test and the docs; the operator does the pull-downs in a disposable window and the record is filled from what was observed, never from a guess.

EN-MWLIA2AQF8G2 made the quick terminal open the Morse console. Ghostty 1.4 has no quick-terminal command (`command` applies to every new terminal, `initial-command` only to the first), so the shell layer (`ops/agents.zsh`, `_ops_quick_console_once`) keys on `GHOSTTY_QUICK_TERMINAL=1`, which Ghostty's macOS QuickTerminalController sets on each quick-terminal surface (read from Ghostty's source; the 1.4.0 binary carries the name). It is pinned only against stubs (tests/ops-ui.test.mjs): nobody has pulled it down in a real Ghostty. The open question is `_ops_quick_project`'s focused-window lookup (`working directory of focused terminal of selected tab of front window`): while the quick terminal is down, `front window` may be the quick terminal itself, whose folder is the home directory, so the lookup falls back to the last project an Ops tab recorded. The console then opens for the last project rather than the focused one.

Waits for BF-MWSJTA6Z1CKD (added 2026-11-23): a live Ghostty check of a console that closes at once, types stray input and flickers would record that defect and not this behaviour.

Sweep (2026-11-27, DO-MWXJLF7QVFTQ): operator, routed ops so an unattended grant does not launch it. Evidence: the summary says it needs a person at the machine, since AC1 pulls the quick terminal down in a real Ghostty 1.4 on the operator's desktop.
