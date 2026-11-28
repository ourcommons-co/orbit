# T-MV73DGN4B35J — manual observation for measurement task #14

Configuration C3; installed revision and branch base
`5a499b0685e3222500ea2373fa3eda2789b7ba99`; workflow blob
`d41b1d41c63eb6244beb0c8b0fb284a80e8baa06` (`.github/workflows/test.yml`).
This is one manual task observation, not a program-stage or fixed-revision CPU
benchmark. S1 remains applicable; no platform/evidence design change. No update
or successor dispatch. Operator away overnight; no response wait or decision
needed. Local tools: Node v26.3.0, fzf 0.74.4, Python 3.15.0, zsh 5.9, macOS.

## Ownership and capacity

Only T-MV73DGN4B35J is owned. Its sole worktree was clean at entry, on the
dispatched feature branch, and `installed.mjs where .` reported a dev copy.
The live hold was the dispatched Codex session; no competing open PR. The
resident-task worker's dirty paths were its own task/evidence and a found task;
no overlap with BACKLOG or this task's dedicated helper. Shared helpers
`open-view-fixture.mjs`, the inline `onTty` driver and `pty-run.py` were inspected
before edits. The installed full-suite slot was idle for the initial probes;
load averages were 5.57 / 4.61 / 4.18. No load generation was used.

## Controlled reproduction

Parent `5a499b0`, before any production change. An import hook acknowledges Node
producer startup and pauses its module load. The fzf wrapper waits for that
acknowledgement; the Python driver releases the producer only after observing
fzf's raw mode. This controls the interleaving without an arbitrary startup
sleep. The real producer, fzf, opener and shell run against a temporary HOME,
synthetic quoted task path and stub viewer. The existing ten-second deadline
and one `o`/one Escape interaction remain.

The ordered probe failed with `sent=True, opened=False`, no viewer marker and
an echoed `o`. Terminal flags changed from 1483 (canonical/echo) to 67 (raw) at
0.1333s, then back to 1483 at 0.1840s. `o` was sent at 0.6413s. Exit 1 after
10.093s. The unordered instrumented baseline passed in 1.430s; it does not
count as a fix. Isolating only producer stdin/stderr passed the identical
ordered probe in 1.324s; no terminal-mode restoration occurred before input.

