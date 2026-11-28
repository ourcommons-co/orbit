---
id: T-MVNM3OW5DXBU
title: Diagnose macOS ESRCH in the retained load-slot descendant liveness test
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
    text: "The cause of the macOS kill ESRCH failure in 'load run final caller retains ownership when release cannot read the process table' is reproduced and fixed without weakening retained ownership or descendant liveness. A named case 'retained descendant survives supervisor failure on macOS' forces the observed ordering, fails before the fix and passes after; the focused cases pass twenty consecutive times on macOS."
    check:
      command: "grep -q 'retained descendant survives supervisor failure on macOS' tests/ops-load.test.mjs && for i in $(seq 1 20); do node --test --test-name-pattern='retained descendant survives supervisor failure on macOS|load run final caller retains ownership when release cannot read' tests/ops-load.test.mjs || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1751e-2f5f-7470-9257-ad3a0ef78b18, usage: { input: 87557, cache_read: 2904192, output: 16372 } }
---

Found in CH-MVNHYCNPWPAX's PR #704, run 40179048549, macOS job 121125977388, head
fe1f61bebb73d918478dcf81983f9c95d4ede647. The ordinary unreadable-release case failed at
`tests/ops-load.test.mjs:501`: `assert.doesNotThrow(() => process.kill(snapshot.descendant, 0))`
received `kill ESRCH`. The supervisor had already returned the expected exit 2 and controlled
process-table failure; the test had verified `late.observed` and the retained holder ID. Its
delayed-start sibling passed in the same run. The two focused cases also passed locally during
triage (`node --test --test-name-pattern='load run final caller retains ownership when release cannot read'
tests/ops-load.test.mjs`, two tests, exit 0). The PR does not change load code or its tests.

Related completed task T-MVI5X8OOE3AN removed a readiness-record race and added the delayed-start
case; it explicitly left actual descendant death unconfirmed. This sighting is a dead PID, not
the earlier startup-record timeout, so investigate it separately. No landing dependency.

Root-cause hypothesis to test: the fixture descendant can exit after the process-table snapshot
but before the retained-holder liveness assertion, possibly on supervisor group cleanup or Node
startup/stdio handling. Capture its exit code/signal and the supervisor/descendant process group,
and force the relevant ordering. A still-live PID with an erroneous snapshot would refute that
hypothesis and require checking the fixture's identity record. Determine whether the cause lives
in `finalReleaseFixture` or `ops/load.mjs` before changing either. Do not make an ESRCH assertion
optional, replace the lifetime check with only a start record, or simply increase a timeout.

Tests that prove it: use the real child processes and scratch repositories already provided by
`tests/ops-load.test.mjs`, temporary HOME and `withoutOrbitEnv`; use a deterministic barrier at the
confirmed boundary. Assert exit 2 on failed inspection, a live retained descendant, unchanged holder
identity and a refused competing waiter until that descendant exits. Cover missing process-table
data and cleanup after the regression without affecting the operator's slot or processes. Record
the failing parent run, successful fixed run and twenty-run macOS evidence.

Agent decision (2026-10-25, yolo): mint this separate two-point bugfix from the CI failure. Why: it is outside CLI query logging and the prior readiness fix did not establish the descendant-death cause. Alternatives: dismiss the failure as a flake (rejected: CI contains a concrete dead-PID assertion); broaden the logging task into load supervision (rejected: that has a separate process-lifetime contract and needs its own reproduction).

Another sighting (program 2026-10-23-1, aristotle stage end): PR #711 (cursor-only diff), run 40187457241 attempt 1,
`test-macos` job 121151221933, head 14d7bc78211eda2faab94e733bb9a9c0404e9e22, macOS with Node 22.23.4. The only
failure was `load run final caller retains ownership when release cannot read the process table` at
`tests/ops-load.test.mjs:501:37`, `assert.doesNotThrow(() => process.kill(snapshot.descendant, 0))`, actual `kill ESRCH`.
All three Ubuntu shards passed. `gh run rerun 40187457241 --failed` (attempt 2) passed under standing decision 1. The
head contains T-MVI5X8OOE3AN's readiness fix (bf2a913), so this is a recurrence after that closure, like #704's.

Recurrence during T-MVM8EKSDADNQ: PR #732, ordinary run 40236212550, head
4d0f33737e911c39ffc37f3e989e233e78f4d697, macOS job 121298295522. The ordinary
unreadable-release case again failed at tests/ops-load.test.mjs:501 with `kill ESRCH`;
the delayed-start sibling passed. This PR changes no load implementation or tests.

## Investigation

Hypothesis before the fix: the late descendant's shared command stub calls
`getPriority(process.ppid)` during startup. Its supervisor can exit after the PID
argument is evaluated but before the OS lookup, causing an uncaught ESRCH and
exit 1; `stdio: 'ignore'` hides the exception. Force that boundary by pausing the
real parent-priority lookup until the supervisor has exited after failed release.
An actual ESRCH from the lookup, exit 1, and the correct descendant PID/group
confirm this fixture cause. A live descendant or a signal death without that
exception refutes it and requires investigating supervisor cleanup instead.

