---
id: T-MVNF9MQ53O29
title: "backlog lint --run-checks fails when a timed-out check's process kill returns EPERM"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [BF-MVP4EYM29KK5]
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When a timed-out criterion's individually verified signal throws EPERM, run-checks reports the timeout and continues only if a fresh identity/liveness inspection confirms the owned process is gone (absent, zombie or replaced). The named case 'run-checks treats EPERM on a timed-out check as gone' in tests/backlog-lint.test.mjs injects the race and fails before the fix."
    check:
      command: "grep -q 'run-checks treats EPERM on a timed-out check as gone' tests/backlog-lint.test.mjs && node --test tests/backlog-lint.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "EPERM for an owned live process, failed reinspection, and kill errors other than ESRCH or a confirmed-gone EPERM still surface; the existing run-checks cases pass."
    check:
      command: "node --test tests/backlog-lint.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17a14-8c83-7c12-92a6-ee95316cc9bd, usage: { input: 91308, cache_read: 1726720, output: 9760 } }
---

ops/backlog_cli.mjs's criterionExit (lines 420-432 at ea5b9ec) kills a timed-out check with process.kill(-child.pid, 'SIGKILL') and ignores only ESRCH, so EPERM from a reaped or reused pid throws. It failed tests/backlog-lint.test.mjs:84 once in the nine measured suites of docs/research/test-reliability.md (recommendation F6, RS-MV6CIQ15LUIL, #689); the fixtures already learned to treat EPERM as gone.

Found at the project-map stage end of program 2026-10-23-1, from a deferred unit-end item, and minted under program slot 26.

Agent decision (2026-10-25, yolo): mint this as an agent-owned bugfix at the project-map stage end. Why: the unit could not mint (plan mint: none), and the item names a concrete failing rule or defect with its evidence. Alternatives: hold it as found-held for a brainstorm (rejected: the report already specifies it and the slots allow it); fold several rules into one task (rejected: each guard converts its own files and closes its own open rows).

## Overlap with BF-MVP4EYM29KK5 (2026-10-26)

BF-MVP4EYM29KK5 replaces criterionExit's negative-PID kill with
terminateCheckTree and removes the post-exit process-group broadcast. Rebase
this investigation on that change before reproducing permission failures; the
old injected negative-PID case no longer addresses the timeout path.
EPERM alone does not prove absence or PID reuse. Revalidate the historical
criteria against observed ownership and liveness, and surface a denied signal
to an owned live process rather than silently claiming successful cleanup.
The dependency serializes the shared kill-path work; this task remains open.

## Investigation (2026-10-27)

Parent: a7b87be3fd0e5708d2c89f73578aca6c89ef80f2, including dependency #773.
Before any production edit, ran:
`node --test --test-name-pattern='run-checks (treats EPERM|surfaces)' tests/backlog-lint.test.mjs`.
Result: 1 failed, 2 passed. The named gone-EPERM regression expected exit 0 but
received exit 1 and `Error: injected signal EPERM`, from
`ops/acceptance_evidence.mjs:252-253`, propagated through
`ops/backlog_cli.mjs:437`. The fixture kills the real process between inspection
and signal and verifies absence/zombie state using real ps before injecting
the error. Owned-live EPERM and gone-process EIO already surface on this parent.

Root-cause hypothesis: the signal's ownership inspection can become stale before
the system call, but terminateCheckTree's send handler treats every EPERM as a
live cleanup failure without reinspecting. Confirmation requires the same
regression to report timeout and continue after an EPERM-only reinspection,
while owned-live EPERM, inspection failure and other signal errors still surface.
A passing parent regression or a fresh inspection finding the owned process
live would refute the gone-process diagnosis.

Agent decision (2026-10-27, yolo): revalidate AC1/AC2 against terminateCheckTree's owned positive-PID signals and ignore EPERM only after confirmed absence, zombie state or replacement. Why: the dependency removed the old broadcast and the overlap instructions require ownership/liveness evidence. Alternatives: ignore all EPERM errors (rejected: hides denied cleanup of owned live processes); inject only negative-PID failures (rejected: no longer exercises the timeout path).

## Fix and evidence

The shared send handler now reinspects only after EPERM, using its existing
birth identity, ancestry/owner and zombie checks. A still-owned live record
rethrows the signal error; failed inspection also surfaces. ESRCH and other
error handling retain their existing policy, and cleanup still attempts the
remaining descendants and ancestors. No change to criterionExit is needed.

The CLI regression and its live-EPERM/EIO controls pass after the fix.
`node --test --test-name-pattern='timeout cleanup handles' tests/acceptance-evidence.test.mjs`
passes all 16 cases: both SIGSTOP and SIGKILL with absent, zombie, replaced,
live, owned-orphan and uninspectable records, plus ESRCH/EIO controls.
Before the fix those helper cases had six expected gone-EPERM failures;
the ten error-preservation controls passed. This confirms the stale-inspection
hypothesis without assuming that permission denial alone proves absence.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted through MCP after reproduction/hypothesis and before the production fix.
Queries, in order:
- Project: "Why was ownership-verified terminateCheckTree chosen over process-group kills for criterion timeouts and what broke when process PIDs were reused?"
- testing-and-verification: "Prefer controlled signal-error injection with real process identity and liveness checks over timing-only tests when reproducing timeout cleanup races."
- code-design-and-refactoring: "Prefer fixing error classification in the shared process termination helper over duplicating exception handling in its timeout callers."
- reliability-and-operations: "Prefer rechecking ownership and liveness after a denied process signal over treating every EPERM as successful cleanup."
- PHC0B8AB999EAED1E46A02-S1-KILL_RECHECKS_CANDIDATES_BEFORE_SIGNAL: applied: preserve per-target ownership checks and repeat them after EPERM in terminateCheckTree; interactive confirmation is inapplicable to automatic cleanup of this check's children.
- SEAG-13B-STUBBING_APPROPRIATE_USE: applied: CLI regression injects only the rare signal error while real processes and ps establish liveness.
- POSD-10-MASKING_VS_AGGREGATION_PLACEMENT: applied: classify confirmed-gone EPERM in the shared send handler for both lint and acceptance timeouts.
- RI-S001-CLOSE_CLEANUP_CAN_THROW: applied: retain independent cleanup attempts and assert sibling/ancestor cleanup after a denied signal.

## Found work

Searched the helper's callers, lint and acceptance timeout fixtures, and nearby
process cleanup helpers. Normal-completion execCheck's unverified group signal
is already tracked by BF-MVP6W1UH9KS7. Test cleanup that retains numeric PIDs
after a child has exited belongs to the existing fixture-ownership migration
T-MVNF9M2SDENI (including backlog-lint and acceptance-timeout teardown).
No duplicate task minted and no expansion into those paths.

Lesson: none. The invariant is covered by regression tests.
