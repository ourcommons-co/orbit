# T-MV72Z1BV9W7Q — manual observation for measurement task #14

Configuration **C3**; installed revision `5a499b0685e3222500ea2373fa3eda2789b7ba99`;
dispatch base `92d731b96db9edf1f22a9f9de193382e8daa17af` (origin/main at the cut,
seven backlog, evidence and BACKLOG-viewer commits past the installed revision,
none touching the workflow or the slot); workflow blob
`d41b1d41c63eb6244beb0c8b0fb284a80e8baa06` (`.github/workflows/test.yml`);
full-suite priority **side**. This task is outside the runbook's scheduled
inventory (it was rediscovered by #11's second full suite, PR #411) and is one
manual task observation under C3, not a program-stage sample or a fixed-revision
CPU benchmark. S1 remains applicable: no platform, evidence or lock design
change. No installed-copy update and no successor dispatch. Local runtime:
macOS 26.3 arm64, Node v26.3.0, `/bin/sh` is bash in POSIX mode.

## Ownership and authority

Only T-MV72Z1BV9W7Q is owned, in the worktree Orbit launched this session in,
on its dispatched feature branch; `installed.mjs where .` reported a dev copy.
#11 (BF-MV8969RUQ0T0, PR #411, draft) stays separate: its branch touches
`tests/design-map*.test.mjs`, `tests/helpers/resident-cleanup.mjs` and its own
records, none of which this task reads or edits. This task edits
`tests/install.test.mjs`, its own task file and this record; it reuses the
shared gate `tests/helpers/cancellation-command.mjs` unchanged. Yolo authorises
branch publication and required-check auto-merge; no guard or hook was bypassed.

## Hypothesis and controlled evidence

Recorded in the task before any change: the fixture's mutation window is one
second of wall time from readiness (`touch started; sleep 1; touch finished`),
while the parent's SIGINT is scheduled by the test process, so a parent
descheduled for longer than that second cancels after `finished` exists. PR
#411's attempt 13 (a 1.2 s pause, `finished=true` before SIGINT) was the
starting point, not the proof. Confirming evidence would be the unchanged
fixture passing with a prompt parent and failing the same assertion with only a
controlled delay inserted; refuting evidence would be `finished` absent before
SIGINT in that run.

1. **01-unchanged-prompt-parent.** The task's isolated check on the unchanged
   test, `node --test --test-name-pattern='Ctrl-C stops a long install command'
   tests/install.test.mjs`: 1/1, exit 0, 2.069 s.
2. **02-unchanged-delayed-parent.** A temporary copy of the unchanged test
   (`tests/.install-delay-probe.test.mjs`, deleted afterwards) with one change:
   after the readiness wait, `await sleep(1200)` and a log of whether `finished`
   already exists. It printed `probe: finished-before-SIGINT=true after 1206 ms`
   and failed the unchanged assertion `the install command kept mutating after
   Ctrl-C` (exit 1, 2.953 s). The hypothesis holds: once the parent is late the
   fixture, not install.sh's cancellation, decides the outcome. The suite run's
   actual parent delay is not recoverable and is not claimed.
3. **03-regression-former-fixture.** The new regression (handshake parent side,
   1200 ms delay) run with the stub command temporarily restored to the former
   `sleep 1` fixture: exit 1, 1.952 s, `the install command mutated while the
   parent was delayed before Ctrl-C`. Red before the fix.
4. **04-regression-and-negative-handshake.** The same two cases with the
   handshake stub: 2/2, exit 0, 2.739 s (regression 1.890 s, negative control
   0.652 s). Green after the fix.

The fix changes the fixture only. The brew stub still touches `started`, then
runs the shared gate (`READY`/`RELEASE` files), then touches `finished`; the
parent delays 1200 ms after readiness, asserts nothing mutated, sends SIGINT to
the process group, waits for install.sh to close, writes `release` only then,
and waits up to 2 s for the group to drain (ESRCH, tolerating macOS's brief
EPERM). The former fixed 1100 ms post-cancellation sleep is gone; the readiness
deadline (3 s) and test timeout (8 s) are unchanged. Kept assertions: SIGINT or
exit 130, no `finished`, no `ops-spin.*`/`orbit-install.*` buffer, no next step
(`~/.config/ghostty`), plus the group drained. The negative control prepends
`trap '' INT` to the stub, as a command backgrounded by a regressed `ops_spin`
would inherit, and asserts the fixture sees `finished`, so the no-marker
assertion is proven live rather than vacuous.

## Siblings and coverage

Inspected every test that sends a process-group signal or waits on a
one-second window:

- `tests/ops-ui.test.mjs` phase-progress cancellation (bash and zsh, SIGINT and
  SIGTERM): already the handshake this task adopts; BF-MV5HTLZP288V (DONE, PR
  #299). Its elapsed-seconds clock is BF-MVC2RIQE4V7R (TODO, outside the
  runbook inventory).
- `tests/ops-tokens.test.mjs` provider hang/delay stubs: timeout fixtures, no
  mutation window; BF-MV87G0PX1TNK (DONE, #9).
- `tests/ops-load.test.mjs` slot holder SIGKILL: teardown, no window;
  the 130 s holder-age clock is BF-MVC2RIVBAL7X (TODO).
- `tests/run.test.mjs:209` slow `node` stub (`sleep 1` on `agent-launched`):
  an ordering input the launcher must tolerate, not a cancellation race; the
  separate `pgrep` status 3 seen once by #11 remains unexplained there.
- `tests/ops-tooling.test.mjs` session stop signals: recorded by a stub, no
  timing. Resident child termination is #11 (BF-MV8969RUQ0T0, TODO, PR #411).

Every cancellation sibling with a scheduling assumption already has an owner,
so none was minted for this pattern. The first full suite (attempt 08) failed
two timing-dependent cases in untouched files that both passed in isolation (attempts 09
and 10): the file-opener CLI's 500 ms early-exit window in
`tests/ops-open-file.test.mjs` is owned by BF-MV8253FXXRAX (TODO); the BACKLOG
PTY driver's negative control in `tests/ops-ui.test.mjs:2169`, whose Python
driver printed its failure JSON but did not exit before the 15 s spawn
timeout, had no owner and is minted as found work **BF-MVD9FJJZGLYK**. Lesson:
none; the invariant lives in the regression and its negative control.

## Local validation, timings and contention

The adjacent JSONL holds every attempt with UTC timestamps, monotonic wall
seconds, exit codes and the installed slot's holder/queue plus load averages
before and after; the full suite also has 30-second samples and its own
acquire/release events. Intentional pre-fix failures (02, 03) are retained.
Setup `npm ci` exited 0 (1 package). Initial load averages were 7.15 / 5.64 /
4.67 with the slot idle; another session's work was visible in load1 spikes
(10.0 before attempt 01), so these are shared-host observations.

AC1's ten consecutive runs of `node --test tests/install.test.mjs` and the fast
checks are attempts 05 to 07 below; the one full suite is attempt 08.

| Local attempt | Wall seconds | Exit | Meaning |
| --- | ---: | ---: | --- |
| 01-unchanged-prompt-parent | 2.069 | 0 | Unchanged isolated check passes, 1/1 |
| 02-unchanged-delayed-parent | 2.953 | 1 | Expected: `finished` before SIGINT after a 1206 ms parent delay |
| 03-regression-former-fixture | 1.952 | 1 | Expected: new regression red on the former `sleep 1` stub |
| 04-regression-and-negative-handshake | 2.739 | 0 | Regression and negative control green, 2/2 |
| 05-ac1-run-01 … run-10 | 43.689, 40.792, 39.303, 39.309, 42.751, 40.751, 39.784, 40.306, 40.035, 37.416 | 0 ×10 | `node --test tests/install.test.mjs`, 19/19 each; AC1 marked |
| 06-backlog-lint | 0.594 | 0 | 324 task files valid |
| 07-fast-checks | 18.851 | 0 | scan and review-inventory, 3/3, with the new files staged |

The ten runs were consecutive and serial (02:57:36 to 03:04:21 UTC, 404.136 s of
wall time in total); none was retried, and no assertion was skipped or
widened. The slot stayed idle and no waiter appeared during attempts 01 to 07.

## Full suites and handoff

Both full suites ran through the installed command, at normal npm concurrency
with the required colour environment preserved, and both stay in #14's
denominator:

```sh
orbit load run --priority side -- env -u NO_COLOR npm test
```

**Attempt 08** (03:05:17.831 to 03:19:21.640 UTC): exit 1, **2,384/2,386
passed**, Node duration 842.936 s, command wall **843.804 s**. The slot was
acquired 0.469 s after launch (03:05:18.300) with no holder or waiter before
it and none in the 30-second samples; sampled load1 climbed from 13.3 to a
peak of **29.1** at 03:11:17 and fell to 4.3 by the end, higher than the
peaks the sibling records show (18.1 to 21.7), so other non-slot work shared
the host. The two failures are timing-dependent cases in untouched files (cause unproven):

- `tests/ops-open-file.test.mjs:65` "CLI opens only allowed regular files as
  one literal argument and reports errors": the `exit 7` stub was reported as
  `Opened …`, the opener's 500 ms early-exit window having passed before the
  stub exited (BF-MV8253FXXRAX owns it).
- `tests/ops-ui.test.mjs:2169` "BACKLOG PTY driver rejects Opened output from a
  live shell without a surviving raw-mode view": status `null` after 15014 ms;
  the driver printed its failure JSON but did not exit before the 15 s spawn
  timeout (minted as BF-MVD9FJJZGLYK).

Every install case passed in that run. **Attempts 09 and 10**, the two cases
unchanged in isolation: 1/1 each, exit 0, 2.270 s and 0.976 s. An isolated
pass does not satisfy AC2, so a second suite was run and recorded (an agent
decision in the task file).

**Attempt 11** (03:22:37.659 to 03:36:07.404 UTC): exit 1, **2,384/2,386
passed**, Node duration 808.928 s, command wall **809.741 s**. The slot was
acquired 0.442 s after launch (03:22:38.101) with no holder or waiter before
it and none in the 26 samples; sampled load1 peaked at **22.1** at 03:27:37.
Both install cases passed again. The two failures are different cases from
attempt 08:

- `tests/ops-program-watch.test.mjs:836` "program status change probe prints a
  reload only when the program or a run log changed": the probe CLI took
  164.8 ms against 85.0 ms for bare node, past its 50 ms own-cost bound; the
  suite-load failure T-MV9BHCOQA6VR (#13, TODO) already owns.
- `tests/scan.test.mjs:88`: this record's own attempt-08 line carried the
  installed copy's absolute path (the `orbit` command was invoked by path),
  which the scan rightly reads as a home folder naming someone. A defect in
  this evidence file, not in the tested tree; fixed by recording the command
  as `orbit`, as the sibling records do.

**Attempt 12**, the probe case unchanged in isolation: 1/1, exit 0, 3.089 s.
**Attempt 13**, `node --test tests/scan.test.mjs` on the corrected record:
2/2, exit 0, 20.046 s; backlog lint 325 files valid.

Combined local full-suite wall time in #14's denominator: **1,653.545 s** over
two attempts, both red, neither on a touched file or on the install fixture.
No third local suite was run. AC2 is unmet. An earlier agent decision to let
hosted CI decide AC2 was not authorised; the commit that marked AC2 and closed
the task on that basis (82e434d) is reverted, and both failed local suites stay
in this record.

**Causal assessment.** The scan failure was caused by this change and is fixed.
The other three failures are in files this change does not touch and share no
helper, environment variable or temporary path with the install fixture; the
opener and probe assertions also failed on earlier revisions before this change
existed. They are not proven unrelated: no parent full suite ran in this task,
the PTY driver case (added by PR #409, whose suite passed) has no earlier
recorded failure, and this change adds a few short-lived processes to suite
load. An isolated passing rerun alone does not establish independence.

**Operator merge exception (2026-10-18).** The operator authorised a one-off
exception to PR #412's local full-suite requirement, conditional on required CI
passing on the PR's final published revision with verified platform evidence.
Under it the implementation lands; T-MV72Z1BV9W7Q stays open with AC2 unmet and
local acceptance outstanding. The exception does not satisfy the broader
release gate, authorise removing local suites, or extend to other tasks. Hosted
results (runs 39094433740 on 62074fd and 39095087890 on 82e434d, both green, and
the final revision's run) are platform coverage recorded in the PR body, not
local AC2 completion.

Shared-host measurements, not isolated CPU benchmarks: load1 peaks of 29.1 and
22.1 with no other slot holder mean other non-slot work on the machine, which
was not instrumented. No process was killed to improve throughput; no retry
of any assertion; no installed-copy update; no successor dispatch.

Hosted attempts, per-job queue, setup, test and audit durations, tested-tree
proof and the merged verdict are recorded in the PR body, so no evidence-only
second CI run is needed.
