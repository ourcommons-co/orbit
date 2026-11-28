---
id: BF-MV8PX8D3PZ8W
title: REFRESH closes or unblocks a task that a live agent, worktree or run holds, so its unit's pull request conflicts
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
    text: "Over a fixture backlog where an IN_REVIEW task with every criterion done is carried by a live agent's worktree (the WT and AGENT records `_backlog_live` writes, as backlog_view.mjs reads them) and a BLOCKED task whose dependencies are all DONE is a unit a live batch run will take (batch_claims.mjs), `ops/backlog_refresh.mjs` picks neither as closable or unblockable, lists each under a kept heading with why (`held by <agent|worktree|run>`), still picks the unheld rows, and its `--summary` counts the held rows as kept. The test fails on the code before the fix (REFRESH picked both) and passes after it."
    check:
      command: node --test tests/backlog-refresh.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 6, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 606, cycle_minutes: 27, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

REFRESH (ops/backlog_refresh.mjs, the project's `commands.refresh`) sorts the backlog CLI's open rows by plain
rules: IN_REVIEW with every criterion done is closable, BLOCKED with every dependency DONE is unblockable. It
never reads the live facts. A dispatched unit closes its own task in its pull request (`backlog_cli.mjs done
<id>` lands with the work, docs/OPS-MENU.md "BACKLOG"), so a REFRESH close-out pull request that lands first
makes the unit's pull request conflict on the task file; and unblocking a task a live program's next stage
is about to admit changes what that stage admits under the operator's back.

Root-cause hypothesis: `scan()` in ops/backlog_refresh.mjs builds its piles from `list --json` alone (the
comment at its head says as much); the held-task facts live only in backlog_view.mjs's In-flight lens, fed by
agents.zsh's `_backlog_live` (WT, BR, AGENT and HOLD records) and batch_claims.mjs. Confirm by reading the
pick with a live worktree record present: the held row is picked.

Operator decision (2026-10-15, from the Ops triage): row-level exclusion, not a lock on REFRESH; the operator
may run REFRESH at any time, and it skips what is in flight and says so. PULL needs nothing (it fast-forwards
only a clean main checkout and never touches worktrees); cleanup's own race with seedling trees is
BF-MV66MYOAB4XK.

Reuse the live records the BACKLOG view already computes rather than probing again; `--summary` (the Ops
pane text) and the confirmation both name the kept rows.

Implementation evidence (2026-10-23): the hypothesis was confirmed on merged base e25ab3b by
`node --test --test-name-pattern='held rows|live records|held after|failed live gather' tests/backlog-refresh.test.mjs`: all four cases failed because held rows remained selectable, a late-held task was closed, and a failed gather did not prevent mutation. A fifth pre-fix case reproduced a worktree appearing during a criterion check and the task still closing.

REFRESH now consumes `_backlog_live_records` shared with BACKLOG, `parseLive`/`inFlightTag`, and
`scanBatchClaims`. Held rows are kept with their agent, worktree or run reason in summary and confirmation;
explicit picks cannot bypass the exclusion. The refresh worktree rescan and each mutation re-read the
main repository's holds, including claims that appear during checks. A failed gather stops changes.
All 15 REFRESH tests pass, including real worktree records, batch liveness, late holds and failed gathers.
Sibling search found no other automatic closer/unblocker outside this command; the CLI's explicit status
commands remain the implementing agent's closure path. Suite-green remains pending final-head CI.

Agent decision (2026-10-23, yolo): the day's reused REFRESH worktree alone does not hold its own prior picks; live agents there, other worktrees and run claims still hold them. Why: its commit messages include dropped picks and otherwise break the existing same-day retry. Alternatives: treat its own associations as external holds (rejected: prevents retrying previously dropped rows); exempt every holder of the refresh branch (rejected: would permit editing a live agent's or run's task).
