---
id: BF-MWX9MNRAR3RJ
title: Stop the drain and update-freeze tests leaving helper processes running after a failed or interrupted run
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/test-process-leak.test.mjs has the test 'an interrupted drain or update-freeze test leaves no helper process': it starts `node --test` on a drain test that holds a stub agent live and on tests/run-update-freeze.test.mjs's 'a worker outliving its group leader retains the freeze until the last member exits' as child processes with their own temp root, ends each with SIGKILL once its helper has started, and within 10 s no process remains whose arguments or working folder name that temp root. It fails on the code before the fix, where `agent-stub.mjs` or `leader.mjs` and its `setInterval` child are still running."
    check:
      command: "grep -q 'an interrupted drain or update-freeze test leaves no helper process' tests/test-process-leak.test.mjs && node --test tests/test-process-leak.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "tests/drain.test.mjs and tests/run-update-freeze.test.mjs pass five runs in a row, and after them `ps -axo command=` shows no `tests/fixtures/drain/agent-stub.mjs` and no `leader.mjs` process started by those runs."
    check:
      command: "for i in 1 2 3 4 5; do node --test tests/drain.test.mjs tests/run-update-freeze.test.mjs >/dev/null || exit 1; done; ! ps -axo command= | grep -E \"$PWD/tests/fixtures/drain/agent-stub.mjs\" | grep -v grep | grep -q ."
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/fixtures/drain/agent-stub.mjs }
    - { kind: path, ref: tests/run-update-freeze.test.mjs }
    - { kind: path, ref: tests/helpers/drain-fixture.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: tests/test-process-leak.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/fixtures/drain/agent-stub.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/run-update-freeze.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: ["tests/test-process-leak.test.mjs", "tests/fixtures/drain/agent-stub.mjs", "tests/fixtures/drain/*.mjs", "tests/run-update-freeze.test.mjs", "tests/helpers/*.mjs", "tests/fixtures/darwin-tests.json", "tests/fixtures/review-coverage-extra/*.json"]
    changes: []
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21c6c-088e-7110-b7de-64eb24831d10, usage: { input: 116654, cache_read: 8148736, output: 30786 }, context_pct: 30.7 }
---

## Review note (2026-11-27, at the operator's request before the first Morse grant)

Two corrections; the checks are unchanged.

- **A wrong citation.** The text cited BF-MW3DJISP8OAW (seedling temp folders and worktrees) for this test file
  hanging its shard. The tasks that record it are BF-MWEUHNVO3AVF and BF-MWIM25ZUHNBS; the text now names them,
  and the fixes that followed.
- **A write it does not need.** It listed `ops/test_affected.mjs` to add the new test file's coverage row, but
  that row goes in a JSON file under tests/fixtures/review-coverage-extra/, which the script reads. Listing the
  script put the task on the Router's high severity list for a change it never makes. The write set and the
  sentence under "Tests that prove it" now name the fixture folder, and `consequence: low` stands.

AC2 passes today: the leak did not reproduce in five runs on this machine. AC1, a named test, carries the work and
fails today.

Found by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F7 and "Found work"). Orbit's own tests leave
helper processes running for days when a run fails or is cut short.

## Measured (2026-11-26, one developer machine, top's MEM column)

Re-parented to launchd and still running:

| Process | Age | Memory with its children |
|---|---|---|
| `tests/fixtures/drain/agent-stub.mjs <run folder> {"hold":"release"}`, two of them, from a worktree since removed | 12 days | 32 and 31 MB |
| `leader.mjs` in a `makeProject` temp folder since removed, three of them, each with a `node -e setInterval(()=>{},1000)` child | 4 to 7 days | 42, 39 and 37 MB |

182 MB with a seventh orphan that is not a test's (a `tail -F` on a drain log, 7 days). The same machine's temp
folder held 51,741 leftover folders from test runs (3.1 GB on disk), which is disk, not memory, and is recorded here
only so the fix looks at both when it adds clean-up.

## Root-cause hypothesis

Both helpers are stopped only by the test's own happy path, so a test that fails an earlier assertion, times out or
is killed leaves them:

- `tests/fixtures/drain/agent-stub.mjs:39`: a stub told to hold waits in a 40 ms loop until its release file
  appears, and gives up only when the fixture's base folder is gone. A test process that dies leaves the base folder
  in place, so the stub polls for ever. The two stubs found still had their base folders 12 days on.
