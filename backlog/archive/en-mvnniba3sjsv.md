---
id: EN-MVNNIBA3SJSV
title: PROGRAMS view labels each dependency edge on a task outside the program by that task's state
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "`unitEdges` in ops/program_watch.mjs labels a dependency on a task the program does not hold by that task's backlog state, which the status query carries per dependency (for example a `task_depend_states` map built in `programStatus`, chain/program.mjs, from `ctx.records`). The label is `← after <id> (done before the program)` for DONE or WONTFIX, `← after <id> (open, not in this program)` for any other status, painted in the view's warn colour (STATE_COLOURS.warn, `33`), and `← after <id> (unknown)` when the status carries no record for it (the backlog could not be read, or it names no such task). One named case per state in tests/ops-program-watch.test.mjs: 'dependency edge: a DONE or WONTFIX dependency reads done before the program', 'dependency edge: an open dependency reads open, not in this program, as a warning' and 'dependency edge: a dependency with no backlog record reads unknown'. Each asserts the ANSI-stripped line, and the warning case also asserts the raw colour."
    check:
      command: "grep -q 'dependency edge: a DONE or WONTFIX dependency reads done before the program' tests/ops-program-watch.test.mjs && grep -q 'dependency edge: an open dependency reads open, not in this program, as a warning' tests/ops-program-watch.test.mjs && grep -q 'dependency edge: a dependency with no backlog record reads unknown' tests/ops-program-watch.test.mjs && node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "No edge reads `(outside the program)` any more. The existing test 'program status shows each unit's dependency edges' expects OUT-9, which has no record in its fixture, as `← after OUT-9 (unknown)`. Edges to a unit of the program (`← after unit <n> (<id>)`, `← after stage <id> unit <n> (<id>)`) are unchanged, and the view still writes nothing."
    check:
      command: "! grep -q '(outside the program)' ops/program_watch.mjs tests/ops-program-watch.test.mjs docs/OPS-MENU.md && node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's Program status paragraph (the dependency-arrow sentence in the PROGRAMS section) gives the three labels and the warning, and the 'Program status is a dashboard' entry under 'Behaviour the tests pin' names AC1's three tests."
    check:
      command: "grep -q 'done before the program' docs/OPS-MENU.md && grep -q 'open, not in this program' docs/OPS-MENU.md && grep -q 'dependency edge: a dependency with no backlog record reads unknown' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172eb-0306-70a1-8724-f8d7c05fe5ea, usage: { input: 80413, cache_read: 1876480, output: 10268 } }
---

Program status draws a dependency arrow under each unit for every task its tasks wait on. When that task is not in
the program, `unitEdges` (ops/program_watch.mjs, around lines 433-447) prints `← after <id> (outside the program)`
whatever its state. On program 2026-10-23-1's detail view this printed 19 such lines, and every one was a
prerequisite that was DONE before the program started. The operator read them as tasks the program had skipped
"outside program". The label should give the dependency's state, so a satisfied prerequisite reads as satisfied and
an open one, which should not happen for a planned task, stands out as a warning.

Where the facts are: `programStatus` in chain/program.mjs builds each unit's `task_depends` from `ctx.records`.
Those records are `programRecords` (chain/program-check.mjs), the whole backlog as landed, so the dependency's status
is already loaded and only needs carrying beside `task_depends`. `renderProgramStatus` passes each unit to
`unitEdges` with the lanes and `taskPlaces`. docs/OPS-MENU.md describes the arrows in the PROGRAMS section ("Under
each unit, one dependency arrow ...") and pins them under "Program status is a dashboard".

Agent decision (2026-10-25, yolo): label each outside edge by its state (done before the program, open and not in this program as a warning, unknown) rather than drop done edges from the default view. Why: it keeps the existing one-arrow-per-dependency rule and the reason a unit waited, fixes the misreading with the smallest change, and is easy to revisit. Alternatives: drop DONE and WONTFIX edges from the default view (rejected: it hides why a unit was ordered and needs a second toggle to see them); keep the label and add a legend line (rejected: the 19 lines still read as faults without it).

## Tests that prove it

- In tests/ops-program-watch.test.mjs, beside 'program status shows each unit's dependency edges', use the same
  `midway` fixture and `render` helper. Give the records BR-2 depending on OUT-D (DONE), OUT-W (WONTFIX), OUT-O
  (TODO) and OUT-U (no record), and add one named case per state (AC1). Strip ANSI before matching the text, and
  match the raw `\x1b[33m` for the warning case.
- Pin the status half too: `queryProgram(..., { records })` carries each outside dependency's state on the unit,
  next to `task_depends`.
- The view writes nothing: `treeSnapshot(p.root)` is unchanged before and after rendering, as the existing edge test
  asserts.
