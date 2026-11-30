---
id: BF-MWG7D4XQ1M07
title: "Stop the backlog observer closing file watchers on its event loop: each close takes about 0.4 s on macOS"
type: BF
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-14
kind: bugfix
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With the real observer watching a fixture repository of at least 47 linked worktrees, the test 'the observer leaves promptly however many watchers it holds' in tests/backlog-state.test.mjs passes: after a fresh snapshot, SIGTERM ends the process within the bound the test names, its socket and owner lock are removed, and a ping sent while it replaces a watcher after a rename event is answered within the test's bound. On macOS it fails on the code before the fix; the test says so where it cannot fail on Linux."
    check:
      command: "grep -q \"^test('the observer leaves promptly however many watchers it holds'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_observer.mjs }
    - { kind: path, ref: tests/backlog-state.test.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_observer.mjs, ac: [AC1] }
    - { kind: path, ref: tests/backlog-state.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/backlog_observer.mjs, tests/backlog-state.test.mjs, changelog.d/bf-mwg7d4xq1m07.md]
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ccc-653b-7990-a760-c851f8720ae8, usage: { input: 57383, cache_read: 732416, output: 2690 }, context_pct: 14.5 }
---

## Review note (2026-11-27, checked at 086665a8)

Still present. `cleanup` closes every watcher synchronously (ops/backlog_observer.mjs lines 46-50), and
replacement closes happen at lines 180, 185 and 189 and in three other places. The two many-worktree tests end the
observer with SIGKILL for exactly this reason (tests/backlog-state.test.mjs, about lines 688-689).

Build the test on the file's `manyWorktrees()` fixture, ending the observer with SIGTERM, with the exit bounded at
about 5 s and the ping at 1500 ms or less, as the neighbouring test does. The defect shows only on macOS, so the
task needs a macOS machine (`macos-only`); on Linux the test can pass before the fix, and it says so.

The last paragraph below, about the flaky watch-update test, belongs to BF-MWESTRQOJVVM and is not part of this
task. The check greps for the named test at the start of a line, so it fails today. Points: 5. Complex: signals and
the exit path that holds the lock. Files this task creates: changelog.d/bf-mwg7d4xq1m07.md.

Several open tasks write the observer and its test file (ops/backlog_observer.mjs, lib/backlog-index.mjs,
tests/backlog-state.test.mjs): BF-MWAO0VWN2PXJ, BF-MWAOFV7Z8OAT, BF-MWESTRQOJVVM, BF-MWG7D4XQ1M07, BF-MWG7D566WWFH,
EN-MWX9MMLK1GIH and BF-MWYBSBJVBYLC. None is a prerequisite of another; whichever lands later merges `origin/main`
first. BF-MWAO0VWN2PXJ and BF-MWAOFV7Z8OAT make small changes to the same `cleanup` and close loop:
this task is better landed after them.

Found while fixing T-MW22UH220H30. On macOS, `FSWatcher.close()` is synchronous and slow when a process holds many
watchers: a script that opened 184 `fs.watch` watchers on the task folders of 47 worktrees opened them in 80 ms and
took 81.6 s to close them, about 0.44 s each (Node 22, Darwin 25.6, a loaded machine). The observer
(`ops/backlog_observer.mjs`) holds about five watchers for each worktree and closes them on its event loop:

- `cleanup`, on exit: after SIGTERM the observer of a 48-worktree fixture took 47 s to leave, and held its socket and
  owner lock for that time. T-MW22UH220H30's two tests kill it with SIGKILL for that reason.
- `watchers(entry)`: on a `rename` event, on a watcher error, and for each path no longer wanted. Each close holds the
  loop for the same time, so a ping waits behind it. This may be part of the stalls of up to 2.1 s that
  T-MW22UH220H30 reported; that task removed the serialising, not this.

Root-cause hypothesis: libuv's FSEvents backend rebuilds the process's one event stream on every watcher added or
removed, and the close waits for it. Confirm with a profile or a timing of `close()` alone before fixing; a profile
that shows otherwise replaces this.

