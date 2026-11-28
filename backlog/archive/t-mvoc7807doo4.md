---
id: T-MVOC7807DOO4
title: Audit incomplete source ranges in assembled RFC procedure entries
type: DO
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
route: { class: ops, detail: "access: external assembled corpus and RFC sources; any live correction requires separate operator approval" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-rfc-citation-ranges.md audits the two identified procedure entries against their exact cited passages and adjacent section context, records a source-checked scratch correction or a justified no-change decision for each, and documents current lint/assemble/adoption interfaces without changing frozen or live inputs. The source interpretation is reviewed in the PR. Artifact tests pin both IDs, source bounds/hashes, unchanged procedure meaning and unrelated-entry hashes."
    check:
      command: "test -f docs/research/design-map-rfc-citation-ranges.md && node --test tests/design-map-rfc-citation-ranges.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, including scan and operator documentation tests; final-head CI supplies evidence."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17527-6931-7011-87c2-3d9c306dc9f3, usage: { input: 100180, cache_read: 1746304, output: 17571 } }
---

The label-repair source audit found two pre-existing citation coverage gaps:

- RFC8288-B.2-PARSE_LINK_FIELD_VALUE cites 1134–1171, but its per-relation emission
  step is at 1209–1215 in the same section.
- RFC9110-8.8.2.2-LAST_MODIFIED_IMPLICITLY_WEAK cites 3530–3532, but its three actor
  categories are described in the following rules through 3564.

Evidence and source hashes: docs/research/design-map-rfc-procedure-repair/changes.json.
That task preserves citations deliberately. Inspect current external inputs read-only;
if the label candidate was adopted, use its current hash rather than assuming the old
assembled hash. Choose whether to widen bounds or narrow summaries from the actual
sources, preserve requirement strength, and keep a candidate outside Orbit. Do not relax
validation or alter the original book-only corpus. Live writes need separate explicit
operator approval. This is a bounded audit of these two entries, not a full corpus audit.

Tests that prove it: independently hash the two source windows and any candidate edits;
pin unchanged meanings and unrelated entries. Pair documented command claims with code
or fixture behavior; extend tests/operator-docs.test.mjs and tests/operator-help.test.mjs
for operator instructions. Do not invoke a live swap in tests. Do not edit kind templates.

Found during standalone Ops task T-MVM8EKSDADNQ; no BATCH run or unit applies.

Agent decision (2026-10-26, yolo): Widen both ranges in a citation-only external candidate and retain all current label faults. Why: current live bytes show the prior label repair is unadopted, and the complete adjacent procedure passages support the unchanged summaries. Alternatives: narrow the summaries (rejected: discards useful source-supported procedure detail); combine all 32 label repairs into this candidate (rejected: expands this two-entry audit and obscures the unchanged-entry baseline).

Local evidence: AC1's artifact tests pass; read-only verification rehashed the external
live map, sources, original book-only map, candidate and all 17,070 unrelated entries.
Current live hash remains 23718074f5c5356d39d20c3bc1224379f3df8aaa6062f742f6fa21f9757a0d62.
The external citation-only candidate retains the 32 original lint faults; actual lint
and assembly checks refuse as documented. Proposed closure is conditional on final-head
CI and merge. AC2 remains locally unset; its run evidence belongs in the PR body.
Found work: none. Lesson: none (source facts and preservation invariants are in docs/tests).
