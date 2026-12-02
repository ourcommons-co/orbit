---
id: BF-MX5U4B3IMOU9
title: Pass over a Gemini profile whose Antigravity build is unqualified instead of running fixed
type: BF
status: TODO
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
