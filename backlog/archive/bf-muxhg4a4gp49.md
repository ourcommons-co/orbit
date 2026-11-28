---
id: BF-MUXHG4A4GP49
title: Restore the Ops pane's tty after every action, so output stops stair-stepping
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-07
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: >-
      `_ops_run` saves the terminal's settings (`stty -g </dev/tty`) before the action and restores them after it,
      whatever the action did to the tty, before the completion line is printed. In tests/ops-ui.test.mjs a pty case
      runs `_ops_run` on an action that itself turns output post-processing off (`stty -onlcr </dev/tty`) and then
      prints two lines: with the fix, `stty -a </dev/tty` after `_ops_run` returns shows `onlcr` set again and the
      second line starts at column 0 (the pty helper keeps `\r` for this case instead of folding it into `\n`);
      on the code before the fix, `-onlcr` persists and the test fails. A tty that cannot be read (no controlling
      terminal, as in CI) is skipped silently: `_ops_run` still runs the action and logs it.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, `shellcheck -S warning` on ops/progress.sh and `zsh -n ops/ops_menu.zsh` included.
    check:
      command: npm test
      expected_exit: 0
---

After a BACKLOG dispatch to Claude, every later line the Ops pane prints in the same menu session stair-steps
across the window: each line starts where the previous one ended, so `git merge`'s summary, `orbit update`'s
report and the completion lines are unreadable until the shell prompt comes back (seen 2026-10-07, in a
pane that dispatched a task, then ran PULL and UPDATE Orbit). That is the signature of a tty whose output
post-processing (`opost`/`onlcr`, the LF to CRLF translation) has been switched off and never switched back.

Nothing in `ops/` changes the tty mode itself (no `stty`, no raw mode: checked on 2026-10-07 across ops/,
lib/, bin/ and plugin/). The likely culprit is the dispatch itself: `_task_pick` (ops/agents.zsh) runs
`claude --bg` in the foreground of the Ops pane, with the pane's tty as its stdin. Claude Code initialises its
terminal UI in raw mode, which clears `opost`, then detaches and exits without restoring the mode. The
shell restores its own line settings only when it redraws a prompt, and `ops()` loops from action to action
without one, so the damage lasts until TERMINAL or esc. This was not reproduced with a live dispatch; the fix
below holds whichever child left the tty that way.

Fix in `_ops_run` (ops/ops_menu.zsh), not in `_task_pick`: it is the one place every menu action passes
through, so a future child that does the same thing is covered too. Save `stty -g </dev/tty` into a local
before the action runs and restore it after the pipeline returns, before the completion line. Two `stty`
calls per action, each a few milliseconds, and nothing per output line: the constraint on this whole batch
(EN-MUXHG8MVXT5C, EN-MUXHGC0OJ7ZQ) is that nothing adds latency, a poll or a process per line.

Out of scope: changing how `claude --bg` is launched, and the terminal tidy-up itself (EN-MUXHGC0OJ7ZQ),
which depends on this landing first because it also edits `_ops_run`.
