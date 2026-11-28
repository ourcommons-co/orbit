---
id: EN-MV53FFUF5L20
title: "Unblock queue: mark holds already answered and unchanged, so /unblock stops re-asking them"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`unblock_queue.mjs --json` marks an item `answered: { date, by }` when its task body's latest `Operator decision (YYYY-MM-DD...)` or `Agent decision (YYYY-MM-DD...)` line is newer than the row's last state change (status, owner, depends_on, blocked_reason); a later state change clears the mark. A test covers both."
    check:
      command: "node --test tests/unblock.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Answered items stay in the queue and in `frees` (the hold is still real), but the text form and the Ops UNBLOCK pane show them apart from unanswered ones, and the header counts both (e.g. `17 holds · 2 to answer · frees 30`)."
    check:
      command: "node --test tests/unblock.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "plugin/commands/unblock.md asks only unanswered items by default, lists the answered ones once with their decision date, and re-asks them only when the operator asks for it."
    check:
      command: "grep -q 'answered' plugin/commands/unblock.md && node --test tests/unblock.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "The docs that describe the UNBLOCK queue (docs/OPS.md or wherever the pane is documented) and plugin/commands/unblock.md describe the `answered:` mark and when it clears."
    check:
      command: "grep -rq 'answered:' docs && grep -q 'answered:' plugin/commands/unblock.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-docs-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 651, cycle_minutes: 24, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

On 2026-10-12 a downstream project’s `/unblock` pass answered all 18 holds in the queue.
Seventeen answers were "keep it": the hold is real and waits on the operator or on outside evidence (a device
session, a pilot, an accountant, an upstream fix). Those answers add only a decision line and leave the status
unchanged, so after the merge the Ops UNBLOCK pane still showed `17 holds · frees 30` and the operator asked whether
that was intended. The queue builds itself from row state alone and never reads decision lines, so the next
`/unblock` asks all 17 questions again.

Keep the holds in the queue (hiding them would make the backlog look clearer than it is), but tell answered holds
apart from open questions, and let a state change bring a hold back into the questions.

Agent decision (2026-10-12, yolo): mint this in Orbit, where the shared queue lives. Why: the queue and the /unblock command live
in Orbit, and the downstream project's rules keep changes to the generic workflow here. Alternatives: move "waiting on
operator" rows to DEFERRED with a review date (rejected: the queue still lists DEFERRED prerequisites, and it changes
row meaning to work around a tooling gap).

Agent decision (2026-10-24, yolo): use task-file Git history to order decisions against state changes, with decision dates selecting the latest note. Why: commit order distinguishes same-day changes without adding stored state; a new note in the same change answers that state. Alternatives: compare calendar dates alone (rejected: a same-day state change would retain an obsolete answer); persist answer fingerprints in task front matter (rejected: adds mutable state and requires every task writer to maintain it).
