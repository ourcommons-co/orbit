---
id: DO-MVHR83BVCWY8
title: "docs/PROGRAM.md names the four point-in-time seats (planner, boundary session, supervisor, unit), what each reads and decides, and the proposed ledger reading at the planner seat"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/PROGRAM.md has a `### Seats` subsection under section 8 with a table of the four seats (planner, program boundary session, supervisor, unit), each row naming its role in BAAS-S006-CWD_ROLE_SEPARATION's terms (coordinator oversight, delegator dispatch, worker execution), the file that implements it (chain/briefs/PROGRAM.md, chain/program-runtime.mjs, chain/briefs/SUPERVISOR.md, chain/briefs/AGENT.md), when it sits, what it may read, what it may decide and what it may not, with the brief line each claim comes from; every file the table names exists and every quoted brief line is present in its brief."
    check:
      command: grep -q '^### Seats' docs/PROGRAM.md && for p in chain/briefs/PROGRAM.md chain/program-runtime.mjs chain/briefs/SUPERVISOR.md chain/briefs/AGENT.md; do test -f $p && grep -q "$p" docs/PROGRAM.md || exit 1; done && grep -q 'BAAS-S006-CWD_ROLE_SEPARATION' docs/PROGRAM.md && grep -qF 'never tells the orchestrator to switch its own model' chain/briefs/SUPERVISOR.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The subsection states, marked **proposed**, that the planner (at plan time) and the boundary session (at a re-plan) read the routing ledger and the harness × model registry of docs/research/routing-evidence.md and write `engine: { provider, model, reason }`, that the supervisor and unit never see either table, and that no agent discerns its own routing; it cites docs/research/orchestrator-legibility.md's Seats section and the Decisions table rows it rests on (only the program initiates; no huddle; not resident). The Decisions table gains one row for the seats, sourced to the operator's decision of 2026-10-21."
    check:
      command: awk '/^### Seats/{p=1;next} /^## |^### /{p=0} p' docs/PROGRAM.md | grep -qi 'proposed' && grep -q 'routing-evidence.md' docs/PROGRAM.md && grep -q 'orchestrator-legibility.md' docs/PROGRAM.md && grep -qi 'never discern' docs/PROGRAM.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-legibility-0-1, unit: 5, model: "claude-opus-5-5[1m]", harness: claude, pr: 568, cost_usd: 3.27, cycle_minutes: 14, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Follow-on from RS-MVHOHVEIEM87 (docs/research/orchestrator-legibility.md, "Seats" and "Recommendation" item 3).
The four seats that do coordinator oversight, delegator dispatch and worker execution are scattered across three
briefs and the runtime: the planner and the boundary session share chain/briefs/PROGRAM.md and differ by workspace
and moment (chain/program-runtime.mjs `boundaryProgram`, `needsSession`), the supervisor is chain/briefs/SUPERVISOR.md
and the unit chain/briefs/AGENT.md. Nothing in docs/PROGRAM.md names the seats as a set or says which seat may read
a routing fact, so the operator's decision of 2026-10-21 (point-in-time roles, no resident Chief-of-Staff, no agent
discerns its own routing) has no home in the reference specification. This task copies the note's Seats table into
docs/PROGRAM.md, adds the proposed ledger reading marked proposed, and records the decision as a Decisions row. A
docs change only; the briefs do not change (the proposed sentence in the planning paragraph of
chain/briefs/PROGRAM.md waits for NF-MVHPYZ7FAHYF's ledger reader to exist).

## Tests that prove it

- A grep for each claim paired with a grep of the brief line it cites, so the two cannot drift apart (the AC1
  check pins one; the pull request lists the rest).
- tests/operator-docs.test.mjs and tests/scan.test.mjs run in the suite: no project, person or home folder is
  named.

## Agent decisions

- Agent decision (2026-10-22, yolo): the Seats table cites each claim by a quoted brief phrase that sits on one source line, not by line numbers, and the pull request lists every quote with a passing `grep -F` against its brief. Why: line numbers drift with every brief edit, and the task asks that the claims and the briefs cannot drift apart. Alternatives: the research note's line-number citations (rejected: several were already stale against the briefs at the base); no per-claim citation (rejected: the criterion asks for the brief line each claim comes from).
- Agent decision (2026-10-22, yolo): `### Seats` sits at the head of section 8, before 8.1. Why: it introduces the seats the rest of section 8 describes one by one. Alternatives: after "Verified blockers and critical intake" (rejected: the overview would come after the detail); a new top-level section (rejected: the criterion places it under section 8).
