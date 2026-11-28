---
id: T-MVTSY2QFM8L2
title: Gate the refresh fixtures' pending windows on an observed poll instead of a literal sleep
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The worktree picker's git wrapper (tests/helpers/worktree-refresh-fixture.mjs) and the PROGRAMS refresh rows producer (tests/ops-program-refresh.test.mjs) hold a pending generation until the test has observed it (a key-sent file or a generation acknowledgement the PTY driver writes, retaining the PROGRAMS >=3600 ms minimum), not for 600 ms or 3600 ms; the two clock-allow comments are gone and tests/no-clock-coordination.test.mjs still passes; a driver held 2 s before it sends the key still lands it inside the pending reload."
    check:
      command: "node --test tests/no-clock-coordination.test.mjs tests/ops-program-refresh.test.mjs tests/open-view-teardown.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18a6e-fdd3-7130-bbdb-d33261b22b3c, usage: { input: 99527, cache_read: 2518784, output: 12890 } }
---

Two fixtures open a window by sleeping, and the tests that use them must act inside it. The worktree picker's
instrumented git (tests/helpers/worktree-refresh-fixture.mjs) writes `wt-reload-started`, sleeps 600 ms, then
answers; tests/ops-ui.test.mjs's refresh tests send ctrl-r or Escape `afterFile: picker.started`, so the key must
reach fzf within those 600 ms or it lands after the reload and the trace differs. The PROGRAMS refresh rows producer
(tests/ops-program-refresh.test.mjs, `await setTimeout(3600)`) holds a generation so that a real `every(3)` poll ticks
while it is pending, and the test asserts `completed.at - started.at >= 3600`. Both are coordination by the wall clock
(docs/research/test-reliability.md, R4): a driver or a poll descheduled past the window makes a correct picker fail.
T-MVNF9LUWJEBU's static rule (tests/no-clock-coordination.test.mjs) names both lines; they carry `clock-allow`
comments pointing here, because the windows are load-bearing in nine tests and the conversion needs the PTY driver's
cooperation.

## How

- tests/helpers/sibling-producer-pty.py: after `os.write(fd, key)`, touch `key.get('sentFile')` when the key names one,
  so a fixture can wait for "the key is in the terminal" rather than for a number of milliseconds.
- worktree-refresh-fixture.mjs: `run(keys)` gives every key with `afterFile: started` a `sentFile`, writes a flag the
  wrapper reads, and the wrapper waits (bounded, with a diagnostic on expiry) for that file instead of 600 ms; a run
  with no such key answers at once. Check the eight tests in tests/ops-ui.test.mjs and tests/open-view-teardown.test.mjs
  that use the picker, including `pendingTimer`, whose timer shell waits for `started`.
- ops-program-refresh.test.mjs: the rows producer of generation ≥ 1 waits until the trace holds a `probe` event logged
  after its own `started` (the `--changed` probe runs on the real poll), then publishes; the `>= 3600` assertion becomes
  "a probe ran between started and completed".
- Keep the production timers (`_WT_PICK_REFRESH`, `every(3)`) and the publication deadlines unchanged.

## Tests that prove it

- A named regression per fixture: the driver (or the poll) is held 2 s after the reload starts, and the key still
  lands inside the pending reload (trace order unchanged); it fails on the sleep-based fixture and passes after.
- A failure mode: the wrapper's bounded wait expires with no sent file and the run fails with a message naming the
  missing acknowledgement, not a silent fall-through to the old timing.
- tests/no-clock-coordination.test.mjs passes with the two `clock-allow` comments removed.

## Investigation

Parent: `a7fd4dbc41855a5f83b48f5321de22158c843411`.
Before changing either wait, added two-second fault injection and ran
`node --test --test-name-pattern='held two seconds' tests/ops-ui.test.mjs tests/ops-program-refresh.test.mjs`.
All three cases failed: the worktree trace included `completed,1` before Escape;
both PROGRAMS views completed generation 1 before even starting the held probe.

Root-cause hypothesis (before the fix): the worktree wrapper's 600 ms pause releases
enumeration without observing the driver's pending key. A sent-file acknowledgement
should preserve the pending trace with a two-second driver delay; a missing acknowledgement
must fail explicitly. A completed generation before the acknowledged key would refute it.

