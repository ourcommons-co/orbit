---
id: CH-MXIY5YRZPC0C
title: "Check in CI that every path and orbit command a shipped skill names exists, and give each skill a 'Not for' line"
type: CH
status: DONE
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
    done: true
    covers: behaviour-test
    text: "tests/skills-binding.test.mjs fails when a shipped SKILL.md names an `$ORBIT_HOME/...` path that does not exist or an `orbit <verb>` that bin/orbit does not dispatch, and when a skill's description has no 'Not for' clause."
    check:
      command: "node --test tests/orbit-skills.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "Every shipped SKILL.md description carries a 'Not for' clause."
    check:
      command: "for f in plugin/skills/*/SKILL.md; do grep -m1 '^description:' $f | grep -q 'Not for' || exit 1; done"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: tests/orbit-skills.test.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/skills/bughunt/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/skills/orbit-mint/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/skills/orbit-pm/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/skills/socrates-panel/SKILL.md, ac: [AC1] }
    - { kind: path, ref: plugin/skills/systematic-debugging/SKILL.md, ac: [AC1] }
  effects:
    writes: [tests/orbit-skills.test.mjs, plugin/skills/bughunt/SKILL.md, plugin/skills/orbit-mint/SKILL.md, plugin/skills/orbit-pm/SKILL.md, plugin/skills/socrates-panel/SKILL.md, plugin/skills/systematic-debugging/SKILL.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 02-n6 (are Orbit's skills usable end to end?).

**Verified 2026-12-11, with a correction.** The triage said nothing checks execution binding. Four of the five skills
already have a test that resolves their backticked `$ORBIT_HOME` paths (`tests/orbit-skills.test.mjs`); orbit-pm had none,
no test checked the `orbit` verbs a skill names, and no skill says when not to use it, which the paper's discovery step
relies on. The fix is one loop over every shipped skill in the existing test file.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
