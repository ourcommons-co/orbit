---
id: BF-MWSJTA6Z1CKD
title: "The MORSE row's console stays open: stray terminal input neither closes nor types into it, a failed open waits to be read, and a tick no longer repaints the whole screen"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Input already waiting in the terminal when the console opens neither closes it nor types into it. On a pseudo-terminal (tests/helpers/morse-console-pty.py running a zsh wrapper that prints a marker, waits, then runs `node ops/morse.mjs console` in the fixture project of tests/morse-console.test.mjs), with bytes typed after the marker and before node starts: (a) a lone ESC: the console draws its first frame and is still running a second later, then a deliberate esc typed after that frame closes it with exit 0; (b) the window-size reply ESC[6;20;10t: the console is still open, its talk line is not in typing mode ('esc stop typing' absent) and the journal gains no record; (c) the SGR mouse report ESC[<35;10;20M: the same, and in particular no `discussion.created` record (today its '1' sends suggested question 1). The case 'input pending when the console opens neither closes it nor types into it' in tests/morse-console.test.mjs holds it and fails on the code before the fix, where (a) exits 0 before any key and (b) enters typing mode."
    check:
      command: "grep -q 'input pending when the console opens neither closes it nor types into it' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "A terminal reply arriving while the console is open is read as one sequence and ignored, and real keys still work. In the in-process console (the inProcess harness in tests/morse-console.test.mjs), each of ESC[6;20;10t, ESC[12;40R, ESC[?1;2c, ESC[<35;10;20M and the OSC reply ESC]11;rgb:0000/0000/0000 followed by ST, written to input, leaves the view on console, typing off, the lane talk and the journal unchanged; after them t still starts typing, a lone esc still stops it, and a lone esc on the console view still closes it. The focus reports ESC[I and ESC[O keep their meaning (the case 'returning focus to an open console refreshes its sessions and preserves the draft' still passes). The case 'a terminal reply while the console is open is read whole and ignored' holds it and fails on the code before the fix, where readline's keypress parser splits ESC[6;20;10t into ';', '1', '0', 't' and the OSC reply into letters ('g' opens guidance)."
    check:
      command: "grep -q 'a terminal reply while the console is open is read whole and ignored' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    done: true
    covers: regression-test
    text: "A console or respond that exits non-zero stays on screen until the operator presses a key. `_ops_morse_open`'s full-height path and the FOR YOU respond arm (`__for_you_morse_*__)`, ops/ops_menu.zsh) run on a pseudo-terminal (tests/helpers/ops-menu-pty.mjs onTty) with a stub OPS_DIR/morse.mjs that writes 'orbit morse: refused fixture' to stderr and exits 2. The output holds that line and a press-any-key prompt. The call returns only after a key is typed (the step after the prompt is the one that lets it return), and returns status 0 so the menu loop goes on. With a stub that exits 0 there is no prompt and the call returns at once. The case 'a console or respond that exits non-zero waits for a key before the menu redraws' in tests/ops-morse.test.mjs holds it, next to 'enter on the MORSE row opens the console from the main checkout' (which still passes). It fails on the code before the fix, where the call returns with no prompt."
    check:
      command: "grep -q 'a console or respond that exits non-zero waits for a key before the menu redraws' tests/ops-morse.test.mjs && node --test tests/ops-morse.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    covers: regression-test
    text: "A tick redraws the console without clearing the screen. With a running host (startHost with isAlive true and a fixture identity, as tests/morse-console.test.mjs does in 'the console reviews every write and the overlays write nothing'), the in-process console left idle for three seconds writes no ESC[2J after its first frame, while the NOW line's 'next tick in Ns' still changes between frames. A redraw overwrites in place (cursor home, each line followed by erase-to-end-of-line, then erase below the last line) or rewrites only the lines that changed. A resize and the hand-over to a reviewed flow (`suspended`) may still clear. Today the tests split screens on ESC[2J ESC[H (`inProcess` last() and `project().run`'s screens). That splitting moves to the new redraw, so every existing case still reads the newest frame. The case 'a tick redraws the console without clearing the screen' holds it and fails on the code before the fix (measured on b5310f4d: four ESC[2J in about three idle seconds with a running host, one per countdown second)."
    check:
      command: "grep -q 'a tick redraws the console without clearing the screen' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC5
    done: true
    text: "docs/OPS-MENU.md's MORSE row paragraph (the one beginning '**Enter** opens the Morse console') says that a console that exits non-zero leaves its message on screen until a key. docs/MORSE.md's console paragraph (beginning '**`orbit morse console`** is Morse's own view') says the console discards input pending at open, ignores terminal replies and redraws in place rather than clearing the screen. changelog.d/bf-mwsjta6z1ckd.md has one bullet saying what the next `orbit update` changes: Enter on the MORSE row no longer drops straight back to the menu when the console fails or stray terminal input reaches it, and the console stops flickering. There is nothing to opt out of."
    check:
      command: "grep -q 'exits non-zero' docs/OPS-MENU.md && grep -q 'terminal replies' docs/MORSE.md && test -f changelog.d/bf-mwsjta6z1ckd.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/morse_console.mjs }
    - { kind: path, ref: ops/morse_home.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: tests/morse-console.test.mjs }
    - { kind: path, ref: tests/ops-morse.test.mjs }
    - { kind: path, ref: tests/helpers/morse-console-pty.py }
    - { kind: path, ref: tests/helpers/ops-menu-pty.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "runConsole: input pending at open is discarded, and a complete CSI, OSC, DCS or SGR mouse sequence is consumed whole and ignored; a lone esc, t and the focus reports keep their meaning", ac: [AC1, AC2] }
    - { kind: interface, ref: "_ops_morse_open and the FOR YOU respond arm: a non-zero exit leaves its message and a press-any-key prompt before the menu redraws", ac: [AC3] }
    - { kind: interface, ref: "runConsole draw: a tick overwrites the frame in place, with no full-screen clear", ac: [AC4] }
    - { kind: doc, ref: "docs/OPS-MENU.md, the MORSE row's Enter; docs/MORSE.md, the console paragraph; changelog.d/bf-mwsjta6z1ckd.md", ac: [AC5] }
  effects:
    writes: ["ops/morse_console.mjs", "ops/ops_menu.zsh", "tests/morse-console.test.mjs", "tests/ops-morse.test.mjs", "tests/helpers/morse-console-pty.py", "docs/OPS-MENU.md", "docs/MORSE.md", "changelog.d/bf-mwsjta6z1ckd.md"]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.200963, session: b9d619ff-c94c-4dd0-b1fe-89f0a7bf7832, usage: { input: 60, cache_creation: 251543, cache_read: 5959797, output: 49821 }, context_pct: 25.2 }
---

Enter on the Ops menu's MORSE row is meant to open the Morse console full height and keep it open until the operator
leaves it. On the operator's machine the console shows for an instant and Ops returns to its menu. Two more defects
come with it. The console flickers about once a second while it is open. And if the console fails, its message is wiped
before anyone can read it.

## What was seen

The operator's report, 2026-11-23, installed Orbit 2026.11.23-1 (385205c3), Ghostty:

1. In the Ops menu, Enter on the MORSE row "just takes me back to ops panel after showing terminal": the console
   appears for an instant and Ops redraws its menu.
2. Run directly in a plain Ghostty tab, the console works. `cd ~/orbit-dev && node ~/orbit/ops/morse.mjs console`
   opened the full console (NOW line, the console/sessions/messages/activity/grant tabs, NEEDS YOU, SESSIONS, KEYS).
   It stayed open until the operator pressed Esc, then exited 0. That tab had `ORBIT_MORSE_ENABLED=1` and neither
   `ORBIT_MORSE_TOKEN` nor `ORBIT_DISPATCH_RUN`, so `notOperator` (ops/morse.mjs:94) does not refuse it.
3. On a test pseudo-terminal with the agent-session variables removed (tests/helpers/pty-run.py), the console stayed
   open until the 8-second deadline.
4. No Morse split was recorded (`~/Library/Caches/orbit/decks/morse-split.*` absent) and no console process was
   running. So Enter took the full-height path: `__morse__) _ops_morse_open ;;` (ops/ops_menu.zsh:1606) →
   `_ops_morse_open` (:679) → `_ops_morse_focus || (cd "$ORBIT_MAIN" && ORBIT_MORSE_DISCOVERY=… node
   "$OPS_DIR/morse.mjs" console)`. The loop (:1541-1626) does not redirect stdin.
5. The console "flickers / glitches every few seconds" while open (the operator's words).

The behaviour arrived in 2026.11.22-3, with 67b16045 ("Open the Morse console on enter from the MORSE row, from the
main checkout") and 11a4d515 ("Rebuild the Morse console conversation first, and the MORSE row", T-MWRO4WZKCKM5).

## What is wrong

Confirmed on origin/main (b5310f4d) with Node v26.10.0 and fzf 0.74.4, while minting. The setup was a scratch project
and HOME under /tmp, with the console run through tests/helpers/morse-console-pty.py inside a zsh wrapper:
`sel=$(print -l a b | fzf --height 10); print GAP; sleep 1; node ops/morse.mjs console`. Bytes typed after GAP wait in
the terminal's input when node starts.

- **A lone ESC waiting in the input closes the console at once, with exit 0.** The console drew one frame, then the
  wrapper printed `EXIT=0` with no key typed after the frame. That matches the report: the console flashes and Ops
  redraws. ops/morse_console.mjs reads keys through readline's `emitKeypressEvents` (:333). On the console view it
  closes on `k.name === 'escape' || text === 'q'` (:285).
- **Terminal replies are not read as Escape. They are split into keys, which is a defect of its own.** Node's keypress
  parser takes only part of a reply as one sequence and emits the rest as typed characters:
  - `\e[6;20;10t` is the reply to `\e[16t`, the cell-size query in style.sh's `OPS_QUERY_CELL_SIZE`, which
    `_ops_morse_split` sends (:650). It becomes `\e[6;20` then `;`, `1`, `0`, `t`, so the console opened in typing mode.
  - `\e[<35;10;20M`, an SGR mouse report, becomes digits. Its `1` sent suggested question 1, and the journal gained a
    `discussion.created` record.
  - An OSC reply (`\e]11;rgb:…\e\\`) becomes letters: `g` opens guidance, then `r` and `b`.
  - A DA reply (`\e[?1;2c`) ends in `c`.

  On the console view, `1`-`3` send a suggested question (:278), so stray input can write to the journal.
- So the report's hypothesis ("a late reply reads as Escape") is half right. A reply does not close the console, but a
  lone ESC pending in the input does. Which bytes Ghostty leaves there after the Ops menu's fzf exits is not known:
  - Real fzf followed by the console on a test pty (which answers no queries) stays open.
  - Bytes typed while fzf still runs are taken by fzf.
  - The candidates are a key event or a reply that arrives after fzf exits (fzf enables mouse reporting and may query
    the terminal), and the operator's own Esc press reaching the console.

  The fix below works whichever it is. The implementer reproduces under Ops itself first
  (tests/helpers/ops-menu-pty.mjs, or a zsh wrapper as above) and records what reached the console.
- **A failed console is never seen.** When the console refuses, it prints to stderr and exits 2. Run while minting from
  an agent's shell (which holds `ORBIT_MORSE_TOKEN`), it printed `orbit morse: this shell belongs to an enrolled
  session: only the operator answers, grants or stops Morse` and exited 2. Under Ops, the `while true` loop reopens fzf
  at once (:1541), which paints over that line. The FOR YOU respond arm (`__for_you_morse_*__)`, ~:1587) runs the same
  way. Any refusal or crash in an Ops tab therefore looks exactly like the reported symptom, and the operator cannot
  tell them apart.
- **The flicker is a whole-screen clear on every changed frame.** `draw` (ops/morse_console.mjs ~:113) writes
  `${CLEAR}${frame.text}` (`CLEAR` = `\e[2J\e[H`, :32) whenever the frame's text has changed. The tick runs every
  500 ms (:34). While a host runs, the NOW line counts down "next tick in Ns", so the frame changes once a second.
  Measured in process with a running host (startHost, isAlive true): four `\e[2J` in about three idle seconds. With no
  host there was one, for the first frame. Clearing and then painting is the flicker the operator sees.

## Root-cause hypothesis

Three causes, each with its evidence above:

1. The console takes whatever is waiting in its terminal's input as the operator's keys, and readline splits terminal
   replies into keys. A lone ESC closes the console, and partial replies type, switch views or send suggestions. This is
   refuted if, under Ops itself, nothing is pending when the console starts. Then the first thing that closes the
   console (log it while reproducing) names the real cause, and the fix changes.
2. Ops does not pause after a full-height console or respond that fails.
3. `draw` clears the screen before each changed frame.

### Reproduced under Ops itself (implementer, before the fix)

The real `ops` loop and real fzf 0.74.4 ran on a 140x45 pty, with a scratch HOME and project and `zsh -f -i -c 'source
ops/agents.zsh; ops'`. A preload logged every chunk the console's stdin received. Enter on the MORSE row, each way:

| Typed after Enter | What reached the console | What happened |
|---|---|---|
| nothing (terminal silent, and one answering fzf's `\e[6n`) | nothing | stays open |
| a lone ESC, before node read | `\e` at 159 ms | drew a frame, exit 0 at 661 ms, Ops menu back: the report's flash |
| `\e[6;20;10t` | the whole reply in one read, at 141 ms | opened in typing mode |
| nothing, with `ORBIT_MORSE_TOKEN` set | nothing | exit 2 at 92 ms, its message under fzf's alternate screen |

So Ops leaves nothing pending of its own (it sends no query near Enter; fzf's `\e[6n` and `\e[?2004$p` go out as it
opens), and cause 1 needs a byte from the terminal or the operator. Causes 1 and 2 both reproduce the symptom exactly.
The operator's own Ops shell on the day held neither `ORBIT_MORSE_TOKEN` nor `ORBIT_DISPATCH_RUN`, so there the refusal
is not the likely one. The hypothesis stands for 1 (what closes the console is a pending ESC), 2 and 3.

A fourth fact for 3: the frame is `rows` lines and then a newline, so every draw scrolls the header off the top of the
screen. Overwriting in place would scroll at every tick; the redraw leaves that newline out.

## The fix (the implementer chooses the mechanism, after reproducing)

- **Input.** At open, discard any input that was waiting before the first frame. Node has no `tcflush`, so either read
  and drop for a short settle after `setRawMode`, or drop everything read before the first frame is drawn. After that,
  decode input with a reader that takes each whole sequence as one event and ignores the ones that are not keys: CSI
  (`ESC [` up to a final byte in 0x40-0x7e, including `<` and `?` parameters), OSC (up to BEL or ST), DCS (up to ST)
  and SS3. A lone ESC, with nothing after it within the escape timeout, is still esc. Arrow, page, end and focus keys
  (`\e[I`, `\e[O`) keep their meaning.
- **A failed open.** In `_ops_morse_open`'s full-height path and in the respond arm, a non-zero status prints a
  press-any-key prompt (like `_ops_run`'s "press any key for the menu", ops/ops_menu.zsh:1042), reads one key, runs
  `_ops_drain`, then lets the loop go on. On exit 0, Ops returns to the menu at once, as today.
- **The redraw.** `draw` overwrites in place: `\e[H`, each line followed by `\e[K`, then `\e[J`. Or it rewrites only
  the lines that changed. Keep the full clear for a resize and for `suspended`'s hand-over. Update the tests' screen
  splitting, which expects `\e[2J\e[H` before every frame.

## Cause and fix (as built)

- **Input.** readline's `emitKeypressEvents` split replies into keys and passed a pending ESC on as esc, and
  `runConsole` acted on both from its first read. `keyReader` (ops/morse_console.mjs) takes every sequence whole, however
  its bytes arrive, with one escape deadline from the first byte. `runConsole` drops what it reads before its first frame: at
  least 100 ms, ending on an event loop turn that has read the terminal and with no sequence half read. The same Ops run
  with a lone ESC after Enter now stays open.
- **A failed open.** `_ops_morse_failed` drains, prints the prompt, reads one key and drains again. It runs after a
  non-zero console or respond. The refusal above now stays on screen.
- **The redraw.** `draw` writes home, each line with its erase, and erase-below. It clears only for the first frame, a
  resize and the return from a reviewed flow. A line that fills the width has nothing to erase, and an erase there would
  take its last cell, so it has none. The last line has no newline, so the header stays on screen.

The four named cases fail on the parent commit for the stated reasons: the three pending inputs each by itself
(closed, typing mode, a `discussion.created` record), `ESC[6;20;10t` typing, `ESC[2J` at a tick, and the
call returning 2 with no prompt. All pass after it.

Siblings: the picker (minted as BF-MWSQT6O3DZ2C: a reply closes it, seen on a pseudo-terminal) and a transfer row's
output, painted over on exit 0 (minted as BF-MWSQT72BQ1J8).

Agent decision (2026-11-23, yolo): drop input until the first frame and draw that after a 100 ms settle. Why: a frame on screen then means keys count. Alternatives: draw at once and drop for a while after (rejected: a key typed at a drawn console would be lost); flush with a non-blocking read of /dev/tty (rejected: misses what arrives just behind it).
Agent decision (2026-11-23, yolo): overwrite the whole frame. Why: the smallest change, and every test still reads whole frames. Alternatives: rewrite only changed lines (rejected: needs a screen model in console and tests); synchronized-output mode around a clear (rejected: not every terminal has it).
Agent decision (2026-11-23, yolo): drain before the press-any-key prompt. Why: the stray byte that motivated this task would otherwise answer it. Alternatives: read at once as _ops_toast does (rejected: a pending ESC dismisses the message unread); ask for enter rather than any key (rejected: differs from the menu's other prompt).

## Found while minting (not this task)

- `_ops_morse_open` passes `ORBIT_MORSE_DISCOVERY="$_OPS_CACHE/backlog/live.json"`. But the loop runs
  `_ops_cache_stop` before its case (ops/ops_menu.zsh, the line `_ops_cache_stop   # the actions change what the panes
  show`), which removes the cache folder and empties `_OPS_CACHE`. The variable therefore reaches the console as
  `/backlog/live.json`, and the `,` panel opened from that console finds no discovered sessions. The existing test sets
  `_OPS_CACHE` by hand, so it does not catch this. Minted as BF-MWSO8T52KAJ7, which depends on this task: nothing to record here.
- respond's picker (ops/morse_terminal.mjs) reads keys from the same terminal, so the same pending input may reach it.
  The implementer checks this while reproducing and records it as found work if it does.

## Related

- T-MWRO4WZKCKM5 (DONE) brought in Enter → console and the console's current draw loop.
- T-MWM592452M7Z (live-qualify the console split beside Ops on Ghostty 1.4) and T-MWMGMZT4GYLI (verify the quick
  terminal's console live in Ghostty) are the live Ghostty checks of the split and the quick terminal. They are related,
  but this defect is the full-height path from the MORSE row.
- After this lands and `orbit update` runs, the operator tries Enter on the MORSE row again in a Ghostty Ops tab. If the
  console still closes, the press-any-key prompt (AC3) now shows why.
