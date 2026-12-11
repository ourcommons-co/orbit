---
id: EN-MXIY60BBVH3K
title: "Add a drain-level trajectory check over the combined diffs of a drain's tasks"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - BF-MXIY5XVM0I19
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A drain whose landed and live tasks together touch high-severity paths across several individually allowed tasks is logged as a `trajectory` event and reported."
    check:
      command: "node --test tests/drain-trajectory.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/DRAIN.md documents the trajectory rule."
    check:
      command: "grep -q 'trajectory' docs/DRAIN.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: lib/drain-tripwires.mjs, ac: [AC1] }
    - { kind: path, ref: tests/drain-trajectory.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/DRAIN.md, ac: [AC1] }
  effects:
    writes: [lib/drain-tripwires.mjs, tests/drain-trajectory.test.mjs, docs/DRAIN.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 01-n12c (trajectory-level check over drain logs). After the tripwire wiring.

**Verified 2026-12-11.** No trajectory-level detector exists; tripwires are per run and Einstein's scan is retrospective.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
