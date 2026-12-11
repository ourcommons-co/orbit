---
id: EN-MXIY5ZS6ZV66
title: "Build the cross-component recovery-robustness fault suite"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "Ten temp-repo fixtures with a mocked gh kill or fault drain, the lander and workers (kill drain mid-tick; kill the lander between build and push; push to main during testing; a corrupt attempts.jsonl tail; a stale lease; a worker that exits without final.json; a CI result that never arrives; a duplicate dispatch; an inbox over its cap; a full disk under the run folder) and assert 0 duplicate or partial landings, 0 lost tasks and at least 9 of 10 clean resumes."
    check:
      command: "node --test tests/fault-suite.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/REVIEW.md names the fault suite and its pass bar."
    check:
      command: "grep -q 'fault suite' docs/REVIEW.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: tests/fault-suite.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/fixtures/faults/, ac: [AC1] }
  effects:
    writes: [tests/fault-suite.test.mjs, tests/fixtures/faults/]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Row 02-n21b (recovery-robustness suite).

**Verified 2026-12-11.** Drain phase-kill and lander crash cases are covered by unit tests; the audit's cross-component fault
suite (PR-10) was conditional and is not built.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
