# BF-MVEPBTQN4A6M: drain PTYs while reaping deadline sessions

Base: `ddea1df` (merged unit 6). Both changes are in test harnesses.

## Reproduction and correction

On macOS, SIGKILL can leave a session with children mid-exec exiting until
unread terminal echo is drained. Both original timeout paths blocked in
`waitpid(pid, 0)` after killing; pty-run also killed only the leader.

The two named regressions start eight real zsh workers repeatedly executing
`/usr/bin/true`, and a session that ignores HUP, INT and TERM while writing.
A fixture-only wrapper forwards the real fork, read and signal operations.
It gates the parent-side fork return on every worker's acknowledgement, so
the harness clock starts after startup; the first attempt deliberately delays
startup 0.75 seconds, longer than the 0.5-second harness deadline. It queues
real terminal echo immediately before SIGKILL, controlling the unread-output
window. Reaping and PTY reads remain real.

With those final tests and the original harness bodies from the base revision,
both tests failed: caller SIGKILL after ten seconds, status null instead of
124 or 1. The probe restored the fixed files in finally. Full output:
`BF-MVEPBTQN4A6M-red.txt`.

Both timeout paths now kill the process group, drain the master while polling
WNOHANG, and bound teardown to one extra second. ESRCH/EPERM races are tolerated
only if the leader is subsequently reaped. The deadline results remain 124
and `PTY deadline exceeded`. The ops-ui ordinary EOF wait is preserved.

The AC1 command passed 2/2; each case runs four sequential launches and verifies
absence of the independently recorded PID and process group. Its cleanup hook
also terminates and checks the group before scratch removal if an assertion
fails, as happened during the red runs.

`env -u CHAIN_REPO_ROOT node --test --test-name-pattern='PTY teardown' tests/ops-ui.test.mjs`

Output: `BF-MVEPBTQN4A6M-ac1.txt`. The complete ops-ui and ops-backlog files
passed 166/166 before the review corrections; the final full suite below
exercises the corrected source and final readiness-gated regressions.
Output: `BF-MVEPBTQN4A6M-targeted.txt`.

## Review and compatibility

A read-only independent review identified a newly introduced one-second wait
on the ordinary EOF path and the regression's startup scheduling assumption.
The correction restores the original already-drained EOF wait and adds the
bounded worker-readiness gate, measuring the teardown bound after that gate.
A direct probe verifies an EOF child can take 1.3 seconds to exit successfully;
other probes verify marker/reply delivery, exit 7 and signal exit 143:
`BF-MVEPBTQN4A6M-normal-probes.json`.

Scan/review-inventory passed 3/3; backlog lint passed. Python compilation and
`git diff --check` passed. No shell source changed. The sibling search found
no further matching timeout teardown: BACKLOG already drains while polling,
and open-view-fixture reads to EOF before waiting. Found work: none. Lesson: none.

## Local full suite

Command: `orbit load run --priority program -- env -u NO_COLOR -u CHAIN_REPO_ROOT npm test`.
Revision: `2ac9a74ae9d5a5bc23a5b13f25b1f303474d8811`; working tree clean at launch.
UTC: 2026-10-20T05:33:26.720Z to 2026-10-20T05:42:16.897Z. Exit: 0.
Pre/post load verdicts: fit/fit; both checks independently
verified their own timestamped machine-history samples were appended.
Readings, samples and UTC window: `BF-MVEPBTQN4A6M-local-suite.json`.
Full output: `BF-MVEPBTQN4A6M-local-suite.txt`.

```text
ℹ tests 2513
ℹ suites 0
ℹ pass 2513
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 529481.430667
```

The subsequent evidence commit records validation, task closure and cursor;
the tested harness and regression sources are unchanged after this suite.
