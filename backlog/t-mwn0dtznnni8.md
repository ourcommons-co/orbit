---
id: T-MWN0DTZNNNI8
title: tests/run-update-freeze.test.mjs can hang with no child process and no timeout
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "'a worker outliving its group leader retains the freeze until the last member exits' in tests/run-update-freeze.test.mjs waits for the group's freeze record (a record with holder.pgid) before it uses it, through one shared helper that waits with the file's own bounded until. The test 'the group record wait returns only once the record is published' drives that helper against a fixture home whose record (setFreeze with a group holder) is published only after the wait has begun, and against one where it never is, where the helper rejects with its own message and no TypeError (its bound passed in, so the case is short). It fails on the code before the fix, where that test reads the store once."
    check:
      command: "grep -q 'the group record wait returns only once the record is published' tests/run-update-freeze.test.mjs && node --test tests/run-update-freeze.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "A test of this file that fails after f.start leaves no process or handle that keeps the file alive. The test 'a failure after start ends the file within its bound' runs, as a child process bounded at 60 s, a scratch test file that imports the shared fixture, starts with f.start a supervisor that spawns a detached worker which inherits its stdio and has no freeze record, waits for the worker's receipt and then throws. The child exits by itself with a nonzero status inside the bound, its output names the thrown error, and the worker's pid is gone. The test ends the worker itself if the child did not. With the fixture's teardown as it was, the child is still alive at the bound."
    check:
      command: "grep -q 'a failure after start ends the file within its bound' tests/run-update-freeze.test.mjs && node --test tests/run-update-freeze.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
      timeout_s: 900
spec:
  inputs:
    - { kind: path, ref: tests/run-update-freeze.test.mjs }
    - { kind: path, ref: tests/helpers/owned-processes.mjs }
    - { kind: path, ref: lib/run-update-freeze.mjs }
    - { kind: path, ref: lib/run-update-freeze-cli.mjs }
  outputs:
    - { kind: fixture, ref: "tests/helpers/run-update-freeze-fixture.mjs: until, the group record wait and the fixture, moved out of the test file", ac: [AC1, AC2] }
    - { kind: fixture, ref: "the fixture's teardown ends every process group below each started child and closes its pipes, whether or not a record was published", ac: [AC2] }
  effects:
    writes: ["tests/run-update-freeze.test.mjs", "tests/helpers/run-update-freeze-fixture.mjs", "tests/fixtures/review-coverage-extra/run-update-freeze.json", "backlog/t-mwn0dtznnni8.md"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20a9d-04c8-7672-b145-31db9b121e3e, usage: { input: 66061, cache_read: 1108096, output: 6732 }, context_pct: 17 }
---

## What is wrong

Found while working T-MWLPQQB5XIQV (2026-11-18). Running the 20 files `orbit test affected` listed in one
`node --test` call on a loaded laptop, tests/run-update-freeze.test.mjs never exited: the run sat for 16.5 hours
until it was killed by hand. Two faults, one behind the other:

1. 'a worker outliving its group leader retains the freeze until the last member exits' waits for the descendant's
   receipt file, then reads the freeze store once: `readFreezes(...).records.find(r => r.holder?.pgid)`. Under load the
   record was not there yet, so `group` was undefined and the next line threw
   `TypeError: Cannot read properties of undefined (reading 'holder')`.
2. After that failure the file's process stayed alive with no child process (`pgrep -P` showed none), and node
   reported, once killed, `Promise resolution is still pending but the event loop has already resolved` for the
   file. The other 14 tests in the file had all passed. Something the failed test started (`f.start`, the tracked
   groups, or the fixture's cleanup) is never settled when the test throws before its own kill, and the file has no
   timeout, so a one-line race becomes an unbounded hang.

Alone, the file passes (15 of 15, about 50 s), so the first fault is a race under load.

## How

Follow templates/kinds/bugfix.md. Reproduce the first fault by delaying the freeze record's publication (or by
calling the read before the record exists) and the second by throwing after `f.start`. The earlier hypothesis, that
the fixture's `t.after` awaits `run.ended`, is refuted by reading it: no hook awaits `run.ended`. Hypothesis to confirm
or refute: `f.start` pipes the supervisor's stdout and stderr, and `spawnFrozen` starts the worker in a group of its own
with `stdio: 'inherit'`. Teardown tracks the groups it reads from published records, so a worker with no record yet
outlives the killed supervisor, reparented (hence no child process), and holds the pipes the test file reads.

The fix rule:

