---
id: BF-MUWJ8MNPA9UI
title: Show tasks a live batch run will take as in flight in BACKLOG, and refuse to dispatch them by hand
type: BF
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: >-
      A pure function in an ops/ module (backlog_view.mjs or a small module it imports) turns the batch runs into
      the set of tasks they will take: for each run under the chain runs dir (chain/run.mjs runsDir, CHAIN_RUNS_DIR
      in tests) whose runStatus is live (last lifecycle event supervisor-start), each of its plan's units not yet in
      units_done contributes its `scope.tasks` ids (a `scope.pool` unit contributes none). A finished or stopped
      run, and a unit already ended, contribute nothing, so a task a run dropped becomes dispatchable again. The
      live scan (`backlog_view.mjs live`) records the result in live.json beside the worktree and agent facts, and a
      run dir it cannot read (bad log, missing plan) is skipped without stopping the scan. tests/ops-backlog.test.mjs
      covers a live run, a finished run, an ended unit, a pool unit and an unreadable run, over fixture run dirs.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: view-test
    text: >-
      lensMembers puts a TODO task a live run will take in the In flight lens with one tag, `{kind: 'batch', batch,
      run, unit}`, drawn as 🧩 batch <batch> unit <n>; a live agent or worktree tag still wins over it. Such a task is
      not in Ready to dispatch, a row waiting on it shows that prerequisite `(in flight)` in Blocked, and the
      counts (menu row and header) include it in the in-flight count. tests/ops-backlog.test.mjs extends "in flight
      tags", "lens membership" and "backlog counts" with such a row.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    covers: view-test
    text: >-
      The dispatch guard refuses a task a live batch run will take, from the list and from its full view (enter,
      `d`), with a message naming the batch, run id and unit (for example "BF-… is in batch program-plumbing, run
      program-plumbing-2026-10-06, unit 4: the run will take it"), and dispatches nothing; once the run is no longer
      live the guard lets it through. tests/ops-backlog.test.mjs's "no double dispatch" tests cover both.
    check: { command: node --test tests/ops-backlog.test.mjs, expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md's BACKLOG section says the In flight lens includes tasks a live batch run will take, with the
      🧩 batch tag, that the guard refuses to dispatch them, and its "Behaviour the tests pin" list names the new
      tests.
    check: { command: "grep -q '🧩 batch' docs/OPS-MENU.md", expected_exit: 0 }
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes, with zsh -n on any changed zsh file and shellcheck on any changed shell file.
    check: { command: npm test, expected_exit: 0 }
---

A task named in a batch plan's unit is taken by the batch run, but until that unit's agent starts it the task is
TODO on main with no worktree or agent, so BACKLOG lists it in Ready to dispatch and lets the operator dispatch it
by hand, a second agent on work a run is about to start. Right now EN-MUWD1DGMSJ59 (program-plumbing unit 4) sits in
Ready while the program-plumbing run is live.

The fix: BACKLOG reads the live batch runs (`orbit chain run status`'s notion of live: the run's last lifecycle event
is supervisor-start) and treats each `scope.tasks` id of a unit the run has not yet ended as in flight, tagged with
its batch and unit, and the dispatch guard refuses it. Plans stay under `batches/` after a run finishes, so only a
live run counts: when it ends, any task it left TODO is dispatchable again.

Where to look: ops/backlog_view.mjs (`lensMembers`, `inFlightTag`, `counts`, the `live` command, the guard),
chain/run.mjs (`runsDir`, `loadRun`, `runStatus`, `unitsEnded`), ops/backlog.zsh (`_backlog_live`), docs/BATCH.md
(plan scope), tests/ops-backlog.test.mjs. Builds on T-MUVZAARE8429 (in-flight progress from the worktree) and the
dispatched-in-flight fix of PR #41; related to BF-MUW7DNER6ZD4 (in-plan dependencies in the run pre-flight).
