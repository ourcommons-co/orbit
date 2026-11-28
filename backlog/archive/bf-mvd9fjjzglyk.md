---
id: BF-MVD9FJJZGLYK
title: Make the BACKLOG PTY driver's negative control exit within its deadline under suite load
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-18
origin: { by: operator }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled reproduction (a scheduling delay or a held child, not a
      larger timeout) makes the negative-control case "BACKLOG PTY driver rejects
      Opened output from a live shell without a surviving raw-mode view" outlast
      the driver's own ten-second deadline before the fix, and after the fix the
      driver prints its failure JSON and exits 1 with "view returned before
      Escape" or "view left raw mode before Escape" within that deadline, with
      the positive cases, the ordered producer handshake, the one-o one-Escape
      interaction and the SIGKILL teardown unchanged. The regression fails
      before the fix and passes after it without widening the spawn timeout or
      skipping the stderr assertion.
    check:
      command: node --test --test-name-pattern='BACKLOG PTY driver' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency.
    check:
      command: npm test
      expected_exit: 0
---

Found by T-MV72Z1BV9W7Q's full suite (configuration C3, attempt 08 in
docs/plans/validation-delivery/fixture-reliability/T-MV72Z1BV9W7Q.jsonl, load1
up to 29). `tests/ops-ui.test.mjs:2169` "BACKLOG PTY driver rejects Opened
output from a live shell without a surviving raw-mode view" failed with status
`null` after 15014 ms: `tests/helpers/backlog-view-pty.py` had already printed
its failure JSON (`sent: true, opened: false, escaped: false`, events `termios`
at 0.0001 s and `send-o` at 0.0202 s, output `o open file / Opened fixture`)
but the Python process did not exit before the test's 15-second `spawnSync`
timeout killed it, so the expected exit 1 and stderr match never arrived. The
unchanged case passed 1/1 in isolation (0.976 s, attempt 10). The driver's loop
deadline is ten seconds, so a failure JSON followed by no exit points at the
`finally` teardown (`waitpid`, `killpg`, blocking `waitpid`, `os.close(fd)`) or
at the loop running past its deadline; which one is unproven. The driver and
this case landed in PR #409 (commit f0eec4c, T-MV73DGN4B35J); the separate
sibling producer/raw-mode work is T-MVCBNBORMWYQ and the file-opener CLI window
is BF-MV8253FXXRAX; neither covers this hang.

Reproduce first with controlled scheduling (for example a held shell child or a
delayed PTY read) rather than guessing; record the hypothesis and the evidence
in this file before changing the driver.

Tests that prove it: the controlled negative-control reproduction as its own
named case beside the other `BACKLOG PTY driver` cases, failing before the fix;
and a failure mode where the shell child never exits, asserting the driver still
reports and exits within its deadline rather than hanging.

## Cause (recorded before the fix, 2026-10-19)

Hypothesis: the hang is the driver's own teardown. After the negative control's
assertion fires, `finally` sends SIGKILL to the session and then blocks in
`os.waitpid(pid, 0)` without reading the PTY master again. On macOS a killed
session can stay exiting until the master drains its unread output (here the
echo of the `o` the driver wrote, unread because the assertion fires in the same
iteration that sends it), so the blocking wait never returns and Node's 15-second
`spawnSync` timeout kills Python. It would be refuted if the stuck child were
reaped without a master read, or if the time went before `finally`.

Evidence (macOS 26.3, Python 3.15, `ps` and step timestamps from instrumented
copies of the driver kept outside the repository):

- Under load, 40 parallel runs of the unchanged case gave 3 hangs of 15003-15010
  ms carrying the reported signature (`sent: true, opened: false`, output
  `o open file / Opened fixture`); 37 exited 1 in 0.6-1.2 s.
- Step tracing in 40 more loaded runs: every hang printed `finally`, `killpg`
  and `wait-block` at 0.08-0.20 s and nothing after; faulthandler at 12 s showed
  the main thread in the blocking `os.waitpid(pid, 0)`
  (`tests/helpers/backlog-view-pty.py:110`). The loop deadline was never reached.
