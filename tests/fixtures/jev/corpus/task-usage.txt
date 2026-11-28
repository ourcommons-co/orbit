---
id: EN-MUW7DO14XE9G
title: Record each unit's tokens and cost in the run log
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      `orbit chain usage --session <id> [--json]` (chain/usage.mjs, beside context-pct.mjs and finding the
      transcript the same way) prints the session's cumulative usage so far: `tokens` with `input`,
      `cache_creation`, `cache_read` and `output` (each assistant message's usage counted once by message id, as
      ops/tokens.mjs does), the `model` of the last assistant message, and `cost_usd`, computed from a price table
      in chain/prices.json keyed by model id prefix with the input, cache-write, cache-read and output rates; a
      model the table lacks gives `cost_usd: null` and the tokens still. With `--log <agent log>` it also reports
      `throttled`, the count of rate-limit retry lines the installed CLI writes to that log (a pinned pattern with
      its fixture line), so a unit's 429 exposure is recorded beside its cost. tests/chain-usage.test.mjs covers a
      fixture transcript with cache fields, a resumed transcript that repeats message ids, an unknown model, and
      a log with two retry lines.
    check: { command: node --test tests/chain-usage.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      The run-log contract (`EVENTS` in chain/run.mjs) gives `unit-end` three optional fields, `usage` (the four
      token counts, non-negative integers, the session's cumulative figure at that moment), `cost_usd` (number
      or null) and `throttled` (a non-negative integer), and `summary` the totals: `usage` summed over sessions from each session's last `unit-end`, and
      `cost_usd` likewise (null when any session's figure is null). `run.mjs status` prints the cost so far when it
      is known. A `unit-end` without the fields is still valid, so an older agent passes. tests/run.test.mjs covers
      validation of both shapes, the summary sums over two sessions, and status's line.
    check: { command: node --test tests/run.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      chain/briefs/AGENT.md step 7 tells the agent to run `orbit chain usage --session $CHAIN_SESSION_ID --json`
      and pass its `tokens` and `cost_usd` into `unit-end` as `usage` and `cost_usd` (additively: the brief still
      works for an agent that omits them). docs/BATCH.md sections 8.2 and 9 list the fields and the command, and
      say the per-unit figure is the difference between a session's consecutive `unit-end` lines.
      tests/batch-briefs.test.mjs pins the brief's line.
    check: { command: "grep -q 'cost_usd' docs/BATCH.md && grep -q 'orbit chain usage' chain/briefs/AGENT.md", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

The run log records `budget_usd` on `agent-launched` (the cap) and never what a unit actually cost or how many
tokens it used. Estimation has no feedback data: the program layer (AR-MUW7E24G3OEG) wants to compare a task's
points and predicted surfaces with its actual cost, enforce a program-wide budget, and measure prompt-cache hit
rates per launch (RS-MUW7E1HTO828's measurement plan needs `cache_read` and `cache_creation` per unit).

The figures are already on disk: the agent's own transcript carries every assistant message's `usage`, with
`cache_creation_input_tokens` and `cache_read_input_tokens`, and chain/context-pct.mjs and ops/tokens.mjs already
read those files. This task puts a cumulative reading on `unit-end` through the agent (it is the only writer at that
point and already measures its context there), sums it in `summary`, and keeps the price table small and explicit
(a JSON file, null for an unknown model, never a guess). A cost figure from a price table is an estimate; say so in
the docs. Keep Orbit general: no plan, project or operator detail in the price table.
