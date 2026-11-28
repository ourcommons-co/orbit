---
id: T-MVOFNH7BFCRS
title: Verify worktree picker PTY manual-refresh readiness before sending ctrl-r
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled real-fzf ordering case proves whether worktree picker ctrl-r input can precede the load event that enables it. Record a parent failure before fixing and prove one intended manual reload completes and publishes after a readiness handshake; preserve the real worktree enumerator, tracking and production refresh serialization. If the ordering is refuted, record the evidence and route the premise instead of changing production speculatively.
    check:
      command: "node --test --test-name-pattern='worktree picker refresh:|worktree picker readiness:' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: A missing readiness control fails with a bounded diagnostic; ctrl-r during pending enumeration remains suppressed and Escape restores terminal attributes. Do not retry ctrl-r, lengthen timers or deadlines, or let the fixture substitute for production timer serialization.
    check:
      command: "node --test --test-name-pattern='worktree picker readiness:|worktree picker refresh: ctrl-r|worktree picker refresh: Escape' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17582-161d-7ed1-b3bd-6f147e6592c7, usage: { input: 86955, cache_read: 1186432, output: 8333 } }
---

Found in T-MVODYTB1T7W8's sibling search. In tests/ops-ui.test.mjs,
`worktree picker refresh: ctrl-r cannot replace a pending producer and works again after publication`
sends ctrl-r after visible WT_GENERATION_1; `Escape during a tracked refresh` first sends ctrl-r
after WT_INITIAL. In ops/agents.zsh, `_wt_pick` disables ctrl-r at start/during refresh and
re-enables it only in fzf's load event. The LOAD fixture's equivalent visible-row assumption
was proven to lose its first key using a controlled EOF barrier. This sibling is suspected,
not reproduced: preserve that distinction and trace it before selecting a fix.

Use worktreeRefreshPicker and tests/helpers/sibling-producer-{fixture.mjs,pty.py}; retain the
real git enumeration and harmless fixture repositories. Consult the routed bugfix design map
after recording one evidence-based hypothesis. Keep no-match idle-gating, pending timer callback
invalidation and row tracking from T-MVOC83S8KFZ0. Do not widen into PROGRAMS refresh (T-MVODSS4IW5J8).

Tests that prove it: a named `worktree picker readiness:` controlled parent-failing case beside
the existing manual-refresh tests; an unsynchronized or missing-signal negative control;
pending-refresh suppression and Escape/terminal restoration. Record the cause and sibling search.
No template changes.

Agent decision (2026-10-26, yolo): capture the worktree picker readiness sibling separately. Why: it shares the visible-row assumption but has tracking and idle-gated background timers requiring its own controlled trace. Alternatives: extend the LOAD fix (rejected: widens scope into another lifecycle); assume the shared symptom proves a bug (rejected: reload-sync and tracking may change event ordering).

## Investigation

Parent: `7ed20b2a6507fdb786b4c4bc55340393dbe08627`.

Hypothesis (before consultation or fix): the PTY fixture can send its first manual
ctrl-r while `_wt_list` has published `WT_INITIAL` but still holds its pipe open.
`ops/agents.zsh:357-365` unbinds ctrl-r at start and only rebinds it on load, whereas
`tests/ops-ui.test.mjs:2827` uses row visibility as readiness. The sibling driver's
existing EOF barrier covers Node producers but not the shell producer used here.
A controlled shell-producer EOF barrier will confirm this if real fzf consumes
ctrl-r before EOF without starting enumeration; waiting for a signal appended
after production's load/rebind must then yield exactly one manual generation.
It is refuted if tracking defers input until load or the early key starts a reload.

