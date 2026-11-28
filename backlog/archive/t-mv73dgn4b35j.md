---
id: T-MV73DGN4B35J
title: Reproduce and fix the BACKLOG viewer PTY fixture timeout under suite load
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-13-1, run: 2026-10-13-1-fixtures-0-1, unit: 2 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled reproduction identifies why the real-fzf BACKLOG viewer
      PTY fixture can time out under suite load. A regression fails before the
      fix and passes after it without increasing waits, retrying or skipping
      assertions. Preserve delivery of the quoted task path to the stub viewer,
      the view remaining alive after o, its normal escape exit and the absence
      of a dispatch pick. The affected test passes ten consecutive runs, and
      sibling PTY fixtures are inspected for the same cause.
    check:
      command: node --test --test-name-pattern='real fzf o leaves' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency.
    check:
      command: npm test
      expected_exit: 0
---

Found in unit 2 of run 2026-10-13-1-fixtures-0-1, program mint slot 3. On base
98febe1, a Codex-exported full suite passed 1753/1755 in 513448 ms, failing
"real fzf o leaves the BACKLOG view alive after the stub viewer receives a quoted
path" (tests/ops-ui.test.mjs:1837). The Python PTY driver exhausted its ten-second
deadline and raised AssertionError(output) at line 17; the Node assertion at
tests/ops-ui.test.mjs:1861 received status 1. The unchanged isolated case passed
1/1 in 2054 ms:
`node --test --test-name-pattern='real fzf o leaves' tests/ops-ui.test.mjs`.

Cause remains unconfirmed. Trace the driver states, when the fzf header/bindings
are ready, when o is sent, stub viewer delivery and escape completion. The driver
currently sends o on seeing the header text, waits for both an Opened result and
the fixture's viewer marker, then sends escape and expects STILL_OPEN
(tests/ops-ui.test.mjs:1845-1857). Distinguish a lost key, delayed opener, missed
output and cleanup timing before changing behavior. Use a temporary HOME,
synthetic task paths and stub viewer; do not exercise a live viewer.

No matching open task was found. This is intake work outside the current run's
admitted scope, with no blocking claim on a remaining unit.

Investigation (2026-10-14, incomplete): the preserved failing-run trace ends during initial border rendering and does not record whether o was sent, the opener returned, or Escape completed. The fixture now includes sent/opened state in timeout diagnostics and uses a temporary HOME. The original ten-second deadline and all behavioral assertions are preserved.

Controlled real-fzf probes with a stub viewer passed when input production was delayed by two or four seconds, fzf's start action was blocked for four seconds, initial terminal sizing was delayed by one or two seconds, and Node launches (including the opener transform) were delayed by two or four seconds. A combined two-second producer/opener delay and two-second start action also passed. These do not establish a lost key, transform pause/resume race or missed readiness event. The sibling onTty fixture already gates keys on fresh output, reports undelivered keys and checks child exit; the open-view helper stubs fzf in its other callers.

Rejected approach: restarting the ten-second deadline after readiness. A 10.25-second shell delay proves only startup budget exhaustion; resetting the clock would relax the timeout and does not explain the historical failure. AC1 remains open pending a genuine failing reproduction.

Final verification (2026-10-14): the real-fzf case passed ten consecutive selected runs and the complete suite passed 1795/1795 at normal concurrency. These results do not establish the required controlled reproduction or a fix, so AC1 remains open and the task returns to TODO for further diagnosis. No timeout was increased, and no retry or skipped assertion is presented as a fix.

Additional evidence from BF-MV7TIKEZ7VEE (2026-10-14): its three-file Ops acceptance
run passed 160/161, failing this unchanged PTY case at tests/ops-ui.test.mjs:1962.
The new timeout diagnostics report `sent: True, opened: False`; the captured screen
contains the BACKLOG preview but no Opened result. An `o` appears interleaved with
an ANSI color sequence (`192;2o02;245mBlocks`). That may indicate terminal echo
before raw-mode readiness, but it is not a controlled reproduction and does not
establish the cause. Host load was approximately 190/171/162. The immediate unchanged
rerun, `env -u NO_COLOR node --test --test-name-pattern='real fzf o leaves' tests/ops-ui.test.mjs`,
passed 1/1 in 2.18 seconds. Keep this task open; no PTY behavior was changed.

Additional evidence from BF-MV82D6415KS5 (2026-10-15): the single local
`env -u NO_COLOR npm test` run passed 1981/1982 in 1111.0 seconds, failing only
this unchanged real-fzf case after 10162.7 ms at `tests/ops-ui.test.mjs:1963`.
The PTY driver again reports `sent: True, opened: False`; output contains the
preview and `192;2o02;245mBlocks` but no Opened result. The unchanged entire
file rerun, `env -u NO_COLOR node --test tests/ops-ui.test.mjs`, passed 92/92
in 120.6 seconds, including this case in 1115.5 ms. This adds recurrence
evidence, not a controlled reproduction or a fix.

Investigation (2026-10-17): root-cause hypothesis before the fix: the concurrent
Node text producer in `ops/backlog.zsh:_backlog_open` inherits the PTY on stdin
and stderr. Node saves their termios at startup and restores them on exit. If
Node starts before fzf enters raw mode and exits afterwards, it restores
canonical/echo mode beneath fzf. Confirm by ordering those events with file
acknowledgements, observing raw → canonical before `o`, and no viewer delivery;
refute if the producer exits without changing mode or the failure persists with
its stdin/stderr isolated from the terminal.

The ordered parent probe confirmed the hypothesis: flags 1483 → 67 at 0.1333s
→ 1483 at 0.1840s; `o` sent at 0.6413s with canonical/echo enabled, echoed in
the rendered output; no viewer marker, timeout after 10.093s. This is a mode
clobber after raw initialization, not a footer-before-raw, slow-opener, missed
output or Escape-cleanup failure. The same probe with producer-only descriptor
isolation passed in 1.324s (raw at 0.1375s; `o` 0.6456s; viewer and Opened
1.1672s; normal Escape completion 1.2840s). Node v26.3.0 `src/node.cc`,
PlatformInit/ResetStdio (lines 606/707), confirms the save/restore mechanism.

Agent decision (2026-10-17, yolo): isolate the BACKLOG producer's stdin and pipe its stderr to the terminal. Why: the noninteractive producer must not restore the interactive consumer's terminal settings; diagnostics remain visible. Alternatives: set the entire fixture raw before launch (rejected: masks the production race); serialize rendering before fzf starts (rejected: changes streaming behaviour and prevents this controlled interleaving); wait longer or resend o (rejected: canonical mode does not deliver a lone key and retries obscure the cause).

All attempts, timings and sibling inspection are recorded in
`docs/plans/validation-delivery/fixture-reliability/T-MV73DGN4B35J.md` and its
adjacent JSONL for measurement task #14. Only this task is owned.
