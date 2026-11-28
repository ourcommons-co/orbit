---
id: NF-MV7VMKTF037Z
title: "Design map intake for IETF RFCs: requirement units from MUST, SHOULD and MAY clauses, cited by RFC number and section"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MV7HZXFISUYO, NF-MV7HZXJX16CC]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs distill --class rfc <sources dir>` reads RFC text files (one per RFC, the plain-text form), segments by numbered section, and runs the extraction with an RFC-specific prompt and schema: one unit per normative clause or coherent group of clauses, `kind` rule for MUST and MUST NOT, heuristic for SHOULD and SHOULD NOT, pattern or mechanism for described procedures; `directive` keeps the requirement's strength word; the citation is the RFC number, section number and title, and the lines; the code is `RFC<number>-<section>-<SLUG>`; the merge stage treats an RFC that updates or obsoletes another (its header says so) as the newer position in a trade-off row rather than a duplicate. A test over a fixture RFC (a short, synthetic one in the RFC layout) proves the segmentation, the kinds, the code and the citation."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the `rfc` class: the layout it expects, the prompt's rules, the code form, and how updates and obsoletes are recorded."
    check:
      command: grep -q 'class rfc' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The first of the non-book source classes the design knowledge-base note lists (2026-10-14), minted once the books
landed (docs/research/design-map-build.md). An RFC's unit shape differs from a book's: the requirement words carry
the strength, sections are numbered and stable, and later RFCs update or obsolete earlier ones, which the map must
record as positions in time rather than contradictions. Which RFCs to take is the operator's list, named at dispatch.

Agent decision (2026-10-14, yolo): a separate class with its own prompt and schema rather than the book prompt. Why: the book prompt strips narrative and infers directives; an RFC's directives are its normative clauses and must keep their strength words. Alternatives: the book prompt as is (rejected: it would paraphrase MUST into advice); a hand-written per-RFC table (rejected: the point of the intake is scale).

Agent decision (2026-10-14, yolo): keep RFC units separate during merge and build document-history rows mechanically from source-validated headers; MAY is a permission heuristic. Why: stable clause identities and normative force must survive even without a model turn, while Updates alone does not prove a clause was replaced. Alternatives: use the book duplicate merger (rejected: identical wording could erase an earlier position); infer clause-by-clause replacements from header links (rejected: Updates can affect only part of an RFC).

Verification (2026-10-14): AC1 passed with 60 design-map tests, including subsequent strengthened duplicate/temporal cases; AC2's documentation check passed. AC3 is verified by the complete macOS CI job on PR #309, run 38563354325 (including the corrected runtime review inventory). The local CI-environment suite had 1,874 passes and the existing cached-preview 10-second timing failure tracked by T-MV7ZKADK45GL; this is not an RFC regression. The PR's final commit still goes through the full Linux/macOS matrix before merge.