The PROGRAMS proposal has a conflicting premise: `ops/change_probe.mjs:57` emits
`unbind(every(3))+unbind(ctrl-r)+bg-cancel` before automatic reload; manual refresh
uses the same pause in `ops/agents.zsh:787` and `:830`. Only `load` rearms the poll.
The parent traces confirm no probe between generation 1 start and completion in
either view. Waiting for such a probe would deadlock, so changing that requirement
needs operator resolution; the independent worktree fix can proceed.

The missing-acknowledgement regression also failed on the parent:
`node --test --test-name-pattern='missing key acknowledgement' tests/ops-ui.test.mjs`
reported `Missing expected exception`.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations

Queries (project first, then one per domain; hybrid/rerank):
- Project: "what broke when worktree and PROGRAMS refresh fixtures coordinated pending reloads with sleeps"
- testing-and-verification: "Prefer explicit acknowledgements over fixed sleeps when testing pending refresh cancellation"
- code-design-and-refactoring: "Prefer small fixture protocol changes over changing production timer behavior to fix timing tests"
- reliability-and-operations: "Prefer bounded acknowledgement waits with explicit failure diagnostics over silent timeout fallthrough"

- PH29C411F15454B90DFA45-S1-FIXED_SLEEP_CANCELLATION_RACE: applied: delayed-driver regression and explicit worktree key acknowledgement.
- SEAG-14-SPEED_UP_LARGE_TESTS: applied: replace enumeration sleep with bounded acknowledgement polling; preserve production timers.
- SEAG-13B-SEAMS_DEPENDENCY_INJECTION: not applicable: this dynamic fixture already substitutes functions and has no constructor dependency to inject.
- SDAE-22-SPECIFY_RETRY_RULES: applied: five-second acknowledgement bound with an explicit missing-file diagnostic, no producer retry.

## Agent decisions

Agent decision (2026-10-30, yolo): publish the independent worktree acknowledgement fix and retain the existing PROGRAMS fixture until the routed premise is resolved. Why: PROGRAMS disables the poll required to release the proposed gate. Alternatives: wait for that disabled poll (rejected: deadlocks correct production behavior); re-enable polling in the fixture (rejected: masks the production cancellation behavior the tests verify).

## Found work

- BF-MVU7K3OASDD2: Gate the LOAD pending-salvage fixture on the driver acknowledgement.
  The pending `s` in `remainingRefreshPicker` still targets a 400 ms window; the
  other cancellation callers already use `holdFirstReload` until Escape.

Lesson: none. The synchronization invariant is captured by regression tests.

## Worktree fix and verification

The driver now writes `sentFile` after writing the key to the PTY. The worktree
wrapper reads the requested acknowledgement list, waits at most five seconds,
and records a missing-file diagnostic instead of publishing on expiry. Runs
without a pending key need no artificial enumeration delay.

The first implementation refined the hypothesis: delivery alone is insufficient
for Escape, because fzf still has to decode it. Its trace still showed
`completed,1` after the sent file. For an acknowledged Escape the wrapper now
awaits fzf's cancellation, also under a five-second failure bound, without
publishing. The existing `pendingTimer` callback can be killed by `bg-cancel`
before seeing `started`, so it must not become a required acknowledgement.

The two-second driver, missing acknowledgement, both pending Escape cases and
already-running timer case now pass (five named tests). The unchanged AC1 command
also passed (29 tests), but AC1 stays unset: the PROGRAMS sleep and its exemption
remain pending the routed decision. No task closure is proposed. AC2 is pending
the PR head's ci-ok evidence; no local full-suite run.

