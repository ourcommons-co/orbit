---
id: RS-MWYZRQ13MSTU
title: "Measure the proposed lesson schema on Orbit's own memory store"
type: RS
status: WONTFIX
owner: agent
stream: plan
kind: docs
points: 3
depends_on:
  - RS-MWYXU64RVM49
blocked_reason: null
created: 2026-11-27
origin: { by: agent, via: drain, drain: en-mwyxu5ygekc2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/project-memory-outcome/schema-measurement.json records, for the indexed and orphan lessons of the memory store, the counts the delivery note's 'A schema to investigate' asks for: lessons with a proposed value per field (when, applies.paths, applies.kinds, load, verified, supersedes, status), lessons that would be retired or replaced, the minutes the proposal took, and a hand-checked sample with its agreement count. Lessons are named by sha256 only; `node docs/research/project-memory-outcome/schema-measurement.mjs --verify docs/research/project-memory-outcome/schema-measurement.json` refuses a key outside its schema or a string over 200 characters."
    check:
      command: "d=docs/research/project-memory-outcome && node $d/schema-measurement.mjs --verify $d/schema-measurement.json"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The proposed values themselves are written only to the main checkout's .orbit/studies/project-memory-outcome/ (git-ignored), never to the memory folder; the memory topic validator is unchanged (that waits on the selection run); `source` stays in the body as EN-MW1D2UMZQP9U decided. docs/research/project-memory-outcome/schema-measurement.md reports the measurement and says so."
    check:
      command: "git diff --quiet origin/main -- plugin/scripts/memory-topic-validator.mjs && grep -q 'EN-MW1D2UMZQP9U' docs/research/project-memory-outcome/schema-measurement.md && grep -q '.orbit/studies/project-memory-outcome' docs/research/project-memory-outcome/schema-measurement.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
    - { kind: path, ref: plugin/scripts/memory-topic-validator.mjs }
    - { kind: fixture, ref: docs/research/project-memory-outcome/eligibility.json }
  outputs:
    - { kind: path, ref: docs/research/project-memory-outcome/schema-measurement.mjs, ac: [AC1] }
    - { kind: fixture, ref: docs/research/project-memory-outcome/schema-measurement.json, ac: [AC1] }
    - { kind: doc, ref: docs/research/project-memory-outcome/schema-measurement.md, ac: [AC2] }
  effects:
    writes: ["docs/research/project-memory-outcome/**", backlog/rs-mwyzrq13mstu.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 7.427623, session: 95254a48-65ab-4f92-90f1-ea7d7d328044, usage: { input: 930, cache_creation: 171251, cache_read: 3452013, output: 62606 }, context_pct: 18.7 }
---

Line M's first measurement (docs/research/project-memory-delivery.md, "Structure of a lesson"): what the proposed
lesson fields would hold on Orbit's own store, and what proposing them costs.

## Why

The selection study's scope-only selector needs `applies`, and the note asks how many lessons `verified` and
`supersedes` would retire or replace. RS-MWYXU64RVM49 found the store holds 28 lessons indexed at a swap and 9 orphans;
both are in scope here.

## What

For each lesson, propose values for the schema's fields into the private study folder. Commit only counts, the time
taken and a hand-checked sample's agreement, with lessons named by sha256. No change to the validator or to the
memory folder.

## Tests that prove it

The verifier's schema and length check (AC1), and the unchanged validator (AC2).

## Agent decisions

- Agent decision (2026-11-27, yolo): the population is the 27 rows of the index at the 2026-11-18 swap (3 bodies read at memory HEAD where the swap tree lacks them) and the 13 topic files at memory HEAD linked by neither swap's index; the record says where this differs from the 28 and 9 RS-MWYXU64RVM49 reported. Why: the swap is the revision `exportApproved` delivers and HEAD is what consolidation would backfill; the counts are re-derived from the store, not copied. Alternatives: hash only the 24 bodies tracked at the swap (rejected: drops 3 indexed lessons from the measurement); use the live working tree (rejected: unapproved edits and an uncommitted deletion would change hashes).
- Agent decision (2026-11-27, yolo): the hand check is a second pass by the same agent on a deterministic sample (every fourth lesson plus every non-default status), recorded as a ceiling. Why: nobody is at the terminal, and a Router child could not read the private study folder outside the worktree. Alternatives: skip the sample (rejected: AC1 asks for one); a native read-only child over copies of the lesson bodies (rejected: copies lesson text out of the store into the worktree, which the task forbids committing and the child's scope is worktree paths).
- Agent decision (2026-11-27, yolo): a test file and a review-coverage-extra map were added under tests/, outside the spec's declared writes. Why: the docs kind requires a grep for each claim paired with the code it describes, and R16 needs the map for a doc a test reads. Alternatives: no test (rejected: the kind template requires one); test the note from an existing file such as tests/operator-docs.test.mjs (rejected: that file pins operator docs, and this note is research).
