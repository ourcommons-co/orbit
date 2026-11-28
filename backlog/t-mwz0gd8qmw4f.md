---
id: T-MWZ0GD8QMW4F
title: A native Router child routed to a Fable profile always comes back mismatch, because the Agent tool's fable alias now runs claude-fable-5-2
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A native child whose recorded choice is a Fable profile (`fable-low` or `fable-medium`) runs on the model its receipt expects, or is refused before it launches: it never completes with `observation: mismatch` because the Agent tool's `fable` alias resolved to another Fable release than the profile names. The case 'a Fable child runs the Fable release its profile names, or is refused' in tests/router-child-guard.test.mjs holds it, over a transcript whose API request records claude-fable-5-2 for a profile naming claude-fable-5-1[1m]."
    check:
      command: "grep -q 'a Fable child runs the Fable release its profile names, or is refused' tests/router-child-guard.test.mjs && node --test tests/router-child-guard.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/delegation-guard.mjs }
    - { kind: path, ref: lib/router/profiles.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
  outputs:
    - { kind: interface, ref: "the model a native child's Agent call names", ac: [AC1] }
  effects:
    writes: [lib/router/delegation-guard.mjs, lib/router/profiles.mjs, tests/router-child-guard.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
consequence: medium
complexity: moderate
---

## What is wrong

Found by EN-MWYU6DZ9IKXZ's live probe (2026-11-28, Claude Code 2.1.326, job `326de907`). The Router chose
`fable-medium` (`claude-fable-5-1[1m]`, effort medium) for a read-only native child. The guard rewrote the Agent call
to the family alias (`agentAlias` in lib/router/delegation-guard.mjs: `model: 'fable'`), and Claude Code ran the child
on `claude-fable-5-2`. `observedClaude` read `claude-fable-5-2` from the child's API request, the receipt said
`mismatch`, and `finishChild` held the parent (`status: held`), so the session could start no further child. The
child's independent check had passed (`provisionally-accepted`).

The Agent tool takes a family alias, not a roster id, so the alias follows Claude Code's newest release in a family
while the profile pins one. Every native Fable child, interactive or background, now ends in a held parent.

## Hypothesis

The alias resolves to the newest Fable release, not the one the profile names. Confirm by reading the API request in
any native child transcript since Fable 5.2 shipped; refute if a profile naming 5-2 also mismatches.

## How

Either make the profile and the alias agree (requalify the Fable profiles on the release the alias runs, which is a
policy and activation change for the operator), or have the guard refuse a native child whose alias cannot name its
profile's exact release, so the Router picks a managed child or another profile instead. Decide which, record it, and
keep `observedClaude`'s mismatch rule: a receipt must never pass a model it did not ask for.

## Tests that prove it

- tests/router-child-guard.test.mjs, 'a Fable child runs the Fable release its profile names, or is refused': the
  native lifecycle over a transcript recording `claude-fable-5-2` for a `claude-fable-5-1[1m]` decision, before and after.
- A failure mode: an alias that resolves to an unknown release holds, rather than passes.
