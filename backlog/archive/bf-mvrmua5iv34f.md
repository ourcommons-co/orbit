---
id: BF-MVRMUA5IV34F
title: Contain the help PTY driver's fzf process groups past the driver's end
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-ops-fixes-0-1, unit: 8 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A process fzf starts in another process group under tests/helpers/help-pty.py (a preview or execute-silent child) is ended before the test's scratch folder is removed: after an ordinary return, after the driver's deadline, and after the caller kills the driver. Named cases in tests/ops-help.test.mjs (or a sibling file), each starting with 'help PTY teardown:', fail on the parent commit, where help-pty.py drives fzf on its own unregistered pty.fork session."
    check:
      command: "grep -q \"help PTY teardown:\" tests/ops-help.test.mjs tests/*.test.mjs && node --test --test-name-pattern='help PTY teardown' tests/ops-help.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The help picker tests in tests/ops-help.test.mjs still pass unchanged. This check passes before the change, legitimately: it guards the behaviour the fix must keep."
    check:
      command: node --test tests/ops-help.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.883295, session: eb2f2448-ce3c-4e72-85f9-64ea07ac7436, usage: { input: 77, cache_creation: 127427, cache_read: 4754755, output: 45631 } }
---

**What is wrong.** tests/helpers/help-pty.py drives a real fzf help picker (tests/ops-help.test.mjs, the
`spawnSync('python3', [join(ROOT, 'tests/helpers/help-pty.py'), ...])` fixture) on its own unregistered `pty.fork`
session. So a process fzf starts in another group (preview, execute-silent) has no owner that outlives the driver.
BF-MVOOB8PGIOLP (PR #832) fixed this structure for the Ops menu fixture (tests/helpers/ops-menu-pty.mjs,
tests/ops-menu-pty-teardown.test.mjs). Not observed failing here.

Found by run 2026-10-27-1-ops-fixes-0-1, unit 8 (BF-MVOOB8PGIOLP, bugfix step 7's sibling search). Minted at the
ops-fixes stage-end boundary of program 2026-10-27-1 (mint slot 20). Related: T-MVRLS1M9YVW2 (unit 9's mint, the
same helper's shared 25 s deadline; a different failure mode), and T-MVNF9M2SDENI (test-guards R3: owned and reaped
test processes, which tracks the groups a test spawns but not fzf's grandchildren in groups of their own). Neither is a
dependency. If R3's helper has landed when this starts, use it.

**Root-cause hypothesis.** Nothing records the process groups fzf creates under the driver, so teardown cannot end
them. Confirm with a controlled preview writer in its own group on the parent commit (the shape of 'Ops menu PTY
teardown: a preview writer in its own group is ended before scratch deletion ...').

**Fix shape (the implementer confirms).** Give help-pty.py's session the ownership BF-MVOOB8PGIOLP gave the Ops menu
fixture, through the same helper where it fits.

## Tests that prove it

- The reported structure as named cases mirroring tests/ops-menu-pty-teardown.test.mjs's three (ordinary return,
  driver deadline, caller kill), each red on the parent commit.
- A failure mode: a driver that exits before fzf starts leaves nothing to reap and does not fail.

## Cause (confirmed)

Reproduced on the parent code with the new cases (`node --test --test-name-pattern='help PTY teardown'
tests/ops-help.test.mjs`, the fixture's preview, deadline and caller-timeout options added, no ownership): all four
red. The three writer cases failed with `an owned writer survived teardown: {"pid":8698,"pgid":8698,"sid":5212}`
(its own group, still in the PTY session), and the failure-mode case found no `pty-sessions` registry. Cause:
tests/helpers/help-pty.py:16 forked with a bare `pty.fork()`, so the session was never recorded, and
tests/ops-help.test.mjs `terminalFixture`'s only teardown was `rmSync(base)`, so nothing could find a process fzf
left outside the PTY leader's group. The driver's own `killpg(pid)` reaches only the leader's group, and a caller's
SIGTERM skips it entirely. Fix: help-pty.py forks through tests/helpers/open_view_processes.py's `fork()` (it records
the session in OPEN_VIEW_SESSIONS from the child, before exec), and `terminalFixture` runs `open_view_processes.py
<registry>` before it removes scratch, keeping scratch when that query fails. That is the Ops menu fixture's
ownership (BF-MVOOB8PGIOLP). After the fix all four cases pass, and four parallel runs of the whole file pass 15/15.

## Agent decisions

Agent decision (2026-10-29, yolo): the teardown cases live in tests/ops-help.test.mjs beside terminalFixture. Why: AC1's check runs only that file, and the cases test that fixture's own teardown. Alternatives: a sibling tests/help-pty-teardown.test.mjs (rejected: AC1's `node --test` would match no case there and pass vacuously); a helper shared with tests/ops-menu-pty-teardown.test.mjs (rejected: its writer, scratch path and fixture differ, and it would change an unrelated test file).
Agent decision (2026-10-29, yolo): the writer moves to a group of its own (setpgid) under fzf's preview, rather than staying in the preview's group. Why: the help picker moves focus on load (`load:pos`), and fzf may kill a superseded preview's group, which would race the writer's start. Alternatives: stay in the preview's group as the Ops menu writer does (rejected: that race); an execute-silent child (rejected: fzf runs execute-silent in its own group, so it would need setpgid anyway and is no closer to the report).
Agent decision (2026-10-29, yolo): the deadline and caller-kill cases use 6 s, not the Ops menu cases' 3 s. Why: the help picker runs four node calls before fzf starts; 6 s held in nine runs of the cases and four parallel copies of the file; only the very first, cold run once saw no writer before the deadline, which those runs did not reproduce (the three cases skip where fzf is absent, as on CI). Alternatives: 3 s (rejected: too little margin for that startup); the driver's 25 s default (rejected: about 40 s more per run for no added coverage).
