---
id: CH-MX8HHOUV3L73
title: Requalify the Antigravity adapter on agy 1.5.23 for full-access Gemini profiles
type: CH
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - T-MW30UA9DTRKH
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: AGY_CHECKED.version in lib/antigravity-adapter.mjs is 1.5.23 with every AGY_CHECKED.facts entry observed (workspace mode remaining refused), and all Antigravity adapter, plugin, tools, and Router build-pin tests pass against 1.5.23.
    check:
      command: "node -e \"import('./lib/antigravity-adapter.mjs').then(m => process.exit(m.AGY_CHECKED.version === '1.5.23' && Object.values(m.AGY_CHECKED.facts).every(v => v === 'observed') ? 0 : 1))\" && node --test tests/antigravity-adapter.test.mjs tests/antigravity-plugin.test.mjs tests/dispatch-headless.test.mjs tests/router-grants.test.mjs tests/router-practical.test.mjs tests/tools.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/PROVIDERS.md, docs/BATCH.md, and docs/ROUTER-ADOPTING.md update the checked Antigravity CLI version to 1.5.23 (preserving historical dated run notes where they cite 1.5.17/1.5.18/1.5.20), tests/operator-docs.test.mjs passes, and a changelog.d/ fragment records the agy 1.5.23 check.
    check:
      command: grep -q "1.5.23" docs/PROVIDERS.md && grep -q "1.5.23" docs/BATCH.md && grep -q "1.5.23" docs/ROUTER-ADOPTING.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: lib/antigravity-adapter.mjs
    - kind: doc
      ref: docs/PROVIDERS.md
      from: T-MW30UA9DTRKH
    - kind: doc
      ref: docs/BATCH.md
    - kind: doc
      ref: docs/ROUTER-ADOPTING.md
  outputs:
    - kind: path
      ref: lib/antigravity-adapter.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC2
    - kind: doc
      ref: docs/BATCH.md
      ac:
        - AC2
    - kind: doc
      ref: docs/ROUTER-ADOPTING.md
      ac:
        - AC2
  effects:
    writes:
      - lib/antigravity-adapter.mjs
      - docs/PROVIDERS.md
      - docs/BATCH.md
      - docs/ROUTER-ADOPTING.md
      - tests/antigravity-adapter.test.mjs
      - tests/antigravity-plugin.test.mjs
      - tests/dispatch-headless.test.mjs
      - tests/helpers/practical-router.mjs
      - tests/router-grants.test.mjs
      - tests/router-practical.test.mjs
      - tests/tools.test.mjs
      - tests/fixtures/antigravity/agy-1-5-23-*
      - changelog.d/*.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.191293, session: c1e7ecea-1daf-4ca4-b83e-3ae9a3dcff89, usage: { input: 184, cache_creation: 193700, cache_read: 12937686, output: 52671 }, context_pct: 20.8 }
---

Operator decision (2026-12-04): after `orbit update` upgraded `agy` from 1.5.20 to 1.5.23, `orbit router activate` warns that `agy 1.5.23` is not the checked release (`1.5.20` in `lib/antigravity-adapter.mjs` `AGY_CHECKED.version`), leaving Gemini profiles (`hydrogen`, `carbon`, `neon`) unready until 1.5.23 is checked. Workspace-write confinement stays refused per the closed negative result in `T-MWWVV68MWYOZ`.

Following the `1.5.18 -> 1.5.20` precedent (`222dc20b`, `T-MWXIG6T3TR3C`), verify `agy 1.5.23` live under a scratch worker home (or subscription worker home where configured; if no Google credential is available in the headless sandbox, verify non-network contract surfaces `--version`, flag surface `--help`, PreToolUse `.codex` hook refusal, and soft-denial behavior that require no paid call, or route cleanly if a live turn is required and credentials are absent), update `AGY_CHECKED` in `lib/antigravity-adapter.mjs` (`version: "1.5.23"`, `date`), update version pins in the Antigravity/Router tests (`tests/antigravity-adapter.test.mjs`, `tests/antigravity-plugin.test.mjs`, `tests/dispatch-headless.test.mjs`, `tests/helpers/practical-router.mjs`, `tests/router-grants.test.mjs`, `tests/router-practical.test.mjs`, `tests/tools.test.mjs`), update `docs/PROVIDERS.md`, `docs/BATCH.md`, and `docs/ROUTER-ADOPTING.md`, and add a `changelog.d/` fragment.

- Agent decision (2026-12-04, yolo): requalified live under the configured Google subscription worker home, with every turn through `launchPlan` and `readOutcome`, and the API-key paths checked with no paid call (missing key, a rejected key). Why: the brief allows the subscription home where configured, it was signed in, and no Gemini API key was in the environment. Alternatives: only the non-network surfaces (rejected: a signed-in home was there, and a live turn is stronger evidence); route for a key (rejected: the subscription turns covered every fact but the $0-prepay 402, which no funded balance can repeat).
- Agent decision (2026-12-04, yolo): left the PROVIDERS.md rows for the PM front door, pack delivery and inbox delivery at `agy 1.5.20`. Why: this check did not exercise them, and the table's rule is that a row checked against an older version says so. Alternatives: bump them too (rejected: a claim with no evidence behind it); recheck them here (rejected: interactive sessions, outside a headless run).
- Agent decision (2026-12-04, yolo): minted T-MX8KOOASR9TZ for the subscription account's `auto` mode under the interactive no-yolo launches, instead of changing those launches here. Why: the flags of ops/pm.mjs and ops/agents.zsh are outside this task's writes, and which `--mode` keeps prompts for edits needs its own live interactive check. Alternatives: pass `--mode accept-edits` now (rejected: it may approve edits without asking); only document it (rejected: the gap would go untracked).
- Agent decision (2026-12-04, yolo): for the `.codex` control turns, registered Orbit's Antigravity plugin in the subscription worker home's `.gemini/config/plugins.json`, through `launchPlan`'s `runDir` path, then removed the file, which had been absent. Why: a dispatch writes the same entry, and the plugin is what enforces those controls. Alternatives: a scratch home (rejected: it has no sign-in); `--settings` (rejected: unchecked whether it registers plugins, and dispatch uses plugins.json).
