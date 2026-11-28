---
id: BF-MVDFWPHUUV2J
title: Investigate retained load-slot holder after the final caller exits
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled regression identifies why the load-slot serialization test can observe holder.json after its final caller exits, fails before the fix and passes afterward. Preserve exclusive ownership through descendant cleanup, program-before-side ordering, niceness, interval and final-release assertions; do not widen waits, retry or ignore a retained holder. Record the hypothesis before changing runtime or fixtures and inspect sibling callers."
    check:
      command: node --test tests/ops-load.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes with ordinary concurrent file scheduling through the installed side-priority slot.
    check:
      command: npm test
      expected_exit: 0
---

Found during T-MV9BHCOQA6VR's one full concurrent local suite on `a094341`,
based on `a47d8f5`, configuration C3. Command:
`orbit load run --priority side -- env -u NO_COLOR npm test`.
The run exited 1 in 750.921 s wall (Node 750105.507 ms), 2392/2393 passed.
The sole failure was `load run serialises concurrent callers across directories,
prioritises queued programs, and lowers side niceness`,
`tests/ops-load.test.mjs:359`: expected false, got true for
`existsSync(join(f.slot, 'holder.json'))` after all callers completed.
The case lasted 2967.327 ms; preceding ordering/niceness/interval assertions passed.

Neither `ops/load.mjs` nor `tests/ops-load.test.mjs` changed in the finding task.
This is distinct from archived BF-MVBW1RRJ3G8G's incomplete start-record JSON
publication bug: that regression passed and this failure is at the final holder
absence assertion. No existing open task for this assertion was found.
Root cause is unresolved: inspect retained ownership and fixture process-group
lifecycle before deciding whether the issue is runtime release or observation.
Do not infer a cause from an unchanged passing rerun.

The finding task's adjacent JSONL and full log under
`docs/plans/validation-delivery/fixture-reliability/T-MV9BHCOQA6VR*` preserve the
failure and contention. The real outer slot acquired/released normally, with no
queued competitor. Sampled load1 peaked at 61.565; CPU activity outside the suite
was observed, so the duration is not an isolated benchmark.

Tests that prove it: a named deterministic final-caller/release interleaving next
to this serialization case, failing on the parent and passing after the fix; a
failure-mode case where a live descendant or unreadable process table must retain
ownership rather than falsely release. Keep the existing priority and interval
assertions. Use scratch HOME and owned process groups. Run the final suite once
through the installed side-priority slot. This task is minted only, not dispatched
or implemented by T-MV9BHCOQA6VR.

## Investigation — before runtime or fixture changes (2026-10-19)

Parent: `a2600108f75921dcc2542f140f3c3141010015c2`. The original failure did not
retain its inner holder/process table; the later diagnostic journal demonstrates
a reachable mechanism, not attribution of that historical occurrence.

Hypothesis: `superviseSlot` abandons successful supervision when its two final
process snapshots disagree. At parent `ops/load.mjs:184`, an empty group ends
the drain loop. At `:193`, a live group member skips release, but the supervisor
still returns the command's exit 0. `runLoadCommand` awaits supervisor exit, and
the fixture awaits launcher `close`; neither promises a release on that path.
The ordinary command fixture spawns no descendants. This rules out blaming its
readiness publication or assuming a known historical descendant.

Confirmation: capture a real empty process snapshot after the command exits,
introduce an owned descendant before the next snapshot, and hold that descendant
at a file barrier. On the parent, expect successful caller close with the same
holder still present and no release event. After descendant cleanup, there is no
supervisor left to remove it. Refutation: the parent stays alive and releases
after the descendant drains, or a different holder/writer explains the record.
The regression will use scratch HOME and actual process groups, with no widened
assertion waits. A separate failed-process-table case must retain ownership.

Sibling inspection: acquisition/reclaim, queued program/side callers, launcher
cancellation, and descendant/escalation cases all use this one supervisor.
`holderLive` already considers the whole group. Nearby agent/transport monitors
kill their own groups and do not publish this slot record. Release-gate expiry is
another silent-retention path (five seconds, incompatible with the original
2.967-second failure); assess separately rather than attribute the incident to it.

Parent reproduction (before any runtime edit):
`node --test --test-name-pattern='load run final caller' tests/ops-load.test.mjs`
exited 1: 1 pass / 1 fail. The named interleaving failed at the final holder
absence assertion (`true !== false`); diagnostic: `final caller exit while
descendant live: 0; events: acquired`. The failed-table case passed, retaining
the same holder while a real descendant blocked another caller. This confirms
the skipped-release path, not a delayed unlink or fixture `close` observation.

## Fix and scope

