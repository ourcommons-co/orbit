---
id: BF-MX88WSZ3IS4W
title: Keep typed text visible in the Ops line editor when a line wraps
type: BF
status: DONE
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
    done: true
    covers: regression-test
    text: "In an 80-column terminal, 70 characters typed into MINT's description prompt (no editor set) and into the Seedling topic prompt (no fzf) all stay on screen: the line editor sends its wrap sequence (a space, a carriage return, erase to end of line) only when prompt and text have filled 80 columns, never 8 columns early on the prompt's own row. The test drives the real helpers on a PTY, reads the raw bytes, fails on the code before the fix and passes after it; the returned text is the 70 characters typed."
    check:
      command: "grep -q 'wraps at the terminal margin' tests/ops-line-editor-display.test.mjs && node --test tests/ops-line-editor-display.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Run the way the Ops menu runs an action (its output piped into ops/activity.mjs record), MINT's description hint reaches the terminal before the prompt, with an empty draft and with a two-line starting draft, and nothing but the editor's own output follows the prompt until a key is typed. The order holds by construction, not by a delay. Editing an earlier line then shows the edit where the cursor is: the typed character directly follows that line's text in the byte stream's final redraw. Fails before the fix."
    check:
      command: "grep -q 'hint precedes the prompt under the menu pipeline' tests/ops-line-editor-display.test.mjs && node --test tests/ops-line-editor-display.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23f29-8dd3-7772-be5d-8f9bbf4ace73, usage: { input: 94179, cache_read: 2400000, output: 12006 }, context_pct: 23.7 }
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

## Implementation hypotheses (before the fix)

- Wrap: the raw SGR bytes passed by callers at ops/agents.zsh:581 and :868 count as eight columns in vared. A PTY trace wrapping at 59 description characters (54 topic characters), rather than 67 (62 topic), confirms this; a margin wrap on the parent refutes it.
- Hint order: prints at ops/agents.zsh:579-580 go through the asynchronous recorder while vared draws directly on the tty (:560). Hint bytes after the prompt under that pipeline confirm it; reliably preceding the prompt even with the recorder held would refute it.

Agent decision (2026-12-04, yolo): Let the shared helper escape plain labels and apply zero-width bold, and emit its optional hint on its own tty before vared. Why: one rendering owner establishes width and ordering for all callers. Alternatives: mark escapes at each caller (rejected: future callers can repeat the bug); delay until the recorder flushes (rejected: timing cannot establish cursor ownership).

## Design target and observable examples (before implementation)

Reference lock: reuse the existing Ops labels, terminal font, theme and keyboard bindings from docs/research/seedling-composer.md. Empty: hint then bold description label. Success: all 70 characters remain visible at 80 columns. Recalled: north/south remains editable with X immediately after north. Error/permission: no tty returns 2 with empty REPLY; failed editor returns 1. Recovery: callers retain cancellation/editor guidance. Responsive: zsh owns physical wrap and resize. Loading: no added loading state. Accessibility: preserve label wording, contrast and keyboard focus; count styling as zero columns; literal percent characters remain literal. New visual export pending: Claude Design has no Codex surface; this bugfix reuses the existing terminal target.

## Parent reproduction

At parent d786ca5baba1cf1fc727d35212f218bb8b5bbb18, before any runtime edit,
`node --test tests/ops-line-editor-display.test.mjs` exited 1: six regression cases failed,
two refusal cases passed. The description trace wrapped at 59 instead of 67 characters;
topic at 54 instead of 62. Both menu-pipeline hint tests placed Describe it after description:,
including an earlier-line redraw with the prompt-width displacement. The raw caller scan and
literal percent label also failed. This confirms both hypotheses at the call sites above.

## Confirmed cause and fix

The final regression file was replayed against the exact parent runtime via `git show HEAD:ops/agents.zsh`
and again exited 1 (six display failures, two refusal passes), then the fixed source was restored.
Raw SGR bytes at the description/topic callers caused zsh to wrap eight columns early. `_ops_vared` now
accepts plain labels, escapes literal percent signs and marks its own SGR sequences zero-width.
The hint and vared previously had separate output owners: the asynchronous activity recorder and tty.
The helper now writes the optional hint synchronously to /dev/tty before either vared path starts, so
recorder scheduling cannot change editor coordinates. No delay, activity-recorder change or key-binding change.

`node --test tests/ops-line-editor-display.test.mjs` passes all eight cases on the fix. GNU screen's
`node tests/fixtures/seedling-composer/render.mjs` exited 0: wrap-menu and wrap-direct show the prompt and
all 70 characters; the earlier-line case shows description: northX above south and returns northX\nsouth.
This is terminal-emulator evidence, not confirmation in the operator's Ghostty window.

## Sibling search and found work

Searched `vared -p` and `_ops_vared .*OPS_` across ops/*.zsh: the only vared calls are inside the shared
helper; all five styled callers now pass plain labels. The four ops_menu.zsh callers were already plain
and inherit the safe shared renderer. No additional in-scope siblings found.
Outside initiative: UI preflight reports Refero unavailable even when the connected tools work; recorded
here without minting under the drain's scope restriction.

## UI design evidence

See design/handoffs/BF-MX88WSZ3IS4W/HANDOFF.md for the existing terminal reference lock, live Refero ids,
state examples and rendered comparison. Claude Design export and interactive Ghostty validation remain
pending/unavailable; no new visual design is needed to repair cursor accounting and tty output order.

## Local validation and proposed closure

All three criterion check commands (the named grep plus node --test tests/ops-line-editor-display.test.mjs)
exited 0, eight tests per run. The existing MINT description compatibility selection passed six cases;
`zsh -n ops/agents.zsh` passed. The affected selection plus seedling-composer-research.test.mjs is the final
local run; its result is recorded in the PR. AC-SUITE remains unset locally: DONE is proposed closure,
conditional on the final PR head's ci-ok and merge. The drain requires exit immediately after auto-merge is
queued; CI evidence therefore stays pending in the initial PR body until the drain observes its outcome.


The broad affected run completed with 727 passes and two static-safety failures, both identifying the new
recorder gate's unbounded shell file wait (tests/ops-line-editor-display.test.mjs:44). The gate now has an
explicit 20-second shell deadline with failure exit, in addition to the PTY deadline. Runtime code is unchanged;
all Ops UI/backlog cases passed. The static-safety file verifies the explicit bound; the final affected selection is rerun after this test-only
repair. PR records both runs; no CI rerun or repair allowance has been used before publication.
