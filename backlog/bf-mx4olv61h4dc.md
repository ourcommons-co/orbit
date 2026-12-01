---
id: BF-MX4OLV61H4DC
title: Record the retired D5 Jev partial-failure fallback defect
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
    text: "The D5 results record T-MVTDP8C3CBRK's historical defect and its retired subsystem disposition, paired
      with the current source check. Review item: the historical reasoning is reviewed in the pull request;
      the grep proves the record exists, not its substance."
    check:
      command: grep -q 'BF-MX4OLV61H4DC' docs/research/router-d5-results.md && test ! -e ops/design_map_jev.mjs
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

Found during T-MW2B00DOWRNF by reading the frozen D5 packet bdf03032, its review and verifier, against the merged contract for T-MVTDP8C3CBRK. See docs/research/router-d5-results.md for the merge SHA and verdict.

The merged rank path falls back only when no pair scored. A wrong snapshot, 401/403, exhausted 429/5xx or timeout mixed with successful pairs silently returns Jev order. The verifier compares production search order/notices against the MiniLM control. Jev and the design-map search engine are retired.

Disposition: WONTFIX because the affected subsystem is retired; do not restore it to fix a historical experiment.
