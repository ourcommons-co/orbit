---
id: BF-MWAO0YH8QP8H
title: Stop REFRESH dropping a passing criterion check that prints more than 1 MiB
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [BF-MWXKY7Q30N92]
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a criterion check that has no timeout_s, prints 1.5 MiB and exits 0, the test 'a check without a timeout that prints more than 1 MiB is judged by its exit status' in tests/backlog-refresh-reasons.test.mjs passes: `failedCheck` returns null for it, and for the same output with exit 1 it returns the exit reason with the end of the output. It fails on the code before the fix."
    check:
      command: "grep -q \"^test('a check without a timeout that prints more than 1 MiB is judged by its exit status'\" tests/backlog-refresh-reasons.test.mjs && node --test tests/backlog-refresh-reasons.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: path, ref: tests/backlog-refresh-reasons.test.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_refresh.mjs, ac: [AC1] }
    - { kind: path, ref: tests/backlog-refresh-reasons.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/backlog_refresh.mjs, tests/backlog-refresh-reasons.test.mjs, changelog.d/bf-mwao0yh8qp8h.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f95-2cdb-7cf0-9328-41e1e5870d6e, usage: { input: 32724, cache_read: 328704, output: 2556 }, context_pct: 11.3 }
---

## Review note (2026-11-27, checked at 086665a8)

Still present, and it reproduces: a check with no `timeout_s` runs through `spawnSync` with no `maxBuffer`
(ops/backlog_refresh.mjs lines 269-271, not line 261 as written below), so 1.5 MiB of output ends it with ENOBUFS,
and line 276 reports "failed: spawnSync sh ENOBUFS" whatever the check's exit status. #1560 (BF-MWXKY7Q30N92, DONE)
fixed only the backlog CLI's own answer (`cli()`); the edge to it stays as history.

One trap for the fix: `boundedCheck` arms its deadline with `setTimeout(..., timeoutMs)`. Node fires a timer of
`Infinity` or `undefined` after 1 ms, which would kill the check at once. For a check with no deadline, skip the
timer; do not set it to Infinity.

The test moves to tests/backlog-refresh-reasons.test.mjs, where the unbounded path's output tail is already tested,
using that file's `project(t)` and script fixture: two rows with no `timeout_s`, one printing 1.5 MiB and exiting
0 (judged passing), one printing the same, then a marker line, and exiting 1 (the reason names the exit, carries
the marker and does not mention ENOBUFS). The check greps for the named test at the start of a line, so it fails
today. Files this task creates: changelog.d/bf-mwao0yh8qp8h.md.

ops/backlog_refresh.mjs is also written by BF-MWAO0YZMH4MC, T-MW1RBM0N7OXX and BF-MWYBSBJVBYLC: no prerequisite
among them; whichever lands later merges `origin/main` first.

`failedCheck` in ops/backlog_refresh.mjs runs a criterion check that has no `timeout_s` with `spawnSync` and its
default 1 MB `maxBuffer`. A check that prints more than that (a verbose `npm test`) ends with
`spawnSync sh ENOBUFS`, and the row is dropped as `failed: spawnSync sh ENOBUFS` even when the check would have
exited 0. Confirmed by running a check that writes 1.5 MB, while T-MVZSK9Q8E0YG was built.

Checks with `timeout_s` are not affected: since T-MVZSK9Q8E0YG `boundedCheck` streams their output into a 4 KB tail.
Give the unbounded path the same treatment: keep only the tail of the output and judge the check by its exit status.
Running it through the same streaming code with no deadline is one way; do not add a deadline to a check that
declared none.

Tests: the named case in tests/refresh-check-timeout.test.mjs, next to the bounded path's noisy-check case in
tests/backlog-refresh-reasons.test.mjs, run once against the parent commit to see it fail.

Depends on BF-MWXKY7Q30N92 (2026-11-27): both edit ops/backlog_refresh.mjs, and that one goes first because it stops
REFRESH reading the ledger at all, where this drops one row. The edge keeps a drain or Morse from running the two at
once on one file.

## Investigation

Reproduced on parent 03acf4ca9dc01b3a29f680af923db1fd1e97c742 before changing runtime code:
`node --test --test-name-pattern='a check without a timeout that prints more than 1 MiB is judged by its exit status' tests/backlog-refresh-reasons.test.mjs` failed (1 test): the passing row returned `failed: spawnSync sh ENOBUFS` instead of null.

Root-cause hypothesis: ops/backlog_refresh.mjs:292 buffers the no-timeout check with spawnSync's default maximum output size; :298 reports that buffer error before judging exit status. Streaming both paths with a bounded tail and omitting the deadline timer when timeout_s is absent should confirm this by making both 1.5 MiB rows report their real exit status. The hypothesis is refuted if ENOBUFS persists or the no-timeout check is killed by a deadline.

## Agent decisions

Agent decision (2026-12-01, yolo): Reuse the streaming check supervisor with an optional deadline. Why: preserves declared timeout policy and existing tail and process cleanup behavior with a small change. Alternatives: raise maxBuffer (rejected: retains a finite output failure threshold); add a default timeout (rejected: changes the no-deadline contract).

## Resolution and validation

Confirmed cause: the unbounded spawnSync branch's default output buffer generated ENOBUFS before the successful command could be judged. Both check paths now use the existing streaming supervisor, retaining at most the final 4 KiB and arming a deadline only when timeout_s is supplied. The regression's 1.5 MiB success and failure rows pass, including the failure's final marker and bounded reason length. The AC1 check passed all eight tests in tests/backlog-refresh-reasons.test.mjs.

Sibling search: reviewed spawnSync and run callers in ops/backlog_refresh.mjs and ops/backlog*.mjs. No other criterion-command runner uses this default-buffer pattern. The backlog CLI answer already writes to a file; other callers gather structured git, gh, or live scan data rather than run arbitrary noisy criteria. No additional reproduced sibling defect was found.

Closure is proposed conditional on the final PR head's ci-ok; AC2 remains locally unset and CI evidence belongs in the PR body. The whole suite is not run locally under AGENTS.md.
