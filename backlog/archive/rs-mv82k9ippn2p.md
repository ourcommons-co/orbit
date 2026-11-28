---
id: RS-MV82K9IPPN2P
title: "Measure the design map's faithfulness: audit a seeded sample of entries against the source passages they cite"
type: RS
status: DONE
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
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-faithfulness.md audits at least 200 entries drawn by a named seed, stratified by domain and by single-book versus merged entries. For each, the auditor reads the cited lines (with twenty lines of context either side) in the source book and grades the directive and rationale as faithful, partial, unsupported or contradicted, and the citation as locating the passage or not. Every grade is in a committed JSON file with the entry code, the citation and a one-line reason."
    check:
      command: grep -q '^## Method' docs/research/design-map-faithfulness.md && grep -q '^## Results' docs/research/design-map-faithfulness.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The report gives each grade's rate with a Wilson 95 percent interval, overall and per stratum; lists every entry graded unsupported or contradicted with its reason; classifies the error modes; and states the repair rule before the results: when unsupported plus contradicted exceed five percent, a repair task is minted naming the failing mode."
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

Retrieval accuracy says whether the right entry comes back; this measures whether the entry is right. The map was
distilled from forty books by Claude models (docs/research/design-map-build.md): each entry names its book file,
chapter, section and line range under `citations`, and `confidence` says whether the book states the rule or the
distiller inferred it. Nobody has checked a sample against the books.

The map folder is `designMap.dir` in .orbit/config.json; the converted books are the folder the build read, named
in the build report and in each entry's citation `file`. Both are outside the repository; pass them as explicit
inputs to any script and commit only the sample, the grades and the report. Grade from the source text, not from
memory of the book. A merged entry cites several books: grade it against each and record the weakest.

Agent decision (2026-10-14, yolo): the auditor is a different model family from the distiller. Why: an author model grading its own distillation shares its blind spots. Alternatives: Claude grades (rejected: same family as the distiller); a string-overlap check against the cited lines (rejected: paraphrase is the norm, so overlap measures wording, not truth).

Agent decision (2026-10-14, yolo): audit 200 entries using the named SHA-256 seed and a two-entry floor per crossed stratum, grade every citation independently and take the weakest. Why: cover small merged strata while retaining broad population coverage and exposing unsupported citation combinations. Alternatives: unstratified random selection (rejected: can miss small domains and merged groups); grade only the union of citations (rejected: masks the weakest cited source required by this task).

Agent decision (2026-10-14, yolo): retain the strict greater-than-five-percent trigger and mint BF-MV83LRVTYSFQ as found work at exactly five percent. Why: the threshold does not fire, but ten concrete defects deserve a source-backed repair inventory. Alternatives: reinterpret the trigger as at-least-five-percent (rejected: changes the acceptance rule); repair the external map now (rejected: measurement must retain its frozen input).

Validation (2026-10-15): AC1/AC2 grep checks pass; the frozen sample, 251 citation judgments and generated Wilson tables pass integrity checks. Independent artifact review found no substantive issues. All 1,875 tests pass with `env -u NO_COLOR npm test`; the initial inherited `NO_COLOR=1` run hit 19 existing ANSI assertions tracked by BF-MV4W0O4DCB86 and BF-MV7SME3O93PA. No tests were weakened. Found work: BF-MV83LRVTYSFQ. Lesson: none.
