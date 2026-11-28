---
id: T-MW7AP1T5BGQ3
title: Stop the routing-continuity test's teardown racing its detached dispatch monitor
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-08
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`AC2: a stored decision never routes past the router mode, and headless dispatch applies it with a separate receipt` in tests/durable-plan-routing-continuity.test.mjs waits, bounded, for its detached dispatch monitor to finish (the run folder's exit.json, as ops/dispatch_headless.mjs documents it) before its t.after removes the run folder, so the teardown never meets ENOTEMPTY. A comment beside the wait names the race. The file passes 10 runs in a row under load."
    check: { command: "grep -q exit.json tests/durable-plan-routing-continuity.test.mjs && for i in 1 2 3 4 5 6 7 8 9 10; do node --test tests/durable-plan-routing-continuity.test.mjs >/dev/null || exit 1; done", expected_exit: 0, timeout_s: 120 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run, named in the pull request body, is the evidence."
    check: { command: "npm test", expected_exit: 0 }
  - id: AC3
    done: true
    covers: regression-test
    text: "router-gates headless launches wait boundedly for exit.json before fixture removal, and the file passes."
    check: { command: "node --test tests/router-gates.test.mjs", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1be30-4853-7e93-9367-482f7a9d5996, usage: { input: 69412, cache_read: 960384, output: 5268 }, context_pct: 32.5 }
---

The test `AC2: a stored decision never routes past the router mode, and headless dispatch applies it with a separate
receipt` (tests/durable-plan-routing-continuity.test.mjs:128) failed on two main pushes on 2026-11-07, runs
42373161839 and 42384783228 (shard 3), each time in its teardown hook, not in an assertion:

```
failureType: 'hookFailed'
error: "ENOTEMPTY: directory not empty, rmdir '/tmp/orbit-dispatch-1ygYL1/dispatch/t-first-20261107T151510Z-5c49'"
```

Cause, from reading the test (not yet reproduced): it calls `launch()` from ops/dispatch_headless.mjs, which starts the
monitor detached (setsid) to run the stub `claude` and then write the run folder's evidence.json, final.md and
exit.json. The test asserts on run.json and returns at once, and its
`t.after(() => rmSync(dirname(state), { recursive: true, force: true, maxRetries: 5 }))` deletes the folder while the
monitor may still be writing into it. A file created between rimraf listing the folder and removing it gives ENOTEMPTY,
and `maxRetries` only narrows that window. The comment there ("keep it outside the fixture's tree") moved the race
without closing it.

Fix: the one PR #1171 used for the drain signal test (BF-MW5YSA0B4M2D, tests/drain.test.mjs): wait for the run
folder's exit.json, bounded, before teardown; `r.log` is the run folder. Don't fix it with a longer timeout or more
retries. Search for siblings: other tests that call `launch()` or start `dispatch_headless.mjs monitor` and remove its
folder in t.after. List any you find as found work.

Tests that prove it: the existing test is the regression test once it waits. If no on-demand reproduction is
practical, record the 10-run result under load (`orbit load run --priority side`) in the pull request.

Agent decision (2026-11-08, yolo): AC1's check requires the exit.json wait to be in the file and the test to pass repeatedly, so it fails until the wait is added. Why: the race is intermittent, and no plain test run fails on demand. Alternatives: only the repeated run (rejected: it passes today, so it proves nothing); a forced slow monitor through an environment hook (rejected: it adds a test seam to production code for a test-only race).

Root-cause hypothesis (2026-11-09): both routing-continuity and router-gates return after reading run.json,
while the detached monitor still publishes evidence.json, final.md and exit.json (ops/dispatch_headless.mjs:375-396).
Removing its run folder concurrently can therefore race a new file creation. Confirmation: these callers have no
completion wait and the monitor publishes exit.json after its output writes; refutation: a completion barrier already
orders every removal after publication. The parent AC1 structural check (`grep -q exit.json
tests/durable-plan-routing-continuity.test.mjs`) exits 1. Use the task's approved intermittent-regression approach;
no production test seam or dispatch implementation change. Operator extended scope to router-gates (main 71ecf76a).

Evidence and fix: parent targeted run passed all 32 tests, so no on-demand ENOTEMPTY reproduction is claimed.
The monitor's finish writes evidence.json, final.md, then exit.json; both callers previously read only run.json.
The tests now poll exit.json with a 30-second bound, naming the race beside the wait. Continuity uses finally so
assertion failures still wait; router-gates owns the monitor group before registering fixture removal for timeout
cleanup. No change to ops/dispatch_headless.mjs, per operator instruction.

Agent decision (2026-11-09, yolo): extend regression coverage to router-gates and retain process ownership as timeout cleanup, using local bounded polling consistent with drain's completion signal. Why: both tests must finish writing before fixture deletion, including assertion failures. Alternatives: longer rm retries (rejected: no ordering); production delay hook (rejected: unnecessary production seam and conflicts with operator scope).

Found work: T-MW8NR4KFLLLC, Wait for detached dispatch writers before sibling test fixture cleanup, covers
router-gate-exceptions.test.mjs and dispatch-headless.test.mjs's fixed-delay teardown. Other inspected direct
monitor callers either wait synchronously, await exit.json/pid exit, or own the process group.
The sibling task also records drain-prelaunch.test.mjs:184-197, which waits for a session record but not monitor
completion. Synchronous monitor callers and explicit exit waits were excluded from found work.

Validation: AC1's grep plus ten consecutive continuity file runs passed under `orbit load run --priority side`.
router-gates passed all 25 tests; ten additional headless-only repetitions under the same load runner passed.
Initial affected checks caught a missing helper coverage-map entry and backlog metadata formatting; both corrected
before publication. AC2 remains unset locally; proposed DONE is conditional on final-head ci-ok and merge.
Lesson: none (the lifecycle invariant is expressed directly in these tests).
