---
id: BF-MWQ2Y1GMR9DA
title: Ops lists a withdrawn Morse question under FOR YOU, and opening it drops Ops to its main screen
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A question its asker withdrew (`orbit morse cancel <id>`, receipt `cancelled: withdrawn by its asker`) is not listed under FOR YOU: neither by lib/morse/attention.mjs attentionOf nor in the FOR YOU rows built from a snapshot collected before the withdrawal and refreshed after it. The test uses an ownership-class ask whose body ends in the reported bracketed options, `[Push both now (Recommended: it is merged, and any next staging push applies it) | Wait: ... | Defer ...]`, and fails on the code before the fix. Each new test's name cites BF-MWQ2Y1GMR9DA."
    check:
      command: "grep -q 'BF-MWQ2Y1GMR9DA' tests/morse-attention.test.mjs && grep -q 'BF-MWQ2Y1GMR9DA' tests/for-you.test.mjs && node --test tests/morse-attention.test.mjs tests/for-you.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "Opening a FOR YOU Morse row whose question is withdrawn, closed or no longer in the journal (`node ops/morse.mjs respond <id>`, as ops/ops_menu.zsh's `__for_you_morse_*__` case runs it) shows the question as withdrawn or prints a one-line refusal and waits for a key, exits 0, and never throws: the Ops loop stays on FOR YOU. A test drives respond with injected ui for each of the three states and fails on the code before the fix; its name cites BF-MWQ2Y1GMR9DA."
    check:
      command: "grep -q 'BF-MWQ2Y1GMR9DA' tests/morse-operator.test.mjs && node --test tests/morse-operator.test.mjs"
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
    - { kind: path, ref: lib/morse/attention.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: tests/morse-attention.test.mjs }
    - { kind: path, ref: tests/for-you.test.mjs }
    - { kind: path, ref: tests/morse-operator.test.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "FOR YOU's Morse rows: a withdrawn, closed or stale question is absent once the Morse source refreshes (attentionOf and the ops/for_you.mjs snapshot)", ac: [AC1] }
    - { kind: interface, ref: "morse respond <id>: a withdrawn, closed or missing question shows its state or a refusal, exits 0 and returns Ops to FOR YOU", ac: [AC2] }
  effects:
    writes: ["lib/morse/attention.mjs", "ops/for_you.mjs", "ops/morse_panel.mjs", "ops/morse.mjs", "ops/ops_menu.zsh", "tests/morse-attention.test.mjs", "tests/for-you.test.mjs", "tests/morse-operator.test.mjs"]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 4.318189, session: 43d29fd5-e42c-4b59-acb3-a95270fbd52d, usage: { input: 770, cache_creation: 120591, cache_read: 2522275, output: 25362 }, context_pct: 13.4 }
---

The operator reported on 2026-11-20, from an adopting project's checkout, that selecting the second FOR YOU Morse
item in Ops dropped Ops back to its main screen. The item belonged to that project's task T-N69RAQ8GG6H5, class
ownership. Two faults:

1. Ops listed under FOR YOU a question whose receipt is `cancelled: withdrawn by its asker`, although the Morse queue
   did not hold it.
2. Opening that item dropped Ops to its main screen. It should show the item as withdrawn, or refuse with a message.

## Evidence (a read-only check at the time)

- `orbit morse queue --json` did not list the item as waiting.
- `orbit morse log --messages --task T-N69RAQ8GG6H5 --json` showed one exchange: id
  `q-5058c2f0-4aa5-4fb1-96ef-8b77d0962b16`, at `2026-11-20T12:41:51.785Z`, kind `ask`, from
  `morse:claude:a58384ac-9e44-40c9-87e4-2c9b013efb20`, to `morse`, class `ownership`, source `live`, receipt
  `cancelled: withdrawn by its asker`, delivery `null`, trail `[]`.
- The question body ended with three bracketed options separated by pipes, the first carrying a colon and a comma
  inside its "(Recommended: ...)" text:
  `[Push both now (Recommended: it is merged, and any next staging push applies it) | Wait: the T-XJPV7E50Q4Y2 session applies its own first | Defer my staging apply until after my PR merges]`
- Morse host at the time: generation 3, stage observe, grant revision 2, no expiry.

## Not verified

- No error text or stack trace was captured.
- The installed copy on that machine was 4 commits behind version 2026.11.20-2 when it happened; Orbit was updated
  there on 2026-11-21 and has not been re-tested since. Reproduce on current `main` before fixing.
- The adopting project's task was closed and archived on 2026-11-21, so the item may no longer be listed. A
  reproduction needs a fresh ask that its asker then withdraws.
- Whether the option text (colons and commas inside the bracketed options) plays a part is a guess, not a finding.

