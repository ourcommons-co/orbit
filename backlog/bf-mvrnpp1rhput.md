---
id: BF-MVRNPP1RHPUT
title: Find and fix what kills _wt_clean --preview in the live-seedling brainstorm clean-up test on macOS
type: BF
status: TODO
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-ops-fixes-0-1, unit: 9 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The cause of the failure is named with evidence in this task's body, and a named test reproduces it: 'brainstorm clean-up: a live seedling ...' (tests/ops-brainstorm.test.mjs) asserts `_wt_clean --preview`'s exit, and on failure its message names the child's signal and stderr. The reproduction, 'brainstorm clean-up: the preview survives <the named cause>', fails on the parent commit for the reason found."
    check:
      command: "grep -q '^Cause: ' backlog/bf-mvrnpp1rhput.md && [ \"$(grep -c 'brainstorm clean-up: the preview survives' tests/ops-brainstorm.test.mjs)\" -ge 2 ] && node --test --test-name-pattern='brainstorm clean-up' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Every zsh child the file's `zsh()` helper runs reports `signal` alongside `status` when an assertion on its status fails, so a null status is never reported as 'null !== 0' alone again."
    check:
      command: "grep -q 'signal' tests/ops-brainstorm.test.mjs && node --test --test-name-pattern='brainstorm clean-up' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: tests/helpers/child-status.mjs }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs }
  outputs:
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/agents.zsh, tests/ops-brainstorm.test.mjs, tests/ops-tooling.test.mjs, backlog/bf-mvrnpp1rhput.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh, gh-api]
    tier_hint: frontier
  consequence: low
  complexity: complex
route: { class: product, detail: "premise: The Ubuntu log identifies SIGABRT in the allocator. AC1 needs evidence that localizes the corruption to the failing preview. The option-lifetime regression verifies a mitigation. Keep AC1 open for a native trace from that preview." }
---

## Investigation on 2026-12-02

Hypothesis before the change: while the preview checks the worktrees, zsh can dispose of its
completed background jobs from the SIGCHLD handler. In the parent shell, `_wt_clean` starts two
jobs at `ops/agents.zsh:1569` and waits at lines 1857–1858. The local `nonotify` in `_wt_probe`
ends before the worktree checks. zsh 5.9's `Src/jobs.c` (update_job, line 623) calls `printjob`
for a completed background job when NOTIFY is set. That function can delete the job even in a
noninteractive shell. On this machine a completed background `true` disappeared from zsh's
`jobstates` before its explicit wait with NOTIFY on, and remained there as done with NOTIFY off.

The confirming observation for the Orbit side is NOTIFY on in the shell checking candidates on
the parent commit and off for the same call after the change, with the caller's setting restored.
A stack from the failing preview implicating asynchronous job disposal would confirm that this
also caused the historical corruption. A stack locating the corruption elsewhere would refute it.

On parent `dfcf5b3`, `node --test --test-name-pattern='the preview defers background job notifications' tests/ops-brainstorm.test.mjs`
failed with `checking worktrees: notify=on`. It passes on macOS with the preview-local option.
The test also checks that the caller gets its original setting back. The WORKTREES view and its
sibling test in `ops-tooling.test.mjs` use this same function. The other job owners in this
path (`_wt_probe`, `_wt_facts`, and `ops_spin`) already defer notifications.

Both original job logs were verified in the archived repository. Job 140475857986 used Ubuntu's
zsh 5.9-6ubuntu2 and recorded SIGABRT in the live-seedling preview after a glibc allocator
assertion. Job 122639430169 recorded only a null exit status on macOS. Neither supplied a native
backtrace for the failing preview. The previously recorded macOS stack was from an interactive
shell exiting. The regression establishes the option lifetime. AC1 stays open pending evidence
that connects the failure in this particular process to the code that damaged its heap.

Agent decision (2026-12-02, yolo): defer job notifications locally in the preview while keeping its parallel probes and explicit waits. Why: the outer shell owns the two jobs and only its notification setting spans the worktree checks. Alternatives: serialize the probes (rejected: delays the view while independent reads complete); change the user's shell options globally (rejected: alters notification behavior after the preview returns).

## Unblocked (2026-11-27): the CI log the block waited for

The block waited for "a CI log that names the signal or spawn error that ended _wt_clean --preview's zsh". It
exists: the full-suite run on `main` after #1606, run 45990180023 (Ubuntu shard 3, job 140475857986), failed this
task's own test, `tests/ops-brainstorm.test.mjs:360` ("brainstorm clean-up: a live seedling in the shared space
keeps its untouched backlog worktree until it exits"), with:

    zsh "_wt_clean --preview" ended without an exit status: status null, signal SIGABRT
    stderr: Fatal glibc error: malloc.c:2599 (sysmalloc): assertion failed: ...

So the named cause is zsh aborting on a glibc heap assertion during the preview, the "zsh crash" candidate below,
now seen on the named test and not only on a sibling (the review note below cites run 45301839949 for that one).
The run on `main` after #1608 passed, so it is intermittent: AC1's reproduction may need to force it. The title's
"on macOS" is narrower than the evidence, which is from Ubuntu.

