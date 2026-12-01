---
id: BF-MX4OLWYQYDN3
title: Record the retired D5 check-pr omitted-type domain defect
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
    text: "The D5 results record EN-MVNHYCNTKWAA's historical defect and its retired subsystem disposition, paired
      with the current source check. Review item: the historical reasoning is reviewed in the pull request;
      the grep proves the record exists, not its substance."
    check:
      command: grep -q 'BF-MX4OLWYQYDN3' docs/research/router-d5-results.md && test ! -e ops/design_map_check_pr.mjs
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

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 89934472, its review and verifier, against the merged contract for EN-MVNHYCNTKWAA. See docs/research/router-d5-results.md for the merge SHA and verdict.

The merged --task path passes raw frontmatter to routeDomains without the backlog rowOf ID-prefix fallback. The verifier compares an explicit DB type with the same valid omitted-type task through the real CLI. The design-map PR ceremony and engine are retired.

Disposition: WONTFIX because the affected subsystem is retired; do not restore it to fix a historical experiment.