The cause is the concurrent producer's saved terminal settings, not fzf's
header/binding readiness. Node's [v26.3.0 source](https://github.com/nodejs/node/blob/v26.3.0/src/node.cc#L606)
saves stdio termios at startup and [restores it on exit](https://github.com/nodejs/node/blob/v26.3.0/src/node.cc#L707).
fzf [initializes raw mode](https://github.com/junegunn/fzf/blob/v0.74.4/src/tui/light_unix.go#L42)
before drawing. Context7 was not exposed in this session; official tagged source
was inspected directly. The root hypothesis and decision were recorded in the
task before changing production code.

## Attempts and remaining evidence

All test/validation attempts are retained in the adjacent JSONL. Probe timings
above are wall time measured around spawn; event times are relative monotonic
seconds inside the PTY driver. Historical attempts remain in the task body.
`npm ci` succeeded in 0.611s command wall time (npm reported 548ms).
The final targeted, full-suite, publication and platform results will be added
as observed. Lesson: none (the violated invariant belongs in a regression).

## Sibling inspection and final scope

The inline `onTty` helper drives shell prompts/toasts with fresh-output gates;
it does not run the concurrent real-fzf producer in this failure. The general
`pty-run.py` drives zsh prompts and fake pickers. Other `openViewFixture` callers
use stub fzf and do not switch the terminal into raw mode. Their existing tests
therefore do not reproduce this cause; those helpers remain untouched.

The same production shape exists in `_ops_memory_open`, `_wt_stranded` and
the `_wt_mint` work-type picker. Found task **T-MVCBNBORMWYQ — Prevent sibling Ops
Node producers from restoring fzf terminal modes** records those callers,
controlled-reproduction requirements and failure-mode coverage. No sibling
implementation is included here.

The retained regression on unchanged production failed in 1.258s, directly
reporting the canonical/echo restoration. With only producer stdin/stderr
isolation, it and the premature-return negative case passed in 1.840s. The
dedicated driver records raw mode, producer release/exit, `o`, Opened plus viewer
delivery, Escape and child exit, and reaps its process group on failure. The
ordinary case still uses the original footer trigger and ten-second deadline.

At 11:35:21 UTC another worker acquired the installed side slot (holder PID
36787). After the short red/green checks, broader targeted checks were deferred
until its suite ended; review and evidence work continued without heavy tests.

The added early-return negative test exposed a driver error in a later targeted
run (0.607s, one pass/one fail): when the shell had already exited, the driver
tried to send `o` before rejecting its early `STILL_OPEN`, then cleanup attempted
to kill an already-exited process group. The driver now rejects early return
before writing and reaps before killing; the negative tests passed in 0.760s.
This is recorded as development cost, not an original BACKLOG recurrence.

Independent read-only review found an exit-record publication race in the new
ordered fixture: creating the file preceded writing its contents. Publication
now uses a sibling temporary file plus rename, so existence proves a complete
exit status. No polling retry or timeout change was used.

Review also demonstrated a false-positive survival check: a canonical-mode shell
could emit Opened, remain alive for 0.1s, then emit STILL_OPEN and be accepted.
The review micro-probe passed incorrectly (events: `o` 0.0321s, Opened 0.0322s,
Escape 0.0323s, exit 0.1428s; canonical/echo throughout). The retained split-output
negative failed against that driver in 0.407s. The driver now requires raw mode
at Opened/viewer acknowledgement before sending Escape. Both early-return
negatives require an explicit early-return or lost-raw-mode refusal; arbitrary
errors/timeouts cannot satisfy them. The 0.1s gap is confined to this negative
shell; no delay was added to real-fzf readiness or its deadline.

The initial installed base verdict was green on `5a499b0`: PR run 39027681524
proved both Ubuntu shards (jobs 117381816762, 117381816718) and macOS
(117381816611), all executing attempt 1 on tested tree
`1495e14d1adcdf5a9541eb0f298ddcca8802fc70` with workflow blob recorded above.

## Final targeted evidence

Independent review approved the final code after both findings were resolved.
The affected Ops files plus required scan/review-inventory checks passed
156/156, no skips, in 116.861s. The AC1 command then passed ten consecutive
runs: each exercised both the ordinary case and the controlled producer-order
regression (20 real-fzf passes), in 26.581s total, 2.573–2.770s per command.
All quoted-path, single viewer delivery, raw surviving view, normal Escape,
zero child exit and absent dispatch-pick assertions ran. AC1 was marked done.
Backlog lint and `zsh -n ops/backlog.zsh` also passed. JSONL preserves each
command and its elapsed time; the ten runs include source hashes.

The malformed-cache case confirms stderr still reaches the PTY without invoking
a viewer or writing a dispatch pick. The split-output driver negative now fails
closed before Escape even if the containing shell is still alive. The short
negative checks after correction passed 3/3 in 1.159s.

## Final suite and publication handoff

One final full suite ran on implementation commit `f0eec4c` through the installed
`orbit load run --priority side -- npm test`, at normal concurrency. It passed
2,385/2,385 with zero failures/skips in 699.892s wrapper wall time
(699139.884083ms reported test time), 11:50:02–12:01:41 UTC. The ordinary
BACKLOG case passed in 1.109s and the ordered regression in 1.269s under suite
load. The JSONL retains all per-file timings, code hashes and slot acquire/release
events. Acquisition was 0.428s after wrapper invocation, including startup;
there was no queued holder wait. No full-suite retry or aborted suite occurred.

AC2 was reaffirmed and the task closed after that pass. No implementation file
changed afterwards. Publication metadata and this evidence are the final changes;
remote attempts, job timings and post-merge platform proof are retained in the
PR's Landing evidence for #14. Review's out-of-scope items were the recorded
sibling fixes, shared-helper rewrites and unchanged dispatch/resume behavior;
all remain outside this implementation. No installed Orbit update and no
successor task dispatch were performed.
