---
id: T-MV96CYLRJKBE
title: PROGRAMS header and menu row count a program's logged holds among waiting reasons
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "`programCounts` (ops/program_watch.mjs) adds each active logged hold's reason (the status query's `holds`, for example `route`) to a waiting program's reasons beside the admission codes and `worktree`, so the PROGRAMS header and menu row read `1 waiting to start (route)` for a program held by a `held` event. Named test in tests/ops-program-watch.test.mjs over the program fixture: 'PROGRAMS counts a logged hold among waiting reasons' (a `held` with scope program, reason route, then the matching `released`: the reason appears, then is gone), with the digest-before-and-after check that nothing is written; it fails on the parent commit."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's PROGRAMS section says the waiting reasons include logged holds' reasons, and its 'Behaviour the tests pin' list names the new test."
    check:
      command: grep -q 'counts a logged hold among waiting reasons' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, zsh -n on any changed zsh file included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-legibility-0-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, pr: 564, cost_usd: 2.12, cycle_minutes: 25, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by EN-MV91WATQ5OAR on 2026-10-15. That task made Program status's `Waiting on:` line show a program's logged
holds (`held` events without a `released`) with their release command. The PROGRAMS header and menu row summary
(`programCounts`, ops/program_watch.mjs) still builds its waiting reasons from `admission_holds` and
`worktree_wait` only, so a program parked by a planner's `route` hold (an `orbit update` break after a stage) reads
`1 waiting to start` with no reason, and the operator has to open Program status to learn why.

## Tests that prove it

- The view's content as pure functions over fixture rows (rows, header, counts), with ANSI stripped before matching:
  `programCounts` and `programSummary` over `programFixture` statuses, as 'PROGRAMS counts waiting programs and
  reasons over fixture directories without writing' does.
- The zsh wiring is unchanged (the row already carries `programSummary`'s text); the existing source-level and
  `{ skip: NO_ZSH }` tests in tests/ops-program-watch.test.mjs keep pinning it.
- A view never writes to the repository: the fixture tree's digest before and after.

## Agent decisions

- Agent decision (2026-10-22, yolo): count every active logged hold of a waiting program (the status query's `holds`, which drops a hold once its `released` is logged), as the criterion says. Why: it matches Program status's `Waiting on:` line, which lists the same holds, and keeps the count a pure read of one field. Alternatives: count only holds the decision's `wait` names, as `programState` does (rejected: an `after-stage` route hold would vanish from the header until its stage ends, which is not what the criterion asks); show the hold's detail too (rejected: the header carries short reason codes like `memory` and `worktree`, and the detail is in Program status).
