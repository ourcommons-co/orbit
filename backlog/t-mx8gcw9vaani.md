---
id: T-MX8GCW9VAANI
title: Keep slow child launch and completion work outside the parent lock
status: TODO
owner: agent
stream: implement
kind: bugfix
type: BF
points: 3
depends_on: [BF-MX4E94DI6T9O]
blocked_reason: null
created: 2026-12-04
origin: { by: agent, via: drain, drain: en-mx8el6mi3p9n }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: While one child's beginChild is held in its harness version probe or stage revalidation, and while one child's finishChild is held in verifyCompletion, a concurrent change on the same parent (a SubagentStart hook record, or a child request) returns its verdict within the parent lock's bound instead of `state lock busy`; the launch and the completion still happen once, and a genuinely held or abandoned parent lock still refuses without being removed. The named regression `slow child launch and completion leave the parent lock free` fails before the fix.
    check:
      command: "rg -q 'slow child launch and completion leave the parent lock free' tests/router-child-request.test.mjs && node --test tests/router-child-request.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: plugin/lib/state.mjs }
  outputs:
    - { kind: path, ref: lib/router/children.mjs, ac: [AC1] }
    - { kind: path, ref: tests/router-child-request.test.mjs, ac: [AC1] }
  effects:
    writes: [lib/router/children.mjs, tests/router-child-request.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: ordinary
---

Found while fixing BF-MX4E94DI6T9O. Every parent-record transaction in lib/router/children.mjs goes through
`change()`, which holds `${parent}.lock` through `withLock` (plugin/lib/state.mjs). A waiter gives up after about
1 s (40 retries × 25 ms) and throws `state lock busy`. BF-MX4E94DI6T9O moved child-request discovery out of the lock
behind a claim on the parent slot. Two other transactions still hold the lock across slow work:

- `beginChild` runs `childRouteInput` (the harness `--version` probe, bounded by VERSION_TIMEOUT_MS) and
  `stageRoute` revalidation (plan-store `git` calls through `planIdentity` in lib/durable-plan-store.mjs) inside
  `change()`.
- `finishChild` runs `verifyCompletion`, which executes the child's frozen acceptance check commands, and
  `stageReceipt`/`completeAttempt` inside `change()`. A check command can run for minutes.

While either runs, any other `change()` on the same parent fails with `state lock busy` instead of answering. That
includes the SubagentStart hook's record (`native_type`), `reconcileChild`, `revokeParent` and a new child request
(whose claim step takes the lock). This is the same failure BF-MX4E94DI6T9O fixed for child requests.

Fix direction (to confirm by reproduction first): as in BF-MX4E94DI6T9O, move the transition to a short locked
step (the child is already `launching`/`running`, which owns the slot), do the slow work outside the lock, and
record the outcome in a second short locked step that checks the record is unchanged. Do not lengthen the lock's
bound, and never remove a live lock.

Tests: an event-controlled delay (for example a `git` shim on the fixture PATH, or a check command that waits for
a release file), with a concurrent change asserted to answer, plus a held-lock refusal case.
