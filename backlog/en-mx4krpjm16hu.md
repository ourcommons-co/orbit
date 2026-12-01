---
id: EN-MX4KRPJM16HU
title: Add gemini-4-carbon-high, claude-sonnet-5-5 and gpt-6.2-astra to the harness roster and Router profiles
type: EN
status: TODO
owner: agent
stream: implement
points: 5
depends_on:
  - BF-MX4KRPE43MX2
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`chain/harnesses.mjs` `MODELS`, `templates/capabilities.yaml` `routes`, and `lib/router/profiles.mjs` (`PROFILES`, `nativeEfforts`, `RECOVERY`) include `gemini-4-carbon-high` (`carbon-sub-high`, `carbon-high`), `claude-sonnet-5-5[1m]` (`sonnet-medium`, `sonnet-high`), and `gpt-6.2-astra` (`astra-62-high`); `activationPreview` includes them when their providers are opted in, and pinned dispatch accepts `carbon-high` / `carbon-sub-high`."
    check:
      command: node --test tests/harnesses.test.mjs tests/backlog-spec.test.mjs tests/router-practical.test.mjs tests/router-grants.test.mjs tests/dispatch-headless.test.mjs tests/antigravity-adapter.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "`docs/PROVIDERS.md`, `docs/ROUTER.md`, and `docs/ROUTER-ADOPTING.md` list the three added models/profiles, and `changelog.d/` holds a fragment describing the added profiles and re-activation step."
    check:
      command: grep -q 'gemini-4-carbon-high' docs/PROVIDERS.md && grep -q 'gpt-6.2-astra' docs/ROUTER.md && grep -q 'claude-sonnet-5-5' docs/ROUTER.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, `zsh -n ops/agents.zsh` included; final-head `ci-ok` is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: chain/harnesses.mjs
    - kind: path
      ref: chain/prices.json
    - kind: path
      ref: templates/capabilities.yaml
    - kind: path
      ref: lib/router/profiles.mjs
    - kind: path
      ref: lib/router/activation.mjs
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: ops/router_dispatch_choice.mjs
    - kind: path
      ref: bin/orbit
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: lib/operator-help.mjs
    - kind: doc
      ref: docs/PROVIDERS.md
    - kind: doc
      ref: docs/ROUTER.md
    - kind: doc
      ref: docs/ROUTER-ADOPTING.md
  outputs:
    - kind: path
      ref: chain/harnesses.mjs
      ac:
        - AC1
    - kind: path
      ref: templates/capabilities.yaml
      ac:
        - AC1
    - kind: path
      ref: lib/router/profiles.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/activation.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/dispatch_headless.mjs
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
      - chain/harnesses.mjs
      - templates/capabilities.yaml
      - lib/router/profiles.mjs
      - lib/router/activation.mjs
      - ops/dispatch_headless.mjs
      - ops/router_dispatch_choice.mjs
      - bin/orbit
      - ops/agents.zsh
      - lib/operator-help.mjs
      - docs/PROVIDERS.md
      - docs/ROUTER.md
      - docs/ROUTER-ADOPTING.md
      - changelog.d/*.md
      - tests/harnesses.test.mjs
      - tests/backlog-spec.test.mjs
      - tests/router-practical.test.mjs
      - tests/router-grants.test.mjs
      - tests/dispatch-headless.test.mjs
      - tests/antigravity-adapter.test.mjs
      - tests/router-dispatch-choice.test.mjs
      - tests/operator-docs.test.mjs
      - tests/fixtures/antigravity/**
    changes:
      - cli-surface
      - ops-view
  capabilities:
    required:
      - node-tests
      - shell-zsh
      - macos-only
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Operator decision `3: add all 3` (2026-12-01). Three current frontier models from public coding benchmarks (`Terminal-Bench 4.1`, `Coding Agent Index v2.1`) and historical ledger records are missing from Orbit's Router profiles and harness roster:

1. **`gemini-4-carbon-high`** (`carbon-sub-high` on `google-sub` and `carbon-high` on `google`, effort `high`, already priced under `gemini-4-carbon` in `chain/prices.json`): add to `chain/harnesses.mjs` (`MODELS`), `templates/capabilities.yaml` (`routes`), `lib/router/profiles.mjs` (`PROFILES`, `RECOVERY`), `bin/orbit`, `ops/agents.zsh`, `ops/dispatch_headless.mjs`, `ops/router_dispatch_choice.mjs`, and `lib/operator-help.mjs`. Qualify the slug and add its trimmed fixture stream in `tests/fixtures/antigravity/`.
2. **`claude-sonnet-5-5[1m]`** (verify the exact model ID accepted by Claude Code CLI; priced at `$2/$10`, `$0.20` cache read in `chain/prices.json`): add `sonnet-medium` and `sonnet-high` profiles on `claude`/`anthropic` to `MODELS`, `templates/capabilities.yaml`, `PROFILES`, `nativeEfforts`, `RECOVERY`, and `trusted` (`consequence: 'high'`).
3. **`gpt-6.2-astra`**: add `astra-62-high` (`gpt-6.2-astra`, effort `high`, `codex`/`openai`) to `MODELS`, `templates/capabilities.yaml`, `PROFILES`, `RECOVERY`, and `trusted` (`consequence: 'high'`).

Keep existing `PREFERENCES` primary order governed by the follow-up benchmark task unless clearly non-regressing; ensure all 3 new models are selectable via pinned dispatch, activation preview, and the benchmark runner. Update `docs/PROVIDERS.md`, `docs/ROUTER.md`, `docs/ROUTER-ADOPTING.md`, and `changelog.d/`.
