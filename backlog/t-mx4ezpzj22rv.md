---
id: T-MX4EZPZJ22RV
title: Make the cached-dispatch regression reliable without weakening its timeout
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Localise the cached-dispatch fixture failure and add a deterministic
      delayed-setup regression that fails before the fix and passes after it.
      Keep the real request, plan-route and headless-launch boundary and assert
      the incumbent and mode source. Preserve the production five-second
      dispatch bound and the existing explicit timeout-refusal case; do not fix
      this by increasing deadlines or treating no-decision as success.
    check:
      command: grep -qF 'cached dispatch fixture tolerates delayed setup'
        tests/router-dispatch-decision.test.mjs && node --test
        tests/router-dispatch-decision.test.mjs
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
      ref: tests/router-dispatch-decision.test.mjs
    - kind: interface
      ref: lib/router/dispatch.mjs buildDecision
  outputs:
    - kind: path
      ref: tests/router-dispatch-decision.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/router-dispatch-decision.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Found during BF-MWX5K3P8YC17 verification. The named test at tests/router-dispatch-decision.test.mjs:179 expects a chosen incumbent in shadow mode, but buildDecision returns no-decision with "Router command exceeded the 5-second dispatch bound". It failed in the affected run and an isolated recheck. Replacing the three modified router modules with their parent versions from 4d6e8c229ac86e3e037aebba7d3af4aa6a8d01ab reproduced the same failure (exit 1, 8.6 seconds total, recorded launch elapsed_ms 6932). The files were restored byte-for-byte afterwards.

Reproduction: node --test --test-name-pattern='^real cached request → plan route → headless launch records the incumbent and its mode source$' tests/router-dispatch-decision.test.mjs

Trace the time spent in headless fixture setup, plan preparation and the real cached request before choosing a fix. lib/router/dispatch.mjs gives request execution only the remainder of INPUT_WAIT_MS after plan preparation. A slow host is an observed condition, not a confirmed root cause. The companion no-ledger fixture also exceeded this bound in the affected run but passed on recheck.

Tests that prove it: retain the existing end-to-end chosen-incumbent assertion; introduce the named delayed-setup regression next to it, prove red on the parent, and keep the failed/timed-out request case proving that real unavailable routing still runs fixed. No live routing or production timeout changes belong to this task.

Related: T-MW1M6DF4ALAQ records why the five-second bound exists; it is not a dependency. Duplicate search covered backlog, archive and the dispatch-bound references.
