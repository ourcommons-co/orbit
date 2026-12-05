---
id: BF-MXAA9YWXINZK
title: Sync plugin/skills in orbit update and into routed Codex and Antigravity worker homes
type: BF
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: orbitSkillsSteps in lib/personal-sync.mjs idempotently links every $ORBIT/plugin/skills/<name> (with SKILL.md) into <home>/.agents/skills/<name> and into existing Router worker homes (<home>/.orbit/router/workers/openai/.agents/skills/<name>, <home>/.orbit/router/workers/google/.agents/skills/<name>, <home>/.orbit/router/workers/google-sub/.agents/skills/<name>, plus registering <workerHome>/.agents/skills in <workerHome>/.gemini/config/skills.json when Antigravity worker homes exist), prunes only stale symlinks whose target points inside $ORBIT/plugin/skills/ without touching user-owned skills, and runs in both lib/adopt.mjs (orbit update) and install.sh.
    check:
      command: grep -q 'orbitSkillsSteps' lib/personal-sync.mjs && grep -q 'orbitSkillsSteps' lib/adopt.mjs && node --test tests/personal-sync.test.mjs tests/adopt.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: orbit pm health checks that every shipped plugin/skills/<name> is linked in <home>/.agents/skills/ and in existing Router worker homes, surfacing a drift warning when a link is missing or stale, and changelog.d/skill-sync-worker-homes.md documents the orbit update step.
    check:
      command: test -f changelog.d/skill-sync-worker-homes.md && node --test tests/pm-health.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/personal-sync.mjs
    - kind: path
      ref: lib/adopt.mjs
    - kind: path
      ref: install.sh
    - kind: path
      ref: lib/pm-health.mjs
  outputs:
    - kind: interface
      ref: lib/personal-sync.mjs orbitSkillsSteps across home and worker homes
      ac:
        - AC1
    - kind: interface
      ref: lib/pm-health.mjs plugin/skills sync drift check
      ac:
        - AC2
  effects:
    writes:
      - lib/personal-sync.mjs
      - lib/adopt.mjs
      - install.sh
      - lib/pm-health.mjs
      - tests/personal-sync.test.mjs
      - tests/adopt.test.mjs
      - tests/pm-health.test.mjs
      - changelog.d/skill-sync-worker-homes.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Source spec: ~/orbit-dev-ideas/2026-12-05-socrates-panel-and-skills.md (Task 1).

install.sh:326-362 (step_codex_skills) links $ORBIT/plugin/skills/* into ~/.agents/skills/, but lib/adopt.mjs:448-452 (orbit update) omits that step — leaving skills added after initial install.sh (such as orbit-pm) missing from ~/.agents/skills/ after orbit update. In addition, routed non-Claude workers (~/.orbit/router/workers/openai, google-sub, google) run with HOME=<workerHome> and currently receive no .agents/skills links (or .gemini/config/skills.json registration), leaving routed Codex and Antigravity workers unable to discover Orbit portable skills natively.