Agent decision (2026-11-27, yolo): move the task from BLOCKED to TODO on this run's log. Why: the block's own condition is a CI log naming the signal that ended the preview's zsh, and this log names it, on the test the task names. Alternatives: keep it blocked until a macOS run shows the same (rejected: the block does not ask for macOS, and macOS runs the full suite only on the schedule); ask the operator to confirm (rejected: the condition is factual and met as written).

## Review note (2026-11-27, checked at the head after #1582)

Still BLOCKED; the review changes no status, and the `blocked_reason` above is word for word. A spec block was
added and AC1's check was made to fail until the work is done.

**The block's condition may now be met, which is the operator's to confirm.** The block waits for a CI log that
names the signal or spawn error that ended `_wt_clean --preview`'s zsh. Run 45301839949 (the push to `main` after
#1510, 2026-11-24, an Ubuntu shard) failed a `_wt_clean --preview` in tests/ops-tooling.test.mjs with
"ended without an exit status: status null, signal SIGABRT" and, on stderr, a glibc `malloc` assertion. That is zsh
corrupting its own memory during the preview, and it supports the "zsh crash" candidate in the text below.

The catch: it is a sibling test on Ubuntu, not the brainstorm test on macOS that this task names. That test still
exists and passed on the 2026-11-26 full macOS run. Of twenty failed runs searched, only this one carried the
message. If the operator counts this log, the task moves from BLOCKED to TODO citing that run, and the title's
"on macOS ... live-seedling test" is too narrow: the cause is in the preview, wherever it runs.

AC1's check used to pass with nothing done: its grep prefix matched an existing test for a different cause. It now
requires a `Cause: ` line in this file and a second test whose name starts the same way, for the named cause. A
memory fault may not reproduce on every run, so the reproduction may force it. It fails today. Points: 3. Complex:
a crash inside the shell. This task's id appears in three test files as a note of where code came from, so a
change to this file makes CI run the full suite.

**What is wrong.** tests/ops-brainstorm.test.mjs's 'brainstorm clean-up: a live seedling in the shared space keeps its
untouched backlog worktree until it exits' failed on the macOS job of run 40634860429 (job 122639430169), on PR #835,
which changed only backlog task files and a stage report. At line 374,
`assert.equal(view.status, 0, view.stderr)` for `zsh(fx, '_wt_clean --preview', ...)` saw `null !== 0` with empty
stderr. The whole test took 2197 ms, and the helper's spawnSync timeout is 60 000 ms (line 124), so the child was not
timed out: a signal ended it. The three Ubuntu shards of the same run passed, and so did the other brainstorm clean-up
cases around it on macOS.

Found by the ops-fixes stage-end boundary of program 2026-10-27-1 while it landed the stage report (mint slot 21), not
by a unit. The backlog's agent origin needs a run and a unit, and has no form for a boundary, so the origin names the
run that boundary closed and its last unit (9).

Agent decision (2026-10-28, yolo): origin `{ by: agent, program: 2026-10-27-1, run: 2026-10-27-1-ops-fixes-0-1, unit: 9 }`, with the true source stated here. Why: lint requires run and unit for an agent origin, and this is the run whose stage end exposed it. Alternatives: `{ by: operator }` (rejected: false provenance); not minting it (rejected: a red `ci-ok` on a backlog-only change is a real flake someone must own).

