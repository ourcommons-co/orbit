---
id: T-MW1AQK9G3J2E
title: Ask the backlog observer for only the worktree and branch lists when the live scan needs associations
type: EN
status: DONE
owner: agent
stream: implement
kind: refactor
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "The test 'associations asks the observer for a narrow reply' in tests/backlog-state.test.mjs passes: the reply holds worktrees and branches, omits landed, ledger and observations, and a task changing during a fresh verification is still refused. The existing tests in tests/backlog-state.test.mjs and tests/backlog-refresh.test.mjs pass with nothing they assert edited."
    check:
      command: "grep -q 'associations asks the observer for a narrow reply' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs tests/backlog-refresh.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

`backlog_state.mjs associations` (ops/backlog_state.mjs) uses only `worktrees` and `branches`, yet it asks the observer
for a whole snapshot and parses all of it. Measured 2026-11-04 with 26 worktrees: the reply is 19.5 MB in about 2,390
socket chunks, serialized on the observer's single serial queue, on every live scan and every BACKLOG refresh.

A fresh request now takes about 2.7 s against its 5 s deadline, about 2.5 s of it the observer's verifying reconcile.
Trimming the reply removes the transfer and parse cost from the scan and leaves more of that deadline in hand as
worktrees and tasks grow.

Add a narrow reply (for example `command: 'associations'` in ops/backlog_observer.mjs's dispatch, or a field selection
on `snapshot`) that keeps `--fresh`'s verification semantics. A running observer outlives `orbit update`, so the client
must still work against an observer from before the change.

Tests: tests/backlog-state.test.mjs, against the real observer fixture: the reply holds worktrees and branches, omits
`landed`, `ledger` and `observations`, and a task changing during verification is still refused when fresh.

Why this is routed (2026-11-04): the narrow reply is built and AC1 holds, but plan p15-dispatch-path also asks for a
repeated-request measurement against an observer started from the unit's code. That needs a temporary HOME, and the
session's worktree isolation check refused setting one, so the measurement was not run and the task stays open. Evidence
gathered without an observer, on 47 worktrees: the whole reply is 37,071,564 bytes and the narrow one 13,782; a verifying
reconcile in-process took a median 3135 ms after a first round that exceeded its 5 s deadline.

To finish, from a checkout of the merged code, with `HOME` set to an empty temporary folder for the scan but not for the
fetch: run at least 15 rounds of `git fetch origin main` followed by `node ops/backlog_state.mjs associations --fresh`,
then report the worktree count, failures, median and worst latency beside T-MW1F5Q4L989S's baseline of 9 of 15. Better
than the baseline: close this task. No better: leave it open with that result.

Agent decision (2026-11-04, yolo): narrow with a `reply` field on `snapshot`. Why: an observer that outlives the update ignores the field and sends the same data, so the client needs no fallback. Alternatives: a new `associations` command (rejected: an older observer refuses it, so the client would need a retry path); keeping the whole reply and trimming only client parsing (rejected: the transfer and serialization cost stays).
Agent decision (2026-11-04, yolo): route the task and land the code rather than measure another way. Why: a guard's refusal means stop and route, and the code stands on its own tests. Alternatives: set HOME inside a script (rejected: hides the same action from the check that refused it); measure against the machine's running observer (rejected: it runs older code, so it does not measure this change).

Measured 2026-11-05 at the operator's request: 20 rounds of `git fetch origin main` followed by `node ops/backlog_state.mjs associations --repo <main checkout> --fresh`, on 26 worktrees at load about 4.6. 20 of 20 succeeded, against the baseline of 9 of 15; median 4905 ms, best 4026 ms, worst 7447 ms, each including the client process's start. The worst round is about three quarters of the client's 10 s deadline, so T-MW22UH220H30 stays worth doing as worktrees grow.

Agent decision (2026-11-05, yolo): close this task on a measurement against the machine's own observer rather than one under a temporary HOME. Why: that observer started after the installed copy reached this code, so the 2026-11-04 objection no longer applies, and it is the observer a dispatch really talks to. Alternatives: repeat under a temporary HOME (rejected: an isolated session is refused setting HOME, and the result would not change the close); leave the task open (rejected: 20 of 20 beats the recipe's baseline, and the recipe says to close).
