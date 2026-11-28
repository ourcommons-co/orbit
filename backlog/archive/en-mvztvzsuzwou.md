---
id: EN-MVZTVZSUZWOU
title: "Router S5: independent acceptance contract for routed work"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: ["EN-MVZTVY7P16U3"]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A candidate's own tests passing while an independent negative check fails yields failed/unresolved (T15); deleting a failing test or editing an AC leaves the original contract authoritative (T16); green control tests with an underpowered quality comparison leave product benefit inconclusive (T33); a cheaper first call with worse defects or repair is refused promotion on the complete path (T34)."
    check: { command: "node --test tests/router-acceptance.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md describes the independent acceptance contract and its separation from implementation tests."
    check: { command: "grep -q 'independent acceptance' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 48.947964, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 873, cache_creation: 667531, cache_read: 182182019, output: 358391 } }
---

Slice S5 of the [Router delivery plan](../docs/plans/model-routing.md#s5). Requirements R08, R17; proposed tests T15, T16, T33, T34 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Contract and records only. Evaluator qualification itself is D5/E1 (G2), prepared in the probe protocol and gated on an operator-named acceptance owner and tolerances.

Gate: G1 for the contract; G2 stays inconclusive until E1. Rollback: Revert.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Implementation (2026-11-03)

`lib/router/acceptance.mjs`: `contractHash`, `reviseContract` (owner-only versions), `evaluate` (independent
evidence for the current hash; worker evidence recorded, never accepting; any independent failure fails),
`benefitVerdict` (G4 kept apart from G1: no margin, no meaningful gain or an underpowered sample is inconclusive)
and `promotion` (complete path: defects per accepted unit and first call plus repair). docs/ROUTER.md,
"Independent acceptance", documents it; evaluator adequacy stays D5/E1 under G2.

Agent decision (2026-11-03, yolo): identify a contract by a hash over its content fields and count only evidence naming that hash. Why: a worker that edits a criterion or deletes a case produces a different hash, so its evidence cannot satisfy the original without an explicit owner-approved revision. Alternatives: trust a version number alone (rejected: an edit without a version bump would go unnoticed); diff criteria text at evaluation time (rejected: more code for the same guarantee).

Lesson: none.
