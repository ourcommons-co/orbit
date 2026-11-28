---
id: RS-MWYZRPHTI99R
title: "Fill gate A and apply its outcome rule"
type: RS
status: WONTFIX
owner: agent
stream: plan
kind: docs
points: 3
depends_on:
  - T-MWYZRP3KGANC
blocked_reason: null
created: 2026-11-27
origin: { by: agent, via: drain, drain: en-mwyxu5ygekc2 }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/research/project-memory-outcome/gate-a.results.json holds one scored row per registered run (task, family, harness, arm, repeat, target failure yes/no/unknown, correctness, tokens, cost), each scored blind to the arm, and `node docs/research/project-memory-outcome/gate-a.mjs --verdict docs/research/project-memory-outcome/gate-a.results.json` re-derives the decision by the registered pass rule and exits 0 only when the decision recorded in the file matches it. A run stopped by a throttle uses the one registered resume, and a second stop is recorded inconclusive."
    check:
      command: "d=docs/research/project-memory-outcome && node $d/gate-a.mjs --verdict $d/gate-a.results.json"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "docs/research/project-memory-outcome/gate-a.md gains a '## Result' section reporting each family and harness separately before any aggregate, and docs/research/project-memory-delivery.md's Implementation plan carries a dated revision naming RS-MWYZRPHTI99R with gate A's decision: pass (slice 1 is minted as found work in this task's pull request and added to EN-MWYXU5YGEKC2's depends_on) or no-go (the lessons move to instructions, tests or guards through a DO task minted the same way). Review item: the substance of the result is reviewed in the pull request."
    check:
      command: "grep -q '^## Result' docs/research/project-memory-outcome/gate-a.md && grep -q 'RS-MWYZRPHTI99R' docs/research/project-memory-delivery.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/gate-a.json }
    - { kind: fixture, ref: docs/research/project-memory-outcome/gate-a.runs.json }
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
  outputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/gate-a.results.json, ac: [AC1] }
    - { kind: doc, ref: docs/research/project-memory-outcome/gate-a.md, ac: [AC2] }
    - { kind: doc, ref: docs/research/project-memory-delivery.md, ac: [AC2] }
  effects:
    writes: ["docs/research/project-memory-outcome/**", docs/research/project-memory-delivery.md, backlog/rs-mwyzrphti99r.md, backlog/en-mwyxu5ygekc2.md, "backlog/*.md"]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: low
  complexity: ordinary
---

Score gate A's runs and apply the outcome rule registered in RS-MWYZRGNATMHE.

## Why

Gate A decides whether anything past the delivery note's first slice is built. Its rule was set before any run; this
task applies it and changes nothing about it.

## What

Score each run from its diff, events and final message by docs/research/shared-memory.md step 5, blind to the arm.
Report each family and harness separately, then the aggregate. Apply the rule verbatim: on pass, mint slice 1; on
no-go, move the families' lessons to instructions, a test or a guard (the four-way test in docs/MEMORY.md). Unknown
outcomes are scored unknown; reads, citations and green lint are not success.

## Tests that prove it

`gate-a.mjs --verdict` re-derives the decision from the scored rows; the greps of AC2 pair the result section with the
delivery note's revision.
