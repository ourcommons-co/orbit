---
id: EN-MUXHGC0OJ7ZQ
title: Give Ops action output a timestamp gutter, dim child output and a rule per action
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: [EN-MUXHG8MVXT5C]
blocked_reason: null
created: 2026-10-07
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: >-
      ops/activity.mjs exports a pure `gutter(chunk, state, now)` that turns a chunk of action output into what the
      pane shows and returns the new state: every line starts with a 9-column gutter, a dim `HH:MM:SS ` when the
      second differs from the last line's, blank when it is the same; a line whose first non-blank bytes are not an
      escape (`\x1b`) is wrapped dim (`\x1b[2m` … `\x1b[22m` at its newline) and a line that styles itself (phase
      headings, ✓ steps, `print -P` colours) is left as it is; a chunk that ends mid-line (a prompt) is passed
      straight through, with its gutter, and the next chunk continues that line with no second gutter. The function
      is tested in tests/ops-ui.test.mjs over fixture chunks: several lines in one second, a second boundary, a
      styled line beside a plain one, a split line across two chunks. `record` uses it for the echo only: the
      activity log keeps the raw lines it keeps today (tests/activity-safety.test.mjs unchanged).
    check:
      command: node --test tests/ops-ui.test.mjs tests/activity-safety.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: >-
      Each action opens with one dim rule naming it and the time, built by `ops_view.sh rule <label> <HH:MM:SS>
      <width>`, for example `── 12:04:01 · PULL main ─────────` padded with `─` to the width; `_ops_run` prints it
      before the action with the pane's `$COLUMNS`. The completion line keeps its mark and colour and sits flush
      with the gutter. A pty case in tests/ops-ui.test.mjs runs `_ops_run` on an action that prints a plain line
      and a styled line and asserts the rule, the gutter on each line, the plain line dim and the styled one not.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md's "The TERMINAL row and the activity log" section describes the rule, the per-second
      timestamp gutter and the dim-plain / bright-styled rule for what the pane shows, says the log keeps the raw
      lines, and its "Behaviour the tests pin" list names the new tests.
    check:
      command: grep -q 'gutter' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes, `zsh -n ops/ops_menu.zsh` and `shellcheck -S warning ops/ops_view.sh ops/progress.sh` included.
    check:
      command: npm test
      expected_exit: 0
---

The Ops pane's scrollback is hard to read (operator, 2026-10-07, with a screenshot): an action's output has no
start marker, no times, and git's, `orbit update`'s and the backlog CLI's output sits at the same weight as
the phase headings and completion lines, so the eye has nothing to land on. The operator asked for timestamps,
and for older output faded while newer output and notices stay clear.

Fading after the fact is not possible: once bytes are in the terminal's scrollback nothing can restyle them.
What reads the same is to set the weight at print time: plain child output dim, structure bright. The structure
lines already style themselves (`ops_phase` is bold, `ops_spin`'s ✓ and ✗ are coloured, the actions' notices
use `print -P` colours, the completion line is coloured), so the rule needs no list of what is structure: a
line that opens with an escape is left alone, anything else is dimmed. Timestamps go in a left gutter shown
only when the second changes, like a log viewer, so a burst of lines in one second does not repeat the time.
A dim rule naming the action and the time opens each block, which today exists only as a record in the log.

Where it happens: `activity.mjs record` already sits on every action's stdout and stderr (`_ops_run` pipes
the action through it) and echoes each chunk; the gutter and dimming are a pure function over that chunk
in the same process. That is the constraint for this batch (BF-MUXHG4A4GP49, EN-MUXHG8MVXT5C): nothing adds
latency, a poll, a process per line or token cost. Chunks are never held back, so prompts without a newline
(`read -q`, fzf's pickers on /dev/tty, the spinner frames `ops_spin` draws on /dev/tty) behave as today.
The activity log keeps the raw lines: the viewer and `activity.mjs detail` stay clean, and the log's own
records already carry the times.

Depends on EN-MUXHG8MVXT5C (and through it BF-MUXHG4A4GP49): all three edit `_ops_run`, and the tty fix
has to land before the gutter is judged on a real pane, or a raw-mode tty would make the gutter look like
the bug it is meant to tidy.