**Root-cause hypothesis (to confirm or refute first).** Something outside the child signals it: a concurrently running
test's process-group teardown (the owned-group kills added by BF-MVOOB8PGIOLP in #832 and by T-MVQ64TR85VYV in #831
both landed this stage), or a SIGPIPE from the preview's own pipeline. Evidence that would confirm it: the signal name
(AC2's message), and a reproduction that runs the case beside a group-killing test. If neither holds, investigate
again before choosing a fix.

**Fix shape.** The implementer chooses it once the cause is known, and records the cause, its evidence and why the fix
addresses it in this body (bugfix steps 2, 3 and 8).

## Tests that prove it

- The failure's cause as its own named reproduction case (AC1), red on the parent commit.
- A failure mode: the helper's status assertions report the signal and stderr (AC2), so the next flake is diagnosable
  from the CI log alone.

## Investigation (2026-10-29)

**Both stated hypotheses are refuted.**

- *A concurrent test's process-group teardown.* spawnSync starts the `zsh()` helper's child without `detached`, and
  node's test runner starts each test file the same way, so the zsh shares the process group of the whole
  `node --test` run (checked: a spawnSync'd zsh, its test file and the runner all reported one pgid). A group kill
  that reached the zsh would have ended the runner and every running file, but the macOS run went on (test 2036
  onward). No group kill (`kill(-pgid)`, `killpg`, owned-processes.mjs's `endGroups`, the PTY drivers' teardown) can
  end that zsh alone.
- *A SIGPIPE from the preview's own pipeline.* zsh forks every element of a pipeline but the last, so in the
  preview's `{ facts; holds; records } | node clean_view.mjs` only the forked writer can take a SIGPIPE. The main
  shell writes into no pipe. Pinned by 'brainstorm clean-up: the preview survives its view closing the pipe before
  reading': the view exits unread while the writer still has 100 KB of facts (over a 64 KiB pipe buffer) to send.
  A hand-run probe of that case printed `pipestatus=141 0`: the writer died of SIGPIPE, and the preview exited 0.

**The CI log cannot tell a signal from a spawn failure.** On the macOS job's Node (22.23.4), `assert.strictEqual`
prints `Expected values to be strictly equal: null !== 0` in two cases. One is an empty message: stderr `''`, from a
child a signal ended. The other is a missing message: stderr `undefined`, because spawnSync never started the child
(`error` set: EAGAIN, ENOMEM). So "a signal ended it" was an inference, not something the log showed.

**The candidates that remain; none is confirmed.**

- *A pid-targeted signal from outside the preview.* macOS has 99,998 pids. On this machine, at load ~100, 4000 spawns
  covered pids 105 to 99,989 in 47.6 s, so the range wraps in under a minute, and a pid recorded a minute earlier can
  name an unrelated live process. Ubuntu's `pid_max` (4,194,304) does not wrap within a run, which fits the failure
  being macOS-only. Against it: a random stale pid lands on a zsh that lives about a second with very low odds, and
  no test or Orbit code path found signals a pid it has not re-identified. einstein_view.mjs checks the command line,
  acceptance_evidence.mjs the birth identity, `_wt_end` the command and folder, open_view_processes.py the session.
- *A zsh 5.9 crash.* Apple's /bin/zsh 5.9 has a memory-safety bug in its SIGCHLD handler. A local crash report,
  zsh-2026-10-28-100936.ips, shows `update_job → printjob → deletejob → deletefilelist → getlinknode` failing with
  EXC_BAD_ACCESS, a pointer-authentication failure that arm64 macOS reports as SIGKILL, with nothing on stderr.
  `_wt_clean` leaves NOTIFY on, so its finished background jobs are deleted from that same handler. Against it: that
  crash was an interactive shell exiting on a signal (`zexit → savehistfile`), a path `zsh -f -c` never takes. 4,800
  runs of the preview's job shape (two background jobs, a five-job probe, process substitutions, here-strings, waits)
  and 6,000 iterations of a tighter race (process substitutions while background jobs finish, NOTIFY on) never
  crashed.
- *A failed spawn* (EAGAIN at the per-user process limit, ENOMEM). It fits the missing message equally well. Against
  it: the per-user limit is 2,666 here, with 469 in use at load ~200, and no other test in the run failed to spawn.
- *A neighbour.* While the case ran, the other files running were ops-backlog ('wt mint description'), ops-chain-env,
  ops-chain-watch and ops-codex. open-view-teardown's last cases had ended about 2 s before. None of them signals a
  pid outside its own fixture. One round of those six files together, with the new diagnostics, passed.

**What changed.** The `zsh()` helper now fails whenever its zsh ends without an exit status, naming the status,
signal, spawn error and stderr (`ended()`), and the live-seedling preview's status assertion uses the same message.
'brainstorm clean-up: a preview ended by a signal is reported with the signal and its stderr, never as a bare null
status' reproduces the CI report: the preview's zsh, SIGKILLed while it probes, after a line on stderr. On the parent
commit the helper returned the null status (`Missing expected exception`). The next occurrence names its signal or
spawn error in the CI log.

Agent decision (2026-10-29, yolo): no retry or keepalive in the `zsh()` helper. Why: the cause is unknown, and a retry would hide the next occurrence's signal (project decision PH3B65EB2EA23D0C3D857C-S1-ROUTE_PREMISE_NOT_FIXTURE_FIX). Alternatives: retry a null-status child once (rejected: it masks the evidence, and a retried non-dry `_wt_clean` repeats its side effects); a longer spawnSync timeout (rejected: the test ended in 2.2 s of a 60 s timeout).

**Routed (premise).** AC1 asks for the cause named with evidence and a reproduction that is red for that cause. The
evidence narrows the cause but does not name it, and without the next occurrence's signal no test can be red "for the
reason found". AC2 and the diagnostic land now. AC1 waits for the operator to decide: keep the task open until a CI
log names the signal, or rewrite AC1 to the diagnostic delivered here and close it.

Operator decision (2026-10-29, at the Tranche 2 review): keep the task open, BLOCKED until a CI log names the
signal or spawn error (the diagnostic landed in #891, so the next occurrence will). AC1 stays as written and
unmarked; the task returns to an agent when that log exists. Why: a diagnostic is not a fix, and closing on it
would hide an unexplained macOS red, the same stance as T-MVG44YQFNNVZ. Alternatives: rewrite AC1 to the diagnostic
and close (rejected: hides the red); dispatch now (rejected: nothing new to reproduce until the signal is known).
