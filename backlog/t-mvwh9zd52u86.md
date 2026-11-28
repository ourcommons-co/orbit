---
id: T-MVWH9ZD52U86
title: Report empty heading references in canonical corpus residual flags
type: BF
kind: bugfix
status: DEFERRED
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: EMPTY-REFERENCE
    covers: regression-test
    text: "A synthetic Markdown source with no headings retains its failed heading gate and pass-with-flags verdict, and the reproduced library report explains the empty reference inventory; the regression fails before the fix."
    check: { command: "grep -q 'a heading-free Markdown source reports an empty reference inventory in the versioned residual report' tests/design-map-depth-corpus.test.mjs && node --test tests/design-map-depth-corpus.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: REFERENCE-REPLAY
    text: "Report replay distinguishes empty reference inventories, unassessed references and unmatched headings without changing coverage thresholds or rewriting sealed quality evidence."
    check: { command: "grep -q 'sealed v1 reports replay byte-identically while v2 distinguishes empty, unassessed and unmatched references' tests/design-map-depth-corpus.test.mjs && node --test tests/design-map-depth-corpus.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: REFERENCE-CI
    covers: suite-green
    text: "Final PR head passes required ci-ok with run ID, head SHA and result recorded in the PR body."
    check: { command: 'npm test', expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: docs/research/design-map-depth/corpus-native.mjs }
    - { kind: path, ref: docs/research/design-map-depth/corpus.mjs }
  outputs:
    - { kind: path, ref: tests/design-map-depth-corpus.test.mjs, ac: [EMPTY-REFERENCE, REFERENCE-REPLAY] }
  effects:
    writes: [docs/research/design-map-depth/corpus.mjs, docs/research/design-map-depth/README.md, tests/design-map-depth-corpus.test.mjs, backlog/t-mvwh9zd52u86.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1580)

Still DEFERRED; the review changes no status and leaves the deferral line below word for word. As with its
sibling T-MVWG0O2H80PW, its condition (a CI-red failure) cannot be met by CI, so it waits for the operator.

The gap is real: the native quality record has no field for an empty reference inventory, and the corpus writes a
residual-flags row only when some flag is set, so a source with no headings reports nothing.

**The fix point suggested below is not safe.** `sourceFlags` lives in a sealed file and is compared against sealed
quality files, and the existing report's bytes are sealed too. The safe route is a second, versioned report
written by docs/research/design-map-depth/corpus.mjs, leaving the first report byte-identical.

Both checks were the same command, which passes today. Each now requires its own named test: one for the empty
inventory in the versioned report, one that the sealed report replays unchanged while the new one tells empty,
unassessed and unmatched apart. Both fail today. Points: 3, for the versioned report. No private material is
needed.

**Sealed files.** Two verifiers hash the converters and verifiers of this line of work
(docs/research/design-map-depth/substitution.mjs and corpus-native.mjs each list them, and check the hashes).
Editing a listed file in place breaks the private replay of S1 and the library's own verify. A fix goes into a
new, versioned file beside the sealed one.

## Problem and evidence

A source has 100% character coverage and passes the block and size gates, but its
heading gate fails with an empty reference inventory: assessed is true, denominator
is zero, matched is zero, and coverage is null. Its pass-with-flags verdict is correct.
Every residual flag field is nevertheless zero or false, so the library report omits
the source from its residual-flags section. The private per-source gate report retains
the complete failure evidence. No source text or identifier is needed to reproduce it.

Deferred under the 2026-10-30 test-reliability cutoff; this is not a CI-red failure.

## Root-cause hypothesis and scope

`sourceFlags` in `docs/research/design-map-depth/corpus-native.mjs` records unmatched
headings and unassessed references, but not an assessed inventory with zero entries.
`reproduce` in `docs/research/design-map-depth/corpus.mjs` includes a residual-flags row
only when some flag value is truthy. A synthetic heading-free Markdown input should
confirm this combination through the real corpus entry point before changing code.

Expose a typed empty-reference reason in the reproduced report while retaining the
failed heading gate and existing corpus verdict. Check reused and native sources for
the same omission. Add regression coverage for empty, unassessed and unmatched reference
inventories, and ensure passing sources do not acquire false flags.

The active corpus freezes converter hashes and quality seals. Preserve existing
checkpoints: use a compatible reporting layer or an explicitly versioned additive
report, with replay tests, rather than rewriting frozen native rules, quality files
or terminal ledger rows. Do not infer headings, change gate thresholds or rebuild the
frozen study. Document the compatibility boundary in the research README.
