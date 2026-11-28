---
id: BF-MUW2X8XJZ6GA
title: Count Codex credits in TOKENS, so a full plan window on credits is not shown as stopped
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: >-
      Given a Codex rollout whose newest token_count event has `primary.used_percent: 100` and
      `credits: { has_credits: true, unlimited: false, balance: "26984.22" }` with `rate_limit_reached_type: null`,
      codexLimits() returns the 7d window at 100% and a `credits` field (balance as a number, has_credits,
      unlimited), and judge() rates Codex `warn`, not `stop`: Codex keeps running on credits. The fixture is its own
      named test in tests/ops-tokens.test.mjs, and fails on the code before the fix.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC2
    covers: regression-test
    text: >-
      Codex is rated `stop` only when it is actually stopped: a window at or over the stop threshold and either
      `has_credits: false`, a non-null `rate_limit_reached_type`, or a non-null `spend_control_reached`. An event
      with no `credits` field at all (older Codex) is judged on its windows alone, as today. Tests cover each case.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      renderPane shows the credits under Codex's windows (e.g. "credits     27.0K left", or "unlimited") and, when
      the plan window is full but credits remain, the provider line says "on credits" in amber instead of a red
      "100%". The menu row's text (tokens.row, written by --row-file) says "codex on credits" in that case, not
      "codex 100%". Tests match both with ANSI stripped.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC4
    text: >-
      docs/OPS-MENU.md's TOKENS section says Codex's credits are read from the same event, and when Codex is
      rated amber (on credits) versus red (stopped).
    check: { command: "grep -qi 'credits' docs/OPS-MENU.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

TOKENS shows Codex red at "100%" (menu row "TOKENS · codex 100%") while Codex still works (operator's screenshot,
2026-10-06). codexLimits() (ops/tokens.mjs) reads only `rate_limits.primary` and `.secondary` from the newest
`token_count` event. The same event also carries `credits` ({ has_credits, unlimited, balance }),
`rate_limit_reached_type` and `spend_control_reached`. On a plan with credits, Codex carries on against the credit
balance once the plan window is full. So a full window with credits left means "on credits", not "stopped", and
TOKENS currently tells the operator to stop agent work that would run.

The reading itself is right, and so is "as of <time>" (Codex only records limits while a session runs). The fix
is to read the credits and judge Codex on them, not to change where the reading comes from.

Related: EN-MUW2X90TLNW4 reworks the TOKENS preview's layout and depends on this task, so the credits line is laid
out with the rest.
