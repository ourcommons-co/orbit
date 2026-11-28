---
id: T-MUVZAAOTUCQ5
title: Make the BACKLOG preview easy to read, and open a task's full view on enter
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: >-
      The BACKLOG preview is drawn by ops/backlog_view.mjs (a `preview <id> --cache <dir> --width <n>` subcommand,
      called with fzf's $FZF_PREVIEW_COLUMNS) from the `list --json` rows the view already caches, not from the
      backlog CLI's `show` text. When the row carries no `summary` or `acceptance_criteria` (a project whose own CLI
      gives neither), it falls back to `show <id>` as today. tests/ops-backlog.test.mjs covers both paths.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC2
    text: >-
      No line of the preview is longer than the width it was given. The summary's hard-wrapped lines are joined
      into paragraphs (blank lines and list items kept) and re-wrapped at word boundaries to the width, so fzf never
      wraps a line again and no word is split across lines. A test renders a fixture task at widths 60, 80 and 120
      and asserts every line fits and no word is broken.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      The preview reads at a glance, in this order: the id, type code (when the row has one) and title; one line
      of status, owner, points and stream; "Waits on" with each open dependency's id, status and title, or
      "nothing"; "Blocks" with the open tasks that wait on this one (from the cached unblockers); then the
      acceptance criteria as one line each, a mark (✓ met, · not yet) followed by the AC id and the criterion's text
      cut at the width with an ellipsis, under a heading with the count met (e.g. "Acceptance 0/5"); then the
      summary, cut after its first paragraph with "enter for the full task". The full check commands are not in
      the preview.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC4
    text: >-
      Enter on a row no longer dispatches. It opens the task's full view: full screen, the whole summary and every
      criterion's full text with its check command, wrapped to the terminal's width, scrollable. In the full view
      `d` dispatches the task exactly as enter does today (the same _task_pick path, its guards and refusals
      unchanged), and esc or ← returns to the list on the same lens and row. The list's --keys line and footer
      say "enter open" and the full view's say "d dispatch · esc back". `task` and the ⌘3 picker's backlog row get
      the same behaviour. tests/ops-backlog.test.mjs drives enter, d and esc through the fake fzf.
    check: { command: node --test tests/ops-backlog.test.mjs && zsh -n ops/backlog.zsh, expected_exit: 0 }
  - id: AC5
    text: >-
      The lens description line under the tabs (e.g. "TODO, every dependency DONE, owner agent or either, nothing
      holding it · implement first") fits the list pane's width without fzf truncating it: it is shortened, or
      wrapped onto a second header line, so no lens ends in a cut-off "··".
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC6
    covers: [docs-updated, suite-green]
    text: >-
      docs/OPS-MENU.md's BACKLOG section describes the preview and the full view, and says enter opens and `d`
      dispatches. docs/CONFIG.md's contract says a `list --json` row may carry `summary` and
      `acceptance_criteria` ([{ id, text, done?, check? }]) for the preview, and what happens without them. The
      whole suite passes, tests/scan.test.mjs included, and shellcheck/zsh -n are clean on the files touched.
    check: { command: npm test, expected_exit: 0 }
---

The BACKLOG view's preview is hard to read (operator's screenshot, 2026-10-06). It prints the backlog CLI's `show`
text, whose summary keeps the task file's hard wrap at about 118 columns, so fzf re-wraps every line in the
narrower preview pane and splits words onto lines of their own ("↳.dds", "↳e"). The acceptance criteria are whole
paragraphs with their check commands, so you can't tell what each one is, or which are met. Dependencies show only
when there are some, and what the task blocks never shows.

Wanted: a preview that reads at a glance (what it is, its state, what it waits on and blocks, its criteria as one
line each with a met count) and a full view of the task on enter. Dispatch moves into the full view (`d`), so a
task is dispatched with its whole text in front of you. The operator chose this over keeping enter as dispatch.

The view must keep working for a project with its own backlog CLI: the new preview draws from the `list --json`
rows when they carry the fields, and falls back to `show <id>` when they don't.

Related: T-MUVZAARE8429 adds per-criterion progress (the ✓ marks) and depends on this task's preview. The
backlog-review run's unit 3 (T-MUV5SC56O328) adds a type code to each row and per-type counts to the header.
Lay the new preview and header out with those in, not around them.
