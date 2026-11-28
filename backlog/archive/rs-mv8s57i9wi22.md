---
id: RS-MV8S57I9WI22
title: Measure whether the RFC entries correct a model's normative answers, on questions with headroom
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-rfc-value.md pre-registers, then reports, a small evaluation of whether the RFC entries improve a model's answers to normative questions: at least 30 questions drawn by a named seed from the RFC entries, each with an exact answer the RFC states (a requirement keyword, a condition, an exception), asked closed-book and with design-map search available, by the same pinned model in fresh sessions; scored by exact match against the RFC text by a judge blind to condition. Before running, a closed-book pilot on ten questions shows headroom (closed-book accuracy below 80 percent), or the report stops there and says the test cannot show a gain. The decision rule (for example, retrieval improves exact accuracy by at least 15 points) is written before the run."
    check:
      command: "grep -q '^## Pre-registered' docs/research/design-map-rfc-value.md && grep -q '^## Results' docs/research/design-map-rfc-value.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 10, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 676, cycle_minutes: 38, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

The design-map study's critic eval found no gain from general design knowledge because the plain reviewer already caught 18 of 20 planted flaws: the test had no headroom (docs/research/design-map-measurement.md). The RFC entries are a different kind of knowledge: exact normative detail (MUST or SHOULD, which header, which condition) that models are known to misremember. Before investing in more RFC intake, measure whether they help, and check headroom first so the result can show a gain.

Agent decision (2026-10-15, yolo): exact-answer questions with a headroom pilot, rather than another critic eval. Why: normative facts have checkable answers, and the pilot prevents a repeat of the ceiling. Alternatives: reuse the critic eval with RFC-based flaws (rejected: the critic already finds most planted flaws); assume value from the content type (rejected: the study's lesson is to measure first).

Agent decision (2026-10-24, yolo): use seeded exact-source requirement-strength cloze questions, ten disjoint pilot questions and thirty reserved pairs. Why: source matching supplies an auditable exact answer key and a condition-blind deterministic judge. Alternatives: open-ended exceptions (rejected: semantic grading weakens exact-match reproducibility); another critic evaluation (rejected: its observed ceiling motivated this task).

Measured no-headroom result: ten original fresh-session gpt-6.1-sol answers scored 10/10 exact.
The registered >=80% stop applies, so no paired search condition ran. The report and committed
question/result artifacts are under docs/research/design-map-rfc-value*. The first response was
retained across a startup-diagnostic parser repair, without repeating its question. Proposed closure
is conditional on final-head ci-ok; the local suite-green mark remains unset.
