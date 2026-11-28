---
id: DO-MV3FHHOIOJHG
title: Make program-plan cover both subjects and mark proposed claims in docs
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/voyager/DESIGN.md's 'Templates' gives the program-plan category an outline, self-check and context per subject: batch-plan points at docs/BATCH.md section 3 (by reference, no copied key list) and `orbit chain plan-check`; program points at docs/PROGRAM.md section 3, `orbit chain program check` and the program grant. The category name is unchanged (M1 of docs/research/document-template-refinements.md)."
    check:
      command: "grep -q 'orbit chain plan-check' docs/voyager/DESIGN.md && grep -q 'orbit chain program check' docs/voyager/DESIGN.md && test -f docs/BATCH.md && test -f docs/PROGRAM.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/voyager/examples.json holds two valid program-plan examples, one per subject, and one invalid program-plan-no-subject example with layer semantic (M2); tests/voyager-design.test.mjs runs checkPlan on a labelled valid fixture plan and checkProgram on a labelled fixture program, not only parsePlan on a stub (M3)."
    check:
      command: "grep -q 'program-plan-no-subject' docs/voyager/examples.json && grep -q 'checkPlan' tests/voyager-design.test.mjs && grep -q 'checkProgram' tests/voyager-design.test.mjs && node --test tests/voyager-design.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "templates/kinds/docs.md's body says a doc that names a proposed interface marks it proposed, and that the docs-accurate criterion checks current claims and checks each proposed one is marked so. It is a template change, so it follows docs/TEMPLATES.md's rule for template changes, with tests/templates.test.mjs passing."
    check:
      command: "grep -qi 'proposed' templates/kinds/docs.md && node --test tests/templates.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-docs-seedling-0-1, unit: 3, model: gpt-6.1-sol, pr: 200, cycle_minutes: 31, ci_attempts: 1, first_pass: true }
---

docs/research/document-template-refinements.md (RS-MUY1I3JE6IH1) found two text gaps and recommended one small docs
task for both (its "Recommendation", item 2):

- The Voyager design's program-plan category has only a batch-plan outline, though a program file is a program-plan
  too (subject `program`). M1 to M3 in its table fix the outline, add a semantic rule with examples, and make
  tests/voyager-design.test.mjs run the real plan-check and program-check on fixtures instead of parsing a stub
  (lines 116-120 parse `batch: fixture, units: []`, which plan-check would refuse).
- The docs kind's docs-accurate rule reads as "every path named exists", which every design document contradicts by
  naming proposed interfaces. One sentence in templates/kinds/docs.md resolves it.

No runtime, schema enum, brief or grant changes; no category rename (out of scope and not recommended).

Source: found work 6 of the 2026-10-10 triage brainstorm. Recommended by RS-MUY1I3JE6IH1, never minted.

Agent decision (2026-10-11, yolo): the brainstorm note called the research's docs folder docs/folio; it is
docs/voyager today, so the criteria name docs/voyager. Why: the rename happened after the research. Alternatives:
none.

Agent decision (2026-10-12, yolo): reuse the adopted-project fixtures for the labelled plan and program checks,
with the standalone plan's own brief paths made explicit. Why: this exercises real validation, including file
existence, without changing runtime defaults or adding another fixture format. Alternatives: keep the invalid
parse-only stub (does not prove plan-check), or skip file checks (weaker evidence).

Verification: the new doc checks failed on the missing guidance and labels before the edits, then all 17 focused
tests passed. All four acceptance checks passed; the clean full suite passed 1470 tests. The initial full suite
passed 1469 tests and failed only the scanner because a local failed-test log held assertion paths; moving that
verification artifact into ignored scratch storage restored the scanner, then the entire suite passed.
Read-only review found no issues. Voyager's subject validator remains proposed; historical Ajv results are
labelled as historical and do not claim to cover the new examples.
