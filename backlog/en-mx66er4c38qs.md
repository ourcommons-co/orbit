---
id: EN-MX66ER4C38QS
title: Auto-discover plugin/skills in install.sh and record passive skill_loads and brief_digest in headless runs
type: EN
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - EN-MX66EQE6WHMF
blocked_reason: null
created: 2026-12-02
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`install.sh`, `lib/personal-sync.mjs`, and `tests/orbit-skills.test.mjs` dynamically enumerate `plugin/skills/*/SKILL.md` with no hardcoded skill-name array; `lib/router/skill-refusals.mjs` parses and reports `skill_loads` (successful `Skill` calls and `SKILL.md` file reads across Claude, Codex, and Antigravity event streams); and drained task attempts record `brief_digest` surfaced in `orbit chain briefs-report --json` while keeping the default BATCH table unchanged."
    check:
      command: "! grep -q 'names=(orbit-mint orbit-pm)' install.sh && grep -q 'skill_loads' lib/router/skill-refusals.mjs && grep -q 'brief_digest' chain/briefs-report.mjs && bash -n install.sh && node --test tests/install.test.mjs tests/orbit-skills.test.mjs tests/drain-skill-refusals.test.mjs tests/einstein-scan.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "`docs/PROVIDERS.md` describes automatic linking of `plugin/skills/*` and `docs/ROUTER.md` documents passive `skill_loads` and `brief_digest` reporting."
    check:
      command: grep -q 'plugin/skills/' docs/PROVIDERS.md && grep -q 'skill_loads' docs/ROUTER.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: install.sh
    - kind: path
      ref: lib/personal-sync.mjs
    - kind: path
      ref: lib/router/skill-refusals.mjs
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: ops/drain.mjs
    - kind: path
      ref: chain/briefs-report.mjs
    - kind: doc
      ref: docs/PROVIDERS.md
    - kind: doc
      ref: docs/ROUTER.md
  outputs:
    - kind: path
      ref: install.sh
      ac:
        - AC1
    - kind: path
      ref: lib/router/skill-refusals.mjs
      ac:
        - AC1
    - kind: path
      ref: chain/briefs-report.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC2
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - install.sh
      - lib/personal-sync.mjs
      - lib/router/skill-refusals.mjs
      - ops/dispatch_headless.mjs
      - ops/drain.mjs
      - chain/briefs-report.mjs
      - docs/PROVIDERS.md
      - docs/ROUTER.md
      - tests/install.test.mjs
      - tests/orbit-skills.test.mjs
      - tests/drain-skill-refusals.test.mjs
      - tests/einstein-scan.test.mjs
    changes:
      - run-log
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2380e-b6c0-78c2-87e6-411d7e10811d, usage: { input: 104135, cache_read: 2569216, output: 13677 }, context_pct: 49.7 }
---

Close the cross-harness skill sync and observability gaps identified in RS-MX5W0IM196U1:
1. Replace hardcoded `names=(orbit-mint orbit-pm)` in `install.sh` (`codex-skills`), `lib/personal-sync.mjs`, and `tests/orbit-skills.test.mjs` with dynamic enumeration of `plugin/skills/*/SKILL.md` so any future shipped skill automatically links across harnesses and passes portable frontmatter checks.
2. Extend `lib/router/skill-refusals.mjs` (and headless/drain run reporting in `ops/dispatch_headless.mjs` / `ops/drain.mjs`) to record `skill_loads` (successful `Skill` tool calls and `SKILL.md` file reads across Claude, Codex, and Antigravity event streams) alongside `skill_refusals`.
3. Record `brief_digest` on drained task attempts and expose it in `orbit chain briefs-report --json` (preserving the default BATCH text table byte-for-byte per `tests/batch-briefs.test.mjs`) so brief and skill changes can be compared passively on real drains.

Agent decision (2026-12-03, yolo): Hash the fully rendered launch brief and expose evidence per settled attempt within each pack group. Why: Retries can receive different instructions and load different skills. Alternatives: hash only the template (rejected: it omits delivered instructions); group all outcomes by digest (rejected: task-specific text would split the existing pack statistics).
