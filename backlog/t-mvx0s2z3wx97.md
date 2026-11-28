---
id: T-MVX0S2Z3WX97
title: "Track model spend for OpenRouter (Beam, Jev) and Reflection in TOKENS"
type: EN
status: TODO
owner: operator
stream: needs_operator
kind: ops-view
points: 5
depends_on: [BF-MVWZRR37RAYF]
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: "ops/tokens.mjs gains a built-in `openrouter` provider (title `OpenRouter`), read only when `OPENROUTER_API_KEY` is set (its presence is checked; the key is sent only to openrouter.ai and never enters a cache, log or output). It reads `GET https://openrouter.ai/api/v1/key` and `GET https://openrouter.ai/api/v1/credits`, both with the bearer key. Windows: `key $` (`usage` of `limit`, pct from them, `resets_at` from `limit_reset` when set, no percentage when `limit` is null) and `credits $` (`total_usage` of `total_credits`). Plus `day`, `week` and `month` amounts from `usage_daily`, `usage_weekly` and `usage_monthly`, shown as amounts with no bar. The pane line under the windows reads `headroom $<min(limit_remaining, total_credits - total_usage)>`, so a $100 key limit on a $25 account reads its real ~$24. judge() counts the higher of the two percentages. A new named case in tests/ops-tokens.test.mjs drives it with an injected fetch over fixture bodies shaped like the real responses (fields listed in the summary) and asserts the windows, the headroom line and that the key appears nowhere in the returned provider or the cache file."
    check:
      command: "grep -q 'api/v1/credits' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: view-test
    text: "When `OPENROUTER_MANAGEMENT_KEY` is also set, the openrouter provider reads `GET https://openrouter.ai/api/v1/activity` (last 30 days, which needs a management key; an ordinary key gets 403) and adds one line of the top three models by spend (`models: reflection/beam-1.0-501b-a23b $<n> · <jev slug> $<n> · ...`), so Beam (BATCH and dispatch) and Jev (design-map rerank) are told apart. Without it, or on 403, the line reads `per-model spend needs OPENROUTER_MANAGEMENT_KEY`, dim. Account reads go through `~/.cache/orbit/tokens-openrouter.json` at most every 5 minutes. A failure keeps the last good reading with its age and a short note; with no reading the provider is `unavailable`, never $0. Named cases in tests/ops-tokens.test.mjs cover the activity line, the 403 hint, the cache interval and the retained reading."
    check:
      command: "grep -q 'api/v1/activity' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: view-test
    text: "A built-in `reflection` provider (title `Reflection (Mirror)`) reports what Orbit can read about Beam on Reflection's own route. Reflection exposes no usage endpoint to an API key: `/usage`, `/v1/usage` and `/openai/v1/usage` on api.reflection.ai all answered 404 on 2026-11-01. So the provider sums the per-request Usage records in Mirror's agent store (`~/.mirror/state.db`, `$MIRROR_STATE_DB`, read through lib/mirror-adapter.mjs's existing readers, never a second SQLite parser) over the last 5 hours and 7 days. It splits them by host (`reflection` vs `openrouter`, from the conversation's recorded host or model in `~/.mirror/cli.db`) and shows them as token counts against any `budgets.reflection` the machine file sets, as Claude Code's transcript counts are. A dim line names where spend is visible: `spend: platform.reflection.ai/analytics`. No Mirror store is `no data`, never 0. If the implementer finds a documented Reflection usage or billing endpoint, they read it instead and record the source in docs/OPS-MENU.md. A named case in tests/ops-tokens.test.mjs builds a fixture state.db/cli.db with sessions on both hosts and asserts the windows and the split."
    check:
      command: "grep -q 'platform.reflection.ai/analytics' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: view-test
    text: "A command provider in the machine file named `openrouter` or `reflection` replaces the built-in one of that name, so the documented `~/bin/openrouter-usage` example keeps working. With neither key nor Mirror store, the built-ins show one `not configured` line each and run no request. A named case in tests/ops-tokens.test.mjs covers the override and the unconfigured state; build() still renders every other provider when either built-in fails."
    check:
      command: "grep -q 'not configured' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: docs-updated
    text: "docs/OPS-MENU.md's TOKENS table gains OpenRouter and Reflection (Mirror) rows saying what each reads, the environment keys (`OPENROUTER_API_KEY`, optional `OPENROUTER_MANAGEMENT_KEY`), the cache intervals, the 'headroom' line, and that Reflection's spend is on platform.reflection.ai/analytics. Its \"Behaviour the tests pin\" list names the new cases. The section's title and the menu table's TOKENS line say model, GitHub and provider spend. CHANGELOG.md under [Unreleased] says the next `orbit update` adds both providers, which read only when their key or Mirror store is present; opt out by a command provider of the same name, or by leaving the key unset."
    check:
      command: "grep -q 'OPENROUTER_MANAGEMENT_KEY' docs/OPS-MENU.md && grep -q 'platform.reflection.ai/analytics' docs/OPS-MENU.md && grep -q 'OPENROUTER_MANAGEMENT_KEY' changelog.d/t-mvx0s2z3wx97.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes, zsh -n on any changed zsh file included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/tokens.mjs }
    - { kind: path, ref: ops/router-usage.mjs }
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: ops/tokens.mjs, ac: [AC1, AC2, AC3, AC4] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC5] }
  effects:
    writes: [ops/tokens.mjs, ops/router-usage.mjs, tests/ops-tokens.test.mjs, tests/router-usage.test.mjs, docs/OPS-MENU.md, docs/PROVIDERS.md, changelog.d/t-mvx0s2z3wx97.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
route: { class: product, detail: "premise: #1221 and #1229 put DeepSeek, Beam, Jev and the Router's paid budget in TOKENS; what is left is an OpenRouter account read and Beam usage from Mirror's store, and OpenRouter is no longer a default door. Narrow it to that or close it (review DO-MWXCHUS4B5SB, 2026-11-27)." }
---

## Review note (2026-11-27, checked at the head after #1584)

**Partly superseded: narrow it or close it, which is the operator's call.** The task is routed to them with this
evidence; its status is unchanged. A spec block was added for the narrowed scope, and one check fixed.

**Landed since this was written:** #1221 (DeepSeek, Beam and Jev usage in TOKENS and HOME) and #1229 (bars for
providers billed by credit, and Jev usage metering). TOKENS now has four built-in rows from ops/router-usage.mjs:
DeepSeek credit, Beam's daily tokens from the Router's receipts, Jev from a local meter, and the Router's paid
budget. They are documented in docs/OPS-MENU.md and tested in tests/router-usage.test.mjs. The amendment of
2026-11-09 below (DeepSeek and Jev costs) is largely delivered by them; whether failed attempts are counted was
not verified.

