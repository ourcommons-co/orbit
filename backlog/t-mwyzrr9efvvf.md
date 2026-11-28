---
id: T-MWYZRR9EFVVF
title: "Mark the gold lessons for the selection study and accept its spend cap"
type: T
status: TODO
owner: operator
stream: needs_operator
kind: docs
points: 1
depends_on:
  - RS-MWYZRQLIA10N
  - RS-MWYZRPHTI99R
blocked_reason: null
created: 2026-11-27
origin: { by: agent, via: drain, drain: en-mwyxu5ygekc2 }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "The operator has marked every row of the selection study's marking sheet (in the main checkout's .orbit/studies/project-memory-outcome/), and this file carries an 'Operator decision (<date>): selection spend cap accepted' line naming the cap in USD that docs/research/project-memory-outcome/selection.json proposes. docs/research/project-memory-outcome/selection.json records the marked row count and the sheet's sha256. Review item: that the operator made the marks is reviewed in the pull request; the check proves the line and the count."
    check:
      command: "grep -Eq '^Operator decision \\([0-9-]+\\): selection spend cap accepted' backlog/t-mwyzrr9efvvf.md && node -e \"const r=JSON.parse(require('fs').readFileSync('docs/research/project-memory-outcome/selection.json','utf8'));process.exit(r.gold&&r.gold.marked===r.marking_sheet_rows&&/^[0-9a-f]{64}$/.test(r.gold.sheet_sha256)?0:1)\""
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/selection.json }
    - { kind: doc, ref: docs/research/project-memory-outcome/selection.md }
  outputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/selection.json, ac: [AC1] }
    - { kind: doc, ref: backlog/t-mwyzrr9efvvf.md, ac: [AC1] }
  effects:
    writes: [docs/research/project-memory-outcome/selection.json, backlog/t-mwyzrr9efvvf.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: high
  complexity: small
---

The operator's step of the selection study: mark, for each sampled task, the lessons it needed, and accept the spend
cap RS-MWYZRQLIA10N proposes.

## Why

Nothing records which lesson an agent used, so the gold set needs the operator's marks once (operator decision,
2026-11-27, EN-MWYXU5YGEKC2). The offline run spends on the hosted judge and the strong model, behind this cap.

Agent decision (2026-11-27, yolo): this task also waits on gate A's fill (RS-MWYZRPHTI99R). Why: both Socrates reviews of RS-MWYXU64RVM49 found the selection line's verdict only qualifies a selector for a later online arm, so the operator's labelling and spend should wait until gate A shows a lesson helps. Alternatives: wait on the preparation only, as RS-MWYXU64RVM49 named it (rejected: spends operator time a gate A no-go makes moot); also hold the preparation (rejected: it spends little and its smoke calls inform the cap).

## What

Open the marking sheet named in docs/research/project-memory-outcome/selection.md, mark each row, record the decision
line here, and have the sheet's count and hash written to selection.json. If the cap is refused, record that and route
RS-MWYZRY4B7E51.

## Tests that prove it

The check of AC1.

## Operator decision

Operator decision (2026-11-28): selection spend cap accepted, 35.30 USD, as docs/research/project-memory-outcome/selection.md proposes. The operator's words: "accept both". The marks are still the operator's to make; this task stays open until the sheet is marked and its count and hash are in selection.json.
