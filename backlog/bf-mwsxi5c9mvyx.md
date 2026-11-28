---
id: BF-MWSXI5C9MVYX
title: The Morse question screen draws straight on any terminal, shows its whole text and is a reading view
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - BF-MWT3DF3DEQ3G
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With output post-processing (OPOST) off when they start, the Morse screens draw every row from the first column. On a pseudo-terminal whose OPOST is cleared before node starts (tests/helpers/morse-console-pty.py, given a way to ask for it; ONLCR stays set, as on the reported tab), `orbit morse respond <qid>` through its question screen and its 'Choose an action' picker, and `orbit morse console` through its first frame and one later redraw, each in the fixture project of tests/morse-console.test.mjs: replayed as a terminal does with OPOST off (a bare line feed keeps its column), no drawn row starts anywhere but column 1, and the screens read as they do with OPOST on. With OPOST on they read as today. The case 'the Morse screens draw straight with output post-processing off' in tests/morse-console.test.mjs holds it, and fails on the code before the fix, where every row after the first starts where the one before it ended (measured for the viewer: 0 CRLF, 7 bare line feeds)."
    check:
      command: "grep -q 'the Morse screens draw straight with output post-processing off' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "Ops gives respond and the full-height console a usable terminal and has one again afterwards. The FOR YOU respond arm (`__for_you_morse_*__)`) and `_ops_morse_open`'s full-height path (ops/ops_menu.zsh) run on a pseudo-terminal (tests/helpers/ops-menu-pty.mjs onTty, keepCr) after `stty -opost </dev/tty`, with a stub OPS_DIR/morse.mjs that records `stty -a` and then leaves the terminal raw, without echo and without OPOST. The stub sees opost, onlcr, icanon and echo on; after the call `stty -a` shows them on again and a line printed next starts at column 1. Starting from a terminal that was already right, its settings afterwards are the ones it had before, including one set by the operator (for example -ixon). A stub that exits 2 still leaves its message and the press-any-key prompt until a key, both starting at column 1, and one that exits 0 still returns at once with no prompt (BF-MWSJTA6Z1CKD). With no terminal there is nothing to save and nothing is said. The case 'respond and the console get a usable terminal from Ops and leave one behind' in tests/ops-morse.test.mjs holds it, next to 'a console or respond that exits non-zero waits for a key before the menu redraws' (which still passes), and fails on the code before the fix, where the stub sees -opost and what it leaves stays."
    check:
      command: "grep -q 'respond and the console get a usable terminal from Ops and leave one behind' tests/ops-morse.test.mjs && node --test tests/ops-morse.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: regression-test
    text: "viewText shows all of its text. Given the text in the task body under 'The reported text', on a fake terminal 183 columns wide and on one 32 columns wide and 12 rows high, moving down to the end shows every word of it, whole and in order, with no '…'; no row is wider than the terminal (textCols), and a word is split only when it is wider than a whole row. The same holds for a line of double-width characters and for one unbroken token of 400 characters, and a blank line stays a blank line. The width is that of the output viewText draws on, not always process.stdout's. The case 'a question reads whole: wrapped by word to the display width, nothing dropped' in tests/morse-operator.test.mjs holds it, and fails on the code before the fix, where a full-width row loses its last three characters ('bid' of 'forbids' at 183)."
    check:
      command: "grep -q 'a question reads whole: wrapped by word to the display width, nothing dropped' tests/morse-operator.test.mjs && node --test tests/morse-operator.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    covers: regression-test
    text: "viewText is a reading view and real choices keep their picker. Its lines carry no number, no selection marker and no 1-9, tab or click behaviour; its hint names no pick and no open, says how to move when the text is longer than the screen, and says what Enter and Esc do there. They do what the hint says: today both go on to what the caller does next, and neither answers, saves or closes a question. A number key, a click and a double-click on it do nothing. pick's own screens keep their numbers, marker, mouse and hint ('number keys and clicks pick an option without saving it' still passes). The case 'a reading view numbers nothing and says what enter and esc do' in tests/morse-operator.test.mjs holds it, and fails on the code before the fix, where the text is drawn as rows 1-9 under the picker's hint."
    check:
      command: "grep -q 'a reading view numbers nothing and says what enter and esc do' tests/morse-operator.test.mjs && node --test tests/morse-operator.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC5
    done: true
    text: "docs/MORSE.md ('Operator surfaces', where the picker's hints are) and docs/OPS-MENU.md ('The answer picker', in the Morse console) say that a question, a review or details opens as a reading view, how its keys differ from the picker's, and, in OPS-MENU.md's MORSE row paragraph, that Ops hands respond and the full-height console a usable terminal (output post-processing on) and restores it after. changelog.d/bf-mwsxi5c9mvyx.md has one bullet saying what the next `orbit update` changes; there is nothing to opt out of."
    check:
      command: "grep -q 'reading view' docs/MORSE.md && grep -q 'reading view' docs/OPS-MENU.md && grep -q 'output post-processing' docs/OPS-MENU.md && test -f changelog.d/bf-mwsxi5c9mvyx.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/morse_terminal.mjs }
    - { kind: path, ref: ops/morse_console.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
    - { kind: path, ref: ops/markdown_view.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: tests/morse-console.test.mjs }
    - { kind: path, ref: tests/morse-operator.test.mjs }
    - { kind: path, ref: tests/ops-morse.test.mjs }
    - { kind: path, ref: tests/helpers/morse-console-pty.py }
    - { kind: path, ref: tests/helpers/ops-menu-pty.mjs }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "pick, viewText and runConsole: each row starts at column 1 whatever the terminal's OPOST", ac: [AC1] }
    - { kind: interface, ref: "the FOR YOU respond arm and _ops_morse_open's full-height path: a usable terminal on entry, restored after", ac: [AC2] }
    - { kind: interface, ref: "viewText: the whole text, wrapped by word to its output's display width, as a reading view", ac: [AC3, AC4] }
    - { kind: doc, ref: "docs/MORSE.md, Operator surfaces; docs/OPS-MENU.md, the MORSE row and the answer picker; changelog.d/bf-mwsxi5c9mvyx.md", ac: [AC5] }
  effects:
    writes: ["ops/morse_terminal.mjs", "ops/morse_console.mjs", "ops/ops_menu.zsh", "tests/morse-console.test.mjs", "tests/morse-operator.test.mjs", "tests/ops-morse.test.mjs", "tests/helpers/morse-console-pty.py", "docs/MORSE.md", "docs/OPS-MENU.md", "changelog.d/bf-mwsxi5c9mvyx.md", "backlog/bf-mwsxi5c9mvyx.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a209b9-1b20-7f22-9826-1641c3a12f63, usage: { input: 104308, cache_read: 4210816, output: 19844 }, context_pct: 26.8 }
---

Enter on a Morse question in FOR YOU drew a staircase, dropped letters from the question, and numbered its lines as if
they were answers. The operator could not read what was being asked. This makes that screen, the pickers after it and
the console draw straight whatever mode the terminal was left in, show the whole text, and look like something to read.

## What the operator saw

2026-11-23, Ghostty, 183 by 42, with that day's installed Orbit: Enter on a Morse row under FOR YOU
(`node ops/morse.mjs respond <qid>`, the `__for_you_morse_*__` arm, not the console).

- Every line began where the one above it ended.
- The question read "... DRAIN-GRANT for…", then "s worker orbit update" on the next row: the "bid" of "forbids" was gone.
- The plain lines of text were numbered 1 to 4, under `↑↓ move · 1-9 pick · tab next · click selects · enter or
  double-click opens · esc back`.

`stty -a` on that tab while the screen was up: `-opost onlcr`, `-icanon -echo`. Leaving Ops and running `stty sane` put
it right.

### The reported text

`BF-MWSO8QNFBKG2 implementation is ready for CI/landing; the task ops route records operator installation before
2026-11-30T20:46Z after a containing version tag. DRAIN-GRANT forbids worker orbit update. Renewal T-MW8JQAKLWJ1P must
remain independent.` It is one line (wrapped here only).

## What is wrong

Verified on origin/main 2550e1cb, Node v26.10.0, except where it says otherwise.

- **The staircase.** `viewText('Question', <the text>)` run on a 42 by 183 pseudo-terminal. With OPOST on at start it
  stays on while drawn (node's `setRawMode` does not clear it): 7 CRLF, 0 bare line feeds, drawn straight. With OPOST
  cleared before start, while drawn OPOST is off and ONLCR on: 0 CRLF, 7 bare line feeds, the staircase. So the picker
  does not clear it: it inherits it and depends on it. `renderPicker` joins its rows with `\n` and `draw` writes
  `${CLEAR}${screen}\n` (ops/morse_terminal.mjs).
- **The console, by reading only.** `runConsole`'s `draw` writes `lines.join('\n')` after HOME or CLEAR
  (ops/morse_console.mjs), so it would do the same. Not run on such a terminal while minting: AC1's case is the proof.
- **Ops hands the terminal over as it is.** `_ops_run` saves `stty -g` before an action and restores it after
  (BF-MUXHG4A4GP49), but the respond arm and `_ops_morse_open` do not go through it, because it pipes what it runs. And
  `_ops_run` restores whatever it saved, even a mode that was already wrong.
- **The lost text.** `viewText` cuts each line every `columns - 3` code points, the row then adds a five-column prefix
  (marker, space, number, two spaces), and `fitRow` cuts what no longer fits, with `…`. At 183 that is a 180-character
  piece in 177 columns: three characters lost from every full-width row, with OPOST on too. It also cuts inside a word,
  counts code points rather than display columns, and reads `process.stdout.columns` even when drawn on another output.
- **Numbered as choices.** `viewText` is `pick` over the lines of the text, so a reading screen has numbers, a selection
  marker, mouse selection and the picker's hint. Its result is thrown away: Enter and Esc both go on to whatever the
  caller does next (`respond` shows 'Choose an action').

**Not known: what cleared OPOST in that tab.** Nothing in the code above clears it. Finding it is out of scope; if the
implementer sees it, record it as found work.

## Root-cause hypothesis

The Morse screens were written for a terminal that turns `\n` into `\r\n`, and the two ways Ops opens them directly are
among those that do not restore the terminal. The lost text is a width computed without the row's own prefix.
Confirming evidence: the four named cases on the parent commit. AC1's is refuted for the console if its frame draws
straight there.

## How

Follow templates/kinds/bugfix.md. The mechanism is the implementer's:

- **The screens** must not rely on post-processing: a carriage return with every line feed, or each row addressed, both
  leave an OPOST terminal as it is today. Setting the terminal's mode in Ops alone is not enough, since the split and the
  quick terminal open the console without it.
- **Ops** gives both direct calls a usable terminal and restores it. From a right terminal, restore exactly what was
  there; from a wrong one, leave a right one rather than the wrong one saved. `stty sane` alone would also reset what
  the operator set. Restore before `_ops_morse_failed`'s prompt, so a refusal reads straight.
- **viewText** can reuse `wrap` (ops/markdown_view.mjs), which breaks by word in display columns. Keep the
  `ui.viewText(title, text)` seam that tests/morse-operator.test.mjs and others stub.

## Edge cases

- The `m` key runs `_ops_morse_open` inside fzf's `execute`: fzf must take keys and redraw afterwards as it does now.
- No terminal, as in CI and in 'enter on the MORSE row opens the console from the main checkout': nothing is printed.
- A resize while a reading view is open: re-wrap, or at least lose nothing. Enter or Esc on an empty text.
- `viewText` also shows JSON (Details): `renderPicker`'s `line` collapses its indentation today. Keep the indentation
  where it costs nothing; a criterion does not ask for it.
- `textInput` draws through readline and its prompt starts after a `\n`. Say in the task whether it staircases with OPOST
  off; AC2 covers it from Ops.
- A reading view reads input through the same path as `pick`, so BF-MWSQT6O3DZ2C's whole-sequence reader serves both.

## Tests that prove it

The four named cases, beside the suites they join: AC1 drives the real commands through `project(t).run`; AC2 follows the
stub of 'a console or respond that exits non-zero waits for a key before the menu redraws' and the tty case `R1` in
tests/ops-ui.test.mjs; AC3 and AC4 use the fake terminals of 'number keys and clicks pick an option without saving it'.

## Out of scope

- What cleared OPOST, and any change to Morse's design.
- Why a worker's status note was shown as "This needs your decision": a different cause, BF-MWSXI5OMHE36.
- `_ops_run` restoring a mode that was already wrong, and the other views that bypass it. A shared helper may serve
  them; if it does not, record them as found work. `R1` in tests/ops-ui.test.mjs must still pass.

## Related and overlapping

- BF-MWSJTA6Z1CKD (DONE, #1463) wrote the console's reader and redraw and `_ops_morse_failed`; nothing here undoes them.
- BF-MWSO8T52KAJ7 (TODO) and BF-MWSQT72BQ1J8 (TODO) edit the same two places in ops/ops_menu.zsh and
  tests/ops-morse.test.mjs. BF-MWSO8T52KAJ7 changes `_ops_morse_open`'s discovery file and is better landed first, being
  smaller; none needs another, so whichever lands later starts from what the earlier left.
- BF-MWSQT6O3DZ2C (TODO) changes how `pick` reads input in ops/morse_terminal.mjs, and also writes ops/morse_console.mjs
  and tests/morse-operator.test.mjs. Land one, then the other; either order works.
- BF-MWSO8S3SEJC8 (TODO) edits docs/MORSE.md (the operator commands) and ops/morse.mjs: a different section.
- T-MWM592452M7Z and T-MWMGMZT4GYLI are the live Ghostty checks of the split and the quick terminal.
- BF-MUXHG4A4GP49 (archived) is the earlier staircase, fixed in `_ops_run`.

Agent decision (2026-11-23, yolo): one task for the drawing, the terminal and the reading view. Why: they are one screen, and the first two are one defect seen from both sides. Alternatives: a task per symptom (rejected: three tasks editing the same functions); only fix Ops's hand-over (rejected: the split, the quick terminal and a plain shell open these screens without Ops).
Agent decision (2026-11-23, yolo): Enter and Esc keep going on from a reading view, and the hint says so. Why: every caller ignores the result today, and nothing is answered or saved by it. Alternatives: Esc leaves respond (rejected: changes every caller's flow, a design question); Enter only (rejected: Esc would become a dead key on a screen that has always taken it).
Agent decision (2026-11-23, yolo): no depends_on on the open tasks that edit the same files. Why: none of them produces what this needs, and the writes lists show the overlap. Alternatives: depend on BF-MWSO8T52KAJ7 (rejected: it would hold an unreadable screen behind a missing panel list); depend on BF-MWSQT6O3DZ2C (rejected: either order works).

## Implementation hypothesis (2026-11-24)

Bare LF in morse_terminal.mjs's draw and morse_console.mjs's draw preserves the cursor column when inherited OPOST is off. Ops's direct respond/console calls neither normalise nor restore modes. viewText slices code points to stdout width before adding picker's prefix, so fitRow discards text. The new four named regression cases should fail before implementation and pass with explicit CRLF, targeted terminal restoration and a shared-input reading mode with display-column wrapping. A straight console frame under -opost would refute the drawing hypothesis.

## Reproduction evidence

Before any runtime edit, `node --test --test-name-pattern='a question reads whole|a reading view|the Morse screens draw straight|respond and the console get' tests/morse-operator.test.mjs tests/morse-console.test.mjs tests/ops-morse.test.mjs` failed all four named cases: a bare LF in real respond output, missing scrolling hint/truncated picker text, numbered reading rows and failure to restore exact terminal state. After correcting the console driver's return-from-SESSIONS step, the AC1-only run still failed on bare LF. The AC2-only run with the wrong mode first failed because ENTRY had -opost. Localisation: ops/morse_terminal.mjs renderPicker/draw/viewText; ops/morse_console.mjs draw; ops/ops_menu.zsh _ops_morse_open and __for_you_morse_*__.

## Cause and fix

The four failing cases confirm the hypothesis. Morse now emits CRLF at the draw boundary for both reading/picker frames and console redraws. The reading mode shares the existing pick input, raw-mode and teardown path, uses wrap/textCols on its own output, omits picker decoration, and rewraps on resize. The position in its title makes progress visible even through identical wrapped rows. Enter and Esc both continue as agreed. Ops's shared direct-call helper enables only opost/onlcr/icanon/echo, snapshots that usable mode, and restores in zsh's always block before the failure prompt. Correct operator settings such as -ixon survive; incorrect entry flags return repaired. The helper runs from the main checkout without piping stdout and preserves the discovery-file handoff from the earlier task.

Agent decision (2026-11-24, yolo): share pick's input and cleanup implementation with an explicit reading mode, and add a narrow terminal wrapper for direct Morse calls. Why: future whole-sequence reader work then serves both views, and the wrapper preserves operator modes without changing _ops_run. Alternatives: duplicate the input loop (rejected: readers would diverge); use stty sane (rejected: resets unrelated operator settings).

## Found work and edge observations

- _ops_run still snapshots an already-wrong mode, and other direct views bypass it (for example _ops_morse_host). These remain outside the initiative's necessary Morse reading fix; recorded here without minting under the drain's narrower grant.
- A direct textInput probe with MORSE_PTY_OPOST=off through tests/helpers/morse-console-pty.py emitted `Label` followed by a bare LF before `> `, so its initial prompt can staircase outside Ops. Readline addresses the cursor afterwards. Ops's normalisation covers it for this task's entry paths (AC2); changing readline itself is outside this fix.
- Darwin's kernel sets the transient PENDIN bit on return to canonical input, even after restoring a saved stty string and running stty -pendin. The test compares every termios field except that pending-input indicator; unrelated settings are compared exactly on both success and failure.
- What originally cleared OPOST was not found. No installed copy was changed; live Ghostty split/quick-terminal checks remain with their existing tasks.

Lesson: none.
