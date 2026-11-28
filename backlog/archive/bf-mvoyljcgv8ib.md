---
id: BF-MVOYLJCGV8IB
title: Bound delayed worktree refresh PTY tests by observed readiness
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
    text: Reproduce the delayed-real-enumeration PTY deadline under controlled child scheduling, record a failure on the parent, and remove the proven timing assumption while preserving two real automatic refresh generations and the production three-second idle gate. If the hypothesis is refuted, record evidence and route the premise instead of changing production speculatively.
    check:
      command: node --test --test-name-pattern='worktree picker refresh:|worktree picker readiness:' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Suppressed publication still fails within a bounded deadline with a useful generation diagnostic; Escape restores the terminal and reaps fixture producers. Do not replace real enumeration, retry keys, suppress the assertion or lengthen a global timeout without evidence.
    check:
      command: node --test --test-name-pattern='worktree picker refresh:|worktree picker readiness:' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head's required ci-ok passes; record run ID, head SHA and result in the PR body and leave the local suite-green mark unset.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17778-122a-7603-8733-3a3fadc77ce6, usage: { input: 89418, cache_read: 2088448, output: 12831 } }
---

Found during EN-MVOFH50MV0LE's local acceptance run, overlapping the other affected
suites. `worktree picker refresh: delayed real enumeration publishes repeated rows
and Escape restores the terminal` failed after 10.4 seconds with
`PTY deadline before all keys were sent; awaiting 'WT_GENERATION_2'`.
The same named test passed when rerun alone in 8.4 seconds. Its fixture's known
three-second idle gate and delayed real enumeration consume most of that budget.
This is an observed intermittent failure, not a confirmed production refresh bug.

Investigate tests/helpers/worktree-refresh-fixture.mjs, sibling-producer-pty.py and
the named tests in tests/ops-ui.test.mjs. Hypothesis: child scheduling delays consume
the PTY driver's wall-clock budget before both legitimate generations finish.
Use controlled scheduling and generation trace timestamps to confirm or refute it.
Read the earlier manual ctrl-r readiness fix T-MVOFNH7BFCRS and automatic refresh
serialization fix T-MVOC83S8KFZ0; preserve both contracts.

Tests that prove it: a named controlled parent-failing case retaining real fzf and
git worktree enumeration, the missing-publication negative control, and terminal
restoration/process cleanup. Use isolated fixture repositories and HOME. Keep this
separate from glyph logic and do not edit kind templates.

Agent decision (2026-10-26, yolo): capture the intermittent automatic-refresh deadline as its own bugfix investigation. Why: the observed second-generation timeout needs controlled evidence outside the glyph scope. Alternatives: increase the global PTY timeout here (rejected: no localized cause yet); treat the passing retry as resolution (rejected: it leaves the observed timing failure unexplained).

## Investigation

Parent: `3ba41e896b1ab1eb613a713d444a0d6f57565dfa`.
The existing delayed-enumeration case passed alone in 8.43 seconds (8.13 seconds
inside the test), leaving little room in the PTY driver's shared ten-second budget.
Read T-MVOFNH7BFCRS (manual input requires load readiness and a reserved action
window) and T-MVOC83S8KFZ0 (serialized automatic refresh, callback cancellation,
tracking and single-Escape cancellation).

Hypothesis before the fix: `tests/helpers/sibling-producer-pty.py` starts its only
deadline immediately after fork, so child startup and two legitimate automatic
publications consume the same budget. A controlled 3500 ms hold inside the initial
real git wrapper should leave completed generation 1 and pending generation 2 at
the deadline, without cancellation/replacement. Trace timestamps and a parent
failure awaiting generation 2 confirm this; overlapping/cancelled generations or
failure after independently bounded publication waits would refute it.

Plan: retain a named controlled regression; consult the routed maps after the
parent failure; change only the proven fixture wait; run negative publication,
manual-readiness and cancellation cases, then affected files; record local ACs
and proposed closure; land with final-head CI evidence.

Parent reproduction (only controlled fixture/test instrumentation added):
`node --test --test-name-pattern='worktree picker refresh: controlled child scheduling' tests/ops-ui.test.mjs`
failed, exit 1, 11.48 seconds including teardown. Diagnostic:
`PTY deadline before all keys were sent; awaiting 'WT_GENERATION_2'`.
Relative generation trace in milliseconds: started 0 at 0, completed 0 at 3543;
started 1 at 7529, completed 1 at 8178; started 2 at 9106, no completion before
the driver's deadline. Each completed generation retained its original PID;
there were no cancellations/replacements. The initial wall-clock deadline at
`sibling-producer-pty.py:20` and its assertion at line 87 confirm the hypothesis.
The same real producer needs a fresh bounded publication wait after observed
progress, rather than spending the remainder of startup's budget.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted after parent reproduction and hypothesis, before the fix. Queries:
- Project: `What broke when worktree picker PTY readiness and refresh serialization changed`
- testing-and-verification: `Prefer ordered observable publication milestones over shared wall-clock budgets when testing asynchronous generations`
- code-design-and-refactoring: `Prefer a local fixture deadline correction over production changes when controlled evidence identifies a test timing assumption`
- reliability-and-operations: `Bound each expected progress milestone and retain failure diagnostics and process cleanup when waiting for asynchronous publication`

