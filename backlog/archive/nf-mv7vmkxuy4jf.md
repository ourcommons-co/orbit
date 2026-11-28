---
id: NF-MV7VMKXUY4JF
title: "Design map intake for exemplary repositories: invariants and conventions distilled from the source of well-designed systems, cited by file and line"
type: NF
status: WONTFIX
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [NF-MV7HZXFISUYO, NF-MV7HZXJX16CC]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`ops/design_map.mjs distill --class repository <checkout> --code <CODE> [--paths <globs>]` segments a repository by file (source files under the named paths, each file one segment, split at top-level declarations when over the size cap, generated and vendored files skipped by a documented list), and runs the extraction with a repository-specific prompt and schema: units are invariants the code enforces, conventions it follows consistently (naming, error handling, layering, ownership of state), and mechanisms worth citing, never a restatement of what one function does; each unit cites the repository code, the commit, the file and the lines, with the code `<CODE>-<FILE SLUG>-<SLUG>`; the merge stage clusters repository units with book units in the same domain, so a book's rule and a repository's practice of it meet. A test over a fixture repository (a dozen files in two languages with one deliberate convention and one invariant) proves the segmentation, the skip list, the citation and the merge."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the `repository` class: what counts as a unit, the skip list, the code form, the licence note (the map holds paraphrased conventions and citations, never copied source), and the cost guidance (a repository is distilled by its size; name paths)."
    check:
      command: grep -q 'class repository' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The second non-book source class (design knowledge-base note, 2026-10-14; docs/research/design-map-build.md). The
blueprint's example is the source of systems known for their design; the operator names which. A repository's unit
shape differs from a book's and from an RFC's: the knowledge is implicit in code, so the prompt must ask for the
invariant or convention a passage enforces and refuse to describe what a function does. Cost scales with the
repository, so paths are named and generated code skipped. The map never stores source text: the no-quotation rule
and the licence note hold.

Agent decision (2026-10-14, yolo): repository units merge with book units in the same domain. Why: the value is the meeting of a rule and a practice of it under one entry with two citations. Alternatives: a separate map per class (rejected: the trade-off tables are where classes should meet); no merge across classes (rejected: duplicates of the same rule).