Controlled parent reproduction (macOS, real fzf):
`node --test --test-name-pattern='worktree picker readiness: row visibility' tests/ops-ui.test.mjs`
failed before the fix: 0 passed, 1 failed, 10.93 seconds. The shell producer held
initial EOF after publishing real rows. The driver sent the existing ctrl-r then
ctrl-g, which real fzf consumed to release EOF, proving the first key preceded
load. A load-time timer reservation isolated manual refresh from later idle
refreshes. Diagnostic: `PTY deadline before all keys were sent; awaiting 'WT_GENERATION_1'`.
PTY events: `producer-started-before-raw, producer-exited-after-raw, input-before-eof, input-0`.
Enumeration trace: `started 0, completed 0`; no reload started. Tracking therefore
does not defer this early key, confirming the hypothesis rather than assuming the
LOAD sibling's result applies.

## Resolution

The bug is in the fixture's row-visible readiness assumption, not production's
serialization. Extend the shared initial EOF barrier to shell producers and use
the existing PTY driver's readiness wait. `worktreeRefreshPicker` appends a
generation-specific header after production's load/rebind(ctrl-r), reserving the
timer only for requested readiness generations. At ctrl-r dispatch it restores
the timer before the untouched production pause/bg-cancel/reload-sync chain;
production still owns pending-refresh suppression and callback invalidation.
Automatic refresh tests retain the real idle gate and enumerator. Both existing
row-triggered manual ctrl-r inputs now request readiness. No production code,
deadlines, polling intervals, retries, or kind templates change.

Agent decision (2026-10-26, yolo): synchronize manual worktree refresh input in the fixture after the real load binding and reserve only its requested action window. Why: the controlled trace proves row visibility can precede ctrl-r readiness, and reservation prevents a timer from making the signal stale. Alternatives: change production ctrl-r gating (rejected: pending enumeration must remain serialized); retry ctrl-r or increase waits (rejected: masks the lost key and can create extra reloads).

## Design map

Consulted after recording the hypothesis, before fixing. Routing: bugfix/BF,
no explicit tags or overrides; testing-and-verification,
code-design-and-refactoring, reliability-and-operations.

- Project query: `worktree picker PTY visible rows load ctrl-r readiness and refresh serialization`.
  Result: no project map configured in the MCP server.
- testing-and-verification: `Synchronize asynchronous tests on observable readiness and use controlled ordering with a failing negative control`.
- code-design-and-refactoring: `Fix a demonstrated faulty assumption at its source with the smallest change while preserving existing behavior`.
- reliability-and-operations: `Bound waits for readiness with explicit diagnostics and preserve cancellation and resource cleanup`.

All three domain searches failed validation before returning rows, including
RFC6749-11.2.1-PARAMETER_REGISTRATION_TEMPLATE:
`RFC directive for PROCEDURE must not have a label`. No fitting directives found;
no gets or rephrased queries, no map changes.

## Sibling search and found work

Searched ctrl-r PTY inputs and nearby load/unbind/rebind bindings. The two
row-triggered worktree manual inputs are fixed here. The pending-enumeration input
is intentionally unsynchronized to test suppression; the pending-timer callback
input has its own post-load marker and remains unchanged. LOAD readiness is
already covered by T-MVODYTB1T7W8; PROGRAMS refresh belongs to T-MVODSS4IW5J8 and
is outside this task. No new untracked sibling found.

Lesson: none (the violated readiness invariant is covered by regression tests).

## Verification

AC1's exact command passed, 10/10 tests (exit 0), including the three readiness
controls and all existing worktree refresh cases. AC2's exact command passed,
6/6 tests (exit 0). The unchanged ten-second PTY bound reports
`PTY deadline awaiting action readiness 'WT_ACTION_READY_0' after 'WT_INITIAL'`
when the signal is suppressed, with no key sent and only generation 0 enumerated.
The synchronized positive trace is `started 0, completed 0, started 1, completed 1`;
the deliberately early key still yields only `started 0, completed 0`.
Escape restores all terminal attributes in both controls and the pending cases.

AC3 remains unset locally. Task closure is proposed conditional on the final PR
head's required `ci-ok`; full-suite evidence and CI attempts belong in the PR body.