**Not done:** no read of an OpenRouter account anywhere, and Mirror's own store is not read (the code says so).

**The premise has drifted.** Jev's default door is now direct, and Mirror defaults to Reflection, so OpenRouter
spend arises only where a project chooses that door or a plan names its Beam model. And AC3's names collide with
what shipped: the built-in row is `beam`, titled "Beam", and its limit is an account setting, not a budget.

If it is kept, the scope left is the OpenRouter account read and Beam usage from Mirror's store, and AC1 to AC4
want rewriting to it: each is one fixed string in ops/tokens.mjs plus the whole existing test file, and AC4's
"not configured" would pass on a comment. They fail today. AC5 asked for a line under Unreleased in CHANGELOG.md,
which CI refuses in a pull request; it now asks for the fragment changelog.d/t-mvx0s2z3wx97.md. Tests inject the
fetch, so the work needs no credential. It writes ops/router-usage.mjs, which falls under `ops/router*.mjs` on the
Router's high severity list: `consequence: high`.

Orbit now launches models beyond Claude Code and Codex: Reflection's Beam through Mirror (Reflection's own
route by default, `REFLECTION_API_KEY`; OpenRouter's `reflection/beam-1.0-501b-a23b` when a plan names it) and
Jev 1.14 through OpenRouter for the design map's reranked searches (docs/DESIGN-MAP.md). The Ops TOKENS pane
(ops/tokens.mjs) shows none of their spend or headroom. docs/PROVIDERS.md says Mirror's dollars are "capped at the
hosted provider, unknown to Orbit". The operator wants every model the Orbit harness drives tracked in one
place, as Claude Code and Codex already are.

Verified on 2026-11-01 with the operator's keys (values never printed). OpenRouter `GET /api/v1/key` answers an
ordinary key with `limit`, `limit_remaining`, `limit_reset`, `usage`, `usage_daily`, `usage_weekly`,
`usage_monthly`, the `byok_*` equivalents and a `budgets`/`effective_budget` list. `GET /api/v1/credits` answers
`total_credits` and `total_usage`; at the time the key's limit was $100 but the account held $25 in credits, so
the key limit alone overstates headroom. `GET /api/v1/activity` answered 403 to the ordinary key: per-model spend
needs a management key. Reflection's API key reaches `https://api.reflection.ai/openai/v1/models` (200), but the
usage paths tried there answered 404. The operator reads Reflection spend on platform.reflection.ai/analytics.
Mirror records per-request Usage in `~/.mirror/state.db`, which `lib/mirror-adapter.mjs` already reads per
session for BATCH's `agent-usage` events (chain/mirror.mjs `mirrorSessionUsage`).

Operator decision (2026-11-01): split from BF-MVWZRR37RAYF into this task, minted in the same PR.

Agent decisions (2026-11-01, mint): depends on BF-MVWZRR37RAYF because both reshape ops/tokens.mjs's providers,
renderPane and their tests. That task adds the per-window `source`/`as_of` this one reuses, and dispatching both at
once would conflict. The operator asked to consider OpenRouter's observability page and other observability tools.
Those export per-request traces to a destination configured at OpenRouter (for example a Langfuse or OTLP
endpoint). That answers "what did this request do" and is not a headroom or spend reading Orbit can poll, so it
is left out here; the key and activity APIs answer the spend question. Reflection reads come from Mirror's local
store until a Reflection usage API is documented, which is why AC3 lets the implementer switch to one if found.

## Tests to write with it

- tests/ops-tokens.test.mjs: the openrouter reader takes an injected `fetch` (no network in tests), over fixture
  bodies for /key, /credits and /activity (200 and 403), plus a cache file in the temporary HOME. The reflection
  reader reads fixture SQLite stores built the way the existing Mirror usage tests build them (search
  tests/ for `readSessionUsageSync` fixtures and reuse that helper). Then the cases named in AC1–AC4, and a case
  asserting neither key value appears in `--json` output or any cache file.

## Practical-routing amendment (2026-11-09)

Retain spend reporting ownership and add direct DeepSeek plus TypeSafe/Jev classification costs, including failed attempts. Budget reservation/enforcement belongs to T-MW8JQ9MQL0XF; unknown costs remain unknown.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.
