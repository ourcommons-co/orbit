---
id: BF-MWA45DHK3D6Z
title: Preserve drain fixture steps across pre-launch failures
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A refused initial Git fetch preserves the configured report for the successful worker launch; explicit scripted refusals still advance.
    check: { command: "node --test tests/drain-report-back.test.mjs tests/drain.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: Final-head ci-ok passes; evidence is recorded in the PR body.
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1be4f-74a7-7781-9eb1-8e2e759afd1a, usage: { input: 1386251, cache_read: 154191872, output: 311471 }, context_pct: 42.6 }
---

Full macOS run 42724958413 at d44f5e5e failed the missing/invalid report case: broken was missing instead of invalid. The isolated file passes, as do 20 bounded repetitions of the three-worker scenario.

Hypothesis before fix: orbit-stub consumes its scripted step before its initial Git fetch/worktree setup. A transient fetch refusal (shared remote-ref lock contention is already documented in BF-MW3NA8H44RDG) therefore consumes the malformed report step without launching a worker. Drain correctly retries the refusal, but the stub launches its default empty step, leaving final.json missing. Force one initial fetch failure and inspect the successful worker report: missing confirms the mechanism; invalid refutes it. The CI log lacks the fixture's attempt details, so the exact CI trigger remains inferred.

Agent decision (2026-11-10, yolo): preserve scripted worker steps across incidental setup failures and add a deterministic regression. Why: it tests the observed symptom without changing production drain semantics. Alternatives: retry the whole CI run (rejected: hides the cause); delay report collection (rejected: no evidence production settles early).


Diagnosis: the forced initial-fetch failure reproduced the exact `missing` versus `invalid` assertion on unchanged fixture code. The attempt journal showed a refused launch followed by a landed worker with no state record. After delaying step consumption until Git/plan preparation succeeds, the same test passes. Explicit `step.refuse` still consumes its scripted refusal, preserving the existing refusal/retry tests. No production code changed.

Regression: `node --test --test-name-pattern='pre-launch Git failure' tests/drain-report-back.test.mjs` failed before the fix (missing, expected invalid); the same case passed after the fix. The original CI log does not preserve attempt records, so the exact triggering Git error in that run cannot be confirmed. The original assertion now includes stderr and attempt records for future diagnosis.

Sibling review: agent-stub already retries shared-ref fetch failures while landing; the scripted dispatch counter is unique to orbit-stub. No additional task is needed.

Design map: testing-and-verification; queries project `drain report completion`, project `fixture failure scripted step`, design `deterministic failure injection`. PH4190462F36850CF9BC58-S1-CONTROLLED_BARRIER_REPRODUCES_RACE applied as a deterministic child Git failure instead of probabilistic load. No directly applicable design-map directive found.

Closure is staged conditional on final-head CI; suite-green remains unset locally. This is a fixture-only change with no adopter-visible command or behavior change and no changelog fragment.