Confirmed on macOS (Darwin, Node v26.3.0), parent commit
`8568630ac11de717dcbe217ecc38187d14ad2f62`. With only the regression/barrier added,
`node --test --test-name-pattern='retained descendant survives supervisor failure on macOS' tests/ops-load.test.mjs`
exited 1: both the failed-command and empty-table cases failed the descendant
survival assertion. The first captured supervisor PID/PGID 30829 and descendant
PID 31202/PGID 30829. After supervisor exit 2, the real `uv_os_getpriority` syscall
threw `ERR_SYSTEM_ERROR`, `info.code: ESRCH`, from the shared command stub's parent
priority expression; its uncaught-exception monitor recorded that stack, and its
exit handler recorded code 1 (an exception exit, not a signal). The empty-table
case independently captured the same exception/exit with supervisor 31548 and
descendant 31807. Local failing log: `/tmp/t-mvnm3-parent.log`.

The cause is `slotFixture`'s command stub, reused by `finalReleaseFixture`, at
`tests/ops-load.test.mjs` (parent line 257), not `ops/load.mjs`. Sampling a parent's
priority is inherently racy once the parent may exit. Only the optional metric
now maps `ERR_SYSTEM_ERROR`/`ESRCH` to `parentNice: null`; other errors still throw.
No process-liveness assertion, process-group behavior, ownership rule, production
code, or timeout was relaxed. A preload holds the actual parent-priority syscall
until the supervisor has exited, preserving the stale PID argument. Diagnostic
records are published atomically and the barriers have bounded waits.

The fixed focused command includes the two existing unreadable-release cases and
the two new regressions:
`node --test --test-name-pattern='retained descendant survives supervisor failure on macOS|load run final caller retains ownership when release cannot read' tests/ops-load.test.mjs`.
Initial fixed run: exit 0, 4/4 passed, `/tmp/t-mvnm3-fixed.log`. The regressions
assert exit 2, real PID/PGID identity, a live retained descendant, the unchanged
holder ID, a competing waiter refusing with exit 3, descendant exit 0 only after
release, and safe reclamation by the next caller with final holder removal. All
processes and state use the existing temporary HOME and `withoutOrbitEnv` fixture.

Agent decision (2026-10-26, yolo): fix only the fixture's optional parent-priority probe and retain both failed-command and empty-table regressions. Why: the real syscall barrier proves an uncaught fixture startup exception while production ownership is retained correctly. Alternatives: change supervisor cancellation/cleanup (rejected: the captured exit is code 1 from the fixture, not a group signal); replace PID liveness with a start record or longer wait (rejected: neither prevents actual descendant death).

Sibling search: `getPriority(process.ppid)`, `parentNice`, and `getPriority(` across
tests, ops, chain and lib found only this shared fixture and its assertions; no
separate sibling fix or new task is needed. Lesson: none; the violated lifetime
invariant is captured in the regression.

## Design map

Required domains: testing-and-verification, code-design-and-refactoring,
reliability-and-operations (bugfix routing, no overrides or explicit extra tags).
Project query: `ops/load.mjs tests/ops-load.test.mjs retained descendant supervisor process lifetime`.
The MCP lacked project configuration, so the repository CLI ran that same query.
Its four results concerned log viewers, git maintenance, extending resource
readers and dead-supervisor status views; none of their `applies_when` conditions
fit this fixture startup exception. No full entries were read.

Design queries, one per required domain:
- testing-and-verification: `Force a process lifetime race with deterministic barriers and real child processes before fixing it`
- code-design-and-refactoring: `Handle only the expected missing process error at an optional diagnostic lookup and preserve unexpected errors`
- reliability-and-operations: `Retain resource ownership when process inspection fails and reclaim only after descendants exit`

All three failed existing corpus validation (`RFC directive for PROCEDURE must
not have a label`), already tracked by T-MVM8EKSDADNQ. No design entries were
available or applied; no validation bypass or query reformulation was used.

## Final validation

AC1 passed on macOS 26.3, Node v26.3.0: the criterion's twenty-iteration focused
command exited 0, all 20 consecutive runs passed all 4 cases (80 passes), logs
`/tmp/t-mvnm3-final-macos-1.log` through `-20.log`. The unchanged test source SHA-256
was `303f3f522c96f5e5c9fc136d01702b6465a7d74791d22869b4e16fc60d933163`.
Before these final runs, the finalized regression was rerun against the parent
fixture expression: both cases again failed with real ESRCH and descendant exit
1 (`/tmp/t-mvnm3-final-parent.log`), then the fix was restored.

`orbit test affected` selected `tests/backlog-lint.test.mjs`,
`tests/ops-load.test.mjs`, and `tests/review-inventory.test.mjs`; running those
files with `node --test` passed 68/68, exit 0. Independent review found no critical
or important issues; its minor comment was addressed by requiring finite parent
priorities before the existing side-niceness arithmetic. AC2 remains locally
unset: proposed task closure is conditional on the final PR head's `ci-ok` result,
recorded in the PR body. No full local suite was run.
