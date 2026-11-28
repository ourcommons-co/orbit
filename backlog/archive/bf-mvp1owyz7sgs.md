---
id: BF-MVP1OWYZ7SGS
title: Investigate shared PTY deadline for delayed TOKENS and LOAD generations
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Confirm or refute cumulative deadline exhaustion for real TOKENS and LOAD refreshes with controlled child scheduling and timestamped generation traces. If confirmed, record a named parent-failing regression and remove the proven fixture timing assumption while retaining repeated real publications; if refuted, record evidence and route the premise instead of changing production speculatively.
    check:
      command: node --test --test-name-pattern='remaining producer:|LOAD salvage readiness:' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Failed publication and missing action readiness still fail within bounded waits with useful generation diagnostics; one intended salvage action, pending-action suppression, Escape terminal restoration and fixture process cleanup remain covered. Do not retry keys or change production timers to hide test delays.
    check:
      command: node --test --test-name-pattern='remaining producer:|LOAD salvage readiness:' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head required ci-ok passes; record its run ID, head SHA and result in the PR body and leave the local suite-green mark unset.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a177bb-85d5-7561-9c44-46799e76b659, usage: { input: 87238, cache_read: 3348736, output: 13558 } }
---

Found in BF-MVOYLJCGV8IB's sibling search. `remainingRefreshPicker` in
tests/ops-ui.test.mjs still uses siblingPicker's default ten-second total deadline
for startup and two or three real TOKENS/LOAD publications. The worktree fixture
proved cumulative budget exhaustion under controlled initial scheduling, but
TOKENS/LOAD have different latency and no equivalent three-second idle gate.
This is a suspected sibling, not an observed TOKENS/LOAD deadline failure.

Instrument the existing real Node producers and real fzf in isolated HOME, retaining
service stubs and the original generation trace. Read T-MVOB5NZW6RXH for refresh
serialization and T-MVODYTB1T7W8 for the load-readiness/salvage contract. Start with
a controlled schedule that keeps each stage within its own bound but can exceed
the shared total. Distinguish a missing publication from cumulative elapsed time.
Only if proven, use the smallest local wait correction; the publication milestones
introduced by BF-MVOYLJCGV8IB are available after this task lands with that PR.

Tests that prove it: named controlled parent-failing cases next to the existing
`remaining producer:` cases, a failed-publication negative control, missing
readiness and exactly-one-salvage assertions, and Escape/process cleanup. Keep
production lifecycle behavior and kind templates unchanged. Existing acceptance
commands may pass before implementation because they do not yet contain the new
controlled scheduling case; a passing baseline is not reproduction evidence.

Agent decision (2026-10-26, yolo): investigate the shared TOKENS/LOAD budget separately. Why: the same cumulative wait exists but its distinct producers need controlled evidence. Alternatives: enable publication milestones here (rejected: no sibling reproduction yet); infer safety from current passing cases (rejected: they do not control startup scheduling).

## Investigation

Parent: `d21f8f9d5a8eb5a70dd1bb02955149dea09940fe`. Read T-MVOB5NZW6RXH
(serialize refreshes until load, including salvage) and T-MVODYTB1T7W8
(visible rows do not establish action readiness; reserve and send one action).
Added only scheduling controls and timestamped generation instrumentation before the fix:
hold the picker child for 6000 ms before fzf starts, and each real Node reload for
2500 ms. Keep real fzf, Node pane rendering, isolated HOME and service/salvage stubs.

Parent reproduction command:
`node --test --test-name-pattern='remaining producer: (TOKENS|LOAD) controlled child scheduling' tests/ops-ui.test.mjs`.
Exit 1, all three new named cases failed in 30.76 seconds total. TOKENS failed
awaiting generation 2 at 10.24 seconds; its relative trace was initial start/complete
0/40 ms, reload 1 start/complete 826/3359 ms, reload 2 start 3618 ms.
LOAD's automatic case failed awaiting generation 2 at 10.16 seconds: initial
start/complete 0/734 ms, reload 1 start 998 ms. LOAD's three-generation salvage
case failed awaiting LOAD_ACTION_READY_1 at 10.14 seconds: initial start/complete
0/730 ms, reload 1 start 988 ms. Completed pairs kept the original producer PID;
no replacement starts were observed. These times exclude the six-second startup hold.
The initial attempt could not import yaml; ran npm ci, then obtained the actual
three deadline failures above. Dependency setup is not reproduction evidence.

Root-cause hypothesis before the fix: `remainingRefreshPicker` supplies no visible
publication milestones to `siblingPicker`, so `sibling-producer-pty.py:21` spends
one ten-second deadline on child startup, every reload, salvage readiness and Escape.
The controlled schedule exceeds that total even though each stage can finish within
ten seconds. Confirm if the same schedule completes original producer generations
with bounded visible-publication phases, including exactly one ready salvage;
refute if a stage still fails its own bound or producer generations are replaced.

