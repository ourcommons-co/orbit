---
id: BF-MX4E9H1DSRUS
title: Make the initial-fetch drain regression finish its held workers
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
    text: Initial-fetch contention followed by held workers and delayed report-back completes each scripted worker once and preserves the projected plan, without timing out while waiting for b or the enclosing drain. A deterministic regression fails before the fix; permanent fetch failures and workers that never land still produce explicit bounded failures.
    check:
      command: "rg -q 'initial fetch contention preserves held-worker progress under delayed report back' tests/plan-select.test.mjs && node --test tests/plan-select.test.mjs tests/drain-report-back.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/helpers/drain-fixture.mjs }
    - { kind: path, ref: tests/fixtures/drain/orbit-stub.mjs }
    - { kind: path, ref: tests/fixtures/drain/agent-stub.mjs }
  outputs:
    - { kind: path, ref: tests/plan-select.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/plan-select.test.mjs, tests/helpers/drain-fixture.mjs, tests/fixtures/drain/orbit-stub.mjs, tests/fixtures/drain/agent-stub.mjs, tests/drain-report-back.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
---

Make the initial-fetch contention regression reliably complete its held workers. Found during BF-MWY97XUVF8WX local verification at 0497c6e787ff3a7ecdf23b5c9ae5735e2778fce8, after T-MX3G13G7N8IM (262c794) added the fixture retry. This is subsequent progress/report-back failure, not the already-fixed immediate initial-fetch refusal.

Evidence: `initial fetch contention preserves the drain landing verdict`, tests/plan-select.test.mjs:367, failed in the 37-file affected run after 91.7 s: line 380 saw null exit status after the enclosing fixture timeout. Logs show a and b landed but no c report. The unchanged file failed again under `node --test --test-concurrency=1 tests/plan-select.test.mjs tests/router-child-request.test.mjs`, after 68.9 s, with `timed out waiting for b to have landed` at plan-select.test.mjs:377 and drain-fixture.mjs:175. Its adjacent report-order, permanent-refusal and other selector tests passed. Root cause is not yet established; inspect fixture worker progress and capture diagnostics before choosing a fix.

Related completed work: T-MX3G13G7N8IM retries initial ref contention before consuming a scripted step; T-MWCSNT3KKD0H controls which held worker reports last. Preserve both contracts. No open duplicate was found. Keep production scheduling behavior out of this fixture-only task unless evidence requires a separately scoped runtime defect.

Reproduce first using the existing TASKS, release-a/release-c markers, initial-fetch injection and reported() helper. Add the named regression `initial fetch contention preserves held-worker progress under delayed report back`, controlling events rather than coordinating with sleeps. Confirm each worker runs and lands once and the projected baseline remains c. Retain permanent-fetch and never-landed failure coverage. Do not conceal the issue by raising the shared timeout or weakening landing assertions. AC1 intentionally fails until the new deterministic regression exists.
