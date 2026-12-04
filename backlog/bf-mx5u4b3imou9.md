---
id: BF-MX5U4B3IMOU9
title: Pass over a Gemini profile whose Antigravity build is unqualified instead of running fixed
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a current activation whose recorded `antigravity` build is not `AGY_CHECKED.version` and yolo on, a headless launch of complex work whose ladder is led by `neon-sub-xhigh` routes to the next eligible profile of the `complex` ladder rather than logging `kept-default` with `antigravity-build-unqualified`; the test fails on the code before the fix."
    check:
      command: node --test tests/router-launch-sites.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/router/launch-site.mjs
    - kind: path
      ref: lib/router/activation.mjs
    - kind: path
      ref: lib/router/launch.mjs
  outputs:
    - kind: path
      ref: lib/router/activation.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/activation.mjs
      - lib/router/launch-site.mjs
      - tests/router-launch-sites.test.mjs
      - docs/ROUTER.md
    changes:
      - run-log
  capabilities:
    required:
      - node-tests
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.289693, session: 39540843-0af2-4aae-a503-655f2e22a039, usage: { input: 110, cache_creation: 158984, cache_read: 6539103, output: 35478 }, context_pct: 17.1 }
---

Found while writing `orbit-best-guess-v2` (EN-MX5EMS5HMMFF), from Orbit's launch ledger, 2026-11-30 to 2026-12-02:
13 headless launches chose a Gemini leader (`neon-sub-xhigh` on complex work, `hydrogen-sub-xhigh` on ordinary work)
and then ran the fixed configuration with `antigravity-build-unqualified`, so no Gemini profile ran at all and the
v2 ladders' Gemini order has no local outcome. docs/ROUTER.md says selection passes over a profile that is not ready;
the Antigravity release check happens only at launch (`antigravityLaunch` in lib/router/launch.mjs, then
`lib/router/launch-site.mjs`, "Running fixed"), after the choice is made.

Root-cause hypothesis: `profileReadiness` (lib/router/activation.mjs) does not compare the activation's recorded
`antigravity` build with `AGY_CHECKED.version`, so the predictor sees an Antigravity profile as eligible. Confirmed if
a selection over such an activation names the Gemini profile; refuted if eligibility already excludes it and the
fixed run comes from another path. Keep the launch-time check as the last guard.

## Tests that prove it

The reported inputs as one named regression test in tests/router-launch-sites.test.mjs over the fixture activation
(tests/helpers/practical-router.mjs with `google: true` and the antigravity build changed), asserting the launch
record's executed profile; and a failure mode: with no other eligible profile in the class, the launch holds or runs
fixed with a reason naming the build, never a silent pass.

## Cause (confirmed)

Reproduced first with `node --test --test-name-pattern R1 tests/router-launch-sites.test.mjs` on the parent commit
(dfcf5b3): the selection over an activation recording agy 1.5.19 named `neon-sub-xhigh`, and the headless launch
logged `chosen: neon-sub-xhigh`, `executed: { harness: codex }`, `outcome: kept-default`, `reasons:
["antigravity-build-unqualified"]`, the ledger rows as reported. That confirms the hypothesis:
`profileReadiness` (lib/router/activation.mjs) asked only whether an agy build was recorded, never whether it was the
release the adapter was checked on, so `practicalInput` gave the Antigravity profiles no exclusion and the predictor
took the ladder's leader; only `antigravityLaunch` (lib/router/launch.mjs:109) compared the build with
`AGY_CHECKED.version`, after the choice, and `siteRoute` then ran fixed.

Fix: `profileReadiness` reports `agyUnchecked(build)` for an Antigravity profile on another release, so selection
(and the recovery successors, which come from the decision's eligible list) passes over it to the next eligible
profile, `opus-high` on complex work. Activation still succeeds on such a build and warns, since the rest of the
activation does not depend on agy. A refusal with nothing else eligible names the build
(`antigravity-build-unqualified`, `siteRoute`), and the launch-time check stays as the last guard for a decision made
before the fix. Both tests fail before the fix and pass after it.

Agent decision (2026-12-02, yolo): an activation on an unchecked agy stays ready and warns; its Gemini profiles are not ready. Why: the rest of the activation (Claude, Codex, Mirror) does not depend on agy, and today's activations already succeed on such a build, so this keeps renewal working and is easy to undo. Alternatives: make the unchecked build an activation blocker (rejected: one drifted agy would stop all routing until it is reinstalled or Google is removed from the settings); check the release only in practicalInput (rejected: the pinned-profile readiness and the activation preview would keep calling such a profile ready).
