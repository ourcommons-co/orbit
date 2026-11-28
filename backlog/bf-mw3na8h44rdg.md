---
id: BF-MW3NA8H44RDG
title: "Stop tests/drain and drain-stop failing intermittently under CI load"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A test reproduces the intermittent failure on demand, by forcing the condition the cause turns out to be (for instance two stub agents landing at the same moment), and fails before the fix. If the cause is in ops/drain.mjs and not the fixture, the test asserts the loop's behaviour in that condition. The file also records, in a comment beside the test, what the cause was."
    check: { command: "node --test tests/drain.test.mjs tests/drain-stop.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: regression-test
    text: "tests/drain.test.mjs and tests/drain-stop.test.mjs each pass 10 runs in a row under CPU load (`orbit load run --priority side` with a concurrent `node --test` of another file is enough); the pull request body gives the command and its result."
    check: { command: "for i in 1 2 3; do node --test tests/drain.test.mjs tests/drain-stop.test.mjs || exit 1; done", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.498952, session: d55ae3f3-5c2a-40fa-8a84-eacb283fad40, usage: { input: 146, cache_creation: 130081, cache_read: 8802600, output: 34860 }, context_pct: 16.3 }
---

Three different drain tests failed in CI on pull requests that do not touch drain code, each passing on a rerun of the
failed job or locally. So every pull request can pay for a rerun, and a run can read as red for no reason of its own.
Found on 2026-11-05 while landing #1128 and #1125.

| Test | File | Run | Pull request |
|---|---|---|---|
| `launch spacing: two launches in one tick are 5 s apart` | tests/drain.test.mjs | 42019650011 | #1128 |
| `STOP mid-run: no new launches, live runs finish, and every member that was not started is blocked with its reason` | tests/drain-stop.test.mjs | 42025461590 | #1128 |
| `the concurrency cap: never more live runs than --workers, the default 2` | tests/drain.test.mjs | 42035053836 | #1125 |

The cause is not established. A lead, unverified: in the concurrency failure a stub task's first attempt `ended`
instead of landing and was launched again, and the STOP failure's assertion is on the same attempt outcomes. The
stub agents in tests/helpers/drain-fixture.mjs land by rebasing and pushing to the fixture's origin, so two landing
together may lose the push race. The spacing failure exited 1 where 0 was expected, which fits too. Start there, and
read the failed runs' logs; do not assume it.

If that is the cause, decide which side it belongs to. A stub that loses a push race is a fixture fault, but real agents
race the same way, so check that the loop's reading of such a run is right before only hardening the stub.

No longer timeouts or retries as the fix: a test that passes only with more time still hides the cause.

Tests that prove it: the criteria above, over tests/helpers/drain-fixture.mjs. A retry wrapper around a test does not
count.

Agent decision (2026-11-06, yolo): acceptance criteria written while minting, and AC1 and AC2's checks pass today because the failure is intermittent. Why: no single command fails reliably until the cause is known, so AC1 asks for a test that forces the condition and AC2 for the repeated run, with its evidence in the pull request. Alternatives: a check that runs under generated load (rejected: slow, and it would itself flake); a review item with no command (rejected: lint requires a check).

Cause (found 2026-11-08, reproduced in a node:22 Linux container with 2 CPUs; 3 of 48 launch-spacing runs failed,
macOS 0 of 26). Two collisions, both when one stub agent lands while another is live:
- In ops/drain.mjs. When main moves under a live run, mainMovedNotice reads the run's worktree with `git status`
  (pathsOf), and `git status` refreshes the index while holding index.lock. The live agent's own rebase onto the base
  then failed with "index.lock: File exists" and left a rebase-merge directory, so its continuation failed too and the
  task was reported failed. A real agent hits the same lock. Both of the loop's worktree reads (pathsOf, worktreeWork)
  now pass --no-optional-locks, as ops/stranded_tasks.mjs already does.
- In the fixture. Every worktree shares the main checkout's origin/<base> ref, so a stub's `git fetch` could lose that
  ref's lock to another fetch and end the run without landing. That lock is mandatory, and an agent retries it, so the
  stub's landing loop now retries a failed fetch as it already retried a rejected push.

Agent decision (2026-11-08, yolo): this task closes the launch-spacing flake that reddened two main pushes on 2026-11-07 (runs 42395893380, 42401712946), not a new task minted for it. Why: its table already names that test and its lead was the cause. Alternatives: mint a separate 1-point task for the spacing test alone (rejected: a duplicate of this one); fix only the stub (rejected: the index lock is the loop's, and real agents hit it).
Agent decision (2026-11-08, yolo): the regression test that forces the condition is in tests/inbox.test.mjs, beside the other main-moved tests, and the cause is recorded beside the launch-spacing test in tests/drain.test.mjs. Why: the lock is taken by the inbox's main-moved read, and that file's fixtures make it a deterministic check (a stale index stat, then a landing). Alternatives: a timing loop in drain.test.mjs (rejected: it would itself flake); a git wrapper on PATH that records its arguments (rejected: it tests the spelling, not the lock).
