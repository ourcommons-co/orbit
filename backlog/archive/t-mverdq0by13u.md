---
id: T-MVERDQ0BY13U
title: BACKLOG PTY negative control 'killed mid-fork' asserts the o key was sent, which a fast shell can finish before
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
    text: "When the fake shell's whole output (`o open file`, `Opened fixture`, `STILL_OPEN`) reaches the BACKLOG PTY driver before it has seen raw mode and sent `o`, the case 'BACKLOG PTY driver negative control exits within its deadline when killed mid-fork with the o echo unread' still passes as long as the driver refuses (exit 1, `view returned/left raw mode before Escape`, `\"opened\": false`) within its deadline. A named regression forces that ordering deterministically (not by load) and fails on the current assertion; the case keeps proving the mid-fork, o-echo-unread path in the ordering where `o` is sent."
    check:
      command: node --test --test-name-pattern='BACKLOG PTY driver' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while landing BF-MVEMUCI6SKGA (PR #420). The case added by BF-MVD9FJJZGLYK (#419,
tests/ops-ui.test.mjs, 'BACKLOG PTY driver negative control exits within its deadline when killed mid-fork with
the o echo unread') failed on the macOS job of both of PR #420's runs (39197767409 and 39198928341), while it passed
on #419's and #418's runs. PR #420 does not touch the PTY driver or ops-ui.

Observed in run 39198928341 (test-macos, ops-ui.test.mjs:2213): the driver exited 1 with
`view returned before Escape`, but its failure JSON was
`{"sent": false, "opened": false, "escaped": false, "events": [{"event": "termios", ..., "canonical": true, "echo": true}], "output": "o open file\r\nOpened fixture\r\nSTILL_OPEN\r\n"}`.
So the shell printed everything before the driver saw a raw-mode transition and sent `o`, and the assertion
`/"sent": true, "opened": false/` ('the failure JSON precedes the exit') failed although the driver refused
correctly. The case runs ten drivers at once, which makes that ordering likely on a loaded runner. The neighbouring
case already allows for it ("Either refusal is valid if scheduling lets the final output arrive first").

Hypothesis to confirm: the `"sent": true` part of the assertion is the race; the driver itself is correct. Refuted if
a `"sent": false` run can exit 0 or past its deadline.

## Tests that prove it

- The ordering above as its own named case, forced deterministically, failing on the current assertion.
- A failure mode kept: a run that exits 0, or past the ten-second deadline, or leaves a forker alive, still fails.

## Investigation

Root-cause hypothesis (before the fix): the negative control's `"sent": true` assertion at
`tests/ops-ui.test.mjs:2213` rejects a valid refusal. The driver checks for `STILL_OPEN` at
`tests/helpers/backlog-view-pty.py:59` before writing `o`; the fake shell stays in canonical/echo mode.
If all three output lines arrive together, the driver must refuse with `sent: false` and `opened: false`.
Confirm by suspending the driver while the shell writes those lines, then resuming it: exit 1 before
ten seconds with no surviving forkers, but the existing assertion fails. Exit 0 or a missed deadline
would refute the hypothesis and require investigating the driver instead.

Reproduced on parent `851ae2b`, with only the new regression and an unchanged extraction of the existing
assertions, before applying the fix:

```sh
node --test --test-name-pattern='BACKLOG PTY driver negative control accepts refusal when all output arrives before o is sent' tests/ops-ui.test.mjs
```

Exit 1: `the failure JSON precedes the exit`, expected `/"sent": true, "opened": false/`, actual
`{"sent": false, "opened": false, "escaped": false, ...}` with all three output lines and
`AssertionError: view returned before Escape` from the driver at line 59. The regression completed in
90 ms and confirmed no surviving forkers before reaching the failing assertion. This confirms the
hypothesis: the driver's refusal is correct; the test incorrectly requires the key to precede it.

The shared assertion now checks exit 1, the refusal reason, parsed `opened: false` and `escaped: false`,
and the unchanged ten-second bound, without requiring `sent: true`. A second deterministic case
withholds `STILL_OPEN` until teardown, proving `sent: true` with canonical/echo mode and no echo in the
driver's captured output. Both cases retain real background forkers and verify none survive. The ten
concurrent negative controls and the never-exiting writer's deadline control remain.

Agent decision (2026-10-19, yolo): fix the test assertion and force both orderings with shell STOP/CONT barriers, leaving the driver unchanged. Why: the driver already refuses correctly, and barriers reproduce both paths without scheduler load. Alternatives: change driver timing (rejected: no driver fault was reproduced); accept either sent value without forcing the sent path (rejected: that could silently lose the unread-echo teardown coverage).

Sibling search: checked `sent: true`, `send-o`, refusal diagnostics and deadline/survivor assertions in
`tests/` and the PTY helper. The neighbouring refusal cases already accept both reasons. The remaining
`sent: true` assertion belongs to the never-exiting writer, which emits the opener hint but never
`Opened` or `STILL_OPEN`, so it cannot take this early-return path. No further siblings of this assertion race.

Validation: `node --test --test-name-pattern='BACKLOG PTY driver' tests/ops-ui.test.mjs` exits 0;
all six cases pass, including the forced output-first and unread-echo cases, the ten concurrent runs,
and the shortened-deadline refusal. Exit 0, a ten-second overrun, or surviving forkers still fail their
unchanged status, elapsed-time and process checks.

The full touched file also passes: `node --test tests/ops-ui.test.mjs`, exit 0, 105/105 in 118.887 s,
including both real-fzf cases. Independent review found no actionable issues and separately passed
both deterministic regression cases.

## Suite blocker

The single final `bin/orbit load run --priority side -- npm test` exited 1 in 660.588 s:
2411/2412 tests passed, zero skipped. The only failure was the retained-holder assertion in
`tests/ops-load.test.mjs:399`, already tracked by **BF-MVDFWPHUUV2J — Investigate retained load-slot
holder after the final caller exits**. Added its captured recurrence to that existing task without
minting a duplicate or changing load-slot code. AC2 stays unmarked and this task remains open,
blocked on that work; publication is a draft, with no merge or task closure.
The full suite's `ops-ui.test.mjs` run passed in 168.765 s. No unchanged full-suite retry was run.

Agent decision (2026-10-19, yolo): publish the scoped fix as a draft and leave AC2 open for the existing load-slot blocker. Why: the required local full suite failed outside this task's scope, and the brief requires one final suite run. Alternatives: repair the load slot here (rejected: expands the assigned scope); retry unchanged or substitute hosted green (rejected: does not preserve the required local suite result).

Lesson: none; the scheduling invariant is captured by the regression tests.

## Resume: Linux ordering failure, fix round 1

Hosted run `39212977040` on `2c6c8871` failed Ubuntu shard 2 at `tests/ops-ui.test.mjs:2226`:
the output-first case reported `sent: true`, expected false. The fetched full failed-job log confirms
that failure; macOS and Ubuntu shard 1 passed. The previous local passes were macOS only and did
not establish portable ordering. AC1 is reopened.

Hypothesis before the fix: STOP/CONT orders shell writes before the driver's resume, but does not
make PTY delivery or reads atomic. A partial first read containing the opener hint can reach the
send-o branch before the later return marker. Confirm with the unchanged ordering and expanded
assertion diagnostics on Linux; refute if the trace shows all three complete lines before send-o.
The specific kernel flip-buffer mechanism is supported by the Linux TTY documentation but was not
traced in the failed hosted run: https://docs.kernel.org/driver-api/tty/tty_buffer.html.

The operator authorised this repair and at most two hosted fix rounds counting this one. New gates:
targeted cases and full ops-ui locally; one slot-managed `env -u NO_COLOR npm test` on the fixed head,
with one recorded rerun only if its sole failure is BF-MVDFWPHUUV2J; no further rerun. Once that gate
and hosted CI pass, mark PR #426 ready, close this task in the PR, push, watch final checks and merge
with a separate command. This supersedes the earlier no-rerun/draft-only disposition; the historical
failed evidence above remains.

Confirmed before the fix on Linux aarch64 / Node 22.23.3 in an isolated Docker container:
the diagnostic-only assertions passed once and in 50 bounded natural reproduction attempts, so
the local kernel scheduling split was not observed. A temporary `sitecustomize.py` capped real
`os.read` calls at 13 bytes without changing the driver or the STOP/CONT fixture. Running the same
named case then exited 1 in 175 ms (case 30 ms), with diagnostics:
`sent: true`, `opened: false`, `escaped: false`, a `send-o` event, and captured output
`o open file\r\nOpened fixtur`, followed by `view left raw mode before Escape`.
This establishes that short PTY reads defeat the shell barrier and trigger the reported wrong
ordering. The hosted failure and driver branch order also require the opener hint to have been
processed without the return marker; the precise hosted kernel-worker timing was not traced.

Agent decision (2026-10-19, yolo): add the opt-in BACKLOG_PTY_OUTPUT_FIRST fixture hook to collect the complete return marker before normal input decisions, reading one byte at a time to force fragmentation. Why: shell write order cannot guarantee a complete PTY read, while the driver's ordinary refusal assertion can consume the fully collected output unchanged. Alternatives: add a sleep or retry (rejected: scheduling still determines delivery and hides the defect); use one shell write or STOP/CONT alone (rejected: neither guarantees a full read at the master).

After the fix, the same controlled Linux short-read command passes (1/1, 171 ms), and the ordinary
Linux targeted command passes 7/7 in 3.557 s with no skips. macOS targeted cases pass 7/7 in 4.164 s.
The additional missing-marker case proves the hook retains its deadline and kills all forkers
without sending `o` or accepting the view. Review found no blocking issues and verified EOF refusal.

Found work: **BF-MVF3QINTK7WU — BACKLOG PTY echo-unread negative control assumes the Opened line
arrives in one read**. Review reproduced the same partial-line assumption in the preserved
echo-unread case with the 13-byte Linux preload. Recorded it separately; the three existing
negative-control bodies remain unchanged as the operator instructed. Shared edits only improve
failure diagnostics and clear the new opt-in hook by default.

AC1 final local gate for fix round 1: `node --test tests/ops-ui.test.mjs` exits 0, 106/106 passed,
zero skips, 127.581 s, including real fzf. The Linux reproduction container was removed and Docker
Desktop returned to its prior stopped state before the slot-managed full suite.

Fix-round-1 hosted result: run **39236756392** on `e2fec5cc9ea5bb3350c4febc25d0ef4f615fec29`
passed all three Ubuntu shards, macOS and `ci-ok`; `gh pr checks 426 --watch --interval 60 --fail-fast`
exited 0. No second hosted fix round was needed.

AC2 attempt 1 on that same head:
`bin/orbit load run --priority side -- env -u NO_COLOR npm test` exited 1 in 722.451 s,
2412/2413 passed, zero skipped. The sole failure was
`slot fixture start readiness never exposes an opened but unwritten JSON record`, at
`tests/ops-load.test.mjs:371`: `existsSync(join(f.slot, 'holder.json'))` returned true after
`await command.done` had reported exit 0. The serialization case at line 399 passed. Full ops-ui
passed in 195.328 s. This is a sibling occurrence of the retained-holder condition, without proof
of a shared underlying cause. The operator's conditional rerun named line 399, so clarification
was requested before using the one rerun for line 371. AC2 remains unmarked pending that decision.

The operator explicitly authorised **Use the one rerun** for this sibling line-371 failure.
AC2 attempt 2 uses the same `e2fec5c` executable tree and the same slot-managed command; only
backlog evidence notes have changed. This is the single authorised rerun, with no further attempt
permitted if it is red. A pass would satisfy AC2, not establish a repair or cause for the slot issue.

AC2 attempt 2 passed: the single operator-approved rerun of
`bin/orbit load run --priority side -- env -u NO_COLOR npm test` exited 0 on the unchanged
`e2fec5c` executable tree, 2413/2413 passed, zero failures or skips, in 716.133 s of suite time
after waiting for the shared slot. `tests/ops-load.test.mjs` passed in 35.708 s and
`tests/ops-ui.test.mjs` passed in 180.986 s. The first attempt's line-371 failure remains
recorded above and in BF-MVDFWPHUUV2J; no third suite attempt was run. Both ACs now hold.
Hosted run 39236756392 already passed this executable head. The final commit closes this task
with evidence only; PR #426 must pass its final checks before the separately authorised merge.

Final integration: after closure commit `e7f52b9`, GitHub reported a modify/delete conflict
with main because PR #432 had archived BF-MVDFWPHUUV2J. Merged `origin/main` at `ed6c9d1`
and moved this task's pre-fix slot evidence into that archived task, preserving its completed
status and repair. No PTY code conflicted or changed. The two local suite attempts remain
exactly those recorded above; final hosted CI validates the combined tree without a third
local full-suite run.
