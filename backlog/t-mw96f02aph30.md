---
id: T-MW96F02APH30
title: Show DeepSeek Beam and Jev usage in TOKENS and HOME
type: EN
kind: ops-view
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-09
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: DeepSeek credit and Beam/Jev local receipts appear in TOKENS and HOME; unknown account usage stays unknown and shared budget bars retain unresolved exposure across midnight.
    check:
      command: node --test tests/router-usage.test.mjs tests/ops-home.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: TOKENS documentation describes source scope, freshness, unknown values and disabling account reads.
    check:
      command: grep -q 'Routing provider usage' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: Final-head required ci-ok passes with head SHA and run ID recorded in the PR body; local suite-green remains pending.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1be4f-74a7-7781-9eb1-8e2e759afd1a, usage: { input: 947358, cache_read: 97861248, output: 209298 }, context_pct: 31.9 }
---

The Ops usage view omitted the practical router providers. Add read-only credit and receipt summaries to the existing view without inventing provider-wide percentages from local usage.

Agent decision (2026-11-09, yolo): Show DeepSeek live credit, Beam/Jev local receipt summaries and shared router-budget bars. Why: only measured values have valid denominators. Alternatives: treat approved spending preferences as provider caps (rejected: they are not enforced account limits); hide providers without account-wide telemetry (rejected: conceals unknown usage).

Tests that prove it: `tests/router-usage.test.mjs` covers concurrent and failed balance reads, credential changes, absent/corrupt ledgers and unresolved reservations; `tests/ops-home.test.mjs` covers visible non-percentage rows; existing TOKENS regressions cover legacy providers.
