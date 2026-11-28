---
id: T-MVOC0YDLK2TR
title: Gate UI and specification intake on fresh source-assisted evidence
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - RS-MVNHYCNWB8M8
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    done: true
    text: "Review item: docs/research/design-map-ui-spec-intake.md records the prior pilot stop decision and either a justified no-intake outcome or a fresh preregistered, source-assisted experiment on unmet UI/accessibility/specification needs. Artifact tests check complete unique questions, pre-answer registration, source/version/exception support, judgments and the recorded decision; PR review assesses source relevance and interpretation. No paid purchase, distillation or live-map swap is authorized."
    check:
      command: node --test tests/design-map-ui-spec-intake.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    done: true
    text: The report maps candidate sources to observed gaps, preserves accessibility clause IDs, levels and exceptions, distinguishes normative from informative material, and describes reviewed ui/spec-driven tags across existing domains. It records candidate input/output hashes, duplicate and faithfulness checks if a candidate intake was warranted, or explicitly records none when stopped.
    check:
      command: test -f docs/research/design-map-ui-spec-intake.md && node --test tests/design-map-ui-spec-intake.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    done: false
    text: The whole suite passes, including scan and operator documentation tests.
    check:
      command: npm test
      expected_exit: 0
type: RS
kind: docs
actuals: { model: gpt-6-astra, harness: codex, session: 01a17510-5aa5-79a2-a185-ca9474214bd1, usage: { input: 111514, cache_read: 1482496, output: 18565 } }
---

Follow the gated intake decision in docs/research/design-map-ui-spec-coverage.md and its pilot artifacts.
The existing map has UI and specification material spread across domains; a missing tag is not proof that
another book will help. Start by surfacing relevant existing entries. Honor the closed-book ceiling:
where a stratum scored at least 80%, do not repeat those exposed questions or recommend broad intake.
A no-intake report that enforces the gate is a valid completion, not a reason to manufacture a corpus.

If concrete unmet questions justify reopening a stratum, preregister a fresh set and a source-assisted
comparison before answers. Use free primary sources first: general interaction design, WCAG 2.2 as a
versioned standard, and specification-by-example/BDD discovery and executable examples. Preserve source
clauses, levels, conditions and exceptions as the RFC intake preserves normative detail, but do not label
WCAG as an RFC. Demonstrate a decision-changing gain rather than only novel text. Any candidate intake
is bounded, local and unpublished; list retained entries, original citations, ui/spec-driven topic tags,
existing domains, faithfulness judgments, duplicates and hashes. Leave paid work and production publication
for a separately authorized task. This task does not implement Claude Design or Refero (T-MVOC0YOFATOA does).

Tests that prove it: add tests/design-map-ui-spec-intake.test.mjs to recompute the frozen gate and bind report
claims to artifacts and actual taxonomy/citation code. Cover incomplete evidence, exceptions lost from a
standard, duplicate citations and the no-intake outcome. Add affected-test mappings for every artifact/code
input. Extend operator-docs/help only if operational instructions change. The proposed test/report paths do
not exist at mint time, so their non-suite checks must initially fail. Kind template: templates/kinds/docs.md.

Agent decision (2026-10-26, yolo): Keep intake stopped and execute the bounded research inline. Why: all strata meet the frozen ceiling and no fresh unmet question is evidenced. Alternatives: repeat the exposed pilot (rejected: contaminates the evidence); start a generic source intake (rejected: sparse tags and one already-scored miss do not establish decision-changing gain).

AC1 and AC2 passed locally. Proposed closure is conditional on the final PR head's required ci-ok;
AC3 remains unset locally and is discharged by CI evidence in the PR body. Lesson: none.
