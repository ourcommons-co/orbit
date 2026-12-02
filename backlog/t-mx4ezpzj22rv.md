---
id: T-MX4EZPZJ22RV
title: Make the cached-dispatch regression reliable without weakening its timeout
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2343b-6a36-7ec3-bd5e-d2633919cbcc, usage: { input: 84218, cache_read: 2161408, output: 7448 }, context_pct: 39.6 }
---

Found during BF-MWX5K3P8YC17 verification. The named test at tests/router-dispatch-decision.test.mjs:179 expects a chosen incumbent in shadow mode, but buildDecision returns no-decision with "Router command exceeded the 5-second dispatch bound". It failed in the affected run and an isolated recheck. Replacing the three modified router modules with their parent versions from 4d6e8c229ac86e3e037aebba7d3af4aa6a8d01ab reproduced the same failure (exit 1, 8.6 seconds total, recorded launch elapsed_ms 6932). The files were restored byte-for-byte afterwards.

Reproduction: node --test --test-name-pattern='^real cached request → plan route → headless launch records the incumbent and its mode source$' tests/router-dispatch-decision.test.mjs

Trace the time spent in headless fixture setup, plan preparation and the real cached request before choosing a fix. lib/router/dispatch.mjs gives request execution only the remainder of INPUT_WAIT_MS after plan preparation. A slow host is an observed condition, not a confirmed root cause. The companion no-ledger fixture also exceeded this bound in the affected run but passed on recheck.

Tests that prove it: retain the existing end-to-end chosen-incumbent assertion; introduce the named delayed-setup regression next to it, prove red on the parent, and keep the failed/timed-out request case proving that real unavailable routing still runs fixed. No live routing or production timeout changes belong to this task.

Related: T-MW1M6DF4ALAQ records why the five-second bound exists; it is not a dependency. Duplicate search covered backlog, archive and the dispatch-bound references.

## Investigation

The original case passed in isolation on parent 3a124eaf. A local child-process trace on that parent measured 211 ms from scratch Git init to headless launch, 221 ms for plan preparation, 738 ms for the real cached request (4778 ms available), and 206 ms for plan route. Inside the request, the task and dependency each started the project's full backlog CLI (303 and 155 ms). The cached ledger covers neither read: ops/router.mjs calls backlogAnswer for each row, and ops/backlog_cli.mjs builds a ledger for each show.

Hypothesis: materializing the scratch backlog's two immutable show responses inside dispatch makes fixture setup compete with routing for the remaining request budget (lib/router/dispatch.mjs:67–76). Delaying the task's show by five seconds should produce the reported no-decision on the parent. Preparing those same responses before launch should then give the real request and route a chosen incumbent under the same delay. A failure after moving those reads, or a delayed parent run that still chooses the incumbent, would refute this explanation for the regression.

Parent regression: `node --test --test-name-pattern='^cached dispatch fixture tolerates delayed setup$' tests/router-dispatch-decision.test.mjs` exited 1 on 3a124eaf with only the test scaffolding added. The launch recorded chosen=null, no-decision, "Router command exceeded the 5-second dispatch bound" and elapsed_ms=5640. The fixture now captures the real show replies before cutting the worktree. Its adapter serves those two replies during routing and delegates other calls to the original project CLI. With the same delay, the regression passed, observed the completed slow read, and recorded the Opus incumbent from worktree:feat/route. The original cached, no-ledger and explicit timeout cases also passed. The timings localise a reproducible source of sensitivity; there was no per-stage trace for the historical failure.

Sibling search: the real refreshed/no-ledger case shares the repaired helper. The missing-cache case still exercises refresh and fallback. The standalone request tests do not run under buildDecision's shared budget.

Agent decision (2026-12-02, yolo): Prepare the two immutable backlog show replies with the fixture CLI before launching. Why: this removes the measured child startup and backlog reads from the shared deadline while exercising the real request, plan route and headless launch. Alternatives: pre-create only the plan (rejected: both slow row reads would still happen inside the request); pass a prepared routing decision to the launcher (rejected: that skips the request and route).
