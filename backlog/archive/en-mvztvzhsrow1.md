---
id: EN-MVZTVZHSROW1
title: "Router S4: launch receipts, reservations and complete-episode accounting"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: ["EN-MVZTVYU5937A"]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Sibling reservations race for one allowance and at most one launches (T13); cancellation releases unused reservation once and keeps spent usage (T14); delivered, failed, abstained and abandoned episodes all stay in denominators, and a later escaped defect updates the provisional outcome with parent repair linked (T21, T22); an advisory target warns without a downshift and a hard limit holds or uses a qualified alternative, never unauthorized spend (T43, T44)."
    check: { command: "node --test tests/router-reservations.test.mjs tests/router-episodes.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md describes reservations, receipts and episode accounting, keeping subscription capacity separate from money."
    check: { command: "grep -q 'reservation' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 73.000786, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1135, cache_creation: 832189, cache_read: 284613372, output: 470803 } }
---

Slice S4 of the [Router delivery plan](../docs/plans/model-routing.md#s4). Requirements R07, R11; proposed tests T13, T14, T21, T22, T43, T44 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Builds on the routing ledger (`ops/backlog_ledger.mjs`, EN-MVXJ2FMF7G4P) and plan-limit readers (`ops/plan-limits.mjs`, `chain/headroom.mjs`).

Gate: G1; G4 needs these records but not their activation. Rollback: Revert; receipts are append-only evidence.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Implementation (2026-11-03)

`lib/router/reservations.mjs` (`Allowance`: revision-checked sibling reservations, hard-limit holds, advisory
warnings that keep the choice, once-only settlement, delayed usage held, authorized versioned extensions,
missing telemetry held; `withReservation`) and `lib/router/episodes.mjs` (`denominators`, `observeDefect`),
documented in docs/ROUTER.md "Reservations and episodes". Subscription capacity and money stay apart: a grant
names its unit. Wiring the allowance to `ops/plan-limits.mjs` readings and the ledger is S7's operator surface.

Agent decision (2026-11-03, yolo): model sibling races with a revision check on a shared allowance rather than a file lock. Why: the allowance is plain state the caller persists, and the same compare-and-swap the durable-plan store uses keeps one-reservation-wins testable without processes. Alternatives: an interprocess lock in the module (rejected: binds a pure library to the filesystem); last-writer-wins (rejected: both siblings could launch).

Lesson: none.