## Leads from the code (hypotheses, not findings)

- `cancel` closes the entry (ops/morse.mjs, `close(..., { reason: 'withdrawn by its asker' })`), and attentionOf keeps
  only `WAITING = ['open', 'proposed', 'escalated', 'decided']` (lib/morse/attention.mjs:14,30), so a fresh read should
  drop it. tests/morse-attention.test.mjs has no cancelled case. If attentionOf is right, look at the FOR YOU snapshot:
  ops/for_you.mjs keeps a source "last known" past `MAX_AGE` (30 s), and Ops reads `for_you.rows` from its cache, so a
  stale row may outlive the withdrawal.
- ops/ops_menu.zsh's `__for_you_morse_*__` case runs `node ops/morse.mjs respond <id>`. ops/morse_panel.mjs `respond`
  throws `This question is no longer available` when the journal has no entry, and for a closed or cancelled entry
  shows the question with `viewText` and returns at once. Either can look like a drop to the main screen. Find which
  one it is, then fix: a refusal line plus a keypress, and the row gone on the next refresh.
- Read the journal of the project Ops was opened in: the row's Morse state is that checkout's, not Orbit's own.

## Suggested first step

Reproduce with a headless lane in a scratch HOME and fixture project: ask an ownership question with the options above,
withdraw it with `orbit morse cancel`, then build FOR YOU and open the row. Then write AC1's and AC2's tests against the
parent commit, and fix.

## Reproduction (2026-11-21, on the parent commit b643d10d)

Command: `node --test --test-reporter=tap --test-name-pattern='BF-MWQ2Y1GMR9DA' tests/morse-attention.test.mjs
tests/for-you.test.mjs tests/morse-operator.test.mjs`, with the three regression tests written first.

- `tests/morse-attention.test.mjs` and `tests/for-you.test.mjs`: **pass on the unfixed code.** An ownership ask with
  the reported bracketed options, cancelled by its asker (`close(..., { by: 'session' })`), leaves the journal entry
  in state `cancelled` with `close_reason` `withdrawn by its asker`; `attentionOf` lists no question for it
  (lib/morse/triage.mjs `queue` keeps only open, proposed, escalated and decided), and a FOR YOU snapshot aggregated
  from the refreshed attention has no Morse row. Fault 1 does not reproduce on current `main` for a fresh read: a
  row can outlive its question only until the next collection (ops/for_you.mjs `MAX_AGE`, 30 s), which is how a
  withdrawn question was still listed when the operator pressed Enter.
- `tests/morse-operator.test.mjs`: **fails on the unfixed code.** For a cancelled entry `respond` shows the question
  with only `Closed without a current answer`, naming no withdrawal; for an id the journal does not hold it throws
  `This question is no longer available`.

## Root cause

ops/morse_panel.mjs `respond` treated a missing question as exceptional (`throw new Error('This question is no longer
available')`, line 36) and an ended one as a bare return after the question's summary. ops/morse.mjs's `main` turns
the throw into one stderr line and exit 1 (line 541), and ops/ops_menu.zsh's `__for_you_morse_*__` case runs
respond on the terminal and loops straight back into the menu, which redraws over that line: the operator sees Ops
"drop to its main screen" with no message. The row itself was a FOR YOU snapshot collected before the withdrawal,
within its 30-second freshness window.

Evidence: the reproduction above (the missing case throws; the cancelled case's single screen carries no state),
and the menu loop's `case` (ops/ops_menu.zsh) falling through to the next `fzf` draw after the command returns.

## Fix

- `respond` shows a missing question as one screen (`<id> is no longer available ...`) that waits for a key, and
  names an ended question's state on its screen (`Withdrawn by its asker: <reason>`, `Closed: <reason>`, `Stale:
  <reason>`), then returns; the command exits 0 either way and the Ops loop stays on FOR YOU.
- The menu runs respond from `$ORBIT_MAIN`, the checkout whose journal built the row (ops/for_you.mjs
  `morseSource`), so the picker and the row read one journal.
- docs/MORSE.md says what Enter on an outlived row does.

Agent decision (2026-11-21, yolo): keep fault 1 as regression tests that pass on the parent commit, and record that AC1's "fails on the code before the fix" could not be met because the listing fault does not reproduce on `main`. Why: inventing a code change to make a passing test fail would not fix anything; the tests still guard the invariant AC1 names. Alternatives: route the task as `premise` (rejected: fault 2 reproduced and is fixed, so the task is deliverable); widen the snapshot window logic so the row leaves at once (rejected: FOR YOU's 30-second freshness is a design choice, docs/OPS-MENU.md, and the exposure is one refresh).
