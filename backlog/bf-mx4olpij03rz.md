---
id: BF-MX4OLPIJ03RZ
title: Refuse a fresh Router handout of an IN_PROGRESS task without a continuation binding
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
    text: An IN_PROGRESS task with no verified caller continuation binding/ownership refuses at handout before
      eligibility or predictor spend, consistently with handOut. Preserve a verified continuation of the same
      work and fresh routing of a free TODO task; do not treat an empty holds list as continuation authority.
    check:
      command: grep -qF 'D5 fresh routing cannot reclaim an in-progress task' tests/router-eligibility.test.mjs &&
        node --test tests/router-eligibility.test.mjs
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
      ref: lib/router/eligibility.mjs
  outputs:
    - kind: path
      ref: lib/router/eligibility.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/eligibility.mjs
      - tests/router-eligibility.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a23213-6a90-7282-a1a1-dc1547cb608a, usage: { input: 52012, cache_read: 308864, output: 2928 }, context_pct: 25.1 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet dc916bb7, its review and verifier, against the merged contract for EN-MVZTVY7P16U3. See docs/research/router-d5-results.md for the merge SHA and verdict.

The verifier additionally compares ops/hand_out.mjs handOut(task({status: IN_PROGRESS})) with route over the same task and no holds or binding. Router handoutReasons admits TODO and IN_PROGRESS alike; the established handout rule refuses the latter for a fresh launch.

Root-cause hypothesis before implementation: The verifier additionally compares ops/hand_out.mjs handOut(task({status: IN_PROGRESS})) with route over the same task and no holds or binding. Router handoutReasons admits TODO and IN_PROGRESS alike; the established handout rule refuses the latter for a fresh launch. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 fresh routing cannot reclaim an in-progress task" in tests/router-eligibility.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

## Reproduction and cause

Before runtime edits, on parent d4ae930e8605ad457ea70f146033ed79e56f3f35,
`node --test --test-name-pattern='D5 fresh routing cannot reclaim an in-progress task' tests/router-eligibility.test.mjs`
failed (exit 1): the fresh request returned `selected`, expected `refused`.
The fixture uses a temporary repository and HOME, the exported route and handOut functions, and a local predictor stub.
Hypothesis: lib/router/eligibility.mjs:32,55 admits IN_PROGRESS unconditionally, while its hold loop only excludes competitors;
zero holds therefore passes without proving continuation. ops/hand_out.mjs:47 refuses that same status.
Confirmation is the observed selected result beside handOut's in_progress refusal; a handout refusal before eligibility would refute it.

## Agent decisions

Agent decision (2026-12-02, yolo): Require an authorized caller with a nonempty session matching a live hold for the same IN_PROGRESS task. Why: this reuses the existing ownership evidence and preserves continuation without treating a model tuple as identity. Alternatives: accept a model binding alone (rejected: it contains no task or caller ownership); refuse all IN_PROGRESS requests (rejected: it breaks verified continuation).

The failure confirms the hypothesis. The fix adds a task-in-progress refusal unless the caller's authorized,
nonempty session matches a hold on the same task. Binding eligibility and competing-work checks still apply.
The full router-eligibility file passes after the fix: 24 tests, zero failures, including the named regression.
Sibling search covered lib/router, ops/router.mjs and chain/ready.mjs: all task routes use the corrected handout;
chain preflight already uses handOut. Run requests carry their separate existing launch grant. No additional
confirmed sibling defect was found. The invariant is retained in the regression; no new skill is needed.
AC2 remains conditional on final-head ci-ok; its local mark stays unset.
