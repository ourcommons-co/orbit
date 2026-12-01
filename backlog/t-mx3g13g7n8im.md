---
id: T-MX3G13G7N8IM
title: "Drain fixture: tolerate initial-fetch ref contention without a false landing failure"
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ef0-23e8-7401-8c88-cbcdb40dbd28, usage: { input: 75610, cache_read: 1812352, output: 9873 }, context_pct: 19.4 }
---

Make the drain fixture tolerate concurrent initial-fetch ref updates without reporting a false failure while waiting for a task to land. This is a CI flake killer needed by EN-MX32L31EQGL5; it blocked the otherwise-green Router change T-MX3CXFPEZ2HE.

## Evidence and scope

PR #68, run 46453144140 attempt 1, head 4c01a421dbad504a25e8c9dd844a6a2fbc99e18d, Ubuntu shard 6 job 141968930698: tests/plan-select.test.mjs:344 failed at drain-fixture.mjs:135 while waiting for c to land. Its first attempt reported refused because orbit-stub.mjs:64 fetched the shared origin/staging ref and Git reported “cannot lock ref ... is at ... but expected ...”. Five other shards passed. The same plan-select file passed locally in the 99-file affected run.

Related completed work is not a duplicate: BF-MW3NA8H44RDG retries agent-stub landing fetches; BF-MWA45DHK3D6Z preserves the scripted step after a refused initial fetch; T-MWCSNT3KKD0H controls report-back ordering. None prevents this initial-fetch refusal from becoming the reported() helper's terminal verdict. Do not change production Router behavior or weaken checks that detect a genuinely failed landing.

## How and tests that prove it

Follow templates/kinds/bugfix.md. Inject the recorded initial shared-ref failure deterministically using the existing drainProject/TASKS fixture and reproduce before edits. State one root-cause hypothesis with confirming/refuting evidence. Trace the distinction between a transient dispatch refusal, a successful later worker attempt, and a final failed launch. Keep the named regression “initial fetch contention preserves the drain landing verdict” next to the reported plan-select test. Verify the intended scripted report/hold is consumed once, the task lands once, the projected plan remains exact, and a permanent fetch failure is surfaced promptly with its original error. Preserve both existing replanned order cases and drain-report-back's malformed-report coverage. Run affected tests and final-head CI; do not use timing sleeps as the reproduction.

Agent decision (2026-12-01, yolo): track initial-fetch contention as a separate fixture bug while keeping the Router fix unchanged. Why: the CI log identifies an independent shared-ref race, and the initiative includes CI flake killers. Alternatives: expand the Router patch to repair the drain fixture (rejected: unrelated behavior needs its own reproduction); reopen the completed report-order task (rejected: its forced ordering fix addresses a different cause).

## Root-cause hypothesis (before fix)

The setup fetch at tests/fixtures/drain/orbit-stub.mjs:64 exits on shared remote-tracking ref contention. Drain records a refused launch (ops/drain.mjs:1584) and may retry, but reported() at tests/helpers/drain-fixture.mjs:135 treats that first refusal as terminal even while a later worker is live. A deterministic one-shot `cannot lock ref ... is at ... but expected ...` from this fetch should make reported() reject before the later worker lands; success without a refusal would refute this hypothesis. Retry only this transient setup error before worktree creation/step consumption, leaving reported() strict for real worker failures and permanent Git errors.

Agent decision (2026-12-01, yolo): retry only initial-fetch ref-lock contention within the fixture with a bounded retry budget. Why: this prevents a false refusal without weakening landing assertions or changing production behavior. Alternatives: ignore refused attempts in reported() (rejected: hides genuine launch failures); retry every Git error (rejected: delays permanent failures unnecessarily).

## Reproduction and confirmed cause

Before changing orbit-stub.mjs, on parent 6ff339889e42d4132e48534d78f0e22165cc7512, ran `node --test --test-name-pattern='initial fetch contention preserves the drain landing verdict' tests/plan-select.test.mjs`. The deterministic Git shim failed only dispatch's initial fetch once. Observed exit 1: `waiting for a to have landed: attempt 1 reported back as refused, not landed: orbit stub: git ... fetch -q origin staging: error: cannot lock ref ... is at aaaaaaa but expected bbbbbbb`. The second worker attempt was already live with its scripted hold when reported() rejected. This confirms the hypothesis: preserving a step across refusals alone cannot protect the helper's landing verdict. The fix retries ref contention inside the initial dispatch, before worktree creation and step consumption; permanent errors still refuse immediately with original stderr.

## Verification and proposed closure

- AC1 passes: the exact criterion command (`rg -q 'initial fetch contention preserves the drain landing verdict' tests/plan-select.test.mjs && node --test tests/plan-select.test.mjs tests/drain-report-back.test.mjs`) exits 0, 52 tests passed. The scripted hold/final message is preserved, each task runs/lands once, the final projected baseline is exactly c, permanent Git errors refuse with original stderr and no worktree, both replanned orders and malformed reports remain covered.
- The affected selection is recorded and run from the repository root. Final-head ci-ok and the merge push supply CI evidence in the PR; AC2 remains locally unset. Proposed DONE is conditional on green final-head CI and merge.
- Sibling search: tests/fixtures/drain/agent-stub.mjs already retries landing fetches; drain-report-back's non-contention setup-refusal regression still tests step preservation using the same deterministic injector. No additional initiative work found.
- Durable invariant is captured in the named regression: transient shared-ref contention is handled before a launch refusal, while reported() remains strict for real failure.
