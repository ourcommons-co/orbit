---
id: T-MVUHPQAMV2SE
title: Reproduce concurrent Ops menu reader and first-snapshot fixture failures
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Under controlled scheduling, the shared menu reader owner-exit case and both FOR YOU first-local-snapshot cases reproduce their recorded failures on the parent and pass after the confirmed fixture faults are fixed. Prove readers have ended, the first attention row is selected, and deliberate operator navigation is preserved; do not increase deadlines or retry keys."
    check:
      command: "rg -qF 'menu lifecycle contention' tests/ops-ui.test.mjs && node --test --test-name-pattern='menu lifecycle contention|shared menu readers exit|FOR YOU PTY: first local snapshot' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    done: true
    text: "A named stalled-progress negative case fails within a bounded readiness deadline with the missing stage identified, and cleans up its owned processes. Unknown process state must not be accepted as exit."
    check:
      command: "rg -qF 'menu lifecycle stalled progress' tests/ops-ui.test.mjs && node --test --test-name-pattern='menu lifecycle stalled progress' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 120
  - id: AC3
    covers: suite-green
    text: "The final PR head has a passing required ci-ok; record run id, head SHA and result in the PR body."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c06-dce7-7211-bb3a-929e030a04a3, usage: { input: 123713, cache_read: 6998784, output: 30229 } }
---

Found in T-MVTYS1IBRLHL's 56-file affected run on 70cac95d. In
`tests/ops-ui.test.mjs`, the owner-exit case at line 1021 failed after 9557 ms
at line 1029: "both the FIFO publisher and the chain reader stop after their
owner exits". Both first-local-snapshot cases at line 1075 hit the 25-second
PTY deadline with undelivered Enter: one awaited `FOCUS:__for_you_agent_fixture__
WAITING READY`, the other `FOCUS:__pull__ PULL READY`. Output reached the old
MINT or PULL preview but never the refreshed READY preview. Only PATH allowance
comments changed in this file. A focused rerun passed all three in 30.4 seconds.

Reproduce each boundary with controlled scheduling before a fix. Hypotheses,
not conclusions: signal-0 may count an exited but unreaped reader as running;
the initial snapshot publisher may miss a focus/publication handshake under
load. Capture process state, ownership, menu generation and observed focus to
confirm or refute these hypotheses. Do not assume the failures share one cause.
Scope is these three fixtures and their immediate menu/PTY helpers; change
production code only if a retained regression proves a production fault.
BF-MVTHB30KYNOC concerns cumulative driver budgets and is related, not a
prerequisite. Coordinate overlapping helper edits without entering other worktrees.

## Tests that prove it

- Add named `menu lifecycle contention` cases next to the three original cases,
  with deterministic scheduling controls and failing-parent evidence for each
  reproduced fault. Preserve resulting row selection and reader-exit assertions.
- Add `menu lifecycle stalled progress`: a genuinely missing readiness event or
  unreadable ownership query must fail with a stage-specific diagnostic and
  leave no owned writer running.
- Follow the bugfix procedure: reproduce, localise, state the supported cause,
  consult the routed design map, fix minimally, rerun focused and affected tests,
  and search for siblings. Use scratch HOME and stripped ORBIT_* environments.

Mint checks require the new named regressions so an empty name-pattern match or
an isolated pass of the existing cases cannot discharge the reported boundary.

## Investigation (2026-10-30)

Parent: `194934d98beeefdf212ef8e11ed8a6514faae389` (the dispatched main).
Before any fix, extracted the existing signal-0 wait and snapshot script into
local helpers, then ran:
`node --test --test-name-pattern='menu lifecycle contention' tests/ops-ui.test.mjs`.
All three failed (0/3, 61.695 s). The unchanged existing cases passed in 40.613 s.

Supported hypotheses, recorded before the fix:

- Reader exit: the test confuses PID existence with execution. Holding Python's
  reap of the real `menu_state.mjs` and `menu_programs.mjs` readers after their
  owner exits gives two `ZN` rows, both with the holder's PPID/PGID and the fixture
  UID. Signal-0 succeeds for both; the original five-second exit assertion fails.
  A live owned reader or an unreadable query must still fail after the correction.
  This proves the probe defect, not that zombies caused the uninstrumented report.
- Snapshot readiness: fzf quotes `{1}` for a shell. The preview nests it inside
  `"$TMPDIR/menu/focus.{1}"`, creating `focus.'__mint__'`, while the writer polls
  for `focus.__mint__`. The strict focus gate reports
  `stage=focus-before-publication gen=1 seen=1 observed=focus.'__mint__'`.
  Both snapshot cases leave Enter undelivered at the unchanged 25-second PTY
  deadline. Baseline passes exhaust the 400-iteration poll and publish despite
  never observing readiness. Correctly quoting the marker must let the gate
  finish, while deliberately withholding it must fail before publication.

Agent decision (2026-10-30, yolo): keep the merged HOME navigation contract and test first-attention selection with an explicitly seeded attention row. Why: PR #976 removed the old automatic first-snapshot focus jump before this dispatch. Alternatives: restore automatic attention focus (rejected: reverses the merged product decision); drop the attention-row assertion (rejected: loses required selection coverage).

Keep helper changes local to `tests/ops-ui.test.mjs`; the cumulative PTY budget
fix is already on this parent. No shared PTY driver edit or production edit is
supported by the reproductions. T-MVUG9Z1SU8AG is the identical exit assertion;
its diagnostics and controlled-reaping coverage will be included here.

