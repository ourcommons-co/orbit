---
id: RS-MXIY60QF4S87
title: "Run the planted-facts compaction test once on a drained worker"
type: RS
status: TODO
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/research/planted-facts-compaction.md reports how many planted facts a drained worker kept through one compaction and one PreCompact re-injection, with the run ids."
    check:
      command: "test -f docs/research/planted-facts-compaction.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: docs/research/planted-facts-compaction.md, ac: [AC1] }
  effects:
    writes: [docs/research/planted-facts-compaction.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 01-n13 (is PlanFence really ahead of the paper?). The summary's claim was corrected to "ahead of the paper for plans,
not for memory": no measurement of loss per compaction or retrieval step has ever been run.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
