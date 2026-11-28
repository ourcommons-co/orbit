---
id: BF-MVEPBTQN4A6M
title: Drain the PTY master while reaping in the pty-run and ops-ui PTY harness teardowns
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: When either harness hits its own deadline while its zsh session has
      children mid-exec and output the master has not read, it kills the
      session, reaps it while still reading the master, and exits within its
      deadline plus a bounded teardown with its timeout result (124 from
      tests/helpers/pty-run.py, "PTY deadline exceeded" from the PTY harness in
      tests/ops-ui.test.mjs), instead of blocking in os.waitpid(pid, 0) until
      the caller's spawn timeout. A named regression case per harness uses
      background children forking /usr/bin/true (the reproduction in
      BF-MVD9FJJZGLYK) and fails before the fix.
    check:
      command: node --test --test-name-pattern='PTY teardown' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-1-fixtures-0-2, unit: 7, model: gpt-6.1-sol, cycle_minutes: 17 }
---

Found while fixing BF-MVD9FJJZGLYK. On macOS a pty.fork session killed while a
child is mid-exec stays exiting (`E`, the child `U`) until the master drains its
unread output; a teardown that sends SIGKILL and then blocks in
`os.waitpid(pid, 0)` without reading again waits until the caller's timeout
kills it. BF-MVD9FJJZGLYK fixed this in tests/helpers/backlog-view-pty.py by
reading the master while polling `waitpid(WNOHANG)` until a bounded teardown
deadline. Two other harnesses have the same teardown on their deadline path:

- tests/helpers/pty-run.py:54-56: on timeout it sends SIGKILL to the child only
  (not its process group) and blocks in `os.waitpid(pid, 0)`.
- the inline `PTY` harness in tests/ops-ui.test.mjs (around line 595): on its
  deadline `os.killpg(pid, 9)` then a blocking `os.waitpid(pid, 0)`.

Both paths run only when a test already fails by deadline, so the hang turns a
clear deadline report into a bare spawn timeout without the harness's own
output. tests/helpers/open-view-fixture.mjs reads to EOF before it waits and
does not kill, so it does not have this teardown.

## Tests that prove it

- Per harness, a named case whose zsh script starts background children forking
  `/usr/bin/true`, writes output, and never exits, run against a short deadline;
  it fails (spawn timeout, status null) before the fix and reports the deadline
  result within the bound after it.
- A failure mode: the session ignores HUP, INT and TERM and keeps writing; the
  harness still reports its deadline and leaves no process of the session alive.

## Investigation (2026-10-20)

Root-cause hypothesis before implementation: a blocking reap after SIGKILL
prevents the master from draining terminal echo while macOS finishes an exiting
session with children mid-exec. Killing only the pty-run leader also leaves its
signal-resistant children alive. A real writing/forking session with unread echo
must reproduce the timeout on the old harness; polling WNOHANG while reading
and killing the session's process group must preserve the deadline result and
leave both the independently recorded PID and group absent.

The controlled reproduction confirmed that hypothesis: both original harnesses
returned status null after the caller killed them at ten seconds. The final
regression gates the real parent-side pty.fork return on all eight workers'
startup acknowledgements and queues real terminal echo just before SIGKILL;
reads, signals and waitpid remain real. Its first attempt deliberately delays
startup beyond the half-second harness deadline. Each fixed harness passes four
sequential attempts, reporting its own deadline and leaving the independently
recorded session PID and group absent.

Both timeout teardowns now kill the process group and drain while polling
WNOHANG for at most one additional second. The ops-ui ordinary EOF wait retains
its previous behavior; EOF has already drained the terminal. Independent review
prompted that preservation and the regression startup gate. Direct probes also
verified marker/reply delivery, pty-run exit 7 and signal exit 143, and an ops-ui
child that closes its terminal but takes over one second to exit normally.
The sibling search found no further matching timeout teardown: BACKLOG already
polls while draining, and open-view-fixture reads to EOF before waiting.
