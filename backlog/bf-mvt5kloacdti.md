---
id: BF-MVT5KLOACDTI
title: Start the worktree picker test driver's startup deadline after the fixture's hold, so the refresh test passes under host load
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [BF-MVSUJ8QNOGZA]
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "'worktree picker refresh: controlled child scheduling preserves two real automatic generations' in tests/ops-ui.test.mjs passes three runs in a row on a host whose load average is at least 30, and still fails when the picker publishes before the held child starts (its `publications[0].at >= 6000` bound) or skips the three-second idle gate (its `>= 2900` bound). When the PTY run ends with no publication, its assertion message says so and names the deadline that expired, not only the raw terminal output."
    check:
      command: "grep -qF 'worktree picker refresh: a startup hold longer than the PTY startup phase still reaches every publication' tests/ops-ui.test.mjs && node --test --test-name-pattern 'worktree picker refresh' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 240
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/helpers/sibling-producer-pty.py }
    - { kind: path, ref: tests/helpers/worktree-refresh-fixture.mjs }
    - { kind: path, ref: tests/ops-ui.test.mjs }
  outputs:
    - { kind: fixture, ref: tests/helpers/sibling-producer-pty.py, ac: [AC1] }
    - { kind: path, ref: tests/ops-ui.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/helpers/sibling-producer-pty.py, tests/helpers/worktree-refresh-fixture.mjs, tests/helpers/sibling-producer-fixture.mjs, tests/ops-ui.test.mjs, tests/fixtures/review-coverage.json]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22cb9-87c7-7e62-9534-4f5c6e5c5b7d, usage: { input: 53185, cache_read: 1147008, output: 2614 }, context_pct: 13.3 }
---

## Review note (2026-11-27, checked at 8d7d78b2)

