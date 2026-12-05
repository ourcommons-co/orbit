---
id: EN-MXAA9Z5OQAJ3
title: Ship portable systematic-debugging skill extending implement-bugfix across all harnesses
type: EN
status: TODO
owner: agent
stream: implement
points: 3
depends_on:
  - BF-MXAA9YWXINZK
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "plugin/skills/systematic-debugging/SKILL.md (at most 220 lines) passes tests/orbit-skills.test.mjs (exact name and description frontmatter keys, $ORBIT_HOME/-rooted paths, verified commands) and provides four multi-step diagnostic playbooks extending packs/implement-bugfix.md: (1) cross-process/hook/Seatbelt boundary tracing without weakening guards, (2) minimal hermetic git/worktree reproduction harnesses (withoutOrbitEnv), (3) deterministic lock/race/timing isolation, and (4) the 2-refuted-hypothesis stop rule requiring fresh trace instrumentation before a 3rd edit."
    check:
      command: test -f plugin/skills/systematic-debugging/SKILL.md && test "$(wc -l < plugin/skills/systematic-debugging/SKILL.md)" -le 220 && node --test tests/orbit-skills.test.mjs
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: templates/kinds/bugfix.md and packs/implement-bugfix.md direct bugfix workers across Claude, Codex, and Antigravity to read $ORBIT_HOME/plugin/skills/systematic-debugging/SKILL.md for boundary/multi-process localization and mandatorily before any 2nd hypothesis attempt, keeping tests/packs.test.mjs and tests/templates.test.mjs green.
    check:
      command: grep -q 'systematic-debugging' templates/kinds/bugfix.md && grep -q 'systematic-debugging' packs/implement-bugfix.md && node --test tests/packs.test.mjs tests/templates.test.mjs
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: docs/TEMPLATES.md and changelog.d/systematic-debugging-skill.md document the portable systematic-debugging skill and how bugfix tasks load it across harnesses.
    check:
      command: grep -q 'systematic-debugging' docs/TEMPLATES.md && test -f changelog.d/systematic-debugging-skill.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: templates/kinds/bugfix.md
    - kind: path
      ref: packs/implement-bugfix.md
    - kind: path
      ref: tests/orbit-skills.test.mjs
  outputs:
    - kind: path
      ref: plugin/skills/systematic-debugging/SKILL.md
      ac:
        - AC1
    - kind: path
      ref: packs/implement-bugfix.md
      ac:
        - AC2
    - kind: doc
      ref: docs/TEMPLATES.md
      ac:
        - AC3
  effects:
    writes:
      - plugin/skills/systematic-debugging/SKILL.md
      - templates/kinds/bugfix.md
      - packs/implement-bugfix.md
      - tests/orbit-skills.test.mjs
      - tests/packs.test.mjs
      - tests/templates.test.mjs
      - docs/TEMPLATES.md
      - changelog.d/systematic-debugging-skill.md
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Source spec: ~/orbit-dev-ideas/2026-12-05-socrates-panel-and-skills.md (Task 2). Operator decision (2026-12-05): do not give BF bugfix tasks a way around loading systematic debugging skills on any harness; ship a portable cross-harness systematic-debugging skill synced across Claude, Codex, Antigravity, and routed worker homes, extending (not duplicating) packs/implement-bugfix.md.