Operator decision (2026-10-30, after #938): the test-side driver acknowledgement. PROGRAMS keeps unbinding its
`every(3)` poll during reloads (ops/change_probe.mjs:57; ops/agents.zsh:787,830), which is production behaviour and
stays as it is. The PROGRAMS refresh fixture in tests/ops-program-refresh.test.mjs stops waiting on a literal
`setTimeout(3600)` and instead waits for an acknowledgement the test driver publishes once the reload has started
(the shape #938 used for the worktree fixture), keeping the `>= 3600` property the test pins and failing with a
bounded diagnostic if the acknowledgement never arrives. Why: it removes the wall-clock wait without touching
production timers. Alternatives: let the poll tick during reloads (rejected: a production change to fix a test, and
it would let refreshes pile up); keep the sleep (rejected: R4 forbids it and it flakes under load).

## PROGRAMS continuation: reproduction and hypothesis

Rebased onto `2f28770ef5a5c5c883e869f2bbfbd39a1612f983`, which includes #938.
Before changing the producer, ran
`node --test --test-name-pattern='held two seconds|missing driver acknowledgement' tests/ops-program-refresh.test.mjs`.
All four new cases failed: status and history both traced `completed,1` before
`pending-key,1` and `driver-acknowledged,1`; withholding the acknowledgement still
returned success (0 instead of the required 1).

Root-cause hypothesis before the fix: `tests/ops-program-refresh.test.mjs:47`
releases rows on its own timer, independently of the driver. Replace that timer
with a generation-specific acknowledgement file. The driver retains the >=3600 ms
minimum as a stress condition, observes startup and sends pending input before
acknowledging. A further two-second driver delay must preserve the order
started → pending key → acknowledgement → completed. Completion before the
acknowledgement, or success when it is withheld, would refute the fix. Production
poll unbinding and publication deadlines remain unchanged.

Design map consultation for the PROGRAMS continuation (hybrid/rerank; session
`203f3553-81ee-477c-b00b-50015630b8b5`):
- Project: "what broke when PROGRAMS refresh fixtures coordinated pending reloads with sleeps"
- testing-and-verification: "Prefer explicit driver acknowledgements over fixed sleeps when testing pending refresh cancellation"
- code-design-and-refactoring: "Prefer small fixture protocol changes over changing production timer behavior to fix timing tests"
- reliability-and-operations: "Prefer bounded acknowledgement waits with explicit failure diagnostics over silent timeout fallthrough"
- PH29C411F15454B90DFA45-S1-FIXED_SLEEP_CANCELLATION_RACE: applied: delayed-driver regression and generation-specific acknowledgement before publication.
- SEAG-14-SPEED_UP_LARGE_TESTS: applied: bounded polling of the acknowledgement; retain the explicitly required duration stress condition.
- PH038E2C548378591EF09C-S1-LOCAL_CLOCK_HELPER_IN_WORKTREES_TESTS: applied: protocol stays in the PROGRAMS fixture and its existing driver; no shared harness extraction or production changes.
- none found (reliability-and-operations): "Prefer bounded acknowledgement waits with explicit failure diagnostics over silent timeout fallthrough"; returned entries concern external API tools and program health retries.

Agent decision (2026-10-30, yolo): retain the >=3600 ms minimum in the driver's existing bounded publication loop and require a per-generation acknowledgement before rows publish. Why: this preserves the operator's duration requirement while a delayed driver can no longer miss the pending window. Alternatives: remove the minimum duration (rejected: contradicts the operator's explicit property); rearm the production poll to release the producer (rejected: changes production cancellation behavior).

Use an eight-second acknowledgement failure bound, inside the existing ten-second publication deadline and long enough for the 3.6-second minimum plus the two-second injected delay. For Escape, acknowledge delivery and wait for cancellation under a separate failure bound, as #938 does.

## PROGRAMS result and verification

Confirmed: with the acknowledgement gate, both delayed-driver traces are
started → pending key → driver acknowledgement → completed, and withholding the
file fails with `missing driver acknowledgement for generation 1: ...driver-ack-1`.
All four named regressions pass after failing against the sleep-based producer.
The two targeted `clock-allow` comments are gone. Production files are unchanged.

- AC1's exact check passed: 33 tests, exit 0.
- `orbit test affected` selected backlog-lint, ops-program-refresh,
  program-pty-teardown and review-inventory; all passed (18 PROGRAMS cases plus
  64 checks in the other three files).
- Extra worktree coverage: 11/12 passed initially, including both acknowledgement
  regressions, pending Escape and the already-running timer. The unchanged
  controlled-child-scheduling case missed initial WT_INITIAL publication, the
  issue already tracked by BF-MVT5KLOACDTI. Its isolated pattern rerun passed
  (four scheduling cases). No new sibling task is needed.
- AC2 remains locally unset; the final PR head's required ci-ok supplies evidence
  in the PR body. No local full-suite run. Closure is conditional on green CI.

Lesson: none. The retained regressions encode the synchronization invariant.
