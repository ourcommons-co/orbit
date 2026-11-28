---
id: BF-MV81BK42XHKS
title: Control live watcher age fixtures across minute boundaries
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With controlled time crossing a minute boundary, live TOKENS and PROGRAMS fixtures verify the correct age as well as the current provider, phase, PR and generation; reproduce the original literal-age failure before the fix and retain checks rejecting stale content and absent refreshes.
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='with the menu open' tests/ops-tooling.test.mjs tests/ops-chain-watch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The complete suite passes without disabling tests or replacing age assertions with unbounded wildcard matches.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
---

Found while investigating BF-MV7TIKEZ7VEE. Sibling assertions in the live watcher fixtures
require `rollout 0m ago` (tests/ops-tooling.test.mjs, TOKENS WARN pane) and `pr-opened · just now`
(tests/ops-chain-watch.test.mjs, PUSHING pane). Both construct events from Date.now() before
launching and waiting for real shell watchers, so a descheduled fixture can cross their age
window even when every field and refresh is correct. This is a source-level finding, not a
claim that either age assertion failed in the current run.

Hypothesis: advancing a controlled reader clock past a minute, with unchanged fixture event
timestamps, will reproduce a correct age rejected by the literal assertion. Confirm before
fixing; keep production time formatting intact and use fixture clocks or bounded observed
intervals. Do not increase timeouts as a substitute for controlling elapsed time.

Tests that prove it: named delayed-age cases beside both live watcher cases, using temporary
HOME and fixture runs/rollouts. Assert provider percentages, phase and PR identity, monotonic
refresh generation, and the expected age across the boundary. Include a stale-event or
missing-refresh negative case so the new check cannot accept an old pane. Run the complete
suite once at the end. Do not edit kind templates.

Agent decision (2026-10-14, yolo): record these minute-scale age siblings separately. Why: the assigned failures concern lost publication, immediate generation sampling, action seconds and loader seconds; no minute-age failure has been observed here. Alternatives: silently relax age assertions (rejected: weakens behavior checks); expand this fix to all watcher clocks (rejected: adds unproved changes to the assigned regression).

Investigation (2026-10-17): parent `3716303`, installed `9346fbb`. S1 remains applicable:
fixture-only clock control changes no platform, evidence-trust, ownership or measurement design.
No competing PR or live batch claim; the dispatched worktree is the sole task branch.
The suite slot was empty. Headroom was fit with a CPU warning (8 cores, load1 8.65,
normal memory); this contention is retained for measurement task RS-MVA7HZQGJ4PK.

Root-cause hypothesis before the fix: event timestamps are sampled before shell startup,
but tokens.mjs and chain_watch.mjs sample Date.now() when rendering. Advancing just those
reader clocks by 61 seconds should preserve provider/phase/PR/generation while rejecting
correct `rollout 1m ago` / `pr-opened · 1m ago` at the original literal assertions
(tests/ops-tooling.test.mjs:1527 and tests/ops-chain-watch.test.mjs:516).
A failure in content/publication instead, or an unchanged age, would refute this hypothesis.


Confirmed reproduction: on parent `3716303`, add the test-only reader clock and named
61-second delayed variants while retaining both original age literals. Command:
`env -u NO_COLOR node --test --test-name-pattern=delayed-age tests/ops-tooling.test.mjs tests/ops-chain-watch.test.mjs`.
At 2026-10-17 01:38:19Z it exited 1 in 5.114s: both tests failed specifically at the
old age assertions; actual output was `Codex  86% · rollout 1m ago` and pushing,
unit 1, PR #1141, `pr-opened · 1m ago`. This confirms a fixture assumption failure,
not a production formatting defect. Production readers default to Date.now()
(ops/tokens.mjs:377,451 and ops/chain_watch.mjs:454); their age formatting is unchanged.

The fix snapshots time only in each selected reader CLI subprocess using a test helper.
Literal table expectations cover 0/1 minutes initially and 1/2 minutes after an
additional 61-second advance, with unchanged input event bytes. Real shell watchers,
provider percentages, phase, PR, row colors, publication barrier and monotonic generation
remain tested. Negative checks reject stale provider/phase, pre-advance cached content,
and unchanged generation. No timeout or polling tolerance changed.

Agent decision (2026-10-17, yolo): use a per-reader fixture clock and exact table ages. Why: it controls the demonstrated scheduling dependency without changing production time or shell deadlines. Alternatives: accept a wider age regex (rejected: weakens the display check); freeze all child processes globally (rejected: could affect unrelated deadlines and probes).

Sibling search: recorded BF-MVBQBCTS9FW7 for by-path hold ages in WORKTREES and cleanup
previews; existing BF-MV87FDAK0OMI covers the separate loader clock. Neither is implemented
here. Pure chain render tests already pass an explicit `at`; nearby CLI tile tests do
not require a single minute age. Lesson: none; the invariant is captured by regression tests.

Validation: AC1 exact command passed 6/6 in 15.771s; complete affected files plus
scan/review inventory passed 78/78 in 92.550s. The first full suite found a worker
metadata error in the found-work task (2,328 pass, 1 fail); restoring CLI-generated
provenance passed the exact failed test. Final installed side-slot command
`orbit load run --priority side -- env -u NO_COLOR npm test` passed all 2,329 tests,
none skipped, in 690.201s. All attempts and contention are preserved in
[measurement evidence](../../docs/plans/validation-delivery/fixture-reliability/BF-MV81BK42XHKS.md).
