---
id: BF-MX4E94DI6T9O
title: Return a bounded child concurrency verdict when parent requests race
type: BF
status: DONE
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
    done: true
    covers: regression-test
    text: Two concurrent subprocess child requests for one parent slot return one selected result and one structured child-concurrency refusal with exactly one reservation, even when the first request holds the parent transaction during discovery. A deterministic regression fails before the fix; a genuinely held or abandoned lock still refuses within a bound without stealing ownership.
    check:
      command: "rg -q 'parent lock contention preserves the child request verdict' tests/router-child-request.test.mjs && node --test tests/router-child-request.test.mjs"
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
    writes: [lib/router/children.mjs, ops/router.mjs, tests/router-child-request.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.389534, session: 693a3243-ced0-4989-ab82-daed57c34c5b, usage: { input: 88, cache_creation: 115138, cache_read: 4095690, output: 32447 }, context_pct: 13 }
---

Preserve the child-request concurrency contract when concurrent requests contend on the same parent transaction. Found while verifying BF-MWY97XUVF8WX at commit 0497c6e787ff3a7ecdf23b5c9ae5735e2778fce8; its timeout-only Codex change does not alter parent request transactions.

Evidence: tests/router-child-request.test.mjs:30, `two process requests racing for one parent slot reserve only once`, failed in the 37-file affected run and again under `node --test --test-concurrency=1 tests/plan-select.test.mjs tests/router-child-request.test.mjs`. Both fail at line 35 with Unexpected end of JSON input. A direct reproduction using practicalFixture({maxChildren:1}), two childSpec files and concurrent ops/router.mjs child request subprocesses exposed the hidden error: one returns exit 1, empty stdout, and `orbit router child: state lock busy: .../parents/parent-fixture.json.lock; inspect the writer before removing an abandoned lock`; the other returns a selected decision. The existing assertion expects statuses [0,3], a child-concurrency reason, and one reservation.

The CLI input permissions were investigated and are not the cause: the other request succeeds with the same mode. Previous occurrence BF-MWEUQWFZFIEG recorded empty JSON at the same line but passed on retry; it did not identify or fix parent transaction contention. No open duplicate was found.

Reproduce first with an event-controlled delayed transaction and retain stderr/status in the regression so JSON parsing cannot hide a lock refusal. State and verify a root-cause hypothesis before runtime edits. Inspect children.mjs withLock boundaries and state.mjs bounded retry semantics. Do not bypass or remove a live lock, weaken single-reservation guarantees, or fix this by increasing the shared harness version bound. Test both competing valid requests and a genuine unrecoverable lock failure. Add the named regression `parent lock contention preserves the child request verdict`; its absence makes AC1 fail until implemented.

## Root cause

Hypothesis (stated before the runtime edit): `decideChildRequest` (lib/router/children.mjs) holds the parent's state
lock (`change()` → `withLock`) across discovery: `stalePredecessor`, `childStage` (readPlan, up to three writePlan
calls and stageRoute, each running several `git` processes through `planIdentity` in lib/durable-plan-store.mjs) and
the gate check. A second request for the same parent waits on that lock only for `acquireStateLock`'s bound
(plugin/lib/state.mjs: 40 retries × 25 ms ≈ 1 s), so whenever discovery outlasts it the waiter throws
`state lock busy`, which `childRequest` does not catch: `ops/router.mjs` exits 1 with empty stdout. Confirmed if
holding the first request inside discovery (with the lock held) makes the second fail that way every time; refuted
if the second still gets a verdict while the first is held.

Reproduction (before the fix): `node --test --test-name-pattern='parent lock' tests/router-child-request.test.mjs`.
A `git` shim on the fixture PATH blocks the first request's plan-store `worktree list` call until the test releases
it. The second request fails every time: `status 1 after 1377ms`, empty stdout, stderr
`orbit router child: state lock busy: .../parents/parent-fixture.json.lock; inspect the writer before removing an
abandoned lock`. Hypothesis confirmed.

Fix: the slot is claimed, not locked, for the length of discovery. A short locked step runs the cheap admission
checks and records a claim (`p.claims[key]`: token, pid, process start) that counts against the parent's
concurrency; discovery then runs outside the lock; a second short locked step drops the claim, rechecks admission
and that the child record and dispatch controller are unchanged, and reserves. A competing request takes the lock
for milliseconds, sees the live claim and gets the structured `child-concurrency` hold. A claim whose process has
ended (or whose pid now names a different process) is dropped as stale; a live claim is never taken over. The parent
lock itself and its bound are unchanged: a held or abandoned lock still refuses within the bound and is left in
place.

Regression: `parent lock contention preserves the child request verdict` fails before the fix (status 1 after
1377 ms, `state lock busy`) and passes after it. `a live claim on the parent slot holds a request; an ended
claimant's claim is dropped` also fails before the fix. `a held or abandoned parent lock refuses a child request
within a bound and is left in place` passes on both, as it should: it guards behaviour the fix must keep.

Siblings: `beginChild` (version probe, stageRoute) and `finishChild` (verifyCompletion runs acceptance checks) still
hold the parent lock across slow work: found work T-MX8GCW9VAANI.

Agent decision (2026-12-04, yolo): hold the parent slot with a recorded per-request claim (pid, process start) for the length of discovery, and take the parent lock only for the short claim and commit steps. Why: a competing request then gets the structured child-concurrency verdict however long discovery takes, the lock and its bound stay as they are, and a single reservation is still decided under the lock. Alternatives: lengthen the parent lock's wait for child requests (rejected: discovery length is unbounded, so the race only moves, and the task forbids widening bounds as the fix); catch `state lock busy` and report it as child-concurrency (rejected: a held or abandoned lock is not proof another child owns the slot, which would hide real lock failures).
