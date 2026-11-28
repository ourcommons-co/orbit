---
id: BF-MUYXRBTQ5DO9
title: Capture and fix the intermittent npm test failure in the program and chain-usage suites
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-08
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The failing test is named: running `node --test tests/program.test.mjs tests/chain-usage.test.mjs` repeatedly (at least 20 passes, or under the load that reproduces it) identifies the test that fails intermittently, and the task records its name and the cause (ordering, timing, shared temp state or a real race). A named test or a deterministic variant of the failing one reproduces the cause, fails on the code before the fix and passes after it."
    check:
      command: "node --test tests/program.test.mjs tests/chain-usage.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Twenty consecutive passes of `node --test tests/program.test.mjs tests/chain-usage.test.mjs` all succeed after the fix."
    check:
      command: "for i in $(seq 20); do node --test tests/program.test.mjs tests/chain-usage.test.mjs >/dev/null || exit 1; done"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1 (run 2026-10-08-1-research-0-1). Unit 1 reported: "node --test
tests/program.test.mjs tests/chain-usage.test.mjs failed 1 of 183 on one pass with no code change (183/183 before
and after); failing test name not captured". Unit 2 reported the same discovery: "intermittent npm test failure
recurred once in four runs (name not captured)". A flaky suite costs every unit a re-run and can turn a green
change red in CI, so find the test, name the cause and make it deterministic.

## Investigation and fix (2026-10-08)

Seven unmodified combined-suite runs passed (four sequential, three concurrent); twenty extra repetitions of
the short timeout/worktree tests also passed. Widening the scheduler window before PID observations by 100 ms
then reproduced two failures in the unmodified combined suite (195/197 passed):

- `program dry run faults log health and a failed replan without planning`: expected `dry-replan`, got
  `dry-timeout`.
- `program dry retry without a clock and elapsed timeout both return dry-timeout`: expected `dry-timeout`, got
  `program-complete`.

The cause is a real race between the run-log snapshot and the subsequent PID observation. A quick supervisor
can publish `supervisor-stop` and exit between them. Reconciliation then records `launch-failed: supervisor gone`
from the stale snapshot, losing the actual fault. Independently, the lane reducer can see the exited PID and
admit a replacement before `run-ended` records the first run's fault; that replacement can complete the program
instead of applying the retry. This is not shared fixture state or test ordering.

The scheduling probe was an external Node preload, used only for reproduction, leaving repository code
unchanged. It wrapped `process.kill(pid, signal)` with
`if (signal === 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)` before delegating to the
original function. Run with `NODE_OPTIONS=--import=<probe.mjs> node --test tests/program.test.mjs
tests/chain-usage.test.mjs`. The two original failing tests pass with that same probe after the fix.

Five named `BF-MUYXRBTQ5DO9:` regressions in `tests/program.test.mjs` force the interleavings without sleeps:
unreconciled lane reuse, supervisor stop publication, the worker's final unit/cost, a newly published surviving
worker, and a malformed final log. All five fail on the original production code and pass with the fix;
`node --test --test-name-pattern=BF-MUYXRBTQ5DO9 tests/program.test.mjs` is the focused check. The failure-mode
case verifies corrupt final JSON is reported without publishing `run-ended`.

Agent decision (2026-10-08, yolo): refresh member logs after observing supervisor/worker exit, and keep a started
run's lane occupied until its `run-ended` is recorded. Why: preserves the final stop reason and accounting,
waits for orphan workers, and prevents scheduling from skipping the playbook. Alternatives: sleeps, larger
timeouts, retries, or a dry-run-only barrier would hide or leave the production race. The eligibility rule is
documented in `docs/PROGRAM.md`.

Validation: AC1's combined command passed 202/202 tests. The exact AC2 twenty-pass loop completed with twenty
consecutive successful runs, exit 0. AC3's `npm test` passed 1182/1182 tests, exit 0. No production code or tests
changed during the twenty-pass loop.
