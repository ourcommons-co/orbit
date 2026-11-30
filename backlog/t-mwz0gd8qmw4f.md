---
id: T-MWZ0GD8QMW4F
title: A native Router child routed to a Fable profile always comes back mismatch, because the Agent tool's fable alias now runs claude-fable-5-2
status: DONE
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
    done: true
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
    writes: [lib/router/delegation-guard.mjs, lib/router/profiles.mjs, lib/router/children.mjs, tests/router-child-guard.test.mjs, tests/router-delegation-guard.test.mjs, docs/ROUTER.md, changelog.d/t-mwz0gd8qmw4f.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
consequence: medium
complexity: moderate
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22c9e-dd11-7e71-b27d-18cd30a844f4, usage: { input: 72040, cache_read: 884096, output: 3355 }, context_pct: 17.6 }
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

## Agent decisions

Agent decision (2026-11-30, yolo): refuse native Fable delegation before launch and release its unused reservation, preserving pinned profiles and strict receipts. Why: the family alias cannot select the qualified 5.1 release, and a refused child must leave capacity for a managed child. Alternatives: requalify and activate Fable 5.2 (rejected: changes operator policy and requires live qualification); accept any Fable family observation (rejected: would confirm a model the receipt did not request).

## Reproduction and root cause

Before runtime changes, on parent 825393d427b264eef5012590e13da2d66d2521ac, ran `node --test --test-name-pattern='a Fable child runs' tests/router-child-guard.test.mjs`: exit 1, actual `mismatch`, expected `confirmed`. The native lifecycle consumed a transcript API request naming `claude-fable-5-2` while the recorded profile named `claude-fable-5-1[1m]`.

Root-cause hypothesis before the fix: `lib/router/delegation-guard.mjs:24` selects an alias by family substring, and lines 50–60 start the recorded child then rewrite its pinned model to that moving alias. `lib/router/profiles.mjs:11–12` pin Fable 5.1. This is confirmed if the guard permits the 5.1 choice and its 5.2 API request yields a mismatch despite passing independent acceptance; it is refuted if that same transcript confirms the pinned 5.1 choice. The failing regression confirms it. `observedClaude` and `launchReceipt` correctly preserve the release difference; they must remain strict.

## Fix and sibling search

`agentAlias` now lives with the profile boundary and grants no native Fable alias, including unqualified newer releases. `nativeChild` checks it before `beginChild`, marks only an unused reservation held and settles it at zero, leaving the parent active and able to request a managed child under a fresh key. Already running children keep their reservation and are still subject to strict native receipt checks. No profile model, activation policy or receipt comparator changes.

Sibling search: the guard's non-child-routing assignment rewrite also used the same Fable alias; it now shares the refusal, covered by tests/router-delegation-guard.test.mjs. No other alias conversion caller exists (`rg -n 'agentAlias|fable.*alias|alias.*fable' lib tests ops/router.mjs`). No separate found work was needed. Sonnet, Haiku and Opus retain their existing routes; unknown observed releases continue to mismatch and hold.

The durable invariant is covered by regressions: both pinned Fable profiles are refused in interactive and daemon-hosted sessions, a managed request can follow, and a pre-existing Fable child observed on an unknown release holds even with passing independent acceptance. Documentation and the update fragment explain the managed-child alternative.

## Continuation verification

The 2026-12-01 continuation confirmed the worktree lock belongs to its live Codex session, preserved the earlier changes, and rebased cleanly onto origin/main at 79e0a84. The prior ownership blockage no longer applies.

`node --test tests/router-child-guard.test.mjs tests/router-delegation-guard.test.mjs` passed all 23 tests after the rebase. AC1 is marked locally; AC2 remains unmarked and its `npm test` check unchanged. Closure is proposed conditional on the final pull-request head's required `ci-ok` passing and the pull request merging; the full suite is discharged through CI.
