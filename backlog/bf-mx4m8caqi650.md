---
id: BF-MX4M8CAQI650
title: Let Orbit decide refuses the whole dispatch when a routed Mirror build drifted or did not answer
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With a fixed configuration on Codex and a decision for `beam-low` (`siteRoute` with `fixed.harness: 'codex'`, `launchHarness: 'mirror'`), a Mirror build that differs from the activation's, cannot be observed, or whose `--version` does not answer within the bound returns `refused: false` with `executed` the fixed configuration and a `build-unqualified` or `build-timeout` reason ending \"Running fixed\"; a site whose fixed configuration is Mirror itself (`--provider mirror`) still returns `refused: true` for each."
    check:
      command: node --test tests/router-launch-site.test.mjs tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head `ci-ok` is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/router/launch-site.mjs
    - kind: doc
      ref: docs/ROUTER.md
  outputs:
    - kind: path
      ref: lib/router/launch-site.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/launch-site.mjs
      - tests/router-launch-site.test.mjs
      - tests/router-practical.test.mjs
      - docs/ROUTER.md
      - changelog.d/bf-mx4m8caqi650.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
  consequence: high
  complexity: small
---

Found while fixing [BF-MX4KRPE43MX2](bf-mx4krpe43mx2.md) (its sibling search, step 6 of the bugfix kind), by the
headless agent that worked that task.

Under "Let Orbit decide" (`orbit dispatch --headless --provider auto`, `orbit drain --provider auto`) the launch's
fixed configuration is Codex, and the Router may choose Mirror (`beam-low`). `siteRoute` in
`lib/router/launch-site.mjs` then checks Mirror's build against the activation's, and refuses the whole launch when
it differs or cannot be observed (`build-unqualified`, the `choice.harness === 'mirror'` branch) or when
`mirror --version` does not answer within the bound (`build-timeout`). Nothing is dispatched, although Codex is
ready to run the task. BF-MX4KRPE43MX2 fixed the same refusal for Antigravity on the operator's instruction
(2026-12-01): a route that cannot be verified runs the site's fixed configuration when that configuration is on
another harness, and refuses only when the site has nothing else to run. Mirror was left as it is, since that task
named Antigravity alone.

Evidence, on the branch of BF-MX4KRPE43MX2: the test "Mirror keeps refusing a drifted or unanswering build under
Let Orbit decide: the fallback is Antigravity's alone" in `tests/router-launch-site.test.mjs` asserts
`[false, true, null, ['build-unqualified']]` and `[false, true, null, ['build-timeout']]` for a `beam-low` decision
with `fixed.harness: 'codex'`. The `R2` test in `tests/router-practical.test.mjs` asserts the timeout refusal with the
comment "Mirror, with nothing to fall back to, refuses", written when no site launched Mirror in place of another
harness's fixed configuration.

The fix is the one `fixedInstead` in `siteRoute` already expresses for Antigravity: let it hold for Mirror too when
`fixed.harness` is not Mirror. Both tests above then change to assert the fallback, and each keeps a case for a
pinned `--provider mirror`, which must still refuse. The adapter's own `mirror-build-unqualified` refusal
(`mirrorLaunch`) is the same drift seen from the adapter's checked release and should fall back the same way.

## Tests that prove it

- The smallest input: `siteRoute` with `fixed.harness: 'codex'`, a `beam-low` decision and an injected probe that
  answers another build, fails, or times out, as named cases beside the Antigravity ones in
  `tests/router-launch-site.test.mjs`. Each fails on the parent commit (`refused: true`).
- A failure mode: the same three probes with `fixed.harness: 'mirror'` still refuse, and a Mirror assignment outside
  the adapter's contract (`mirror-provider-unqualified`) refuses on both paths.
