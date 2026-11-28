---
id: DO-MVROX0LWXJYT
title: Correct the docs that read the 2026-10-15 critic eval as measuring injected directives in every prompt
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-test-guards-1-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/DESIGN-MAP.md's 'Deployment layers, in cost order' no longer says generic directives in every prompt added noise: it says the critic comparison gave one reviewer a rendered map profile on 20 one-sentence planted flaws, found no net gain (provisional, non-conforming, no headroom on its gate), and that ordinary briefs carry the pointer only because the snippet has no measured benefit; it links docs/research/design-map-test-validity.md and keeps the phrase 'pointer only'."
    check:
      command: "f=docs/DESIGN-MAP.md; ! grep -q 'in every prompt added noise' $f && grep -q 'pointer only' $f && grep -q 'design-map-test-validity.md' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The same over-reading is corrected where it is stated as a fact: docs/research/project-knowledge-map.md 'Why' (no 'Injecting that knowledge into every prompt is noise'), docs/research/design-map-rag-lessons.md 5.2 'Orbit today', docs/research/agent-coding-lessons.md's facts held fixed and its review-checklist item, and design-map-consultation.md's RFC row ('the second sign ...'), each pointing at docs/research/design-map-test-validity.md for what the eval can support. Dated research findings are annotated, not rewritten."
    check:
      command: "! grep -q 'Injecting that knowledge into every prompt is noise' docs/research/project-knowledge-map.md && grep -q 'design-map-test-validity.md' docs/research/project-knowledge-map.md && grep -q 'design-map-test-validity.md' docs/research/design-map-rag-lessons.md && grep -q 'design-map-test-validity.md' docs/research/agent-coding-lessons.md && grep -q 'design-map-test-validity.md' docs/research/design-map-consultation.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

From RS-MVNGQRVXFXTJ (docs/research/design-map-test-validity.md, '## Decisions resting on it'). The 2026-10-15
critic eval (docs/research/design-map-measurement.md) gave a Codex reviewer a rendered training-map profile and read
access to the corpus, on 20 one-sentence planted flaws that the plain reviewer already found 18 times of 20
(adjudicated, provisional, in a run that deviated from its registration three ways). It measured no net gain. It put
nothing into implementers' briefs: the delivery arm never ran. Several docs now state its result as "generic
directives in every prompt add noise", and the project map has distilled that reading as a decision
(`PHC4CDF273DB7059A60468-S1-BRIEFS_CARRY_POINTER_ONLY`, from PR #345), so consultation now repeats it.

Correct the wording to what the eval can support. The decisions themselves stand for a narrower reason (the snippet
has no measured benefit and costs prompt bytes), so no behaviour, brief or config changes. tests/operator-docs.test.mjs
pins phrases in docs/DESIGN-MAP.md (EN-MV8S57WOV4AV's 'pointer only' among them): keep each pinned claim true. The
project map picks up the correction at its next refresh, as a newer decision beside the old entry.

## Tests that prove it

- The checks above: a grep for each removed phrase's absence and for the link, paired with the pinned 'pointer only'.
- tests/operator-docs.test.mjs passes unchanged.

## Agent decisions

Agent decision (2026-10-29, yolo): rewrite the current-state wording (docs/DESIGN-MAP.md "Deployment layers", project-knowledge-map.md "Why") and annotate the dated research notes in place with a dated "Corrected 2026-10-29" note, leaving their original sentences. Why: the criteria require the two phrases gone and ask that dated findings be annotated, not rewritten. Alternatives: rewrite every passage (rejected: erases what the dated notes said and when); annotate DESIGN-MAP.md too (rejected: an operator doc states the current reason, and its check requires the phrase gone).
Agent decision (2026-10-29, yolo): also annotate design-map-consultation.md's EN-MV8S57WOV4AV row and its Recommendation sentence, beside the named RFC row. Why: both state the same over-reading as fact, and design-map-test-validity.md's "Decisions resting on it" names the Recommendation. Alternatives: only the RFC row (rejected: leaves the same claim two screens away in the same note); a single note at the top of the file (rejected: a reader of the row would not see it).
