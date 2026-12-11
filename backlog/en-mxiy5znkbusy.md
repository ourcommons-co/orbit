---
id: EN-MXIY5ZNKBUSY
title: "Split orbit chain briefs-report by model family under the same pack revision (transferability report)"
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
    text: "`orbit chain briefs-report --by-family` shows, for each pack revision with at least 10 launches per family, launches, first_pass, pass^k, CI attempts and cost for Claude, Codex and Gemini side by side, and flags a gap over 15 points."
    check:
      command: "node --test tests/briefs-report-family.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/EINSTEIN.md's 'By pack' section documents `--by-family`."
    check:
      command: "grep -q 'by-family' docs/EINSTEIN.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: ops/chain_briefs_report.mjs, ac: [AC1] }
    - { kind: path, ref: tests/briefs-report-family.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/EINSTEIN.md, ac: [AC1] }
  effects:
    writes: [ops/chain_briefs_report.mjs, tests/briefs-report-family.test.mjs, docs/EINSTEIN.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 02-n21a (transferability report).

**Verified 2026-12-11.** briefs-report already reports pass@1 and pass^k by pack revision, and launch rows hold harness and
model, so the split is one join away.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
