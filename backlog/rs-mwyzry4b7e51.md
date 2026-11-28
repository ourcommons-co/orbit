---
id: RS-MWYZRY4B7E51
title: "Run the lesson selectors offline and apply the selection verdict script"
type: RS
status: WONTFIX
owner: agent
stream: plan
kind: docs
points: 3
depends_on:
  - T-MWYZRR9EFVVF
blocked_reason: null
created: 2026-11-27
origin: { by: agent, via: drain, drain: en-mwyxu5ygekc2 }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/research/project-memory-outcome/selection.results.json holds, for each of the four selectors and three runs, recall at 3 and 5, precision, bytes, latency, cost and agreement on the marked sample, within the accepted cap and request ceiling, and `node docs/research/project-memory-outcome/selection.mjs --verdict docs/research/project-memory-outcome/selection.results.json` exits 0 only when the decision recorded in the file equals the script's output."
    check:
      command: "d=docs/research/project-memory-outcome && node $d/selection.mjs --verdict $d/selection.results.json"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "docs/research/project-memory-outcome/selection.md gains a '## Decision' section whose decision is the verdict script's output and one of 'qualifies for gate A's online arm', 'scope-only' or 'neither': the note's rule adopts a judge only after an online arm, so no other wording is allowed. Review item: the result's substance is reviewed in the pull request."
    check:
      command: "f=docs/research/project-memory-outcome/selection.md && grep -q '^## Decision' $f && grep -Eq \"qualifies for gate A's online arm|scope-only|neither\" $f"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; the final head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/selection.json }
    - { kind: path, ref: docs/research/project-memory-outcome/selection.mjs }
    - { kind: path, ref: ops/design_map_jev.mjs }
  outputs:
    - { kind: fixture, ref: docs/research/project-memory-outcome/selection.results.json, ac: [AC1] }
    - { kind: doc, ref: docs/research/project-memory-outcome/selection.md, ac: [AC2] }
  effects:
    writes: ["docs/research/project-memory-outcome/**", backlog/rs-mwyzry4b7e51.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: low
  complexity: ordinary
---

The offline arm of line S: run the four selectors on the operator-marked sample and apply the registered rule.

## Why

The delivery note adopts a judge only if, offline, it finds at least 80% of the gold lessons within 5 picks and beats
scope-only by 15 points of recall, and then only after an online arm inside gate A. This task can therefore only say
whether a selector qualifies for that arm.

## What

Run the registration of RS-MWYZRQLIA10N unchanged: one pass, no tuning on the sample, one registered resume after a
throttle, a second stop inconclusive. Write the results and the verdict script's output.

## Tests that prove it

`selection.mjs --verdict` re-derives the decision; AC2's grep pins the allowed wording.
