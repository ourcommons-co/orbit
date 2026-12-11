---
id: EN-MXIY5ZA0GYEK
title: "Record first_pass on session actuals so context use and quality share one row, then set a drain handover threshold from it"
type: EN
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
    text: "`done` on a drained task writes `first_pass` (from its PR's CI attempts) into the session-shaped actuals beside `context_pct`."
    check:
      command: "node --test tests/actuals-first-pass.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/DRAIN.md says how the handover threshold will be set once 40 rows carry both fields."
    check:
      command: "grep -q 'handover threshold' docs/DRAIN.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: ops/backlog_cli.mjs, ac: [AC1] }
    - { kind: path, ref: ops/reconcile_actuals.mjs, ac: [AC1] }
    - { kind: path, ref: tests/actuals-first-pass.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/DRAIN.md, ac: [AC1] }
  effects:
    writes: [ops/backlog_cli.mjs, ops/reconcile_actuals.mjs, tests/actuals-first-pass.test.mjs, docs/DRAIN.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 01-n5 (long-run context policy).

**Verified 2026-12-11.** Session-shaped actuals carry `context_pct` (545 task files) and batch-shaped actuals carry
`first_pass` (196 files with a value); exactly one file carries both. BATCH units hand over at 35% context from a measured
crossover; drained workers rely on the harness's default compaction near the full window. Quality against context
cannot be computed until both fields share a row.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
