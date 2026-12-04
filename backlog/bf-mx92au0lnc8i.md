---
id: BF-MX92AU0LNC8I
title: Hold interactive Antigravity launches off auto-update and requalify agy 1.5.24
type: BF
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: 'buildPmLaunch({ provider: "antigravity", ... }) in ops/pm.mjs defaults AGY_CLI_DISABLE_AUTO_UPDATE to "true" while preserving an explicit caller env.AGY_CLI_DISABLE_AUTO_UPDATE value, and non-passthrough _agent_launch antigravity in ops/agents.zsh exports AGY_CLI_DISABLE_AUTO_UPDATE=${AGY_CLI_DISABLE_AUTO_UPDATE:-true}; named regression tests fail before the fix and pass after, and zsh -n ops/agents.zsh passes.'
    check:
      command: zsh -n ops/agents.zsh && grep -q "AGY_CLI_DISABLE_AUTO_UPDATE" ops/pm.mjs && grep -q "AGY_CLI_DISABLE_AUTO_UPDATE:-true" ops/agents.zsh && node --test tests/pm-launch.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: AGY_CHECKED.version in lib/antigravity-adapter.mjs is "1.5.24" with every AGY_CHECKED.facts entry "observed" (workspace mode remaining refused), and all Antigravity adapter, plugin, tools, and Router build-pin tests pass against 1.5.24.
    check:
      command: "node -e \"import('./lib/antigravity-adapter.mjs').then(m => process.exit(m.AGY_CHECKED.version === '1.5.24' && Object.values(m.AGY_CHECKED.facts).every(v => v === 'observed') ? 0 : 1))\" && node --test tests/antigravity-adapter.test.mjs tests/antigravity-plugin.test.mjs tests/dispatch-headless.test.mjs tests/router-grants.test.mjs tests/router-practical.test.mjs tests/tools.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: docs/PROVIDERS.md, docs/PM.md, docs/BATCH.md, and docs/ROUTER-ADOPTING.md document the agy 1.5.24 check and the interactive AGY_CLI_DISABLE_AUTO_UPDATE=true default, tests/operator-docs.test.mjs passes, and a changelog.d/ fragment records the change and opt-out.
    check:
      command: grep -q "1.5.24" docs/PROVIDERS.md && grep -q "1.5.24" docs/BATCH.md && grep -q "1.5.24" docs/ROUTER-ADOPTING.md && grep -q "AGY_CLI_DISABLE_AUTO_UPDATE" docs/PM.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/pm.mjs
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: doc
      ref: docs/PROVIDERS.md
    - kind: doc
      ref: docs/PM.md
    - kind: doc
      ref: docs/BATCH.md
    - kind: doc
      ref: docs/ROUTER-ADOPTING.md
  outputs:
    - kind: path
      ref: ops/pm.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/agents.zsh
      ac:
        - AC1
    - kind: path
      ref: lib/antigravity-adapter.mjs
      ac:
        - AC2
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC3
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC3
  effects:
    writes:
      - ops/pm.mjs
      - ops/agents.zsh
      - lib/antigravity-adapter.mjs
      - docs/PROVIDERS.md
      - docs/PM.md
      - docs/BATCH.md
      - docs/ROUTER-ADOPTING.md
      - tests/pm-launch.test.mjs
      - tests/antigravity-adapter.test.mjs
      - tests/antigravity-plugin.test.mjs
      - tests/dispatch-headless.test.mjs
      - tests/helpers/practical-router.mjs
      - tests/router-grants.test.mjs
      - tests/router-practical.test.mjs
      - tests/tools.test.mjs
      - tests/fixtures/antigravity/agy-1-5-24-*
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
      - shell-zsh
      - macos-only
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Operator decision (2026-12-05): interactive agy and orbit pm --provider antigravity launches omit AGY_CLI_DISABLE_AUTO_UPDATE=true (unlike headless workers in lib/antigravity-adapter.mjs HOLD_RELEASE and _gemini_resume in ops/agents.zsh), allowing agy to silently auto-update from 1.5.23 to 1.5.24 underneath AGY_CHECKED.version.

1. Set AGY_CLI_DISABLE_AUTO_UPDATE to "true" by default (while preserving an explicit caller override such as AGY_CLI_DISABLE_AUTO_UPDATE=false in env) in both buildPmLaunch({ provider: "antigravity", ... }) in ops/pm.mjs and non-passthrough _agent_launch antigravity in ops/agents.zsh. Add failing-then-passing regression tests in tests/pm-launch.test.mjs and tests/antigravity-adapter.test.mjs.
2. Following CH-MX8HHOUV3L73 (be2e8c3), requalify agy 1.5.24 live under the configured Google subscription worker home through launchPlan and readOutcome (or verify non-network contract surfaces if no signed-in worker home or key is present in the environment), update AGY_CHECKED in lib/antigravity-adapter.mjs to version "1.5.24" (date "2026-12-05", workspace mode remaining refused), update version pins in Antigravity and Router tests, update docs/PROVIDERS.md, docs/PM.md, docs/BATCH.md, and docs/ROUTER-ADOPTING.md, and add a changelog.d/<task-id>.md fragment naming the change and how to opt out (AGY_CLI_DISABLE_AUTO_UPDATE=false).
