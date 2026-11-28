---
id: BF-MWSQT72BQ1J8
title: Enter on a FOR YOU transfer row leaves the transfer's status on screen to read
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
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
    text: "Enter on a FOR YOU transfer row (`__for_you_morse_tr-…__`) leaves the transfer's status on screen until the operator presses a key. The menu loop's respond arm run on a pseudo-terminal (tests/helpers/ops-menu-pty.mjs onTty) for a transfer id, with a stub OPS_DIR/morse.mjs that prints 'tr-0001  pausing' and exits 0, shows that line and a press-any-key prompt, and goes on only after a key. For a question id, a respond that exits 0 still returns at once with no prompt, and one that exits non-zero still waits. The case 'a FOR YOU transfer row shows its status until a key' in tests/ops-morse.test.mjs holds it and fails on the code before the fix, where the arm returns at once."
    check:
      command: "grep -q 'a FOR YOU transfer row shows its status until a key' tests/ops-morse.test.mjs && node --test tests/ops-morse.test.mjs"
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
    - { kind: path, ref: "ops/ops_menu.zsh" }
    - { kind: path, ref: "ops/for_you.mjs" }
    - { kind: path, ref: "ops/morse.mjs" }
    - { kind: path, ref: "tests/ops-morse.test.mjs" }
  outputs:
    - { kind: interface, ref: "the menu loop's __for_you_morse_*__ arm: a transfer's status waits for a key", ac: [AC1] }
  effects:
    writes: ["ops/ops_menu.zsh", "tests/ops-morse.test.mjs", "backlog/bf-mwsqt72bq1j8.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20ad6-ee64-74b0-9a77-5541ccf5fd15, usage: { input: 72559, cache_read: 522240, output: 3326 }, context_pct: 15.6 }
---

Enter on a Morse transfer in FOR YOU prints the transfer's status and exits 0, and the Ops menu's fzf paints over it at
once, so the operator sees nothing happen. Found while fixing BF-MWSJTA6Z1CKD, from reading the code; not run live.

## What is wrong

- FOR YOU lists a pending transfer (ops/for_you.mjs:160, `morse-transfer`) under a `__for_you_morse_<tr-id>__` row, and
  the loop's `__for_you_morse_*__` arm (ops/ops_menu.zsh) runs `morse.mjs respond <tr-id>`.
- `respond` hands a `tr-` id to `transferCommand(['status', id])` (ops/morse.mjs, `case 'respond'`), which prints one
  line and returns 0 (lib/morse/transfer.mjs).
- After BF-MWSJTA6Z1CKD the arm waits for a key only on a non-zero exit (`_ops_morse_failed`), as that task asked: on 0
  the loop opens fzf in the alternate screen over the line.

## Root-cause hypothesis

The arm treats a transfer as respond's picker, which has nothing left to read when it exits 0; a transfer's line is the
whole output. Confirming evidence: the named case on the parent commit.

## How

Follow templates/kinds/bugfix.md. Give a transfer its own step in the arm (wait for a key whatever the status, or run it
through `_ops_run`, as `__for_you_morse_attention__` runs `status`), and leave questions as they are.

## Tests that prove it

The named case in tests/ops-morse.test.mjs, next to 'a console or respond that exits non-zero waits for a key before the
menu redraws', whose stub it can follow.

## Reproduction and implementation hypothesis (2026-11-24)

Before changing runtime code, on parent 8881d3c3, ran:
`node --test --test-name-pattern='a FOR YOU transfer row shows its status until a key' tests/ops-morse.test.mjs`.
It failed with an undelivered press-any-key key: output was `tr-0001  pausing` followed by
`RETURNED keyed=before`, with no prompt.

Hypothesis: ops/ops_menu.zsh:1642 waits only when respond fails, although ops/morse.mjs:469
routes a tr- id to the noninteractive transfer status command. A successful transfer therefore redraws
before its status can be read. The PTY's early return confirms this; a prompt and a return only after
its key would refute it. Keep the direct terminal call and wait for transfers on either exit status,
while retaining the question success/failure behavior.

## Fix and verification

Confirmed: the named PTY regression fails before the fix, then passes after the respond arm
waits on either a nonzero result or a transfer id. The same test covers transfer exit 2; the adjacent
console/question test continues to prove question exit 0 has no prompt and exit 2 waits.
`grep -q 'a FOR YOU transfer row shows its status until a key' tests/ops-morse.test.mjs && node --test tests/ops-morse.test.mjs`
passed all 16 tests; `zsh -n ops/ops_menu.zsh` passed. Suite-green remains pending CI.

Sibling search: inspected the menu's other Morse calls, respond dispatch, console and panel.
The attention row already uses the action wrapper; console/question pickers are interactive and
retain their existing behavior. No additional instance of a transfer status redraw was found.

Agent decision (2026-11-24, yolo): reuse the existing direct terminal call and key-wait helper for transfers on either exit status. Why: this preserves terminal restoration and question behavior with a single condition. Alternatives: route transfers through the logging wrapper (rejected: changes output handling unnecessarily); make every successful respond wait (rejected: adds an unwanted acknowledgement after a question picker).

Lesson: none. The violated invariant is captured in the regression test.