- Move `until`, `fixture` and a new `groupRecord` wait to tests/helpers/run-update-freeze-fixture.mjs, so the regression
  test's scratch file can import them, and add that helper's row to
  tests/fixtures/review-coverage-extra/run-update-freeze.json. The moved fixture still ends its groups through
  `ownedProcesses`.
- Teardown, before it ends anything, tracks the process group of every live descendant of each started child (one
  `ps -A -o pid=,ppid=,pgid=` snapshot, under `LC_ALL=C`; never its own group) beside the groups in the records, and
  after they are ended destroys each started child's stdout and stderr.
- The scratch file is run as `node <file>` with `NODE_TEST_CONTEXT` removed from its environment, as
  tests/chain-isolation.test.mjs does, and through `spawnExited` with a timeout.
- Change no file under lib/ or chain/: the supervisors' own behaviour is not the fault here.

Not in scope: a suite-wide `--test-timeout` (a separate decision; CI's job timeout bounds it there).

Related, not depended on: BF-MWEUHNVO3AVF and BF-MWIM25ZUHNBS are about the same test file. The wait BF-MWEUHNVO3AVF's
first criterion asks for, in the reused-group test, landed with BF-MWHWB8UY03O6, and its second criterion asks for the
teardown this task fixes; BF-MWIM25ZUHNBS looks for the test that hung a full macOS run, which this teardown may also
end. Whichever is worked later starts from what the earlier one left, and this task closes neither.

Agent decision (2026-11-23, yolo): name two new tests and split the criterion in two. Why: the old check ran a file that already passes. Alternatives: keep the bare node --test check (rejected: passes today); one test for both faults (rejected: the two fail for different reasons).
Agent decision (2026-11-23, yolo): move the fixture to a helper. Why: the failing run must be a separate process using the real fixture. Alternatives: a failing test switched on by an environment variable in this file (rejected: leaves a test that fails by design in the suite); a copy of the fixture in the scratch file (rejected: proves nothing about the real one).

## Tests that prove it

- AC2's test, in tests/run-update-freeze.test.mjs: a failure after `f.start` ends the scratch file's process within the
  bound, asserted on its own exit, with the worker gone.
- AC1's test, and the outliving-worker test reading the record only once it exists.

## Investigation

Root-cause hypothesis (before fix): a receipt precedes freeze publication, so the single read can return undefined. On failure, fixture teardown knows only the supervisor and published groups; an unpublished detached descendant survives with inherited stdout/stderr pipes and keeps the test process alive. A delayed publication returning undefined and a scratch failure timing out confirm this; spontaneous scratch exit with the worker gone would refute it. No after hook awaits run.ended.

The unchanged single-read behavior, extracted with the original fixture for reuse, fails `node --test --test-name-pattern='the group record wait' tests/run-update-freeze.test.mjs`: actual undefined instead of the later record id.

The original teardown (only moved, unchanged) fails `node --test --test-name-pattern='the group record wait|a failure after start' tests/run-update-freeze.test.mjs`: scratch child status null, signal SIGTERM, ETIMEDOUT after 60099 ms. The initial publication-test holder used an invalid start time; corrected to the real fixture child's processHolder identity and reran that regression separately, observing undefined versus the published id. Both regressions pass after the fix (400 ms and 428 ms). This confirms the inherited-pipe hypothesis at tests/helpers/run-update-freeze-fixture.mjs: start pipes stdout/stderr, and the old teardown only tracked records. lib/run-update-freeze-cli.mjs spawns with stdio inherit and lib/run-update-freeze.mjs makes that worker detached.

Fix: share the bounded record wait, capture descendant groups from one locale-stable ps snapshot before ending any group, retain ownedProcesses reaping/removal, and destroy started children's pipes afterward. The scratch file imports the actual fixture, drops NODE_TEST_CONTEXT, and uses a 60-second spawnExited bound with SIGKILL on timeout. No runtime behavior changed.

Sibling search: the reused-group test already waited for publication; it now uses groupRecord too. Nearby freeze tests introduce no additional instance of this receipt/single-record-read race. Related BF-MWEUHNVO3AVF and BF-MWIM25ZUHNBS remain open as requested. Lesson: none (the invariant is captured by regressions).

Agent decision (2026-11-24, yolo): use SIGKILL at the scratch child's 60-second timeout. Why: a timed-out failure regression needs a hard bound. Alternatives: default SIGTERM (rejected: can be handled without exiting); suite-wide timeout (rejected: explicitly outside scope).

Validation integration: the affected checks identified the repository's shared readPs requirement and the coverage inventory's tracked-file requirement. Teardown now uses readPs(null, fields pid/ppid/pgid), which performs the one all-process snapshot under LC_ALL=C and rejects unknown readings; the new helper is staged for inventory. No safety exemption was added.
