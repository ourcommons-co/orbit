---
id: EN-MXIY5ZXMKFJX
title: "Lint packs for scope, precondition, boundary and counterexample bullets, and test that a mid-session pack update reaches the next action"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "The pack lint accepts tagged bullets (scope, precondition, boundary, counterexample) and fails an implement- pack with no counterexample; a test changes a pack's Pinned section mid-session and asserts the next UserPromptSubmit re-sends it when pack_sha changed."
    check:
      command: "node --test tests/pack-lint-fields.test.mjs tests/pack-midsession.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/PACKS.md documents the tagged bullets and the mid-session re-send."
    check:
      command: "grep -q 'counterexample' docs/PACKS.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: ops/pack_lint.mjs, ac: [AC1] }
    - { kind: path, ref: packs/, ac: [AC1] }
    - { kind: path, ref: plugin/hooks/pack-delivery.mjs, ac: [AC1] }
    - { kind: path, ref: tests/pack-lint-fields.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/pack-midsession.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/PACKS.md, ac: [AC1] }
  effects:
    writes: [ops/pack_lint.mjs, packs/, plugin/hooks/pack-delivery.mjs, tests/pack-lint-fields.test.mjs, tests/pack-midsession.test.mjs, docs/PACKS.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Rows 02-n8a (five-field lint, counterexamples first) and 02-n8b (mid-session pack update test).

**Verified 2026-12-11.** The pack lint checks size, sections, rule ids and byte-equal sources, none of the five fields.
Packs are injected at session start and PreCompact only; nothing re-sends a pack changed mid-session (the durable plan has a
UserPromptSubmit path, packs do not). Check the effect on pass^k by pack revision before requiring more fields.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
