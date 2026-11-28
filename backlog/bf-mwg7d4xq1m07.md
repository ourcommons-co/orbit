---
id: BF-MWG7D4XQ1M07
title: "Stop the backlog observer closing file watchers on its event loop: each close takes about 0.4 s on macOS"
type: BF
status: TODO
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
