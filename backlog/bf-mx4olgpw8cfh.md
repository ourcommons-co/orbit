---
id: BF-MX4OLGPW8CFH
title: Withhold deleted and retired Router assignments from actionable resolution results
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
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: After recording a valid assignment, deleting the stage or retiring its plan returns held with assignment
      null, record null and no actionable requested profile or references. The durable history remains
      unchanged and available for explicit audit. A live valid stage still reuses normally with no predictor
      call.
    check:
      command: grep -qF 'D5 invalidated stages expose no actionable assignment' tests/router-assignments.test.mjs &&
        node --test tests/router-assignments.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
    - kind: path
      ref: lib/router/assignments.mjs
  outputs:
    - kind: path
      ref: lib/router/assignments.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/assignments.mjs
      - tests/router-assignments.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231e4-8422-7d22-849e-26bc3136e3c1, usage: { input: 56580, cache_read: 219776, output: 1647 }, context_pct: 12.1 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 837d233c, its review and verifier, against the merged contract for EN-MVZTVYHNURUE. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/assignments.mjs:37 defaults assignment to latest; the invalidated branch at :39 returns held with that full historical record despite promising to withhold its references.

Root-cause hypothesis before implementation: lib/router/assignments.mjs:37 defaults assignment to latest; the invalidated branch at :39 returns held with that full historical record despite promising to withhold its references. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 invalidated stages expose no actionable assignment" in tests/router-assignments.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

## Investigation

Pre-fix hypothesis: the result helper at lib/router/assignments.mjs:69 defaults assignment to the latest history entry, and the invalidated early return at :71 does not clear it. A real stored assignment resolved after stage deletion or plan retirement should expose that entry on the parent; assignment null would refute this hypothesis.

Reproduction on parent d6cf099324e3ae062853bfa15bca432a2cf9cfdc (runtime unchanged): `node --test --test-name-pattern='D5 invalidated stages expose no actionable assignment' tests/router-assignments.test.mjs` exited 1. Both deleted and retired subtests failed at the assignment-null assertion, exposing requested, acceptance_ref, policy_ref, qualification_ref and provenance. This confirms the hypothesis at lib/router/assignments.mjs:69-71. Clearing assignment on that return removes the only historical payload; decision and record already default to null, while stageHistory remains untouched.

Agent decision (2026-12-02, yolo): clear assignment only for invalidated resolution results. Why: this repairs the demonstrated leak while preserving existing revalidation behavior and explicit audit history. Alternatives: clear every held result (rejected: broadens this task to other contracts); delete stored assignments (rejected: destroys required audit history).

Sibling search: inspected resolveStage callers and nearby result branches in lib/router/assignments.mjs and lib/durable-plan-dispatch.mjs. Dispatch gates actionable choice and plan references on selected/reused/fallback. Other held branches concern eligibility or unsupported routing rather than deleted/retired stages; no additional confirmed sibling defect found.

Local validation: AC1 command passed all 12 tests, including both invalidation subtests, byte-for-byte history preservation and live-stage reuse without prediction. Proposed task closure is conditional on final-head CI; AC2 remains locally unset.
