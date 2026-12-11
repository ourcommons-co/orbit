---
id: CH-MXIY60LDSFJL
title: "Count CI-failure causes on recent PRs and add a pre-push check for the largest structural class"
type: CH
status: TODO
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A pre-push check refuses a branch whose PR-body evidence would fail CI's format check, with the same message CI gives."
    check:
      command: "node --test tests/pr-body-check.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/REVIEW.md records the cause counts from orbit pr audit and names the new check."
    check:
      command: "grep -q 'pre-push' docs/REVIEW.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: ops/pr_audit.mjs, ac: [AC1] }
    - { kind: path, ref: .githooks/pre-push, ac: [AC1] }
    - { kind: path, ref: tests/pr-body-check.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/REVIEW.md, ac: [AC1] }
  effects:
    writes: [ops/pr_audit.mjs, .githooks/pre-push, tests/pr-body-check.test.mjs, docs/REVIEW.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 01-n10a (deterministic checks for structural failures). Correction kept: the 38% parsing-failure figure is AgentFixer's (IBM CUGA), not MAST's.

**Verified 2026-12-11.** The 28 Nov audit found 45% (109 of 242) of sampled CI failures were PR-body failures a local check
would catch. Count again on recent PRs first; build the check for whichever class is largest.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
