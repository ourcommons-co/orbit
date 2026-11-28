---
id: EN-MVZW9HCUX6J7
title: "Gate stage 2: require an observed refusal check on every accepted trial unit and count review refusals only"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`gateReport` returns a refusal check only when every accepted candidate row in the trial has an observed refusal count; with any accepted row unobserved the check is null and the verdict `insufficient` with a reason naming observed/accepted counts. The gate's refusal count uses review refusals only (`coordinator-refused` or a review `refused` line); rejected intakes are reported beside it and do not gate. Hand-built row tests cover five of five observed (pass), one of five observed (insufficient, the case that passes today), a refused row (fail) and a rejected intake with zero review refusals (pass, intake reported)."
    check: { command: "node --test tests/backlog-ledger.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/research/routing-evidence.md stage 2 states the full-coverage rule and the review-refusal scope before the code changes, as that note requires for its thresholds; docs/research/dispatched-refusal-evidence.md's probe table is updated to the new verdicts."
    check: { command: "grep -q 'every accepted' docs/research/routing-evidence.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 35.0348, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 693, cache_creation: 543024, cache_read: 124793879, output: 286453 } }
---

Implements the gate-maintainer decisions recorded in
[dispatched-refusal-evidence.md](../docs/research/dispatched-refusal-evidence.md#decisions-recorded-2026-11-03). The
current check (`ops/backlog_ledger.mjs` around `check('refusals', ...)`) passes when one of five accepted rows is
observed. This makes coverage complete, and it keeps the gate's count to review refusals, so program rows and
dispatched rows (which have no intake review) measure the same thing. It tightens the gate and waives nothing:
unknown stays insufficient.

Agent decision (2026-11-03, yolo): require an observed refusal check on every accepted trial unit. Why: a trial is at most five units, and with the operator review seat (EN-MVZW9H8PAOFH) each costs about a minute to observe, so one-of-five coverage would accept four unreviewed units for no saving. Alternatives: keep one observed row as enough (rejected: four of five units could carry unseen refusals); a minimum of three of five (rejected: an arbitrary threshold when full coverage is cheap).

Agent decision (2026-11-03, yolo): the gate counts review refusals only; rejected intakes are reported beside it, not gated. Why: stage 2's text names `coordinator-refused`, and dispatched trials have no intake review, so mixing intakes in would make program and dispatched rows incomparable. Alternatives: count both, as the ledger does today (rejected: dispatched rows can never carry intakes); drop intakes from the record entirely (rejected: they remain useful operator context).

## Implementation (2026-11-03)

`actualsOf` now writes `refusals` as the unit's `coordinator-refused` count only and a separate `intake_rejections`
count; the 115 historical run blocks all carry `refusals: 0`, which is zero under either definition. `ledgerRows`
copies `intake_rejections` (null when absent, so earlier blocks stay unknown). `metrics` adds
`refusals.accepted_observed` and `refusals.intake_rejections`; the gate's refusal check is null unless every
accepted candidate row is observed, and its reason names the observed/accepted counts. The lint accepts
`intake_rejections` on run blocks and refuses it on session blocks. The pinned lines in
tests/operator-docs.test.mjs keep their positions; the changed check line's pin and quote are updated.

Lesson: none. The operator-docs pins caught every shifted citation.
