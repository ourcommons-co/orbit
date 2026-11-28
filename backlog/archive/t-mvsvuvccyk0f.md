---
id: T-MVSVUVCCYK0F
title: Wait for a pid or group signalled with process.kill before removing its folder in teardowns (R3 siblings, pid variant)
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named case, 'a teardown waits for a signalled pid before it removes the folder', in tests/static-safety.test.mjs fails a test file whose after hook calls process.kill( and then rmSync or removeTree in the same hook with no await between them; it fails on the parent commit, and the four sites below are converted so it passes."
    check:
      command: "grep -rq 'a teardown waits for a signalled pid before it removes the folder' tests && node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The converted files pass: tests/acceptance-timeout.test.mjs, tests/ops-ui.test.mjs, tests/refresh-check-timeout.test.mjs, tests/run.test.mjs."
    check:
      command: "node --test tests/acceptance-timeout.test.mjs tests/ops-ui.test.mjs tests/refresh-check-timeout.test.mjs tests/run.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 3.418443, session: 83d1bb91-a804-4638-9a66-0be62d6080f2, usage: { input: 708, cache_creation: 95443, cache_read: 1922412, output: 20438 } }
---

Found while doing T-MVSR1A1AWNLU. That task's rule ('a teardown waits for a killed child before it removes the
folder', tests/static-safety.test.mjs) covers after hooks that call `.kill(` on a ChildProcess and then remove a
folder: they now await the child's exit or end it through tests/helpers/owned-processes.mjs. It leaves out
`process.kill(pid)`, which signals a pid (often a grandchild read from a pid file, or a whole group) rather than a
child whose exit can be awaited, so the same race survives there: the signal is sent, rmSync runs in the same
synchronous turn, and a process still writing (or exiting through its own handler) races the removal (ENOTEMPTY,
BF-MVHBIAXJUL0X). T-MVSR1A1AWNLU measured it: a child that writes as it exits failed the removal in 17 of 20 runs
when killed and removed in one turn, and 0 of 20 after waiting.

The sites at the time of writing (found with the rule's hook scanner, matching `process.kill(` instead of `.kill(`):

- tests/acceptance-timeout.test.mjs:46 `process.kill(<pid from a file>, 'SIGKILL')` then `rmSync(base, ...)`
- tests/ops-ui.test.mjs:2029 `process.kill(-child.pid, 'SIGTERM')` then `rmSync(dir, ...)`: a group, in a file the
  R3 file-level rule passes because it imports owned-processes.mjs elsewhere
- tests/refresh-check-timeout.test.mjs:72 `process.kill(<pid from a file>, 'SIGKILL')` then `rmSync(base, ...)`
- tests/run.test.mjs:393 `process.kill(<pid from a file>, 'SIGKILL')` then `rmSync(root, ...)`

A group goes through `endGroups` / `ownedProcesses` in tests/helpers/owned-processes.mjs. A lone pid that is not a
child needs a bounded wait until it is gone (tests/run.test.mjs:1943 polls `pidAlive` this way), or the process that
starts it can be spawned detached and tracked. Decide whether the static rule extends `unwaitedKill` to `process.kill(`
or adds its own case; either way the await between the signal and the removal is what it checks.

## Tests that prove it

- The static rule's named case above, with samples of a hook that signals a pid and removes (reported), one that
  awaits a liveness wait first (not reported), and one through the helper (not reported).
- A failure mode: a sample whose signal and removal sit in one hook with an `await` only after the removal is still
  reported.

## Cause

Hypothesis (confirmed): each of the four hooks calls `process.kill(pid)` (a grandchild's pid read from a pid file, or
a group as `-child.pid`), which only sends the signal, then `rmSync` in the same synchronous turn, and the rule's
scanner exempted it through its `(?<!\bprocess)` lookbehind. Evidence: a scan of every after hook under tests/ with
the lookbehind dropped named exactly the four sites and nothing else; the new named case, run against the parent
commit's four files (`node --test tests/static-safety.test.mjs`), failed with
`['tests/acceptance-timeout.test.mjs:47', 'tests/ops-ui.test.mjs:2122', 'tests/refresh-check-timeout.test.mjs:74',
'tests/run.test.mjs:393']` and passed once they were converted. T-MVSR1A1AWNLU measured the race itself (17 of 20
failed removals in one turn, 0 of 20 after waiting).

Fix: `unwaitedKill` matches any `.kill(` before the removal, `process.kill` included, and the new case holds the pid
samples. tests/helpers/owned-processes.mjs gains `endPids`, sharing `endGroups`'s signal-and-wait (SIGKILL, then up
to 2s until ESRCH, EPERM counting as still reaping) for lone pids, and refusing a value that is not a positive
integer, since kill(0) or kill(-n) would signal a whole group. The three pid-file sites await `endPids` on the pids
their files hold; the ops-ui group site awaits `endGroups([child.pid])`. Each removal follows the wait.

Agent decision (2026-10-30, yolo): extend `unwaitedKill` to `process.kill(` and add the pid samples as their own named case. Why: the check is the same (an await between the kill and the removal), so one scanner keeps the rule in one place while the named case the task asks for stays separate. Alternatives: a second scanner matching only process.kill calls (rejected: duplicates afterHooks and the await check); a line-based rule (rejected: the sites' hooks span lines).
Agent decision (2026-10-30, yolo): end lone pids through a new `endPids` in owned-processes.mjs rather than an inline `pidAlive` poll at each site. Why: three sites hold the same loop, and the helper's wait (ESRCH, EPERM as reaping, 2s) is already proven for groups; the sites spawn through `spawnSync`, so the grandchildren cannot be tracked as groups. Alternatives: inline polls of `pidAlive` from chain/run.mjs (rejected: three copies, and a test helper importing production code for a liveness probe); spawn the fakes detached and track them (rejected: they run through spawnSync, so their leader has exited before the hook).
Agent decision (2026-10-30, yolo): the R2 rule (`fixture git is hermetic`, #915) failed on main against four `git init` lines in tests/aristotle*.test.mjs (#917, merged beside it), which blocked AC1's check; the four lines gain `hermeticGit(...)` here. Why: AC1 and AC3 cannot pass on a red static-safety file, and the fix is four same-line helper calls in the rule's own form. Alternatives: mint a task and leave this PR red (rejected: it cannot merge on a required ci-ok); an allow comment on the four lines (rejected: hides real unhermetic fixtures).
