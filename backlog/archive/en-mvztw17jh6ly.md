---
id: EN-MVZTW17JH6LY
title: "Router S9: bounded recovery routing (conditional)"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: ["EN-MVZTVZSUZWOU", "EN-MVZTW05MBPU8"]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "After a verified failure only an authorized controller choice runs and tests never assume escalation wins (T17); a worker request that expands a grant, repeats a failed action or exceeds the recovery cap is refused with costs retained (T18); a verified handoff keeps base, artifact and diagnostic identity with exactly one writer (T19); conflicting edits or missing context refuse transfer with evidence (T20)."
    check: { command: "node --test tests/router-recovery.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md describes bounded recovery and its applicability conditions."
    check: { command: "grep -q 'recovery' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 82.884339, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1227, cache_creation: 899747, cache_read: 326450177, output: 519571 } }
---

Slice S9 of the [Router delivery plan](../docs/plans/model-routing.md#s9). Requirements R09, R10; proposed tests T17–T20 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Conditional: activation needs G1–G4 plus E5 (G5). Building the contract does not enable recovery routing.

Gate: G5. Rollback: Revert; recovery stays manual.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Implementation (2026-11-03)

`lib/router/recovery.mjs` (`recoveryOptions`, `decideRecovery`, `handoff`), documented in docs/ROUTER.md "Bounded
recovery". It is the contract only: recovery routing activates after G1–G4 and E5 (G5), and nothing calls it until
then. Handoffs reuse S3's fenced leases.

Agent decision (2026-11-03, yolo): encode the baseline's recovery table as failure-class permissions with evidence gates, not a ranked ladder. Why: the baseline treats recoveries as alternatives and forbids assuming escalation wins; a table makes each exclusion explicit and testable. Alternatives: an escalation ladder (rejected: the baseline excludes it); free controller choice with no class table (rejected: permits repeating a failed action or escalating without rescue evidence).

Lesson: none.