The final bounded parent reproductions failed 0/3 in 17.095 s: reader exit
6.316 s, first-attention snapshot 5.285 s, navigated snapshot 5.292 s. The
snapshot diagnostics respectively named `focus.'__for_you_agent_fixture__'`
and `focus.'__mint__'` / `focus.'__pull__'`, with generation/seen both 1.
The controlled-reaping fixture uses real readers and retains their reap until
the assertion completes. Readiness acknowledgements and live identities precede
owner exit; both readers must eventually return zero, so an import/startup
failure cannot stand in for owner-driven exit.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
CLI session: `0da009b5-d026-485c-8af4-f3e660eace43`; all searches used `--hybrid --rerank`.
Queries, project first:

- Project: "what broke when Ops menu fixture readiness and process exit probes changed"
- testing-and-verification: "Prefer explicit readiness gates and controlled reaping over timed polling and signal-zero exit assertions in concurrent tests"
- code-design-and-refactoring: "Prefer a minimal fixture fix with a retained regression over changing production behavior when a test coordination defect is proven"
- reliability-and-operations: "Prefer explicit unknown process state and owned cleanup over treating failed process queries as successful termination"

Four fitting entries read, no further searches:

- PH4DFAB4AC74997F8AF2BF-S1-PGREP_EXIT_3_GUARD_PROOF: applied: `waitMenuReaders` uses the shared C-locale `readPs`, retains query detail, and rejects unknown ownership.
- SEAG-14-SPEED_UP_LARGE_TESTS: applied: snapshot publication requires the actual focus marker within five seconds; it never falls through after exhausting a poll count.
- REF-15-TWO_HATS_KEEP_TODO_LIST: applied: extracted the old checks unchanged for reproduction, then fixed only their proven defects; kept production and shared PTY helpers untouched.
- CLAG-06B-HANDLE_SIGNALS_FOR_CLEAN_EXIT: applied: missing focus reports the failed stage and terminates the fixture shell nonzero; owned-session cleanup is verified before accepting the negative case.

## Cause and fix

`waitMenuReaders` now queries PID, PPID, PGID, UID, state and command, with the
same five-second exit deadline. A zombie is ended; a PID reused outside the
fixture group/UID is no longer its reader. An owned live or stopped process is
not exit, and an unknown query fails immediately with stage, identities,
elapsed time and query details. The negative controls leave a foreign sentinel
alive and verify their writer has ended.

The preview now puts fzf's quoted placeholder outside the double-quoted filename
prefix: `"$TMPDIR/menu/focus."{1}`. Snapshot publication requires that marker;
no readiness timeout is treated as success. The publisher is waited for, and the
real tick must observe generation 2 before final row assertions pass. A missing
marker fails with owner/writer identity, generation, seen generation and observed
focus files, before the unchanged PTY deadline; teardown proves no writer remains.
No keys are retried and no deadline is increased.

Sibling search: `focus.{1}` and the 400-iteration readiness loop occur only in
this fixture. The identical owner-exit report T-MVUG9Z1SU8AG is covered here.
Nearby teardown signal-0 checks explicitly require reaping/disappearance (as does
`resident-cleanup.mjs`), rather than merely the end of reader execution; no new
failure was demonstrated there. No new backlog row was minted.

Lesson: none (both violated invariants are retained as tests).

A later focused run alongside the safety checks produced additional evidence:
the original owner-exit scenario still failed at 5016 ms, with the publisher
absent and `_OPS_CHAINER` an owned `RN` zsh wrapper (PPID 1), not a zombie.
The zombie hypothesis is therefore not a complete explanation of every failure.
`ops/ops_menu.zsh` `_ops_chain_watch` pipes the real Node reader into
`_ops_chain_put`; the latter renders a pane, takes `.menu.lock`, and sends FIFO
requests with ten-second reply waits. The old fixture ends the owner immediately
while all seven startup jobs still compete and asserts that wrapper has finished
inside five seconds, including unrelated pane rendering/startup.

Refined fixture hypothesis before the next fix: this exit check must isolate its
two reader jobs and observe their first response before ending their owner. The
existing publisher response already gates `_ops_cache_start`; `batch.ready`
acknowledges the chain reader's first response. Stub unrelated cache/pane writers,
wait for that event, then retain both real reader processes and the original
five-second exit bound. The controlled real-reader test separately records both
readers ready and alive before permitting owner exit. A live reader or unreadable
query must still fail. The consulted readiness and diagnostic guidance applies;
no further map queries or production changes are warranted by this evidence.

## Validation

- AC1 exact command: pass, 8 tests, 11.596 s; AC2 exact command: pass, 4 tests, 6.928 s.
- T-MVUG9Z1SU8AG named commands: pass, 1 and 2 tests respectively.
- `node --test tests/static-safety.test.mjs tests/env-isolation.test.mjs`: pass, 28 tests.
- `orbit test affected` selected `tests/backlog-lint.test.mjs`,
  `tests/ops-ui.test.mjs`, `tests/review-inventory.test.mjs`; their combined run
  passed all 323 tests in 690.451 s, with no skips, using scratch HOME and
  `hermeticEnv` (stripped inherited ORBIT/CHAIN environment).
- Suite-green remains conditional on the final PR head's required ci-ok; CI run,
  head SHA and result belong in the PR body. No local full-suite run.
