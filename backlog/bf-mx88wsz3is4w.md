---
id: BF-MX88WSZ3IS4W
title: Keep typed text visible in the Ops line editor when a line wraps
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - RS-MW1GTTRI4WX2
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
tags: [ui]
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "In an 80-column terminal, 70 characters typed into MINT's description prompt (no editor set) and into the Seedling topic prompt (no fzf) all stay on screen: the line editor sends its wrap sequence (a space, a carriage return, erase to end of line) only when prompt and text have filled 80 columns, never 8 columns early on the prompt's own row. The test drives the real helpers on a PTY, reads the raw bytes, fails on the code before the fix and passes after it; the returned text is the 70 characters typed."
    check:
      command: "grep -q 'wraps at the terminal margin' tests/ops-line-editor-display.test.mjs && node --test tests/ops-line-editor-display.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "Run the way the Ops menu runs an action (its output piped into ops/activity.mjs record), MINT's description hint reaches the terminal before the prompt, with an empty draft and with a two-line starting draft, and nothing but the editor's own output follows the prompt until a key is typed. The order holds by construction, not by a delay. Editing an earlier line then shows the edit where the cursor is: the typed character directly follows that line's text in the byte stream's final redraw. Fails before the fix."
    check:
      command: "grep -q 'hint precedes the prompt under the menu pipeline' tests/ops-line-editor-display.test.mjs && node --test tests/ops-line-editor-display.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: "Every _ops_vared caller in ops/agents.zsh and ops/ops_menu.zsh keeps its bold label, and none hands the line editor a prompt whose colour codes count as columns: a static test fails on a raw ${OPS_...} code that reaches vared unmarked. A label or a starting draft holding a literal percent sign shows and returns as written. No terminal to ask on still returns 2, a failed prompt 1, and the multi-line, long-paste and blank-answer cases named in tests/ops-ui.test.mjs and tests/ops-backlog.test.mjs still pass unchanged."
    check:
      command: "grep -q 'no caller hands the line editor a counted colour code' tests/ops-line-editor-display.test.mjs && node --test tests/ops-line-editor-display.test.mjs"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes ci-ok. Run the affected tests and zsh -n on the changed zsh files locally and record the CI run, head SHA and result in the PR body."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/seedling-composer.md, from: RS-MW1GTTRI4WX2 }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/activity.mjs }
    - { kind: path, ref: tests/fixtures/seedling-composer/render.mjs, from: RS-MW1GTTRI4WX2 }
  outputs:
    - { kind: interface, ref: "_ops_vared prompt display", ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/ops-line-editor-display.test.mjs, ac: [AC1, AC2, AC3] }
  effects:
    writes: [ops/agents.zsh, ops/ops_menu.zsh, tests/ops-line-editor-display.test.mjs, tests/ops-ui.test.mjs, tests/ops-backlog.test.mjs, tests/seedling-composer-research.test.mjs, tests/fixtures/darwin-tests.json, "backlog/*.md"]
    changes: [ops-view]
  capabilities: { required: [node-tests, shell-zsh], tier_hint: standard }
  consequence: low
  complexity: ordinary
---

Text typed into an Ops line-editor prompt disappears from the screen once the first line reaches the edge, although
every character is still submitted. The operator reported it on 2026-11-04 as earlier text becoming invisible on a new
line in a Seedling or MINT description prompt. RS-MW1GTTRI4WX2 reproduced a loss with that shape in a headless
terminal and traced two causes (docs/research/seedling-composer.md, "What the screen showed"). Nobody has yet compared
the reproduction with a Ghostty window, so it is the likely cause of the report, not a confirmed one.

## Cause

1. **The prompt's bold codes count as columns.** `_wt_mint_desc`, `_wt_mint`, `_wt_brainstorm` and the provider
   prompts call `_ops_vared "${OPS_BOLD}label:${OPS_RESET} "` (ops/agents.zsh). `OPS_BOLD` and `OPS_RESET` are raw
   escape sequences, four bytes each (ops/style.sh), and `vared -p` counts them as eight printed columns. With the
   13-column `description: ` prompt in 80 columns, zsh believes the row is full after 59 typed characters, at real
   column 72. It writes a space to push the cursor onto the next row, then a carriage return and erase-to-end-of-line.
   The cursor has not wrapped, so the carriage return goes to the start of the same row and the erase removes the
   prompt and the 59 characters. The trace is the same with the `xterm-256color` and `xterm-ghostty` terminal
   descriptions. With the codes marked zero-width (`%B…%b`, or `%{…%}`) the same sequence comes after 67 characters,
   at the real margin, and nothing is lost.
2. **The hint arrives after the prompt.** `_ops_run` pipes an action's output into `node ops/activity.mjs record`
   (ops/ops_menu.zsh), which echoes it to the terminal. `_wt_mint_desc` prints its two hint lines into that pipe and
   then starts the line editor, which draws straight on `/dev/tty`. The editor drew first in each of the five menu-route
   renders that kept their first screen: the hint landed after `description: ` on the same row, or on the end of a
   starting draft's last line, and left the cursor at column 0 four rows lower than zsh believes. An edit on an
   earlier line is then drawn 13 columns to the right of its text (21 with cause 1).

One root-cause hypothesis per symptom, each with its confirming evidence in the report: marking the codes moved the
wrap to the margin (cause 1), and the same keys through the helper with no pipe showed the hint first (cause 2).

## Fix, proposed

Mark the styling inside `_ops_vared`, or pass it a plain label and let it add the bold, so no caller can get it
wrong; `vared -p` expands percent sequences, so a literal percent sign in a label needs care. For the order, make the
hint part of what the line editor draws, or write it where the editor writes, so it cannot arrive late; do not wait
for the recorder. The four prompts in ops/ops_menu.zsh carry no colour and need only the static check.

## Tests that prove it

Use tests/helpers/ops-menu-pty.mjs with `raw`, which returns the terminal's bytes with their escape sequences.
For AC1, type the 70 characters one key at a time and find the first ` \r\x1b[K` after the prompt, as
tests/fixtures/seedling-composer/wrap.mjs does: it must follow the 67th character, not the 59th. For AC2, run the helper inside `{ … } 2>&1 | node ops/activity.mjs record <log> <id>` and assert the byte
offsets of the hint and the prompt. Run each new test once against the parent commit and record that it failed
there. Where GNU screen is installed, `node tests/fixtures/seedling-composer/render.mjs` redraws the scenarios of the
report; after the fix its `wrap-menu` rows show the prompt and all 70 characters. That render is a manual check, not a
criterion, since CI has no terminal emulator. tests/seedling-composer-research.test.mjs pins the call sites the
report traced and accepts their change once this task is DONE; adjust a pattern there only if the label text changes.

## Related work

EN-MX5EV8RBHH6L gives long Seedling and MINT text an editor and changes the same callers; neither task waits on the
other, and this prompt stays the route when no editor can be opened. BF-MV3FHHWZD479, BF-MV9K6KI91DJR and
BF-MV8ZQSODEG3D fixed truncation, the newline key and a disabled line editor in the same helpers: their tests check
returned text and must keep passing. The fzf topic field and the one-line editor zsh falls back to when it finds no
terminal description are recorded in the report and are outside this task.

Operator decision (2026-11-04): Ordinary structured conversational feedback after a freestyle reply is sufficient; proactive suggestions while typing are not required. Explore whether Seedling should maintain mandatory fields/stages regardless of reply format, consulting the design map on early specification and idea development. The typing symptom is earlier text becoming invisible on a new line in a recalled Seedling or MINT description prompt, while the full input still submits.
