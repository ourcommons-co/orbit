---
id: T-MX8DNU86CVZR
title: Narrow unattended and child Router routes to their harness before practicalInput computes eligible classes
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [BF-MX92AU0LNC8I]
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: 'In tests/router-practical.test.mjs, an unattended decision (lib/router/unattended.mjs) whose fixed launcher harness serves none of the classes its work could take records work.eligible_classes computed over that harness alone (for example [] for a mirror launcher on ordinary work), and a child route input (lib/router/children.mjs childRouteInput) records eligible classes computed over its contract harness; both fail on the parent commit, where each filters ctx.candidates only after practicalInput has computed eligible_classes over every harness.'
    check:
      command: node --test tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/router/unattended.mjs
    - kind: path
      ref: lib/router/children.mjs
    - kind: path
      ref: lib/router/practical.mjs
  outputs:
    - kind: path
      ref: lib/router/unattended.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/children.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/unattended.mjs
      - lib/router/children.mjs
      - tests/router-practical.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

Found during BF-MX88YPWDYZNB. That task fixed `orbit router request --harness <h>` (ops/router.mjs), which narrowed
the candidates to the pinned harness only after `practicalInput` (lib/router/practical.mjs) had computed
`work.eligible_classes` over every harness. It gave `practicalInput` a `harness` option that narrows the profiles
before the classes are computed.

Two siblings keep the old order:

- `lib/router/unattended.mjs` (`runDecision`, around line 50) calls `practicalInput` and then
  `input.ctx.candidates = input.ctx.candidates.filter(c => c.harness === fixed.harness)`.
- `lib/router/children.mjs` (`childRouteInput`, around line 329) does the same with `spec.harness`.

`work.eligible_classes` gates which Jev advice classification `practicalPredictor` (lib/router/policy.mjs) accepts, so
advice can pick a class the launcher's harness cannot serve. The predictor then finds no candidate and the decision
holds with `capable-profile-unavailable` where a class the harness can serve was available. For children,
eligibility's child-harness check may already exclude other harnesses from the class computation: confirm that
before changing children.mjs, and record why if it needs no change.

Fix: pass `harness: fixed.harness` (unattended) and `harness: spec.harness` (children) to `practicalInput`, and drop the
filters that run afterwards.

AC1's check names the existing test file, so it passes before the regression test is written; the criterion is met only
once that file holds the new failing-then-passing cases.