Directions, for the agent to choose from with evidence: do not close watchers on exit, since the process is leaving;
watch fewer paths (one recursive watcher for each worktree's task folder parent, or one for the repository); close
off the reply path, a few for each tick.

Tests: tests/backlog-state.test.mjs, against the real observer. A timing test, so choose a bound with a wide margin
and record the measured times in the pull request. A failure mode: a watcher whose path is gone is still replaced,
and its error is still reported in `watchErrors`.

Also seen on the same loaded macOS machine (load average 12 to 16), on the code before and after T-MW22UH220H30:
'observer concurrent startup and subscribers share a collector; direct writes arrive through watchers' failed with
`watch update missing` in five of nine runs, its watch event arriving after the test's 10 s. Check whether the
watcher set-up or FSEvents latency explains it while timing the closes.

## Investigation (2026-11-30)

Root-cause hypothesis before implementation: synchronous FSWatcher.close() in cleanup and the rename/error/prune paths blocks the observer event loop on the affected macOS FSEvents runtime. Confirmation requires timing close() alone with the real 48-worktree observer and a bounded SIGTERM regression failing on the unchanged parent (825393d427b264eef5012590e13da2d66d2521ac). If close() remains fast on the reported Node 22 runtime, that refutes the proposed cause and requires further investigation.

The new regression passes on Node 26.13.1 / libuv 1.53.0 before any implementation change: eight rename closes took 1–5 ms, slowest ping 176 ms, SIGTERM 582 ms. Initial test attempts exposed FSEvents startup coalescing, so the test retries atomic config saves until every targeted watcher has delivered a rename and reopened; it does not use a sleep as readiness.

The unloaded host also passes the native case on Node 22.23.5 and 22.13.1 (native closes 1–19 ms, exits 346–722 ms). This does not confirm the proposed libuv internals. Revised, confirmed hypothesis: the synchronous close loops aggregate backend close latency on the reply and exit paths. A real-observer seam imposing the reported 400 ms minimum per native close confirms this before any runtime edit: `node --test --test-name-pattern='the observer leaves promptly however many watchers it holds' tests/backlog-state.test.mjs` fails on unchanged parent code, with ping 2440 ms and SIGTERM killed at 5013 ms. The seam separately records actual native close time; it makes no claim that this unloaded host naturally reproduces the loaded-machine cost. The native case remains in the regression alongside the modeled-cost case.

Agent decision (2026-11-30, yolo): skip watcher closes during exit and retire live watchers at most one per event-loop turn, with native and modeled-latency regression cases. Why: this is the smallest fix matching the supplied direction to close a few per tick and verifies responsiveness independently of host load. Alternatives: move watchers to a worker process (rejected: adds IPC, ownership and startup failure modes); replace the watcher layout with recursive repository watches (rejected: changes event filtering and platform behavior beyond the confirmed cause).

## Cause and validation

The cause is the synchronous close loops at parent `ops/backlog_observer.mjs:47-50` (exit) and `:180,185,189` (prune, rename, error), also present in native harness and plan watchers and disable/expiry paths. Eight closes at the reported latency serialize seconds of work before the observer can answer a ping; exit closes every handle before removing the owner lock. The fix detaches retired change/error callbacks immediately, drains one close per event-loop turn across all these paths, and lets the OS release handles at process exit. Old callbacks cannot invalidate or delete a replacement watcher while their handle waits to close.

After the fix, the named real-observer regression passes: native case ping 180 ms / SIGTERM 15 ms; modeled 400 ms case ping 808 ms / SIGTERM 143 ms. Bounds are 1500 ms and 5000 ms. Both cases assert socket and owner-lock removal. The missing-path test injects a native-style error after a directory disappears, verifies real watch retries, retains watchErrors while ENOENT prevents replacement, and clears the error once the path is restored. The shared many-worktree fixture's other observers now stop with SIGTERM too, with SIGKILL only as a failing deadline fallback.

Sibling search: all watcher-close sites in this observer now use the same retirement path. The only other fs.watch user in nearby ops/lib runtime code is Einstein's single report-directory watcher, which has no many-watcher close loop. Existing cleanup-folder and stale-watch-error findings remain tracked by BF-MWAO0VWN2PXJ and BF-MWAOFV7Z8OAT; the unrelated watch-update timing task remains BF-MWESTRQOJVVM. No new found work.

AC2 remains conditional on the final pull request's ci-ok evidence; no local full-suite run or local suite-green mark.

Final local checks before closure staging: the exact AC1 command passed all 34 tests on macOS / Node 26.13.1 (native ping 112 ms, exit 10 ms; modeled-cost ping 803 ms, exit 9 ms). The nine other affected files passed all 160 tests. Node 22.13.1 also passed the four regression/error cases (modeled-cost ping 823 ms, exit 8 ms). Natural slow-close reproduction remains load-dependent; the explicit modeled case is the before/after failure proof.

Continuation validation (2026-12-01): the worktree lock names this launch’s Codex ancestor process, so ownership is valid without a takeover. Rebased the retained implementation cleanly onto origin/main 4e49d80a99d29753925c20507e8ae0c2a9dda77a. The exact AC1 command passed all 34 tests: native rename ping 156 ms, close() alone 1–17 ms, SIGTERM exit 19 ms; modeled 400 ms close case ping 801 ms, SIGTERM exit 12 ms. The nine other affected files passed all 161 tests (195 total). Closure is proposed conditional on final-head ci-ok; AC2 remains unmarked locally.
