---
id: BF-MWSQT6O3DZ2C
title: "The Morse picker reads a terminal's replies whole: none closes it, and input pending at open is dropped"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWSJTA6Z1CKD
  - BF-MWSXI5C9MVYX
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The shared Morse picker (pick, ops/morse_terminal.mjs) neither closes nor selects for a terminal's reply. With the OSC reply ESC]11;rgb:1/2 ST, the mode reply ESC[?2026;2$y, the cell-size reply ESC[6;20;10t and a reply split over two reads, each written to its input while open, the picker is still open on the same row; a lone esc still closes it, an SGR click still selects, and 1-9, tab and the arrows still move. Input waiting in the terminal before its first screen (a lone ESC, or any of those replies, on a pseudo-terminal) does not close it either. The case 'a terminal reply neither closes the picker nor selects in it' in tests/morse-operator.test.mjs holds it and fails on the code before the fix, where decodeInput reads the ESC of each of the first two as escape."
    check:
      command: "grep -q 'a terminal reply neither closes the picker nor selects in it' tests/morse-operator.test.mjs && node --test tests/morse-operator.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/morse_terminal.mjs" }
    - { kind: path, ref: "ops/morse_console.mjs" }
    - { kind: path, ref: "tests/morse-operator.test.mjs" }
    - { kind: path, ref: "tests/helpers/morse-console-pty.py" }
  outputs:
    - { kind: interface, ref: "pick and decodeInput: a terminal's reply is taken whole and ignored; input pending at open is dropped", ac: [AC1] }
  effects:
    writes: ["ops/morse_terminal.mjs", "ops/morse_console.mjs", "tests/morse-operator.test.mjs", "backlog/bf-mwsqt6o3dz2c.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20ab5-a994-75a2-b601-563bf70e3e76, usage: { input: 89170, cache_read: 1966464, output: 11911 }, context_pct: 22.7 }
---

A terminal's reply closes the Morse picker (respond from FOR YOU, the panel, the console's lanes), and so does an ESC
that was waiting in the terminal when it opened. Found while fixing BF-MWSJTA6Z1CKD, which gave the console a reader of
its own (`keyReader`, ops/morse_console.mjs); the picker still has `decodeInput`.

## What is wrong

Seen on BF-MWSJTA6Z1CKD's branch, Node v26.10.0, with `pick` run on a pseudo-terminal by
tests/helpers/morse-console-pty.py under a zsh wrapper that starts node once the bytes are typed:

- A lone ESC pending at open: the picker draws once and returns null.
- `ESC]11;rgb:1 ST` and `ESC[?2026;2$y` pending at open: the same.
- `decodeInput` (ops/morse_terminal.mjs:27) says why. `OTHER_CSI` takes only `[0-9;<?]*` and a letter, and no OSC or DCS,
  so what it does not know becomes `escape` and then one event a character: the mode reply is
  `["escape","[","?","2","0",...]`, the OSC reply `["escape","]","1","1",...]`. A reply split over two reads is the same
  (`ESC[6;20` then `;10t`), since each chunk is decoded by itself.

## Root-cause hypothesis

`decodeInput` decodes each chunk alone and by a partial grammar, and `pick` acts on whatever was in the terminal before it
drew. Confirming evidence: the named case on the parent commit. It is refuted if the picker stays open there.

## How

Follow templates/kinds/bugfix.md. The console's `keyReader` already has the grammar, the escape deadline and the settle
before the first frame; share it (moved to ops/morse_terminal.mjs, or a module of its own) rather than write a second
one, keeping the picker's SGR mouse events. `textInput` reads through readline's own line editor: say in the task whether
a reply reaches it too, and leave it.

## Tests that prove it

The named case, in process for the replies and on a pseudo-terminal for the input pending at open.

## Reproduction and diagnosis

Before runtime changes, on parent HEAD, `node --test --test-name-pattern='a terminal reply neither' tests/morse-operator.test.mjs` exits 1: OSC, mode, and split cell-size cases close the picker; a complete cell-size reply already passes. `ops/morse_terminal.mjs:27-33` matches only partial CSI grammar and turns an unmatched ESC into escape, which `act` treats as close at line 98. The hypothesis above is confirmed; preserving per-reader sequence state and consuming whole replies addresses that cause. Pending-at-open input also needs the console's existing settle-before-frame behavior.

The queued-input PTY regression also fails on the parent implementation: `node --test --test-name-pattern='input pending at picker' tests/morse-operator.test.mjs` exits 1, with queued ESC producing `RESULT=null` before a deliberate selection can be made. Both regressions pass with the shared reader. The PTY wrapper puts input in noncanonical mode before queuing bytes; it starts Node only after the driver's touch acknowledgement. Tests wait for actual frames, not guessed opening delays.

## Implementation and sibling search

Moved the console's stateful keyReader and settle-before-frame procedure to ops/morse_terminal.mjs. The console keeps its existing key map; the picker supplies its navigation map and SGR mouse callback. A persistent reader consumes split replies; decodeInput uses the same grammar for complete chunks. Cleanup resets the reader's escape deadline. Raw data still runs before any existing readline keypress listener, preventing a second interpretation of replies left by earlier prompts.

A real-PTY probe of textInput with `ESC]11;rgb:1/2 ST` followed by enter returned `11;rgb:1/2`: readline's line editor does receive reply payload. Left unchanged as requested. Sibling search (`rg 'decodeInput|emitKeypressEvents' ops/morse* ops/aristotle_bar.mjs`) found the separate Aristotle bar chunk decoder; it is outside this initiative and was not changed or minted. Its current grammar warrants separate review. No other Morse raw decoder remains.

Agent decision (2026-11-24, yolo): share the reader and opening settle in morse_terminal, keeping consumer-specific navigation and mouse callbacks. Why: one grammar fixes both picker replies and split reads while preserving console behavior. Alternatives: patch the picker regex only (rejected: loses state across reads); replace picker input with readline keypress events (rejected: terminal replies leak typed characters).

Lesson: none; the violated invariant is captured by regression tests.
