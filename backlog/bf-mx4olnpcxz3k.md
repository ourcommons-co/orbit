---
id: BF-MX4OLNPCXZ3K
title: Keep a child with different or unknown requirements out of its parent stage assignment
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
    text: A child with different requirements is refused for parent-stage reuse both before and after the parent
      has an assignment; omitted requirements do not count as matching. The refusal produces no parent-stage
      record and no predictor call. A child explicitly bound to its own matching stage can select and reuse
      normally.
    check:
      command: grep -qF 'D5 child requirements need an explicit matching stage' tests/router-assignments.test.mjs &&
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
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a2320c-8d06-7ad1-bd92-921f90e07488, usage: { input: 54349, cache_read: 363776, output: 3692 }, context_pct: 26.3 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 837d233c, its review and verifier, against the merged contract for EN-MVZTVYHNURUE. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/assignments.mjs:43 requires both latest and a defined child requirements_ref before checking mismatch. An unassigned parent stage can therefore record the child choice under the parent requirements; a child omitting requirements can inherit an assigned stage.

Root-cause hypothesis before implementation: lib/router/assignments.mjs:43 requires both latest and a defined child requirements_ref before checking mismatch. An unassigned parent stage can therefore record the child choice under the parent requirements; a child omitting requirements can inherit an assigned stage. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 child requirements need an explicit matching stage" in tests/router-assignments.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

## Investigation

Before changing runtime code, the hypothesis localizes to lib/router/assignments.mjs:75 on parent
93931e9dade3172e9bbbaf90bfceaca7f69b7f92: `latest` and the defined-reference condition bypass the guard.
Confirmation is a real `resolveStage` fixture selecting for a mismatched unassigned parent or reusing an
assigned parent with omitted requirements; a refusal without prediction in both cases would refute it.
The regression also checks null requirements on both sides, since stored steps normalize unknown references to null.

Reproduction on unchanged parent runtime: `node --test --test-name-pattern='D5 child requirements need an explicit matching stage' tests/router-assignments.test.mjs` exited 1. Five refusal subcases failed: different, omitted and null requirements selected on an unassigned parent; omitted and null requirements reused an assigned parent. The existing mismatched assigned refusal and matching-child control passed. Initial fixture runs lacked valid child boundary qualification and returned unsupported; the final reproduction supplies the qualified native boundary so it reaches the reported defect.

The evidence confirms the hypothesis at assignments.mjs:75. Removing the history prerequisite and refusing null or undefined child references before comparing requirements stops both selection and revalidation before routing/prediction. The existing refusal reason and record shape remain intact.

Agent decision (2026-12-02, yolo): require a non-null matching child requirements reference regardless of assignment history. Why: unknown requirements cannot establish the required match, and this keeps the existing refusal contract. Alternatives: check only assigned stages (rejected: new choices would still be recorded under parent requirements); infer missing child requirements from the parent (rejected: omission is not evidence of a match).

## Validation and closure

AC1's exact grep and test command passed after the fix: 20 tests, zero failures. The named regression exercises
both resolveStage and stageRoute with temporary homes/repositories, counts predictor calls, checks unchanged
persisted plan bytes on refusal, and confirms selection and reuse on the child's own matching stage.

Sibling search: reviewed requirements_ref uses in lib/router, the stageRoute caller in lib/durable-plan-dispatch.mjs,
and related router tests. childStage creates a distinct stage from the child's reference; childRouteInput supplies
an explicit generated reference when omitted and rejects malformed explicit references. stageRoute delegates to
the fixed resolver and writes only returned records. No additional sibling defect found or task minted.

The regression preserves the durable lesson: unknown requirements are not a match, independently of assignment
history. Proposed task closure remains conditional on final-head ci-ok and merge; AC2 stays locally unset.
