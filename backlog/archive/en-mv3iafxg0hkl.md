---
id: EN-MV3IAFXG0HKL
title: Show a spinner and elapsed time for each long install.sh step
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "install.sh runs its long steps (brew bundle install, npm install -g, npm ci, claude plugin marketplace add/update and install, orbit adopt --all) through ops_spin from ops/progress.sh, so an interactive terminal shows the braille spinner, the step's label and the seconds so far while it runs, then the ✓/✗ line and the step's output; the `ok`/`set`/`would`/`manual`/`FAIL` report lines are unchanged and still go to stdout. With no tty (CI, a log) no frames are written and the output is byte-for-byte what it is today apart from the ✓/✗ line. --check runs no spinner."
    check:
      command: "node --test tests/install.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "tests/install.test.mjs runs install.sh over a temporary HOME with stub commands (as it does today) and asserts: a step wrapped in ops_spin still reports ok/set/FAIL with the same text, a failing step's output still appears under its FAIL line, --check prints no spinner, and with OPS_PROGRESS_TTY pointing at a file the frames land there and not in stdout."
    check:
      command: "node --test tests/install.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "README.md's \"Set up a machine\" says long steps show a spinner and their elapsed time, and that the report lines are what to read; ops/progress.sh's header comment lists install.sh among its callers."
    check:
      command: "grep -q 'spinner' README.md && grep -q 'install.sh' ops/progress.sh"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, shellcheck -S warning install.sh included."
    check:
      command: "npm test && shellcheck -S warning install.sh"
      expected_exit: 0
actuals: { run: 2026-10-11-3-ops-surfaces-0-4, unit: 8, model: gpt-6.1-sol, pr: 223, cycle_minutes: 57 }
---

install.sh prints one report line per step, but its long steps are silent or stream raw tool output for minutes:
`brew bundle install` (install.sh:113), `npm install -g` (:134), `npm ci`, the plugin install (:206-233) and
`orbit adopt --all` (:336-348). A tester watching a fresh install sees nothing move. ops/progress.sh already has
`ops_spin`, written for PULL, CLEAN UP and REFRESH, that draws a spinner and elapsed seconds to the terminal only
and keeps stdout clean for logs (ops/progress.sh:28-60). This task reuses it; no new animation code.

Surfaces: install.sh, ops/progress.sh (header comment), README.md, tests/install.test.mjs.

Agent decision (2026-10-11, yolo): reuse ops_spin, not a new animation. Why: it exists, it is tested, it already
keeps frames out of logs; the brainstorm's "loaders / loading screens" ask is met by applying what is there to the
one surface that lacks it. Alternatives: a Node progress renderer (rejected: install.sh must run before node is
installed), a full-screen loading screen (rejected: nothing to show during brew bundle but its own output).

Source: the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised", thread 3.

Agent decision (2026-10-12, yolo): wrap the installer's existing marketplace-add paths; it has no marketplace-update
operation. Why: this enhancement adds progress to existing work. Alternatives: introduce an update operation
(changes the installer beyond this task). Marketplace-add failures now join the existing plugin FAIL report.

Agent decision (2026-10-12, yolo): preserve the literal report text and retain failed command diagnostics beneath
the FAIL line, as AC2 requires. Why: reports remain stable and failures remain inspectable. Alternatives: discard
plugin output as before (loses diagnostics), stream output while animating (mixes terminal redraws with tool output).

Agent decision (2026-10-12, yolo): keep wrapped commands in the foreground and background the existing ops_spin
animation loop, with scoped signal cleanup. Why: review reproduced Bash 3.2 ignoring Ctrl-C in background commands,
so reuse without this fix could keep installations mutating after cancellation. EXIT cleanup snapshots shell-quoted
arguments because Bash unwinds locals on signals. Alternatives: a separate installer renderer (duplicates progress).
Installer and direct strict Bash/zsh fixtures prove cancellation, buffer cleanup and animator cleanup.

Agent decision (2026-10-12, yolo): replace downstream-project identifiers only in the body of a newly merged
backlog task after CI's generic-name scan failed on it. Why: main advanced after this unit's green-base gate;
Orbit's repository rule requires generic prose. Alternatives: weaken the scan (rejected). The other task's
criteria, checks, status and owner are unchanged.

Agent decision (2026-10-12, yolo): program 2026-10-11-3's boundary merged PR #223 (0b0e654) after unit 8's agent
reached its 60-minute cap with the work finished (all four criteria checked, npm test 1,581/1,581, CI green on macOS
and Linux at 5e05664). The unit is skipped (no unit-end); the task is not routed. Why: routing finished, green work
would only queue the same merge for the operator. Alternatives: route ops as the playbook's `budget` response says.
