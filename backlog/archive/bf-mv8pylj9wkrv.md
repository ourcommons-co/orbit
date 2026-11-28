---
id: BF-MV8PYLJ9WKRV
title: "Typing into the recent-seedlings picker opens prior idea notes in the system viewer: a bare o key, and the same class in MEMORY and BACKLOG"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Every `ops_fzf` call in pick or multi mode (typed text filters the list) binds chords only: tests/ops-ui.test.mjs's 'a picker that filters on typed text binds no bare printable key' fails on the parent commit naming the recent-seedlings `o`, MEMORY's `c`, `r` and `s` and BACKLOG's `R`, and passes after the fix. The seedlings picker opens the highlighted note on `ctrl-o`, MEMORY consolidates, reviews and swaps on `alt-c`, `alt-r` and `alt-s`, BACKLOG's fresh resume is `ctrl-f`, and a topic typed into the seedlings picker that no row matches starts the new seedling with that topic and skips the topic box (tests/ops-brainstorm.test.mjs). View-mode lists keep their letters."
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-brainstorm.test.mjs tests/ops-memory-view.test.mjs tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Reported: opening SEEDLING and typing a new topic opened the prior seedlings' Markdown notes in the system
viewer (Xcode for `.md` on that Mac), one after another, and the topic could not be typed.

Cause, confirmed at the parent commit: ops/agents.zsh's `_wt_brainstorm` runs the recent-seedlings picker
through `ops_fzf` in pick mode, where typed text filters the rows, and binds the bare letter `o` to
open_file.mjs (`--bind="o:transform-header:..."`). fzf treats a bound printable key as an action and never adds
it to the query, so every `o` typed opened the highlighted note, and as the filter moved the highlight each `o`
opened a different one. The topic box the operator expected only opens after choosing the New seedling row.

Siblings of the same shape, fixed here because the regression test pins the class rather than the one key:
the MEMORY browser filters on typed text and bound `c`, `r` and `s` (consolidate opens a Claude tab, swap
starts the confirmation prompt), and the BACKLOG list bound `R` (fresh resume of the highlighted task). The
view-mode lists (NOT LANDED, WORKTREES, the task full view, the memory proposal) have no input line, so their
letters are safe and unchanged.

Fix: chords in the filtering pickers, a source test over every `ops_fzf` call that refuses a bare printable
key in pick or multi mode, and, since typing a topic straight into the picker is what the operator reached
for, `--exact` substring matching with `enter:accept-or-print-query`, so a typed topic no row matches comes
back bare and names the new seedling.

Agent decision (2026-10-15, yolo): BACKLOG's fresh resume moves from `R` to `ctrl-f`. Why: it is the same defect (a capital R typed into the filter started a fresh resume), the list already uses ctrl chords (`ctrl-o`, `ctrl-u`, `ctrl-r`), and ctrl keys work in every terminal. Alternatives: `alt-r` (rejected: `alt-r` is review in MEMORY, and alt depends on Option-as-alt outside Orbit's Ghostty config); keep `R` (rejected: it is the defect the rule test names).

Agent decision (2026-10-15, yolo): MEMORY's actions are `alt-c`, `alt-r`, `alt-s`. Why: `ctrl-c` aborts fzf, `ctrl-r` is the browser's rescan and `ctrl-s` is terminal flow control, so the mnemonic chords are alt ones; Orbit's Ghostty config makes the left Option key alt. Alternatives: `ctrl-k`, `ctrl-v`, `ctrl-w` (rejected: no mnemonic, and `ctrl-w` kills a word in fzf); a view-mode browser with no filter (rejected: filtering a 180-row index is the browser's point).

Agent decision (2026-10-15, yolo): the seedlings picker opens notes on `ctrl-o` while the view-mode lists keep `o`. Why: the letter is only unsafe where typing reaches it; one chord everywhere would change three view-mode pickers, their tests and a PTY fixture for no defect. Alternatives: `ctrl-o` everywhere (rejected: scope, and BACKLOG's `ctrl-o` already means resume stranded); `alt-o` (rejected: alt depends on the terminal's Option handling, `ctrl-o` does not).