- `tests/run-update-freeze.test.mjs:76`: the test writes `leader.mjs`, which starts a child that never exits, and
  kills the pair by process group at line 86. An assertion that throws before that line, or a killed test process,
  skips the kill. BF-MWEUHNVO3AVF and BF-MWIM25ZUHNBS record this same file hanging its shard (BF-MWHWB8UY03O6,
  #1290, and T-MWN0DTZNNNI8, #1503, fixed the hangs they found), which is one way to get there.

Confirm by killing each test mid-run (AC1) before changing anything. Refuted if the helpers exit by themselves and
the orphans came from some other path; then find that path first.

## What to change

Give each helper a bound that does not depend on the test finishing: the stub exits when the process that launched
its test is gone or after a stated maximum hold; the leader test registers its kill in `t.after` before it starts
the leader. Search the other fixtures for the same pattern (a detached helper stopped only on the happy path) and
list what is found as found work.

## Tests that prove it

The new file tests/test-process-leak.test.mjs, which needs its row in the test coverage map like any new test
file: a JSON file in tests/fixtures/review-coverage-extra/, which `ops/test_affected.mjs` and
tests/review-inventory.test.mjs both read. It is a timing test: choose bounds with a wide margin and record
the measured times in the pull request. The failure mode: a helper whose launcher's pid has been reused by another
process still exits.

## Checks that pass before the work

AC2's check passes before the work (`orbit backlog lint --run-checks`, 2026-11-26): the orphans come from failed and
interrupted runs, and five clean runs leave none. It stays as the guard that the fix does not break the happy path;
AC1 is the test that fails before the fix.

## Investigation (2026-11-27)

Root-cause hypothesis: detached helpers outlive the test process because the drain hold loop
(tests/fixtures/drain/agent-stub.mjs:39) checks only a release file/base directory and the
update-freeze leader/interval child (tests/run-update-freeze.test.mjs:80) have no owner lifetime
bound. Killing the runner's process group while leaving its temp root intact confirms this if
helpers remain after 10 seconds; spontaneous exit would refute it.

Reproduction before changing helpers: `node --test tests/test-process-leak.test.mjs`.
The interrupted drain case failed after its 10 second deadline with agent-stub.mjs still live.

The barrier-assisted second reproduction confirmed both paths: after 10 s, the drain agent
was reparented to PID 1; the freeze wrapper, leader and setInterval child all remained live.
The harness kills the runner's process group (including Node's test-file worker), retains
the temporary root during the assertion, tracks descendants, and reaps survivors even on red.

Fix: tests/helpers/test-owner.mjs identifies the owning test process by PID and ps start
time, polls every 500 ms, and sets a monotonic 120 s maximum lifetime as a fallback for
unreadable probes or same-second PID reuse. The drain fixture passes its test owner's
identity across the detached dispatch boundary. Both the freeze leader and child watch the
test owner, so killing the leader in the normal test does not prematurely end its child.
The test also registers group cleanup before launch. The interruption-only release barrier
prevents the fast freeze test finishing before the harness can kill it.

Agent decision (2026-11-27, yolo): Share a test-only owner watchdog with a 120 second ceiling and 500 ms probes. Why: owner death stops helpers promptly while an independent ceiling bounds ambiguous identity probes. Alternatives: t.after alone (rejected: SIGKILL skips teardown); PID existence alone (rejected: PID reuse keeps helpers alive).

Found work: BF-MWYT3XKBLN06, Bound the held Aristotle player fixture when its test is interrupted.
The fixture's hold-file loop has no bound; normal speech.close teardown covers assertion
failures but cannot run on interruption. Other inspected candidates include morse-codex-server's
intentional stubborn mode and provider-launch's intentional timeout/grandchild modes: these
are deliberate cancellation fixtures, not additional confirmed happy-path-only leaks.

Lesson: none. The violated lifetime invariant is captured in the regression tests.

## Local validation

AC1 passed after the fix; the final affected run measured cleanup at 619 ms for drain
and 599 ms for update-freeze, against the 10000 ms bound. PID-reuse and maximum-lifetime
cases passed. AC2 passed five consecutive complete runs (55 tests each), followed by
an empty process scan for the drain agent, leader and watchdog interval child.
The final `orbit test affected` selection ran 24 files: 682 tests passed, none failed.
Backlog lint passed. AC3 stays unmarked locally; proposed closure is conditional on CI.