- JCIP-12A-TEST_CHECKING_MUST_NOT_LIMIT_CONCURRENCY: applied: observe real fzf output without adding locks or gating production refresh scheduling.
- PP-07A-PROGRAM_DELIBERATELY: applied: retain the parent-failing scheduling regression, explicit phase bounds and negative publication assertions.
- none found (project map): query above returned unrelated worktree/plugin workflow entries.
- none found (reliability-and-operations): returned entries apply to resumable workflows, agent loops, replication, deployment isolation or human escalation.

## Resolution

The retained regression holds picker startup for 6000 ms, before fzf exists: that delay plus
the unchanged three-second idle gate and two 600 ms enumerations exceed ten
seconds even without subprocess overhead. The exact named command also failed
with the parent driver under this final schedule (exit 1, 10.77 seconds;
generation 0 completed, no refreshed row before the deadline).

Only the worktree fixture opts into ordered visible publication milestones:
WT_INITIAL, WT_GENERATION_1, WT_GENERATION_2. Each advances the existing ten-second
phase bound once. Repeated redraws and producer start/completion traces cannot
renew it. The outer process limit is derived from the finite milestone count
(40 seconds maximum phases plus the original five-second teardown margin).
Other sibling fixtures keep their ten-second PTY/fifteen-second subprocess
bounds. A failure reports the pending input and the next/last visible publication.
No production code, global timeout, key retries, idle gate, kind templates or
glyph logic changes.

The final-schedule controlled positive run passed in 13.84 seconds; relative
generation trace after the startup hold: 0 started at 0/completed 18 ms,
1 at 3653/4307 ms, 2 at 5035/5704 ms. The driver's publication timestamps prove
initial rows appear after the six-second hold and generation 2 after ten seconds.
The negative control failed as expected within one publication phase despite
repeated suppressed producer attempts. The assertion names missing generation 1
and last observed WT_INITIAL, and requires return within fifteen seconds of
observing the initial publication, including teardown. Its six-second startup
control proves startup does not consume that phase bound. Missing manual
readiness uses the same observed starting point.
Existing manual readiness and callback invalidation contracts remain intact.

Agent decision (2026-10-26, yolo): renew only the worktree fixture's bounded wait on each next visible publication, with a derived outer hard limit. Why: parent traces prove cumulative scheduling exhausts the shared budget while generations remain serialized. Alternatives: increase the shared PTY timeout (rejected: gives stalled siblings more time without progress); shorten the production idle gate or retry keys (rejected: changes the behavior being tested).

## Sibling search and found work

The tracking test also awaits two worktree generations and receives the same
fixture correction. Manual readiness cases keep their separate ready signals.
TOKENS/LOAD multi-generation waits still use the shared default budget: captured
as BF-MVP1OWYZ7SGS, Investigate shared PTY deadline for delayed TOKENS and LOAD
generations (2 points, no prerequisite dependency; no sibling failure claimed).
The separate BACKLOG cumulative deadline is already tracked as T-MVOB8MOJ54IP.
No other new sibling found in nearby PTY callers.

Lesson: none (the timing assumption is now covered by regression tests).

## Verification

AC1 and AC2's exact command passed all 11 tests, exit 0 (80.84 seconds), including
controlled scheduling, both missing-signal/publication controls, pending ctrl-r,
timer cancellation, selection tracking and single-Escape terminal restoration.
Independent read-only review found no important issues. Final affected checks
and final-head CI evidence are recorded in the PR body. AC3 remains unset locally;
task closure is proposed conditional on final-head ci-ok and merge.

Verification follow-up: a repeated AC run passed publication but failed the new
`filter input still incurs the production three-second idle gate` assertion.
Hypothesis: delaying generation 0 while fzf already exists lets keyboard idleness
accumulate; the load event can arm a timer before the driver's filter key reaches
fzf. That schedule does not guarantee three seconds between initial enumeration
completion and the next start. Move the same controlled scheduling delay before
the picker starts, keeping both generation trace timestamps and the driver's
observed-publication elapsed times. Confirm with a fresh parent-driver failure
and fixed run; production's idle condition remains untouched.

Final review caught the same cumulative assumption in the negative controls'
elapsed-time assertions. A six-second startup on suppressed publication failed
the old total-under-fifteen assertion in 18.37 seconds despite the driver correctly
reporting the missing generation. Both negative assertions now subtract the
initial publication's observed elapsed timestamp, validating that it is finite
and that only WT_INITIAL was observed. The fifteen-second phase/teardown bound
is unchanged; the controlled suppression case keeps the startup delay to prevent
regression. No driver deadline changed in this follow-up.
