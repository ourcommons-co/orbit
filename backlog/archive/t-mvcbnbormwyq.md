---
id: T-MVCBNBORMWYQ
title: Prevent sibling Ops Node producers from restoring fzf terminal modes
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-17
origin: { by: operator }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Controlled PTY cases start each sibling Node producer before fzf raw
      initialization and finish it afterwards. The memory topic view, NOT LANDED
      rows and MINT work-type picker retain raw input, normal escape/cancel and
      their existing selection/open/resume behaviour. Each regression fails on
      its parent and passes after the fix without wider deadlines or retries.
      Producer errors remain visible and no cancel dispatches or resumes work.
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-1-fixtures-0-3, unit: 9, model: gpt-6.1-sol, cycle_minutes: 21 }
---

Found while reproducing T-MV73DGN4B35J. Node records stdin/stderr terminal modes
at startup and restores them on exit. A streaming producer starting before fzf
and exiting afterwards can restore canonical/echo mode under the live picker.
The BACKLOG case is controlled and fixed by the finding task; these analogous
pipelines remain separate work:

- `ops/ops_menu.zsh:_ops_memory_open`: `memory_view.mjs full | ops_fzf`.
- `ops/agents.zsh:_wt_stranded`: `stranded_resume.mjs rows | ops_fzf`.
- `ops/agents.zsh:_wt_mint`: `backlog_mint.mjs --types | ops_fzf`.

The existing open-view helper stubs fzf and does not test this raw-mode contract.
Confirm the interleaving separately for each caller before selecting its fix;
keep producer diagnostics and existing selection/resume/open semantics. Do not
expand into a global fzf rewrite or change another worker's shared helper.

Tests that prove it: named controlled producer-start/raw/producer-exit regressions
next to the caller tests; a producer error or missing file with an observable
diagnostic and no accidental action; normal Escape/cancel. Use scratch HOME and
repositories with stub viewers/agents only. Run the final suite through the
installed side-priority slot. The sibling fix is not implemented by
T-MV73DGN4B35J.

Root-cause hypothesis (2026-10-20, before the fix): each streaming Node process
inherits terminal stdin/stderr before fzf initializes raw mode, so its exit
restores the saved canonical/echo flags. A preload gate acknowledges Node
startup, starts real fzf, then releases the producer only after the PTY reports
raw mode. All 13 sibling cases fail on parent 263d70c at the post-exit termios
assertion, confirming this interleaving for all three callers. Detaching stdin
and piping stderr to a terminal relay should preserve raw mode and diagnostics;
a remaining post-exit canonical/echo flag would refute that fix.

Agent decision (2026-10-20, yolo): use the existing BACKLOG caller's stdin-null and stderr-relay pattern separately in each sibling. Why: it removes Node's terminal ownership while retaining streaming output and visible errors. Alternatives: collect all rows before fzf (rejected: changes streaming and buffering); change the shared fzf helper (rejected: expands the task's explicit caller scope).

The first fixed run confirmed raw mode for every producer, then exposed the
MINT cancel path's final `cut`: it returned zero after fzf returned 130, so both
Escape and an error followed by Escape called the mint command. Extracting the
first tab-separated field after checking fzf's exit preserves type selection
and makes these required cancellation cases pass. The final controlled run is
13/13 green, with visible real producer errors and no actions on cancellation.

Agent decision (2026-10-20, yolo): run the final suite through the installed side-priority load slot as this task explicitly requires. Why: the backlog outranks the batch brief's program-priority default for this run. Alternatives: program priority (rejected: contradicts the task's explicit instruction); direct npm test (rejected: omits the required load slot).
