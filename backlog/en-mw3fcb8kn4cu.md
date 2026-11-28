---
id: EN-MW3FCB8KN4CU
title: "Retire Ops PROGRAMS: stop offering New program, keep run history and live batch tiles reachable"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "The Ops PROGRAMS row stops offering planning: `_wt_batch` (ops/agents.zsh) no longer lists `program_plan`, and neither its header, the ops_menu.zsh pane line nor program_watch.mjs's empty text tells the operator to choose New program. Program status, Run history and the live batch tiles stay reachable, since BATCH runs and the records of retired programs still need them. tests/ops-tooling.test.mjs asserts the menu rows without `program_plan` and with `Program status` and `Run history`."
    check:
      command: "node --test tests/ops-tooling.test.mjs tests/ops-program-watch.test.mjs && ! grep -q 'New program' ops/agents.zsh ops/ops_menu.zsh ops/program_watch.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's PROGRAMS section and intent table, and lib/operator-help.mjs, say programs are retired, name `orbit drain` and the DRAIN row as the way to run a set of tasks, and no longer describe New program as available. CHANGELOG.md under [Unreleased] says what the next `orbit update` removes and that `orbit chain program` commands and existing records keep working; the \"Behaviour the tests pin\" list names the changed tests."
    check:
      command: "grep -q 'retired' docs/OPS-MENU.md && grep -q 'DRAIN' docs/OPS-MENU.md && ! grep -q 'New program' lib/operator-help.mjs && grep -qi 'programs.*retire\\|retire.*program' CHANGELOG.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1acf4-5700-7672-8d63-9dd0575cc1af, usage: { input: 89480, cache_read: 2728832, output: 9991 }, context_pct: 40.6 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: this is the retirement menu follow-up, preserving run history and live BATCH tiles while removing New program.

Programs retire (docs/research/drain-vs-program.md, Decision). The planning entry goes from the Ops menu, so nobody starts a new program by habit, while the records stay inspectable.

Operator decision (2026-11-05): programs retire now, without the matched comparison, waiving the two retirement-bar events that have not happened in a real drain (a member blocked on an out-of-scope dependency, and a fold-in).
Operator decision (2026-11-04): replace programs with a drain loop over the backlog.

Land after pull request #1126 (DRAIN in Ops WORK, no task file of its own), so the menu always offers a way to run a set of tasks: AC2's grep for `DRAIN` depends on it. If #1126 has been closed instead, say so in the pull request and keep the row until a drain has a menu entry.

Scope: the menu only. PROGRAMS's pane also carries BATCH's live run tiles and Run history (docs/OPS-MENU.md, "PROGRAMS: live chain run tiles"), so do not delete the row outright; a rename is the implementer's call. `orbit chain program`, chain/program*.mjs and BATCH stay. Removing the commands is CH-MW3VR7PCL575, which waits on this task. A project that adopted Orbit needs its own `drain.grant` before `orbit drain` starts there, so the docs must say that.

Tests that prove it: tests/ops-tooling.test.mjs (rows built by `_wt_batch`), tests/ops-program-watch.test.mjs (the empty text), and tests/operator-help.test.mjs and tests/operator-docs.test.mjs if their pins change.

Agent decision (2026-11-06, yolo): Keep the PROGRAMS row name and describe it as status and run history. Why: preserves the known route to program records and live BATCH tiles while removing planning. Alternatives: rename it RUNS (rejected: obscures program status); remove the row (rejected: loses required inspection access).
