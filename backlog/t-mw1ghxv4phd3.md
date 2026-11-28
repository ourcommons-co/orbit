---
id: T-MW1GHXV4PHD3
title: "Router: judge the G3 and G4 trials from objective outcomes instead of the operator's review"
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The routing gate (ops/backlog_ledger.mjs) can count a dispatched trial unit's refusal evidence from recorded objective outcomes: its required check on the final head, its own acceptance checks rerun independently, and a later task linking a defect to the change within the observation window. A unit with none of these stays unknown, never accepted. Operator review through `orbit review` remains optional and is reported separately from these outcomes."
    check: { command: "node --test tests/backlog-ledger.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/plans/model-routing.md (G3, G4), docs/research/dispatched-refusal-evidence.md and docs/research/routing-evidence.md say what counts as acceptance and refusal without the operator's judgment, and what that cannot detect."
    check: { command: "grep -q 'objective outcomes' docs/plans/model-routing.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1a513-d8a3-79a1-b6c2-c1ae8fdadde1, usage: { input: 82986, cache_read: 1284224, output: 17639 } }
---

The operator chose on 2026-11-04 not to have their own judgment relied on to assess code (docs/research/router-d5-protocol.md).
G3 and G4 currently rest on `orbit review <pr> accept|refuse`, decided on 2026-11-03
([decisions](../docs/research/dispatched-refusal-evidence.md#decisions-recorded-2026-11-03)), so they have the same
problem. Redesign their acceptance around outcomes that can be observed: required checks, independently rerun
acceptance checks, and defects later linked to the change.

Decide what such outcomes miss, such as work that passes every check but solves the wrong problem, and state it in the
gate's report rather than treating silence as acceptance. Do not change G4's margins here.

Tests that prove it: ledger rows for a passing, a failing and an unobserved unit, a defect linked inside and outside
the window, and an operator review reported apart from the outcomes.

Agent decision (2026-11-04, yolo): Require final-head CI, independent reruns of every acceptance check and a completed 14-day defect window for dispatched acceptance, using recorded collector snapshots and explicit later-task defect links; keep operator review separate. Why: this gives a reproducible unknown/pass/fail boundary and reuses G4's existing observation period without changing its margins. Alternatives: CI alone (rejected: it cannot establish independent acceptance or defect follow-up); retain mandatory operator review (rejected: it contradicts the operator's 2026-11-04 choice).

Implementation: the ledger reads versioned `dispatch/outcomes.jsonl` snapshots; the trial protocol supplies the
independent collector and retained artifacts. Later task frontmatter carries `defects` links. No automatic runner
is added, and the reader never executes recorded commands. Evidence limitations are printed in every gate report.
