---
id: T-MX8GCW9VAANI
title: Keep slow child launch and completion work outside the parent lock
status: DONE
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
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.078111, session: 25ddd9e8-ce8c-41a1-94bd-5bb717131760, usage: { input: 108, cache_creation: 137575, cache_read: 5942294, output: 39431 }, context_pct: 15.2 }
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

## Cause (recorded 2026-12-04)

**Reproduction.** `node --test --test-name-pattern='slow child launch|refuses a child launch' tests/router-child-request.test.mjs`
on the parent commit (e33dd9b) with only the new tests added: all three cases of
`slow child launch and completion leave the parent lock free` (held in the version probe, the stage revalidation and
the completion check) failed with `Error: state lock busy: …/parent-fixture.json.lock; inspect the writer before
removing an abandoned lock`, thrown by the concurrent SubagentStart record. The third part of the held-lock case (a
lock taken while the launch is outside it) failed with `EEXIST` because the launch itself held the lock through its
probe.

**Hypothesis (confirmed).** `beginChild` (lib/router/children.mjs, the `change()` wrapping `childRouteInput`'s
`--version` probe and `stageRoute`) and `finishChild` (the `change()` wrapping `stageReceipt` and `verifyCompletion`)
hold `${parent}.lock` across their slow work, so any other `change()` waits out `acquireStateLock`'s 40 × 25 ms in
plugin/lib/state.mjs and throws. Evidence: a debug shim inside the held `claude --version` listed
`parent-fixture.json.lock` present while the probe waited; with the slow work moved out, the same tests pass.

**Fix.** Both transactions now run through `childStep`: a short locked step admits the child and records
`step_claim` (token, pid, process start) on it, so a duplicate launch or completion is refused while one runs (a claim
whose process ended is taken over); the slow work runs outside the lock on the parent as it was admitted; a second
short locked step commits only if the claim is still this one's and the child (claim aside), its predecessors and the
controller are unchanged. A failed step gives its claim back. The lock's bound is unchanged and no lock is removed.
The launch's `git branch` and `launchContext` git calls moved out too; `beginAttempt`, `admitPaidLaunch`,
`completeAttempt` and `settlePaid` stay in the commit step, as before, so the parent record and the attempt store
move together.

Agent decision (2026-12-04, yolo): the in-progress mark is a `step_claim` on the child record. Why: the child already owns the parent slot while `reserved`/`launching`/`running`, so only duplicate steps on the same child need excluding. Alternatives: a parent-slot claim in `p.claims` as BF-MX4E94DI6T9O uses (rejected: it counts against the slot and would double-count the child that already owns it); moving the child to `launching` before the slow checks (rejected: a failed check would leave a launch-uncertain child that no native call ever started).

Agent decision (2026-12-04, yolo): `completeAttempt` stays in the completion's commit step. Why: it is a short attempts-store write with no git, and keeping it there means a completion refused at commit leaves the attempt and the child record consistent for a retry. Alternatives: run it outside with `stageReceipt` (rejected: a refused commit would leave a stopped attempt under a still-running child); after the commit (rejected: a crash between would leave an accepted child with a live attempt that blocks recovery).

Siblings checked: lib/router/managed-child.mjs holds its per-launch `events.lock` across `finishChild`, which the
supervisor tolerates (`retries: 0`, retried next poll); it is per-launch serialization, not the parent lock. No other
parent-record transaction runs a subprocess beyond `processBirth`.
