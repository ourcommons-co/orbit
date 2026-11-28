---
id: EN-MVHR837F612R
title: "PROGRAMS rows and Program status replace live/dead with working, parked, held and stalled, each with its why, and a stalled program names what is gone, its last event and the logged cause"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on:
  - EN-MVHR832WI81B
  - T-MV96CYLRJKBE
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "`programState` (ops/program_watch.mjs) returns `working` (a member run live or starting, or a boundary session alive), `parked` (nothing runs; a live waiter re-enters at the next wake, or a worktree wait still rechecking), `held` (a logged `held`, a parked worktree wait or an untimed HOLD: the operator owns the next move; its row text starts `needs you`), `stalled` (not terminal, not stopping, nothing will move it) and the terminal states `complete`, `stopped`, `ended: <reason>`, `stopping`, `recorded` and `unreadable` as today; `live`, `waiting` and `dead` are no longer returned. Each state's text carries its why (the run or lease, the next wake and who fires it, the hold's reason, or what is gone). `programCounts` and `programSummary` count `held` and `stalled` with their reasons for the menu row. The existing `programState` test is rewritten over the same fixtures and a view-writes-nothing digest holds."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "`statusDetail` and `renderProgramStatus` draw, per program, `Next wake: <ts> (<in …>) · by waiter <pid> | boundary lease <n> | none: held for the operator | none: stalled`, `Last decision: <event> · <action or response> · <reason or code> · <detail> · <ts>` from the status's `last_decision`, and `Surfaced: <n> open` with one line per item (`<when> · <why> · <what clears it>`, or `Surfaced: nothing open`); per lane, `lane <i> · <plan> · <provider>/<model> · <state> · <waits on> · last ending: <run-ended reason> → <health response>`; and, for a stalled program, `Gone: …`, `Last event: …` and `Cause: …` (`cause: none logged` when the status's `gone.cause` is null) followed by the re-entry command `orbit chain program wake <id>`. Tests render fixture statuses for each state and each stalled shape, with ANSI stripped before matching."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's PROGRAMS section replaces the nine-state list with the new states and their texts, says a stalled program's detail names what is gone, its last event and the cause (or that none is logged), names the Next wake, Last decision, Surfaced and lane lines, and its Behaviour the tests pin list names the new tests; docs/research/orchestrator-legibility.md is cited as the surface's origin."
    check:
      command: grep -q 'stalled' docs/OPS-MENU.md && grep -q 'Surfaced' docs/OPS-MENU.md && grep -q 'orchestrator-legibility.md' docs/OPS-MENU.md && ! grep -q '`dead` (red)' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-legibility-0-1, unit: 4, model: "claude-opus-5-5[1m]", harness: claude, pr: 567, cost_usd: 5.37, cycle_minutes: 22, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Follow-on from RS-MVHOHVEIEM87 (docs/research/orchestrator-legibility.md, "Status surface" and "Recommendation"
item 2). The PROGRAMS list reduces a program to one of nine words (`programState`, ops/program_watch.mjs), and
`dead` collapses a waiter lost to a reboot, a boundary session that died without settling, a program initialised
and never started, and a wake that threw and logged nothing into one row that says nothing will move the program
but not why. `waiting` mixes a hold code will recheck with a hold only the operator clears, and `live` names both a
running lane and an idle waiter. The operator keeps a side session open to learn the difference. The note's
surface splits the words by who owns the next move (working, parked, held, stalled: DAI-06B's working versus
waiting-on-input) and shows, per program, the next wake and who fires it, the last recorded decision and its
reason, what has surfaced for help and what clears it, and per lane its state and what it waits on; a stalled
program says what is gone, the last logged event and the cause where one is logged (BF-MVGHVB6CKJTP is the case
with none). The view stays read-only and pure over `orbit chain program status --json`, never `next`.

The facts come from EN-MVHR832WI81B's status fields (`last_decision`, `surfaced`, lane `state`, `waits_on`,
`engine`, `gone`), which lands first; T-MV96CYLRJKBE (the menu row's count of logged holds) lands first too and
this view keeps its count. The operator's commands stay `wake`, `wake --release`, `stop` and `intervene`; the
surface names the one that applies and adds no channel into the program (docs/PROGRAM.md Decisions: only the
program initiates; no huddle; not resident).

## Tests that prove it

- The view's content as pure functions over fixture statuses (rows, header, counts, detail), with ANSI stripped
  before matching: tests/ops-program-watch.test.mjs, rewriting 'programState names a live, waiting, dead, stopping,
  ended or recorded program from its records' for the new words, and adding renders of each stalled shape.
- The zsh wiring is unchanged (ops/agents.zsh `_wt_program_status` draws through program_watch as before); the
  existing source-level and `{ skip: NO_ZSH }` tests keep pinning it.
- A view never writes to the repository: the fixture tree's digest before and after.

## Agent decisions

- Agent decision (2026-10-22, yolo): the precedence is terminal, stopping, working (a member run, then a live boundary session), held, parked (a live waiter), stalled; `held` covers only a logged hold the wait names, a parked worktree wait and an untimed HOLD. Why: a deciding boundary is acting now even while a hold stands, and an after-stage hold before its stage ends is not yet why the program waits (as `Next:` already says). Alternatives: held before a live boundary (rejected: a session is deciding, so nobody is waiting on the operator yet); every active logged hold makes the program held (rejected: an after-stage hold would park a program still running its stage).
- Agent decision (2026-10-22, yolo): the menu row keeps T-MV96CYLRJKBE's `N waiting to start (reasons)` and appends `· N held (reasons)` and `· N stalled (waiter gone|boundary gone|no waiter)`. Why: it keeps the logged-hold count as the task asks, and adds the held and stalled counts the criterion requires without a second row. Alternatives: replace the waiting count with held and stalled (rejected: drops T-MV96CYLRJKBE's count); a single `needs you` count (rejected: loses the stalled-versus-held distinction the surface exists to show).
- Agent decision (2026-10-22, yolo): `statusDetail` keeps its `Waiting on:`, `Waiter:` and `Boundary:` lines and adds the legibility lines between them; per-lane lines go in `statusDetail` as `stage <id> · lane …` and in the dashboard under each stage. Why: the existing lines carry the readings and recheck counts the new ones do not, and their tests stay meaningful. Alternatives: replace `Waiter:` with `Next wake:` (rejected: loses the not-running waiter record the detail tests pin); draw lane lines twice in the dashboard (rejected: duplicate text).
