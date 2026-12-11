---
id: CH-MXIY5YRZPC0C
title: "Check in CI that every path and orbit command a shipped skill names exists, and give each skill a 'Not for' line"
type: CH
status: TODO
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "tests/skills-binding.test.mjs fails when a shipped SKILL.md names an `$ORBIT_HOME/...` path that does not exist or an `orbit <verb>` that bin/orbit does not dispatch, and when a skill's description has no 'Not for' clause."
    check:
      command: "node --test tests/skills-binding.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "Every shipped SKILL.md description carries a 'Not for' clause."
    check:
      command: "for f in plugin/skills/*/SKILL.md; do sed -n '1,/^---$/{/description:/p}' $f | grep -q 'Not for' || exit 1; done"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: tests/skills-binding.test.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/skills/bughunt/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/skills/orbit-mint/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/skills/orbit-pm/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/skills/socrates-panel/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/skills/systematic-debugging/SKILL.md, ac: [AC1] }
  effects:
    writes: [tests/skills-binding.test.mjs, plugin/skills/bughunt/SKILL.md, plugin/skills/orbit-mint/SKILL.md, plugin/skills/orbit-pm/SKILL.md, plugin/skills/socrates-panel/SKILL.md, plugin/skills/systematic-debugging/SKILL.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 02-n6 (are Orbit's skills usable end to end?).

**Verified 2026-12-11.** Execution binding holds today (checked by hand in the triage), but nothing keeps it holding, and no
skill says when not to use it, which the paper's discovery step relies on.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
