---
id: EN-MXIY60VTQH68
title: "Port the ask guard to Codex and Antigravity"
type: EN
status: TODO
owner: agent
stream: implement
kind: hook
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: hook-test
    text: "A headless Codex or Antigravity worker that asks the operator a question is refused as a Claude worker is, by the same judge."
    check:
      command: "node --test tests/ask-guard-parity.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: codex/hooks/pre-tool.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/antigravity/orbit/hooks/pre-tool.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ask-guard-parity.test.mjs, ac: [AC1] }
    - { kind: path, ref: AGENTS.md, ac: [AC1] }
  effects:
    writes: [codex/hooks/pre-tool.mjs, plugin/antigravity/orbit/hooks/pre-tool.mjs, tests/ask-guard-parity.test.mjs, AGENTS.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Row 02-n10 (vendor independence), item 2 of the ranked list.

**Verified 2026-12-11.** AGENTS.md: "The ask guard is Claude-only." It is the largest Orbit-side vendor-bound gap after the
rule files; packs, skills, the state record, the inbox and the launch ledger are already Orbit-defined.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
