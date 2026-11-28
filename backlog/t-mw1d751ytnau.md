---
id: T-MW1D751YTNAU
title: Scope restored routing references to the capsule binding
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With two bindings recording different choices on the same step, each bound restore capsule reports only its own latest assignment and matching receipt; a binding without an assignment does not inherit the other binding's intent or receipt."
    check: { command: "node --test tests/durable-plan-claude-restore.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: Beam-1.0-501B-A23B, harness: mirror, session: 47886aea707248f18f290ffe53a4c497, usage: { input: 244177, cache_creation: 0, cache_read: 975488, output: 9377 } }
---

Found while fixing T-MW0NW2OFT009. `routingLines` in `lib/durable-plan-claude.mjs:97-101` selects the latest
assignment and receipt by step alone, even though the capsule has an explicit binding and passes it to
`routingState`. A later decision for another binding can therefore pair the current binding's state with the
wrong requested profile, decision revision and receipt in restored context. `capsule` is also used by the Codex
adapter; keep its shared contract intact.

Scope the restored references to the requested binding. Preserve the existing unscoped view and advisory-only
wording. Match receipts through the chosen assignment's step/decision revision, since receipt records carry no
binding. Do not change global decision revision numbering or the store schema.

Tests to write before fixing: use the durable-plan fixture to attach two bindings and record distinct model
choices and receipts on `build`, then render `capsule` for each binding and assert the profile, decision revision
and receipt agree. Add a named regression in `tests/durable-plan-claude-restore.test.mjs` and exercise restoration
through `claudeFixture` where appropriate. Failure case: the requested binding has no assignment or its chosen
assignment has no receipt; another binding's intent/actual must be withheld rather than borrowed.

Related: T-MW0NW2OFT009 fixes routing state only. This presentation fix is independent and needs no dependency.
The existing restore suite may pass at mint time because it lacks this two-binding case; add the regression and
observe it fail against the parent before implementation. Keep the full-suite command for CI.

Mint validation: `orbit backlog lint` passed; `orbit backlog lint --run-checks T-MW1D751YTNAU` reported that
AC1 exceeded its check timeout. No criterion is marked done; implementation must run the regression directly.

Resolution: routingLines selected the latest assignment and receipt by step alone, so a later binding's decision could be paired with the current binding's capsule. Scoped assignment selection to the capsule binding (matching routingState's T-MW0NW2OFT009 fix) and matched receipts by the chosen assignment's step/decision_revision. Unscoped projectRouting view left unchanged. Regression R-scope added and observed failing before the fix.
