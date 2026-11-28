---
id: T-MVWG0O2H80PW
title: Handle named XHTML entities in canonical EPUB conversion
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
  - id: ENTITY-REGRESSION
    covers: regression-test
    text: "A synthetic EPUB containing a named XHTML entity reproduces the conversion failure before the fix and converts with faithful text after it; unknown entities remain explicit failures."
    check: { command: "grep -q 'a named XHTML entity converts faithfully under the versioned EPUB reader and fails under the sealed one' tests/design-map-depth-corpus.test.mjs && node --test tests/design-map-depth-corpus.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: ENTITY-SAFETY
    text: "EPUB entity handling performs no external resource reads, preserves original bytes and rejects unsafe declarations; synthetic fixtures exercise the real conversion entry point."
    check: { command: "grep -q 'EPUB entity handling refuses external and recursive declarations without reading them' tests/design-map-depth-corpus.test.mjs && grep -q 'an unknown named entity stays an explicit conversion failure' tests/design-map-depth-corpus.test.mjs && node --test tests/design-map-depth-source.test.mjs tests/design-map-depth-corpus.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: ENTITY-CI
    covers: suite-green
    text: "Final PR head passes required ci-ok with run ID, head SHA and result recorded in the PR body."
    check: { command: 'npm test', expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: docs/research/design-map-depth/canonical-input.py }
    - { kind: path, ref: docs/research/design-map-depth/epub-headings.py }
    - { kind: path, ref: docs/research/design-map-depth/corpus.mjs }
  outputs:
    - { kind: path, ref: tests/design-map-depth-corpus.test.mjs, ac: [ENTITY-REGRESSION, ENTITY-SAFETY] }
  effects:
    writes: [docs/research/design-map-depth/epub-entities.py, docs/research/design-map-depth/canonical-input-v2.py, docs/research/design-map-depth/corpus-native-v2.mjs, docs/research/design-map-depth/corpus.mjs, docs/research/design-map-depth/README.md, tests/design-map-depth-corpus.test.mjs, tests/fixtures/review-coverage-extra/canonical-library.json, backlog/t-mvwg0o2h80pw.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1580)

Still DEFERRED; the review changes no status and leaves the deferral line below word for word. Its condition, a
CI-red failure, cannot be met by CI at all, because CI never converts a real EPUB. So this task stays deferred
until the operator chooses to take it up.

The defect is real and has an effect today: the converters parse XHTML with no entity handling
(docs/research/design-map-depth/canonical-input.py and epub-headings.py), a named entity such as a non-breaking
space ends the parse with "undefined entity", and the two EPUBs that failed are missing from the live source
sections. Two siblings do the same and are not named below: outline-preflight.py and convert.py.

Both checks used to pass with nothing done (they ran existing test files). Each now requires named tests first:
one that a named entity converts faithfully under a new, versioned reader and still fails under the sealed one,
and two for safety (external and recursive declarations are refused unread; an unknown entity stays an explicit
failure). Both fail today.

**Sealed files.** Two verifiers hash the converters and verifiers of this line of work
(docs/research/design-map-depth/substitution.mjs and corpus-native.mjs each list them, and check the hashes).
Editing a listed file in place breaks the private replay of S1 and the library's own verify. A fix goes into a
new, versioned file beside the sealed one. Both files named above are sealed, so the fix is a versioned reader beside
them (the spec's writes). The criteria use made-up fixtures only; re-converting the two real books needs the
operator and this machine's library. T-MVWH9ZD52U86 writes the same corpus module and test.

## Problem and evidence

A native corpus conversion failed with an XML parser undefined-entity error. The corpus
correctly retained a terminal failure and continued. One affected source was observed when
this task was minted; its original, conversion diagnostic and quality report stay private.
No source text, title, filename or path is needed to reproduce the parser behavior.

The next corpus continuation confirmed a second affected source with the same undefined-entity
parser failure. Both terminal failures retain isolated originals and sealed diagnostics;
the frozen converter and existing outcomes remain unchanged.

Deferred under the 2026-10-30 test-reliability cutoff; this is not a CI-red failure.

## Root-cause hypothesis and implementation scope

`docs/research/design-map-depth/canonical-input.py` parses archive XML and XHTML with
`xml.etree.ElementTree.fromstring`. A named XHTML entity outside the XML predefined set
can fail before section extraction. Confirm with a minimal synthetic EPUB containing a
nonbreaking-space entity; inspect whether the declaration is internal, external or absent
before deciding which forms can be handled faithfully. The adjacent `epub-headings.py`
reader uses the same parser and is a sibling to check.

Reproduce through the existing conversion entry point before implementing a bounded local
entity policy. Do not enable external DTD fetching, silently remove entities, normalize all
source punctuation or alter gates. Retain original bytes and deterministic extraction
evidence. Add malformed, unknown and unsafe-entity fixtures as well as the successful case.

The active corpus seals converter hashes and terminal ledger outcomes. A later fix must
use a separately authorized additive continuation, preserving the failed source's evidence
and predecessor pins. Do not rewrite frozen rules, retry terminal rows in place, or change
the current corpus merely to close this task. Document the replay/version boundary.
