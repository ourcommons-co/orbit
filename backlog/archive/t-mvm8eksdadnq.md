---
id: T-MVM8EKSDADNQ
title: Repair live RFC PROCEDURE labels rejected by map validation
type: DO
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-24
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-design-map-0-1, unit: 10 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-rfc-procedure-repair.md records the 32 existing RFC PROCEDURE-label refusals, a source-checked scratch candidate whose entries pass current validation, before/after hashes and a reversible operator adoption procedure. Preserve procedure meaning and citations; do not turn procedures into normative obligations or edit the frozen original corpus. Its substance and source audit are reviewed in the pull request. A targeted artifact test independently verifies the candidate's refusal count, unchanged normative entries and valid procedure directives against rfcUnitFaults. Live writes require separate explicit operator approval."
    check:
      command: "test -f docs/research/design-map-rfc-procedure-repair.md && node --test tests/design-map-rfc-procedure-repair.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, including tests/scan.test.mjs and tests/operator-docs.test.mjs; final-head CI supplies the suite-green evidence."
    check:
      command: npm test
      expected_exit: 0
route: { class: ops, detail: "access: the configured assembled corpus is operator-controlled; the 32 existing PROCEDURE label refusals need source-checked scratch repair and separate explicit approval before any live replacement. Evidence: docs/research/design-map-rfc-value/questions.json map_faults." }
actuals: { model: gpt-6-astra, harness: codex, session: 01a174ef-21f1-7880-be7f-37f1e6d6d35e, usage: { input: 104297, cache_read: 3009408, output: 27060 } }
---

Unit 10 of the design-map run found 32 entries in the configured assembled map rejected with
`RFC directive for PROCEDURE must not have a label`. The full refusal list and entry hashes are in
docs/research/design-map-rfc-value/questions.json (`map_faults`). The map's entry hash is
23718074f5c5356d39d20c3bc1224379f3df8aaa6062f742f6fa21f9757a0d62.
All refusals concern PROCEDURE entries, outside the normative-question eligibility set.
`createMapSearcher` in ops/design_map.mjs refuses a map with any readMap faults, and the MCP get
path also rejects them. The current RFC study ended on its 10/10 closed-book pilot gate, before
search; this follow-up does not block that completed no-headroom result.

The operator controls the assembled corpus outside Orbit. Inspect source citations read-only, make
a separate scratch candidate, remove only unsupported procedure labels while preserving procedure
meaning, then validate it before proposing any reversible replacement. Do not relax the validator,
touch runtime registration, or modify the original book-only evaluation corpus. Keep project data
outside Orbit; the report should contain generic commands, identifiers and hashes, not home paths.

Related completed task EN-MV8S57DIMHFW added the shortening guard and rejects labels in newly
shortened PROCEDURE units. It did not repair these existing assembled entries. There is no
prerequisite task dependency. This task needs the operator's corpus access/repair approval, so it
is routed ops rather than dispatched by this research agent.

Tests that prove it: add tests/design-map-rfc-procedure-repair.test.mjs to recompute artifact hashes,
verify all 32 original refusal IDs are accounted for, feed candidate directives to rfcUnitFaults,
and prove normative clauses, source citations and untouched entries have identical hashes. Pair
documented command claims with the current assemble/lint/swap interfaces; do not run a live swap
as part of a fixture test. The AC1 check legitimately fails before the report and test exist.

Agent decision (2026-10-26, yolo): repair only reviewed directive prefixes in a fresh external candidate, retain context-bearing words as prose, and preserve citations verbatim. Why: resolves all 32 validator refusals without changing procedure bodies or normative entries. Alternatives: delete every colon prefix (rejected: loses protocol context); reclassify procedures or relax validation (rejected: changes strength or weakens the guard).

Local evidence: AC1 passed with five targeted artifact tests. Candidate structural lint and
32-entry RFC source lint passed. The complete corpus and frozen inputs remain external;
final-head CI supplies AC2. Found work: T-MVOC7807DOO4, Audit incomplete source ranges in
assembled RFC procedure entries. Lesson: none.
