---
id: T-MW9YZCCWW2NW
title: "LIMITS: bars for API-credit providers and Jev usage metering"
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
type: EN
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The machine file's optional `accounts` block (deepseek.budget_usd, typesafe.usd/resets_day, reflection.tokens) is validated; each stated limit draws that provider's bar in TOKENS and HOME LIMITS (DeepSeek balance against budget, Jev metered month against allowance, Beam UTC-day receipt tokens against daily allowance). Without one, or with a stale or unreadable reading, the row stays words and no denominator is invented."
    check:
      command: "node --test tests/router-usage.test.mjs tests/ops-tokens.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Every TypeSafe System One response's billed usage.input_tokens is counted on a machine-wide monthly meter (advice, gates check, design-map reranker); routing advice settles its paid reservation at the measured cost and keeps it reserved only when the response reports no usage."
    check:
      command: "node --test tests/jev-meter.test.mjs tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "HOME LIMITS draws one row per router provider: the router's bars carry its spend and usage-unknown count with no repeated text row, and router providers show their at-limit outcome (then subscriptions; Jev then credits)."
    check:
      command: "node --test tests/router-usage.test.mjs tests/for-you.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md (TOKENS providers table and machine file), docs/ROUTER.md and a changelog.d fragment describe the accounts block, the Jev meter and what each bar measures."
    check:
      command: "node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, including scan and static safety."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 8.255117, session: ced6fcf1-b5ab-485b-bd26-fcffe7fe02b2, usage: { input: 318, cache_creation: 205133, cache_read: 25607007, output: 74569 }, context_pct: 23.6 }
---

HOME's LIMITS block drew bars for plan providers (codex, claude, Actions) but the router-era API-credit providers as
loose text: DeepSeek's credit, `beam no local router usage recorded`, `jev $0.00 settled · $0.003 reserved · 1 usage
unknown`, and a duplicate `router` text row under the router's own bars. None of these providers reports an allowance
Orbit can read as a denominator (DeepSeek: balance only; TypeSafe: no usage or balance endpoint, but each response
carries `usage.input_tokens`; Reflection: daily allowance only in response headers Mirror sees). Jev's advice
reservation was settled with `null`, so it stayed "usage unknown" forever, and gates and reranker Jev calls never
reached any ledger.

Tests that prove it: `tests/router-usage.test.mjs` (stated/unstated/stale DeepSeek bar, Jev month and reset day,
Beam UTC day, HOME render with one router row), `tests/ops-tokens.test.mjs` (accounts validation, at-limit text),
`tests/jev-meter.test.mjs` (meter months, damaged file, door filter, client usage hook),
`tests/router-practical.test.mjs` (advice settles at measured cost; no usage stays reserved).

Operator follow-up: set `accounts` in `~/.config/orbit/tokens.json` from the provider billing pages (TypeSafe
Settings → Billing; platform.reflection.ai/billing; DeepSeek top-up amount). TypeSafe's public help says "We don't
offer free or trial credits", so the monthly allowance the operator recalls is an account term to confirm there. The
existing 2026-11-09 advice reservation can be reconciled with `orbit router usage settle`.

## Agent decisions

Agent decision (2026-11-10, yolo): bars draw only from limits the operator states in the machine file's `accounts` block or the provider reports, never a high-water mark of past balances. Why: router-usage's existing contract and tests forbid an invented denominator, and a stated limit is easy to change or remove. Alternatives: infer DeepSeek's denominator from the highest balance since the last top-up (rejected: a guess presented as a limit, contradicts the existing contract); read Reflection's remaining-tokens headers through a probe request (rejected: spends allowance to measure it, and Mirror owns that traffic).

Agent decision (2026-11-10, yolo): meter Jev at the System One client through an onUsage hook rather than per caller. Why: one place covers advice, gates and the reranker, and a meter failure never fails the caller. Alternatives: record only routing advice (rejected: gates and reranker are most Jev traffic); put every Jev call through the paid ledger as reservations (rejected: those callers have no reservation lifecycle, and the ledger's ceiling would start holding gates).

Agent decision (2026-11-10, yolo): create the missing `ready-to-land` label, apply it to PR #1229 with the head pinned, and leave starting `orbit land` to the operator. Why: the rule-bypass guard directs "apply ready-to-land and pin the head", the label is trivially removable, and docs/LAND.md says nothing starts the lander for you. Alternatives: start `orbit land` from this session (rejected: the lander is the operator's single long-running writer with a repository lease); leave the PR unlabelled and wait (rejected: the guard's own instruction is to label, and an unlabelled PR is invisible to the lander).

## Evidence

- PR #1229 head 1daa9935: `ci-ok` success, run 42736988628 (pre-screen).
- Landed by the lander as batch b-9d93a9bcf937, merge commit 071b1defc48b9eedf8b803fb0a511702d770d440 at 2026-11-10T02:32:26Z; the batch's full suite, run 42740120370, succeeded (AC5).
