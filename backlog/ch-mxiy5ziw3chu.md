---
id: CH-MXIY5ZIW3CHU
title: "Give the slow loop a fixed budget: a weekly Einstein run with outcomes replay and a monthly candidate review"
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
    text: "`orbit einstein schedule --check` reports the weekly run and the monthly review and warns when the last Einstein run is more than 8 days old or the last qualification more than 35 days old."
    check:
      command: "node --test tests/einstein-cadence.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/EINSTEIN.md states the cadence and the budget."
    check:
      command: "grep -q 'monthly candidate review' docs/EINSTEIN.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: ops/einstein_schedule.mjs, ac: [AC1] }
    - { kind: path, ref: docs/EINSTEIN.md, ac: [AC1] }
    - { kind: path, ref: tests/einstein-cadence.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/einstein_schedule.mjs, docs/EINSTEIN.md, tests/einstein-cadence.test.mjs]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Rows 02-n15 (fast loop against slow loops), 02-n1 (promoting drain patterns into skills) and 02-n9 (distillation risk).

**Verified 2026-12-11.** Five open-or-closed task files in backlog/ and two in the archive carry `origin: { via: einstein }`;
the admission gates are "later work"; `failure_class` and `cost_attribution` are in 0 committed task files. Einstein's schedule
lives only on the operator's Mac, so nothing reports that it has stopped running. The attribution and first_pass tasks
give it data; this gives it time.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