- Replacing that wait with a 3-second non-blocking poll, then `ps`, then one
  master read: 6 of 60 loaded runs stayed unreaped for the full 3 s, each with
  the session leader zsh in state `E` (exiting) and a child in `U` (mid fork or
  exec, `sleep 0.1` or the forked zsh); the master held one unread byte, `o`;
  after reading it the child was reaped in 0-3 ms, 6 of 6.
- The same `E`/`U` state reproduces with a minimal pty.fork probe and no driver:
  kill a zsh session that is forking `/usr/bin/true` in a loop while the master
  holds unread output. With no fork in flight the exiting leader is reaped after
  about 0.6 s even unread; with one in flight it waits for the master.
- Controlled reproduction without external load: eight background children
  forking `/usr/bin/true` in the negative-control shell made the unchanged driver
  hang 4 of 10 sequential runs (15003-15015 ms, status null) and exit 1 in under
  1.1 s on the other 6.

## Fix and proof

The hypothesis held. `finally` in tests/helpers/backlog-view-pty.py now sends
SIGKILL and then polls `waitpid(WNOHANG)` while reading the master, until the
child is reaped or teardown ends (the driver's deadline, or one second past it
when the loop itself ran out). Reading the master is what releases the exiting
session, so the negative control's failure JSON is followed by exit 1 at once.
A child still unreaped when teardown ends is reported ("child did not exit
after SIGKILL within the PTY deadline") instead of waited on; the EPERM race on
an exiting session's group is accepted only if the child is reaped in that
bounded wait, as before. `BACKLOG_PTY_DEADLINE` lets a failure-mode test
shorten the ten-second deadline; nothing widens it, and the spawn timeout stays
15 seconds.

- Regression: "BACKLOG PTY driver negative control exits within its deadline
  when killed mid-fork with the o echo unread" runs the negative control ten
  times at once with eight background children forking `/usr/bin/true`, and
  asserts exit 1, the refusal on stderr, the failure JSON, under ten seconds
  each and no surviving process. On the unchanged driver it failed 7 of 8 runs
  (status null after 15018-15049 ms; the race window is probabilistic); after
  the fix it passed 15 of 15, 5 of them under 14 CPU-bound `yes` processes.
- Failure mode: "BACKLOG PTY driver reports its deadline and exits when the
  shell never exits and keeps writing": a shell that ignores HUP, INT and TERM,
  never prints Opened and keeps writing while its children fork, with a
  two-second deadline; it reports the deadline and exits 1 in about 2.1 s.
- The unchanged negative control under the same load that hung 3 of 40 runs
  before: 0 of 40 after, longest 746 ms. The original two driver cases and the
  two real-fzf positive cases (plain and the ordered producer) pass unchanged.

Siblings with the same blocking reap on their deadline path are found work
BF-MVEPBTQN4A6M (tests/helpers/pty-run.py and the inline PTY harness in
tests/ops-ui.test.mjs).

## Agent decisions

- Agent decision (2026-10-19, yolo): reproduce with background children forking `/usr/bin/true` and ten concurrent runs, accepting a probabilistic before-fix failure (7 of 8). Why: the kernel window (a child mid-exec when the session is killed) cannot be held open deterministically from user space, and this needs no external load or driver seam. Alternatives: a test-only hold inside the driver (rejected: it would simulate the kernel condition rather than reproduce it, and change the driver only for tests); external CPU stress in the test (rejected: slows the whole suite and still probabilistic).
- Agent decision (2026-10-19, yolo): add a `BACKLOG_PTY_DEADLINE` override, default ten seconds, for the never-exits failure mode. Why: it keeps that case at two seconds instead of adding ten to tests/ops-ui.test.mjs, and only ever shortens the deadline. Alternatives: run the failure mode at the full ten seconds (rejected: ten seconds of serial suite time for one case); skip the failure mode (rejected: the task asks for it).
