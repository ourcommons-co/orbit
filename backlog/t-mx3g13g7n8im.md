---
id: T-MX3G13G7N8IM
title: "Drain fixture: tolerate initial-fetch ref contention without a false landing failure"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A controlled initial-fetch ref-lock failure in the drain fixture is retried or serialized without reporting a false landing failure, losing a scripted step, or launching duplicate work. The regression fails on the parent and passes after the fix; an unrecoverable Git failure still reports a refused launch with its original error.
    check:
      command: "rg -q 'initial fetch contention preserves the drain landing verdict' tests/plan-select.test.mjs && node --test tests/plan-select.test.mjs tests/drain-report-back.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/fixtures/drain/orbit-stub.mjs }
    - { kind: path, ref: tests/helpers/drain-fixture.mjs }
    - { kind: path, ref: tests/plan-select.test.mjs }
  outputs:
    - { kind: interface, ref: Deterministic initial-fetch and landing evidence in drain fixtures, ac: [AC1] }
  effects:
    writes: [tests/fixtures/drain/orbit-stub.mjs, tests/helpers/drain-fixture.mjs, tests/plan-select.test.mjs, tests/drain-report-back.test.mjs]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Make the drain fixture tolerate concurrent initial-fetch ref updates without reporting a false failure while waiting for a task to land. This is a CI flake killer needed by EN-MX32L31EQGL5; it blocked the otherwise-green Router change T-MX3CXFPEZ2HE.

## Evidence and scope

PR #68, run 46453144140 attempt 1, head 4c01a421dbad504a25e8c9dd844a6a2fbc99e18d, Ubuntu shard 6 job 141968930698: tests/plan-select.test.mjs:344 failed at drain-fixture.mjs:135 while waiting for c to land. Its first attempt reported refused because orbit-stub.mjs:64 fetched the shared origin/staging ref and Git reported “cannot lock ref ... is at ... but expected ...”. Five other shards passed. The same plan-select file passed locally in the 99-file affected run.

Related completed work is not a duplicate: BF-MW3NA8H44RDG retries agent-stub landing fetches; BF-MWA45DHK3D6Z preserves the scripted step after a refused initial fetch; T-MWCSNT3KKD0H controls report-back ordering. None prevents this initial-fetch refusal from becoming the reported() helper's terminal verdict. Do not change production Router behavior or weaken checks that detect a genuinely failed landing.

## How and tests that prove it

Follow templates/kinds/bugfix.md. Inject the recorded initial shared-ref failure deterministically using the existing drainProject/TASKS fixture and reproduce before edits. State one root-cause hypothesis with confirming/refuting evidence. Trace the distinction between a transient dispatch refusal, a successful later worker attempt, and a final failed launch. Keep the named regression “initial fetch contention preserves the drain landing verdict” next to the reported plan-select test. Verify the intended scripted report/hold is consumed once, the task lands once, the projected plan remains exact, and a permanent fetch failure is surfaced promptly with its original error. Preserve both existing replanned order cases and drain-report-back's malformed-report coverage. Run affected tests and final-head CI; do not use timing sleeps as the reproduction.

Agent decision (2026-12-01, yolo): track initial-fetch contention as a separate fixture bug while keeping the Router fix unchanged. Why: the CI log identifies an independent shared-ref race, and the initiative includes CI flake killers. Alternatives: expand the Router patch to repair the drain fixture (rejected: unrelated behavior needs its own reproduction); reopen the completed report-order task (rejected: its forced ordering fix addresses a different cause).
