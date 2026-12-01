---
id: BF-MX4OM0KU30ZL
title: Record the historical D5 unbounded backlog query and its current timeout disposition
type: BF
status: DONE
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
    text: "The D5 results record T-MUVZAARE8429's historical defect and its already bounded query disposition,
      paired with the current source check. Review item: the historical reasoning is reviewed in the pull
      request; the grep proves the record exists, not its substance."
    check:
      command: grep -q 'BF-MX4OM0KU30ZL' docs/research/router-d5-results.md && grep -q 'p.kill.*SIGKILL'
        ops/backlog_view.mjs && grep -q '5000' ops/backlog_view.mjs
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

Found during T-MW2B00DOWRNF by reading the frozen D5 packet b0b3ec76, its review and verifier, against the merged contract for T-MUVZAARE8429. See docs/research/router-d5-results.md for the merge SHA and verdict.

The frozen query waits indefinitely for child close and gatherMarks awaits every query before publishing live.json. A CLI that never exits stalls the scan. The contract promised containment of failed CLIs, not a timeout; the verifier instead tests the separate column-zero mark defect. Current query has a five-second SIGKILL timer, so no duplicate runtime repair is needed.

Disposition: already addressed by the bounded current query; this record does not claim a new runtime fix.
