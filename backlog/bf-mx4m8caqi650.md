---
id: BF-MX4M8CAQI650
title: Let Orbit decide refuses the whole dispatch when a routed Mirror build drifted or did not answer
type: BF
status: DONE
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
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.284202, session: 41e2c958-186b-4206-bfc5-bed414bf36fe, usage: { input: 62, cache_creation: 74509, cache_read: 2128608, output: 13108 }, context_pct: 8.9 }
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

## Cause

**Reproduced** (2026-12-05) on the parent commit (facd741) with the new cases in `tests/router-launch-site.test.mjs`:
`node --test tests/router-launch-site.test.mjs` failed both `R5:` tests, each with
`actual: [ false, true, null, [ 'build-unqualified' ] ]` (and `[ 'mirror-build-unqualified' ]` for the adapter's
release check) where `[ false, false, CODEX, [...] ]` was expected.

**Hypothesis** (stated before the fix): the fallback to the fixed configuration is keyed to Antigravity alone.
`fixedInstead` at `lib/router/launch-site.mjs:81` was `choice.harness === 'antigravity' && fixed.harness !== 'antigravity'`,
the timeout branch (line 94) refused for `choice.harness === 'mirror'` unconditionally, the drift branch (line 98)
refused Mirror before reaching the `fixedInstead` test, and the adapter fallback (line 118) accepted only
`antigravity-build-unqualified`. It would be refuted if a Mirror route with `fixed.harness: 'codex'` still refused
once those four conditions held for Mirror too.

**Confirmed**: with `fixedInstead` true for a Mirror or Antigravity route whose fixed configuration is on another
harness, the timeout and drift branches shared by both, and the adapter fallback matching
`${choice.harness}-build-unqualified`, the three Codex-fixed probes (drifted, unobservable, timed out) and the
adapter's `mirror-build-unqualified` run Codex with a reason ending "Running fixed", while the same probes under a
pinned Mirror (`fixed.harness: 'mirror'`) still refuse and `mirror-provider-unqualified` refuses on both paths. The
dispatcher (`ops/dispatch_headless.mjs`) already treats `routed: false, refused: false` as "launch the fixed provider"
and admits paid spend and takes the Mirror lock only for a routed result, so no change was needed there.

A pinned Mirror's drift refusal now names the builds (`mirror qualified <a>, observed <b>; install the activated
release or run orbit router activate again`), the same form as a pinned Gemini profile's, instead of the generic
"the native Mirror build changed or could not be observed before launch".

Agent decision (2026-12-05, yolo): a pinned Mirror's drift refusal reuses Antigravity's detail form, naming the qualified and observed builds. Why: one branch serves both harnesses and the operator sees what drifted. Alternatives: keep the old generic Mirror sentence (rejected: a second branch for the same refusal, and it hides the builds); a Mirror-specific "requalify" hint (rejected: Mirror's build is pinned by activation, as agy's is, so "activate again" is the right remedy).