Partly done, with one cause left. BF-MVSUJ8QNOGZA is DONE (#1054), and a later commit gave the PTY driver phased
deadlines and a message that names the deadline when nothing is published, which meets the last sentence of AC1.
The test is now at about line 3710 of tests/ops-ui.test.mjs (not "near 3100"), and the hold it uses was raised to
8000 ms, so the criterion's `>= 6000` bound now reads `>= 8000` in the test.

**The cause that remains.** The driver's start-up phase begins when the PTY starts
(tests/helpers/sibling-producer-pty.py line 21, `deadline = started_at + 10`), and the fixture's deliberate hold
(tests/helpers/worktree-refresh-fixture.mjs, the `sleep` of the start-up delay) runs inside that phase. With an
8 s hold, about 2 s are left for sourcing the shell layer, the producer's gate and the picker entering raw mode.
Under load that budget runs out first.

**The criterion's check is replaced.** The old one ran the existing test three times and needs a host at load 30,
which a worker may not create; on this machine it passed three times out of three. The fix is deterministic
instead: the fixture writes a marker file straight after its hold, and the driver restarts its start-up phase
once when that file appears. The new test, 'worktree picker refresh: a startup hold longer than the PTY startup
phase still reaches every publication', uses a hold of 10.5 s, longer than the whole phase, and asserts the three
publication markers in order. It fails on the code before the fix whatever the load, with the driver's own
"deadline awaiting producer/raw readiness" message. The check greps for it and runs the picker-refresh tests by
name, so it fails today.

The project's history has a rule for this driver (PHBEAC8533B14AD8CD12B4-S1-DEADLINE_ENV_OVERRIDE_FOR_FAILURE_MODE):
its deadline override in the environment may only shorten the default. Keep that; the restart after the hold
marker is the only thing that moves the deadline later, and it happens once.

No coverage map has a row for the Python driver, so a change to it alone selects no test: add the row (the file
listed last in the spec's writes, which this task creates). These PTY tests need macOS with fzf; the Ubuntu
runners install none and skip them, hence `macos-only`. Points: 2. tests/ops-ui.test.mjs is written by several
open tasks (BF-MVUTZYVQIA76, BF-MWG795346J41, BF-MWU26XM5KJM5): no prerequisite among them; whichever lands later
merges `origin/main` first.

The PTY test 'worktree picker refresh: controlled child scheduling preserves two real automatic generations'
(tests/ops-ui.test.mjs, near line 3100) holds the picker's child for 6 s (`startupDelayMs: 6000`), then expects
three publications (WT_INITIAL, WT_GENERATION_1, WT_GENERATION_2) and six producer trace events across the real
three-second idle gate. Under host load the PTY run ends first: the result has events `['producer-started-before-raw']`,
no publications and an empty trace, and the assertion message is the whole raw terminal output.

Evidence (2026-10-29, macOS, load average 86–141): it failed three runs out of three, 10–26 s each. One run was
alongside other test files, two were the test on its own. One of the two lone runs had ops/backlog_view.mjs and
ops/readiness.mjs back at origin/main's c40e9542, so the change in flight then (EN-MVRUA1RRAF8T) did not cause it.
Its sibling 'ctrl-r cannot replace a pending producer' is BF-MVSUJ8QNOGZA. Whether CI's Ubuntu shards miss the
deadline too was not checked.

Fix shape: find which deadline expires first under load (the sibling PTY driver's bound in
tests/helpers/sibling-producer-pty.py, or the fixture's own), and bound it by observed readiness, as
BF-MVOYLJCGV8IB did for the delayed worktree refresh tests, rather than by a wall-clock total. Keep the 6000 ms and
2900 ms properties the test was written to pin.

## Tests that prove it

- tests/ops-ui.test.mjs: the named test, three runs in a row under load, and still failing when either bound it pins
  is broken.

Operator decision (2026-10-29, at the Tranche 2 review): depends on BF-MVSUJ8QNOGZA, its sibling in the same
picker-refresh fixture, so the two under-load repairs land in sequence from the same understanding of which
deadline expires first, instead of two units editing one fixture at once. Not a duplicate: a different test and
a different bound.

Additional local observation (2026-10-30, T-MVTZXBIYE5NM): the unchanged controlled-child-scheduling assertion
failed once in a 20-file batch with test concurrency 2: 939 tests passed and this case failed after 10.48 s.
The child exited with status 1; its diagnostic was `PTY deadline before all keys were sent; awaiting 'WT_INITIAL';
next publication 'WT_INITIAL', last observed None`, with no publications. The same test passed unchanged on an
immediate targeted rerun in 15.17 s, observing all three publications and six producer events. The fixture now
holds startup for 8000 ms. This was local evidence, not a CI-red run; no duplicate task was minted.

## Investigation (2026-11-30)

Root-cause hypothesis: sibling-producer-pty.py:21 starts its ten-second startup budget before worktree-refresh-fixture.mjs's deliberate sleep. A 10.5-second hold must therefore exhaust producer/raw readiness before any row. Confirm with the named regression on the unchanged driver; refute if it reaches every publication.

Agent decision (2026-11-30, yolo): Use the review note's deterministic 10.5-second hold regression and a bounded hold-marker phase followed by one startup phase. Why: observed readiness isolates deliberate fixture delay without changing production timing. Alternatives: manufacture host load 30 (rejected: disruptive and nondeterministic); increase all driver deadlines (rejected: hides missing readiness and violates the bounded-phase intent).

Reproduction before the fix: `node --test --test-name-pattern 'worktree picker refresh: a startup hold longer' tests/ops-ui.test.mjs` failed in 10.3 s on parent driver (empty events/publications, `PTY deadline awaiting producer/raw readiness before first publication`). This confirms the hypothesis at sibling-producer-pty.py:21 and worktree-refresh-fixture.mjs:174. The fix will bound the hold separately by its requested delay plus the existing startup allowance, then reset startup once on its marker; publication timestamps remain relative to PTY creation.

## Verification and cause

The 10.5-second hold regression passes after the fix (17.9 s), with all three publication markers in order. Missing hold markers fail with a named hold deadline; repeated writes to a present marker still exhaust producer/raw readiness. The marker is observed once, before checking raw mode; publication timestamps still include the hold, and every later phase retains its ten-second bound. There was no environment deadline override in this parent driver's code, and none is introduced or lengthened.

The original controlled-child-scheduling test passed three consecutive runs on macOS with fzf, with one-minute load averages 33.28, 31.87 and 37.78 at the respective starts (18.1, 21.8 and 21.3 s totals). Test-only ESM loader mutations, outside the repository, removed the hold and separately changed the picker's idle threshold from 3 to 0: the unchanged original test failed respectively at `the picker child was held before startup` and `filter input still incurs the production three-second idle gate`. No production file was changed for these controls.

Coverage selection verified directly: selecting only tests/helpers/sibling-producer-pty.py with the canonical map returns tests/ops-ui.test.mjs and no unmapped paths.

Sibling search: remainingRefreshPicker in tests/ops-ui.test.mjs uses the same driver with a six-second hold, but has no reported over-ten-second hold in this task; its existing callers remain unchanged. Other PTY helpers have independent bounded phases and no corresponding fixture startup hold. The independent idle-gate assertion failure below is captured separately.

Found work: T-MX35Z0U9132M, Diagnose the worktree refresh idle-gate lower bound failing after successful startup (3 points, depends on this startup repair). The first exact AC1 run passed 15/16, failing the unchanged >= 2900 assertion after successful startup/publications; a diagnostic rerun passed. No timing assertion was weakened.

Exact AC1 command rerun: PASS, 16/16 tests, 160.4 s. The earlier gate assertion failure is retained as evidence in T-MX35Z0U9132M, not discarded or repaired by changing this startup fix. AC2 remains pending final-head ci-ok; no local full-suite run is claimed.

Agent decision (2026-11-30, yolo): Put the Python-driver coverage row in tests/fixtures/review-coverage.json and update the spec write path accordingly. Why: tests/test-affected.test.mjs:18 now requires Orbit to carry zero review-coverage-extra files, superseding the review note's old path. Alternatives: retain the requested extra file (rejected: violates the current zero-extra-map invariant); remove or weaken the invariant test (rejected: unnecessary policy change when the canonical map supports the same row).

Affected run: 596 checks, 595 passed; the sole failure was the zero-extra-map invariant above. All ops-ui and other PTY checks passed, including the original controlled scheduling case. The map-only correction is verified by rerunning the map consumers; unchanged PTY results remain applicable.

Continuation verification (2026-12-01): worktree ownership now matches this session. Rebased the preserved changes onto origin/main (db37f79) without conflicts. Exact AC1 check passed all 16 tests in 170.3 s on macOS with fzf; the ten affected files outside ops-ui passed all 270 tests. Proposed DONE closure remains conditional on final-head ci-ok; AC2 is intentionally unmarked locally. The violated invariant is retained in the long-hold regression and missing/repeated-marker failure modes; no additional skill or documentation is needed.