The supervisor now drains descendants in `finally` and rechecks group liveness
inside the metadata gate before release. A newly observed member resumes the
same supervision; it cannot skip release and return success. Cancellation and
escalation stay active until cleanup finishes. An unreadable process table still
throws and preserves ownership. The adjacent release-gate expiry also reports
an error with ownership retained rather than silently returning the command's
success. Its named test holds a real live gate contender across the existing
five-second deadline; this is the same final-release contract, not attribution
of the historical failure to that longer path.

Agent decision (2026-10-19, yolo): repair the supervisor's final-release contract and keep the existing immediate holder assertion. Why: the controlled parent failure identifies successful exit without release, and the gate must verify the latest group snapshot. Alternatives: wait/retry the assertion (rejected: hides abandoned ownership); remove the second liveness check (rejected: could release while a descendant lives).

No outside-scope sibling defect identified; no found-work task minted. The
original historical process transition remains unprovable from the lost fixture
evidence. The retained regression proves the reachable runtime defect directly.
Lesson: none; the ownership invariant is captured in tests.

## Validation

- AC1: `node --test tests/ops-load.test.mjs` exit 0, 37/37 passed (50.945 s).
  Original priority, niceness, interval and immediate final-release assertions
  remain intact. No timeouts or polling limits were widened.
- Final-test parent control: the same three new cases with parent `ops/load.mjs`
  exit 1, 1 pass / 2 expected failures (9.705 s). The descendant case fails
  `true !== false`; gate expiry fails `0 !== 2`; unreadable inspection retains
  ownership as required. Fixed runtime restored after the control.
- Independent read-only review: no findings.
- AC2: one `orbit load run --priority side -- env -u NO_COLOR npm test` through
  the installed command, exit 0. Ordinary concurrent scheduling: 2414/2414 pass,
  0 fail/cancel/skip, Node duration 759863.621 ms (queue wait excluded). The
  serialization case and all three new cases passed in this full run as well.

## Additional evidence collected before the fix landed

The following PTY-task observations and approved rerun preceded PR #432. They preserve
the evidence available at that time; they do not change this task's completed disposition.

## Recurrence during T-MVERDQ0BY13U (2026-10-19)

The one final `bin/orbit load run --priority side -- npm test` on parent `851ae2b` plus
the BACKLOG PTY assertion/regression changes failed the same serialization case at
`tests/ops-load.test.mjs:399`, in 3043.644 ms: `holder.json` still existed after the final caller
exited. Neither the load-slot implementation nor its tests changed. The fixture's failure-only
capture ran successfully before cleanup; the full suite log contains `LOAD_SLOT_FAILURE_EVIDENCE`.
The suite finished with exit 1, 2411/2412 passing and no skips, in 660.588 s; this was its sole failure.

Captured evidence (timestamps are epoch milliseconds):

- First caller acquired at 1792392454617 and released at 1792392456001.
- Program caller acquired at 1792392456055 and released at 1792392456599.
- Final side caller acquired at 1792392456711, with holder PID/group 38993; no release event was
  present when the assertion failed at 1792392456937.
- All three caller processes reported exit code 0 and no signal. Queue and arbitration gate were empty.
- The process-table snapshot began at 1792392456938 and ended at 1792392456966, with no rows in
  group 38993. This later snapshot does not establish the group's state at the instant of failure.

Root cause remains unresolved. This is additional evidence for the existing task, not a separate
found-work mint or authorisation to repair the slot in T-MVERDQ0BY13U. Its AC2 remains open.

## Sibling retained-holder assertion during the resumed PTY fix

On `e2fec5cc9ea5bb3350c4febc25d0ef4f615fec29`, the first resumed
`bin/orbit load run --priority side -- env -u NO_COLOR npm test` exited 1 in 722.451 s:
2412/2413 passed, no skips. The serialization case at line 399 passed, but
`slot fixture start readiness never exposes an opened but unwritten JSON record` failed at
`tests/ops-load.test.mjs:371`, the same immediate holder-absence check after a successful caller
exit. All preceding start-publication assertions passed. This case has no failure-capture hook;
the observed assertion does not establish that its underlying cause is identical to line 399's.
Neither load-slot code nor its tests changed in that fix. Preserve this sibling condition in the
investigation; do not treat a subsequent passing attempt as a repair or diagnosis of the slot.

The operator approved one rerun for this sibling occurrence. On the same `e2fec5c` executable
tree, the identical slot-managed command passed 2413/2413 in 716.133 s, with zero failures or
skips; `tests/ops-load.test.mjs` passed in 35.708 s. No third attempt was run. This satisfies the
PTY task's approved suite gate but does not resolve this task or establish the slot failure's cause.
