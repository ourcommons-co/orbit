---
id: BF-MX4OLYONOOGB
title: Record the retired D5 Program dashboard loss of an ended run PR
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "The D5 results record EN-MUYZUZPSEUV0's historical defect and its retired subsystem disposition, paired
      with the current source check. Review item: the historical reasoning is reviewed in the pull request;
      the grep proves the record exists, not its substance."
    check:
      command: grep -q 'BF-MX4OLYONOOGB' docs/research/router-d5-results.md && test ! -e ops/program_watch.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
  outputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
      ac:
        - AC1
  effects:
    writes:
      - docs/research/router-d5-results.md
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 49cb9066, its review and verifier, against the merged contract for EN-MUYZUZPSEUV0. See docs/research/router-d5-results.md for the merge SHA and verdict.

unitRows searches pr-opened only in live/starting members. An ended run without unit-end loses its open PR and undercounts totals; a separate case ignores the PR stored only on unit-accepted. Both verifier cases drive queryProgram/browserDetail. The Program runtime was removed in favor of drain.

Disposition: WONTFIX because the affected subsystem is retired; do not restore it to fix a historical experiment.
