---
id: EN-MVZTVY7P16U3
title: "Router S1: authority, eligibility, locks and admission checks before launch"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Pure controller functions over fixture tasks, roster rows and qualification records: routing happens only at a declared boundary after ownership/dependency/competing-work checks (T01, T02); an eligible operator lock applies without predictor spend and a conflicting lock or plan-snapshot change refuses (T03, T04); unqualified or tool-incompatible candidates are excluded before scoring and an empty set stops (T05, T06); role/consequence characterization keeps unknowns and never downgrades on kind/points/length (T07, T08); missing refusal evidence stays insufficient and a scoped exception is labelled, never a gate pass (T23, T24)."
    check: { command: "node --test tests/router-eligibility.test.mjs tests/router-locks.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md (new, linked from docs/README.md) documents the eligibility, lock and admission contract and marks unimplemented surfaces proposed."
    check: { command: "grep -q 'eligibility' docs/ROUTER.md && grep -q '(ROUTER.md)' docs/README.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.171848, session: a6c874a0-1cbb-480a-927f-7fdc2505800c, usage: { input: 83, cache_creation: 143772, cache_read: 5691601, output: 44151 } }
---

Slice S1 of the [Router delivery plan](../docs/plans/model-routing.md#s1). Requirements R01, R02, R03, R04, R12; proposed tests T01–T08, T23, T24 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Library only (proposed `lib/router/`), no launch path changes. Reuses `chain/harnesses.mjs` roster rows and the routing-ledger gate (`ops/backlog_ledger.mjs`). Missing refusal evidence follows BF-MVZ65CMGYVZM; this slice never relaxes it.

Gate: G1 for these contracts; G3 admission stays with the current gate. Rollback: Revert the pull request; nothing calls the library until S3/S7.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Agent decisions

- Agent decision (2026-11-03, yolo): build S1 as three pure modules (`lib/router/eligibility.mjs`, `locks.mjs`, `controller.mjs`) fed every fact by the caller. Why: the routing ledger's pure derived-module convention, and nothing calls the library until S3/S7. Alternatives: one module (rejected: mixes the lock and eligibility contracts the two test files pin); modules that read the backlog and roster themselves (rejected: a hidden I/O boundary a pure decision does not need).
- Agent decision (2026-11-03, yolo): an undeclared characterization field requires high-consequence coverage rather than refusing. Why: the baseline sends missing critical facts to the trusted path or a refusal, and the trusted path keeps work moving without a downgrade. Alternatives: refuse on any unknown (rejected: blocks routine work the incumbent already serves); infer from kind or points (rejected: R04 forbids it).
- Agent decision (2026-11-03, yolo): with several eligible configurations and no predictor, keep the incumbent, else refuse with `no-predictor`. Why: the baseline's initial uncertainty rule retains the trusted eligible configuration or stops. Alternatives: pick the first eligible (rejected: an unexplained choice); always refuse (rejected: discards the incumbent the operator already trusts).
