---
id: BF-MV83LRVTYSFQ
title: Repair design-map citation spans, invented rationales and lost exceptions found by the faithfulness audit
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/design-map-faithfulness-repair.md records a source-backed disposition for all ten severe findings in the frozen faithfulness audit, with before/after text, exact citation coordinates and independent regrades; substance is reviewed in the pull request, not proven by its heading check. Repairs address citation-span, invented-rationale, merge-scope, dropped-exception and corrective-inference modes."
    check:
      command: test -f docs/research/design-map-faithfulness/grades.json && grep -q '^## Dispositions' docs/research/design-map-faithfulness-repair.md
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "Review item: the repair records explicit external map/source inputs, before/after map hashes and successful map lint, preserves source qualifications, and splits or narrows merged claims where a cited book does not support them. The original sample and grades remain unchanged. Commit derived repair evidence only, with no source-book passages beyond short finding quotes. The pull request reviews the verification substance; the heading check proves only its presence."
    check:
      command: grep -q '^## Verification' docs/research/design-map-faithfulness-repair.md && node --test tests/design-map-faithfulness.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, including scan and operator documentation checks.
    check:
      command: npm test
      expected_exit: 0
---

The 200-entry audit in docs/research/design-map-faithfulness.md found seven unsupported and three contradicted
entries. Its strict greater-than-five-percent trigger did not fire (10/200 is exactly five percent), but these
concrete defects warrant repair under found-work authorization. Use the severe-findings table and the full
per-citation judgments in docs/research/design-map-faithfulness/grades.json as the repair inventory.

Read every affected source window before changing the external map. Restore lost exceptions in
PP-07A-REFACTORING_DEFINITION_DISCIPLINE and FDSD-09A-RELATIONAL_DB_AS_SOURCE_OF_TRUTH. For
BRAS-S034-FAIL_CLOSED_ON_PIPELINE_ERROR, distinguish a proposed correction from what the cited example actually
does. Repair misplaced introductory citations, ungrounded causal explanations and merged claims that exceed
individual cited sources. Do not assume these findings prove the underlying engineering advice wrong.

Tests that prove it: pair report claims with machine-checked disposition coverage for all ten entry codes,
verify the recorded post-repair grades and map/source hashes, retain the original audit integrity tests, and
run tests/operator-docs.test.mjs and tests/operator-help.test.mjs plus the full suite. No public CLI help changes
are expected; extend those pins if the repair adds operator-facing instructions.

Agent decision (2026-10-14, yolo): mint one source-backed repair task for the ten severe findings despite the threshold not firing. Why: reproducible contradictions and citation defects should remain actionable. Alternatives: ignore findings at exactly five percent (rejected: loses concrete defects); repair the external map during measurement (rejected: changes the audited snapshot and exceeds this task's scope).
