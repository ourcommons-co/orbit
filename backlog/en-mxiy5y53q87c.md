---
id: EN-MXIY5Y53Q87C
title: "Log every rule-bypass guard refusal with a rule id and Orbit's installed version, yolo or not"
type: EN
status: DONE
owner: agent
stream: implement
kind: hook
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "A refusal by the rule-bypass guard appends one row to the guard's refusal log with time, session, tool, a stable rule id, the reason and Orbit's installed version, in a yolo session and outside one; before this change a refusal outside yolo was not logged and no row carried a rule id or version."
    check:
      command: "node --test tests/rule-bypass-guard-log.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: plugin/hooks/rule-bypass-guard.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/lib/guard-log.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/lib/orbit-build.mjs, ac: [AC1] }
    - { kind: path, ref: codex/hooks/pre-tool.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/antigravity/orbit/hooks/pre-tool.mjs, ac: [AC1] }
    - { kind: path, ref: tests/rule-bypass-guard-log.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/AGENT-REFERENCE.md, ac: [AC1] }
  effects:
    writes: [plugin/hooks/rule-bypass-guard.mjs, plugin/lib/guard-log.mjs, plugin/lib/orbit-build.mjs, codex/hooks/pre-tool.mjs, plugin/antigravity/orbit/hooks/pre-tool.mjs, tests/rule-bypass-guard-log.test.mjs, docs/AGENT-REFERENCE.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 01-n12a (rule version on guard refusals).

**Verified 2026-12-11.** `plugin/hooks/rule-bypass-guard.mjs` logs a refusal only when `here?.yolo`, to the yolo event log,
with the reason text and command and no rule id or version. Outside yolo a refusal leaves no trace, so nobody can count
how often a rule fires (which row 01-n16's load-bearing register needs) or tie a refusal to the rule text in force.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