Plan: consult the routed design map; opt only this fixture into the existing
ordered-publication mechanism if confirmed; retain failed-publication and missing
readiness controls, process cleanup and Escape assertions; run local criteria and
affected tests; propose closure with suite-green pending final-head CI.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted after reproduction/hypothesis and before the fix, with the assigned session ID.
Queries (project first, then one per routed domain):
- Project: `What broke when TOKENS LOAD PTY refresh serialization and salvage readiness changed`
- testing-and-verification: `Prefer controlled child scheduling and visible publication milestones over a shared elapsed budget when testing asynchronous refresh generations`
- code-design-and-refactoring: `Prefer a local fixture wait correction over production lifecycle changes when controlled traces identify cumulative test deadline exhaustion`
- reliability-and-operations: `Bound each expected publication wait and preserve missing-readiness diagnostics and process cleanup instead of retrying actions`

- PH4C26BFE9B2E668651B98-S1-KEEP_ORIGINAL_DEADLINE_NO_RESET: not applicable: its explicit exception is separate budgets for separate phases. This task controls startup below the original bound and separately verifies every real publication; it does not claim to reproduce the historical BACKLOG failure using startup longer than its deadline.
- PHEB17D9DE7AC2224932F3-S1-REAL_PTY_REGRESSION_TESTS: applied: the three controlled cases keep real PTYs/producers, existing session cleanup and independent recorded-producer absence assertions.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: reuse the existing opt-in publication mechanism in remainingRefreshPicker, without replacing the driver or production lifecycle.
- PP-04-CLEANUP_WITH_EXCEPTIONS_CORRECTLY: applied: allocate the pane before the guarded run; collect trace and register independent cleanup checks in finally, including on deadline failure.
Four gets total, two in testing-and-verification; no additional gets or rephrased searches.

## Resolution

The same three controlled cases passed with the local fixture opt-in (exit 0,
50.34 seconds total): TOKENS 13.23 seconds, LOAD automatic 16.00 seconds, and
LOAD through salvage 20.26 seconds. Every expected visible publication fit its own
ten-second phase and the last was observed after ten seconds from PTY startup.
Original producer PIDs completed generations 0, 1 and 2 (also 3 for salvage).
Relative completion times in ms: TOKENS 69/3462/6270; LOAD automatic
1567/5457/9258; LOAD through salvage 1970/6180/10204/13460, with exactly one
salvage at generation 1, 6606 ms. These exclude the controlled startup hold.
This confirms cumulative exhaustion, not a missing publication or production
cancellation. A trailing timer may legitimately start before Escape is consumed;
fixture session cleanup and independent PID checks reap it too.

`remainingRefreshPicker` now derives ordered generation milestones from the
requested input sequence, including intermediate publications up to generation 3.
The existing driver grants each next visible generation one ten-second phase;
repeated output, failed rows, producer traces and action-readiness signals cannot
renew it. The existing outer hard limit is derived from this finite marker count.
No production lifecycle, polling cadence, shared driver deadline, action retries,
kind templates or other sibling fixtures changed. Startup and reload latency
controls are test-only. Failed-publication and missing-readiness controls also
delay startup and check one bounded phase after the initial visible publication.

Agent decision (2026-10-26, yolo): opt only remainingRefreshPicker into the existing ordered visible-publication waits, deriving its finite generation list from the requested keys. Why: all three controlled parent cases exhausted the shared deadline and the same real producers complete within individual bounds. Alternatives: increase the shared timeout (rejected: stalled fixtures gain time without progress); change production polling or retry salvage keys (rejected: changes correct lifecycle behavior or risks duplicate actions).

## Sibling search and found work

Reviewed nearby siblingPicker callers and PTY deadline helpers. The worktree
fixture already uses bounded publications; TOKENS/LOAD's existing two- and
three-generation cases now share this correction. MEMORY, STRANDED, UNBLOCK and
MINT wait for single initial panes or explicit actions; configured MERGE QUEUE
has one delayed reload and no new demonstrated cumulative failure. PROGRAMS uses
its own per-wait bounds under a hard overall limit. BACKLOG's cumulative deadline
is already tracked as T-MVOB8MOJ54IP. No new sibling confirmed; no task minted.

Lesson: none (the timing invariant is captured by the regressions).

## Verification

AC1 and AC2: the exact acceptance command
`node --test --test-name-pattern='remaining producer:|LOAD salvage readiness:' tests/ops-ui.test.mjs`
passed all 23 tests, exit 0 (148.11 seconds). This includes all three controlled
regressions, both failed-publication controls, missing/early readiness, exactly-one
salvage, pending-action suppression, Escape restoration and fixture cleanup.
Independent read-only review found no issues. The reviewed exclusions are
production lifecycle changes and other PTY fixture changes; both remain outside
the proven scope. Final affected checks and final-head CI evidence go in the PR.
AC3 is intentionally unset locally. Task closure is proposed conditional on
final-head required ci-ok and merge, with no local full-suite invocation.
