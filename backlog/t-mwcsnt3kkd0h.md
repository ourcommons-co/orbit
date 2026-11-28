---
id: T-MWCSNT3KKD0H
title: plan-select's drain re-plan test fails once on macOS full runs and passes on the next
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-12
origin: { by: operator }
type: BF
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/plan-select.test.mjs 'orbit drain writes the top three with their Pr to drain.json, re-plans at each report-back, and launches the same' (line 329 on 2026-11-11) passes 20 runs in a row under macOS-like load (node --test --test-concurrency=8 alongside the suite), with a regression test that reproduces the reported failure's cause on the parent commit."
    check:
      command: "node --test tests/plan-select.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 6.210829, session: c5f88a72-7f6a-45e6-a0f5-a2b637e7245b, usage: { input: 55, cache_creation: 111218, cache_read: 3121069, output: 17297 }, context_pct: 14.1 }
---

The T-MWAJ5WWUXXIW audit (2026-11-06 to 2026-11-11) found one red full macOS run that failed only at
tests/plan-select.test.mjs:329 and passed on the next run; no task covered it. A red full run holds back every version
(.github/workflows/version.yml), so a flake there costs a slot. `node ops/full_run_watch.mjs report` names such a
failure with its run.

Tests that prove it: a named regression case in tests/plan-select.test.mjs for the cause found (a race or timing in
the drain fixture, tests/helpers/drain-fixture.mjs), failing before the fix; plus a failure mode the fixture now
reports rather than hanging or passing silently.

## Cause (2026-11-12)

The red run is scheduled run 42471652760 (2026-11-08, head c16cd24b): `assert.ok(s.baseline.order.includes(p.ids.b))`
at tests/plan-select.test.mjs:340, in 3.4 s, with the next two tests green.

Hypothesis, stated before any change: the test lets b and c report back in whichever order the machine gives and
asserts the order it usually gets. The loop launches a and c in one tick and b once a has landed, and scores the plans
again only while a task is still alive (ops/drain.mjs, `projecting !== '[]'`). So the last plans hold whichever of b
and c is still under way. c starts one tick before b, not a whole run before it, and both agents retry a fetch of the
shared origin ref when it is locked (tests/fixtures/drain/agent-stub.mjs), so on a loaded runner b can land first; the
last plans then hold c alone, and the assertion on b fails. Confirmed if forcing that order on the parent commit gives
the same assertion; refuted if the test still passes with c held until b has landed.

Evidence: on the parent commit (0df4f482), the test's own assertions with c held until b's attempt had landed
(`p.plan({ c: [{ hold: 'release-c' }] })`, released after `b` read `landed`), run with
`node --test --test-name-pattern='REPRO' tests/plan-select.test.mjs`, failed 1 of 1 with the reported assertion,
`assert.ok(s.baseline.order.includes(p.ids.b))`. The loop was right both times: it is the test that assumed an order.

Fix: the test now holds b's run until c has reported back (`replanned(t, 'b')`), so the last plans hold b alone on
any machine, and `R1` holds c instead and asserts the other order's plans. The fixture's new `reported(key)` waits for
an attempt to report back, and fails with the outcome and the run's final message when it reported back another way.

Siblings: none found. The other drain tests that run unheld sort what they compare or assert the launch order, which
one tick fixes.

## Agent decisions

Agent decision (2026-11-12, yolo): fix the test's order assumption with the fixture's hold, and leave ops/drain.mjs alone. Why: the loop's plans were correct in both orders, and the reproduction fails on the test's assertion alone. Alternatives: loosen the assertion to accept b or c (rejected: it would pass whatever the loop scored last, and no case would cover the order that failed); slow c's stub with a sleep so b is always last (rejected: it keeps the race and only moves its odds).

Agent decision (2026-11-12, yolo): the kept regression case R1 asserts what the loop does in the reported order (the last plans hold c alone), and the failing form is recorded above as the reproduction. Why: the cause is in the test, so the old assertion under the forced order is the failing test, and keeping it would keep a wrong claim. Alternatives: keep the reproduction as an expected-failure test (rejected: it asserts something false about the loop); skip a regression case since the test is pinned now (rejected: the order that failed would then have no cover).
