---
id: RS-MV85NF5KKJWY
title: "Re-audit the repaired design map: a fresh seeded sample of repaired entries graded with the faithfulness rubric, against the 61.5 percent baseline"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: [RS-MV82K9IPPN2P]
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-faithfulness.md gains a section, after its existing results and without changing them, that audits at least 150 entries of the repaired map, drawn by a new named seed from the entries the repair pass has processed (its batch records list them), stratified as the first audit was. Each is graded with the same rubric and windows (directive and rationale against every cited window, weakest citation, twenty lines of context) by a session that did not see the repair's grades, reasons or before-and-after text. The grades are committed as JSON beside the first audit's."
    check:
      command: grep -q 'repaired' docs/research/design-map-faithfulness.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The section reports faithful, partial, unsupported and contradicted rates with Wilson 95 percent intervals, beside the first audit's figures; it also grades, for comparison, the same entries in the unrepaired map (the original build folder), so the change is measured on identical entries. It states the comparison rule before the results: the repair is kept when severe (unsupported plus contradicted) does not rise and faithful rises, on the identical entries. It lists every entry the repair made worse."
    check:
      command: grep -q 'Wilson' docs/research/design-map-faithfulness.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

RS-MV82K9IPPN2P measured the built map: 61.5 percent of 200 sampled entries faithful at every cited window, 33.5
percent partial, 5 percent unsupported or contradicted. Its error modes (merge scope, strengthened claims,
invented rationale, dropped qualifications) were specific enough to repair. A repair pass is now running outside
the repository: headless Codex batches of thirty, each entry's title, directive and rationale checked against its
cited lines and narrowed with the smallest edit (strength restored, dropped exceptions and conditions restored,
unsupported justification removed), while editorial fields (trade-off, check, boundaries) stay unless the source
contradicts them. It writes to a copy of the map; the original build folder is untouched. Merged entries went
first, then the rest in a seeded random order, so the processed set is a fair sample.

This measures whether the repair helped, on identical entries before and after, by a session independent of the
repair. The repaired copy and the batch records live beside the map (the coordinating session names their
folders in the dispatch note); pass both maps and the sources folder as explicit inputs, and reuse the first
audit's tooling (docs/research/design-map-faithfulness/audit.mjs) rather than writing a second one.

Agent decision (2026-10-15, yolo): grade the same entries in both maps rather than compare a new sample against the first audit's figures. Why: identical entries remove sampling noise from a comparison of two rates near each other. Alternatives: a fresh sample of repaired entries only (rejected: a difference against 61.5 percent would mix repair effect with sample difference); re-grade the first audit's 200 entries (rejected: only about a third of them will have been processed by morning, and the first auditor's grades are already known to anyone who reads the repository).

Agent decision (2026-10-15, yolo): freeze 150 processed entry pairs and distribute masked versions across three independent graders, with each entry's two versions assigned to different graders and each grader seeing both conditions on different entries. Why: this prevents within-entry anchoring while balancing grader effects and preserves the original rubric. Alternatives: one auditor reading both versions sequentially (rejected: prior wording and grades can anchor the second judgment); separate original-only and repaired-only auditors (rejected: grader differences are confounded with repair condition).
