---
id: EN-MX4KRPJM16HU
title: Add gemini-4-carbon-high, claude-sonnet-5-5 and gpt-6.2-astra to the harness roster and Router profiles
type: EN
status: DONE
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
    done: true
    covers: behaviour-test
    text: "`chain/harnesses.mjs` `MODELS`, `templates/capabilities.yaml` `routes`, and `lib/router/profiles.mjs` (`PROFILES`, `nativeEfforts`, `RECOVERY`) include `gemini-4-carbon-high` (`carbon-sub-high`, `carbon-high`), `claude-sonnet-5-5[1m]` (`sonnet-medium`, `sonnet-high`), and `gpt-6.2-astra` (`astra-62-high`); `activationPreview` includes them when their providers are opted in, and pinned dispatch accepts `carbon-high` / `carbon-sub-high`."
    check:
      command: node --test tests/harnesses.test.mjs tests/backlog-spec.test.mjs tests/router-practical.test.mjs tests/router-grants.test.mjs tests/dispatch-headless.test.mjs tests/antigravity-adapter.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.845893, session: bca0334c-19a3-4e9a-a5af-cdd408e7761d, usage: { input: 172, cache_creation: 188536, cache_read: 11805985, output: 48786 }, context_pct: 20.3 }
---

Operator decision `3: add all 3` (2026-12-01). Three current frontier models from public coding benchmarks (`Terminal-Bench 4.1`, `Coding Agent Index v2.1`) and historical ledger records are missing from Orbit's Router profiles and harness roster:

1. **`gemini-4-carbon-high`** (`carbon-sub-high` on `google-sub` and `carbon-high` on `google`, effort `high`, already priced under `gemini-4-carbon` in `chain/prices.json`): add to `chain/harnesses.mjs` (`MODELS`), `templates/capabilities.yaml` (`routes`), `lib/router/profiles.mjs` (`PROFILES`, `RECOVERY`), `bin/orbit`, `ops/agents.zsh`, `ops/dispatch_headless.mjs`, `ops/router_dispatch_choice.mjs`, and `lib/operator-help.mjs`. Qualify the slug and add its trimmed fixture stream in `tests/fixtures/antigravity/`.
2. **`claude-sonnet-5-5[1m]`** (verify the exact model ID accepted by Claude Code CLI; priced at `$2/$10`, `$0.20` cache read in `chain/prices.json`): add `sonnet-medium` and `sonnet-high` profiles on `claude`/`anthropic` to `MODELS`, `templates/capabilities.yaml`, `PROFILES`, `nativeEfforts`, `RECOVERY`, and `trusted` (`consequence: 'high'`).
3. **`gpt-6.2-astra`**: add `astra-62-high` (`gpt-6.2-astra`, effort `high`, `codex`/`openai`) to `MODELS`, `templates/capabilities.yaml`, `PROFILES`, `RECOVERY`, and `trusted` (`consequence: 'high'`).

Keep existing `PREFERENCES` primary order governed by the follow-up benchmark task unless clearly non-regressing; ensure all 3 new models are selectable via pinned dispatch, activation preview, and the benchmark runner. Update `docs/PROVIDERS.md`, `docs/ROUTER.md`, `docs/ROUTER-ADOPTING.md`, and `changelog.d/`.

## Agent decisions

- Agent decision (2026-12-02, yolo): `PREFERENCES` is unchanged; the five new profiles rank in no class until the benchmark (EN-MX4KRPQ1Q1OJ) places them, and run when pinned, as a recovery successor or by profile id. Why: the task keeps the primary order with the benchmark, and a tail entry still changes the subscription-preferred pick in edge cases, so it is not clearly non-regressing. Alternatives: append each to the tail of its tier (rejected: under `prefer_subscription` a tail Claude profile outranks paid Gemini when the earlier subscription profiles are unavailable); rank them now from public benchmarks (rejected: that is the follow-up task's decision).
- Agent decision (2026-12-02, yolo): recovery ladders `sonnet-medium` → `opus-high`, `astra-high` (as `fable-medium`); `sonnet-high` → `neon-sub-xhigh`, `astra-high`, `opus-high`; `astra-62-high` → `opus-high`, `neon-sub-xhigh` (as `astra-high`); both Carbon high profiles → the Gemini ladder. Why: follows decision 2A (a trusted frontier profile leaves its vendor first) and reuses the ladders of each model's nearest peer. Alternatives: `sonnet-high` → `opus-high` first (rejected: same vendor first, against decision 2A); no ladders (rejected: every profile needs one, and the AC names `RECOVERY`).
- Agent decision (2026-12-02, yolo): pinned dispatch covers `carbon-high` and `carbon-sub-high` only; the Sonnet and astra-62 profiles are not added as `--profile` pins for `--provider claude|codex`. Why: AC1 names only the Carbon pins, and `--profile` on Codex is DeepSeek's worker-home path; a Claude/Codex profile pin is a new dispatch surface. Alternatives: add a Claude and Codex profile pin (rejected: new CLI surface beyond AC1); route Sonnet through the DeepSeek pin path (rejected: that path checks a DeepSeek home and bound).
- Agent decision (2026-12-02, yolo): the BACKLOG Gemini chooser's automatic order (`GEMINI_CHOOSER_ORDER`) is unchanged; the profile picker lists both Carbon high profiles. Why: keeps what the chooser picks by default while making the profiles selectable. Alternatives: insert Carbon high ahead of Carbon medium (rejected: changes the default pick without benchmark evidence); leave them out of the picker (rejected: not selectable).
- Agent decision (2026-12-02, yolo): new profiles sit beside their siblings in `PROFILES` (Sonnet after Opus, astra-62 after astra, Carbon high after Carbon medium), and `ops/agents.zsh` is unchanged. Why: the first trusted incumbent in candidate order stays `fable-medium`, and the shell delegates the profile check to `ops/dispatch_headless.mjs profile-ready`. Alternatives: append at the end of `PROFILES` (rejected: splits the provider groups for no behavioural gain); duplicate the profile list in agents.zsh (rejected: a second copy to keep in step).
- Agent decision (2026-12-02, yolo): the pinned activation record fixture (tests/fixtures/router-activation-record-04ca2f4f.json) was regenerated; its diff is additions only (the five profiles' grants, ladders and trust). Why: as BF-MX4KRPE43MX2 did for its ladders, the record a fully opted-in activation writes now holds the new profiles. Alternatives: filter the new profiles out in the test (rejected: hides the change the record carries); a second fixture (rejected: duplicates 1,000 lines for one addition).
