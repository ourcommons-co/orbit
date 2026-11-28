---
id: BF-MVF3QINTK7WU
title: BACKLOG PTY echo-unread negative control assumes the Opened line arrives in one read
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
    text: "The echo-unread BACKLOG PTY negative control handles fragmented delivery without assuming the complete Opened line arrives in one read. A named deterministic short-read regression fails before the fix and passes afterward, preserving proof of sent=true, canonical/echo mode, unread echo at refusal, exit 1, opened=false, escaped=false, the ten-second bound and no surviving forkers. Do not repair it with sleeps, retries, or weakened unread-echo evidence."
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

Found during review of T-MVERDQ0BY13U / PR #426's first Linux fix round. The operator explicitly
kept the echo-unread case outside that repair; this task records the sibling without modifying it.

`BACKLOG PTY driver negative control keeps the o echo unread when killed mid-fork` still uses
STOP/CONT around two shell writes and expects captured output to equal
`o open file\r\nOpened fixture\r\n`. Its line-2258 assertion fails under real short reads even when
the driver correctly refuses with the echo unread. Suspected cause: the write barrier orders
publication, not PTY delivery/read boundaries, and the driver's `Opened ` prefix check can refuse
before the rest of that line is read. Confirm the precise interleaving before choosing a fix.

Controlled reproduction on Linux aarch64 / Node 22.23.3: inject a temporary `sitecustomize.py`
through `PYTHONPATH` that saves the real `os.read` and forwards each call with
`min(count, 13)`. Run:

```sh
node --test --test-name-pattern='BACKLOG PTY driver negative control keeps the o echo unread' tests/ops-ui.test.mjs
```

Observed exit 1: actual captured output `o open file\r\nOpened fixtur`, expected the complete
second line. The ordinary Linux targeted run passes, so it does not force this read boundary.
The finding task does not claim this was observed as a natural kernel split or repair this case.

Tests that prove it: keep a named real-PTY regression that forces partial reads and proves the
unread-echo teardown path; retain failure-mode coverage rejecting a successful driver exit, a
missed deadline, or surviving forkers. Record the red command, diagnosis and green command in
this task; search adjacent read/output assumptions without expanding scope.

## Reproduction and diagnosis

Parent: `64270b1`. Added the named real-PTY case
`BACKLOG PTY driver negative control keeps the o echo unread with deterministic 13-byte short reads`
by reusing the existing negative control and injecting a temporary `sitecustomize.py` that forwards
real `os.read` calls with `min(count, 13)`. Before any driver/assertion fix, on macOS arm64 / Node
26.3.0:

```sh
node --test --test-name-pattern='BACKLOG PTY driver negative control keeps the o echo unread with deterministic' tests/ops-ui.test.mjs
```

Exit 1, 0/1 passed: expected `o open file\r\nOpened fixture\r\n`, actual
`o open file\r\nOpened fixtur`. The refusal/deadline/no-survivor checks preceding that assertion
passed. This also reproduces the reported Linux short-read failure locally.

Root-cause hypothesis (before the fix): STOP/CONT orders the shell's publication but cannot make
the driver's reads atomic. At `tests/helpers/backlog-view-pty.py:56`, a short read can contain only
the opener hint, so line 77 sends `o`; a later read containing the `Opened ` prefix reaches the
line-82 canonical/echo refusal before the rest of the line is consumed. The full-line equality at
the parent's `tests/ops-ui.test.mjs:2258` therefore confuses output completion with unread echo.
A read/write/kill trace showing that ordering and the echo drained only during teardown would
confirm this; reading the echo before refusal, or refusing only after the complete line, would
refute this particular explanation.

A temporary transparent preload tracing the unchanged original case confirmed:

```text
read: b'o open file\r\n'
write: b'o'
read: b'Opened fixtur'
teardown-killpg: SIGKILL
read: b'e\r\no'
read: b''
```

Agent decision (2026-10-19, yolo): collect the fixture's complete Opened line before sending o with an opt-in driver gate, preserving the exact output and canonical/echo assertions. Why: a read-side gate makes send and refusal occur in the same iteration under fragmented delivery, leaving the echo unread without relying on scheduling. Alternatives: accept any Opened prefix (rejected: it does not force the unread-echo ordering across arbitrary delivery); add sleeps/retries or retain STOP/CONT alone (rejected: none guarantees PTY read boundaries).

## Fix and validation

`BACKLOG_PTY_ECHO_UNREAD` gates the fixture's input decisions on the complete
`Opened fixture\r\n` line. The normal send/refuse path and SIGKILL/drain teardown are unchanged.
Both ordinary and short-read cases use this gate; STOP/CONT is no longer needed. The exact output
assertion remains, along with sent=true, canonical/echo mode, opened=false, escaped=false, exit 1,
the ten-second bound and no surviving forkers. Incomplete-line and EOF cases prove the gate
refuses without sending input and retains bounded teardown.

The same transparent 13-byte trace after the fix shows the enforced ordering:

```text
read: b'o open file\r\n'
read: b'Opened fixtur'
read: b'e\r\n'
write: b'o'
teardown-killpg: SIGKILL
read: b'o'
read: b''
```

AC1 green command:

```sh
node --test --test-name-pattern='BACKLOG PTY driver' tests/ops-ui.test.mjs
```

Exit 0: 10/10 passed, zero skips, 6.186 seconds, including the named 13-byte regression.

Sibling search: inspected `os.read`, STOP/CONT, output equality and marker checks in
`tests/ops-ui.test.mjs`, `tests/helpers/backlog-view-pty.py`, `tests/helpers/pty-run.py` and
`tests/helpers/open-view-fixture.mjs`. The output-first control already accumulates its complete
return marker across byte reads; the generic prompt helpers accumulate output across reads and
drain to EOF. The other BACKLOG refusal controls accept either output ordering and do not assert
a complete line at refusal. No additional instance of this assumption found; no new task minted.

Lesson: none. The violated invariant is now enforced by the fixture gate and regression.

## Resumed validation (2026-10-20)

Before interruption, `node --test tests/ops-ui.test.mjs` passed 109/109 with zero skips in
176.400 seconds. Independent review found no concrete issues and verified the four echo-unread
cases. No full-suite run had started.

On resumption, fast-forwarded this task branch to `origin/main` at `e20e789`, then restored the
reviewed fix without conflicts. Neither PTY file changed upstream. The AC1 command passed again:
10/10, zero skips, exit 0, 5.427 seconds.

AC2: the single requested full-suite run passed on this merged base plus the reviewed fix:

```sh
bin/orbit load run --priority side -- env -u NO_COLOR npm test
```

Exit 0, 2493/2493 passed, zero failures/skips/cancellations, 555.259 seconds. Full log:
`/tmp/bf-mvf3qintk7wu-full-suite.log`; SHA-256
`9d195a59ce8e15c943ec61d71305ac975417306e09462884980c09651d3221db`.
Both criteria are marked and the task is closed in the same change. No suite rerun was needed.
