---
id: BF-MVUJ2X0B6TX7
title: Resolve program-report cost metric instability before boundary settlement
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
    text: A controlled program-report regression reproduces the pre-settlement cost mismatch on the parent and passes after the fix. A running boundary with a budget reservation and no settled actual cost preserves the documented distinction between settled cost and outstanding budget in both status and the saved report.
    check:
      command: test -f tests/program-report-cost.test.mjs && node --test tests/program-report-cost.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: Missing or unknown boundary usage is reported according to the accounting contract without silently converting a reservation into settled actual cost. Existing report export, boundary coverage and status metrics tests pass.
    check:
      command: test -f tests/program-report-cost.test.mjs && node --test tests/program-report-cost.test.mjs tests/program-state.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b95-bc09-77f0-80d3-0eae407cf80d, usage: { input: 109639, cache_read: 3629568, output: 20406 } }
---

Found during T-MVTFIWA2UGEM's final CI run, outside its PTY ownership scope. In GitHub Actions run
41006716989, head f4053e24d0d3fe163bce756b418f6c4b94371bdf, Ubuntu shard 2 (job 123903317408) failed
the unchanged case "program report preserves status metrics and stage reports in the boundary worktree before
settlement" at tests/program-state.test.mjs:938: cost_per_accepted_unit was 2.5, expected 1.5. The other two
Ubuntu shards and macOS passed. No matching open or archived owner was found.

The fixture records one accepted unit with cost_usd 1.5, starts a live reporter boundary with budget_usd 1,
then compares status metrics with the saved report before boundary settlement. It expects outstanding budget 1,
boundary coverage with one launch and no end, null boundary cost per accepted unit, and settled unit cost 1.5.
The unexpected extra dollar matches the reservation, but that is evidence for investigation, not a confirmed cause.

Root-cause hypothesis: a live-boundary observation or fixture lifecycle transition causes a budget reservation
to enter the cost used by program metrics. Trace tests/program-state.test.mjs's programFixture, markedProcess
and recordWorktree, the report/status reads, and chain/program-model.mjs's program metrics and budget inputs.
Confirm by recording or controlling the boundary identity, usage result and settled/outstanding inputs across
both reads. Refute if the extra cost comes from a separate legitimate settled event; then correct the fixture
or contract assertion with evidence instead of changing accounting to satisfy the number.

Reproduce before changing code, using the existing named case and a deterministic regression in
tests/program-report-cost.test.mjs. Control process lifecycle and usage observation without elapsed-time upper
bounds or broad retries. Verify the documented accounting contract, including unknown or missing usage, and
assert that status and the saved report agree without settling the active boundary. Retain the regression that
fails on the parent. Do not widen the numeric assertion or relax unrelated timeouts. Scope is the confirmed
report/metrics or fixture cause, not the PTY containment change.

Follow the bugfix template: record reproduction and localisation, state the confirmed/refuted hypothesis,
consult the routed design map before fixing, test the failure mode, and search nearby accounting callers for
the same cause. Run the local targeted criteria; suite-green is supplied by the final PR head's ci-ok.

## Reproduction and localisation (2026-10-30)

Parent: d2eebaad262d73260fbbf021ee4ac1856f68ca3a. The unchanged named case passed with
`node --test --test-name-pattern='program report preserves status metrics and stage reports in the boundary worktree before settlement' tests/program-state.test.mjs`.
The historical CI case took 1098 ms, so the marked child's 30-second exit timer does not explain that run.

Before any fix, `node --test tests/program-report-cost.test.mjs` fails with the same 2.5 versus 1.5 cost.
The regression runs the existing named case with a preload that advances the reporting clock five seconds
after the child's ready event, including both CLI observations, without sleeping or changing process liveness.
Its trace records the same pid with `boundary_alive: true`, but boundary invocation 1 settled at allowance 1,
`cost_unknown: true`, total settled 2.5 and outstanding 0. Status and the saved report agree on that wrong
fixture expectation; neither read writes a boundary-ended event.

Root-cause hypothesis before fixing: the report fixture violates the launch protocol. Its lease uses
`programFixture`'s earlier `opts.at`, while `f.log` calls `logProgram` after `markedProcess` readiness and
timestamps the launch with a new clock read (tests/program-state.test.mjs:923-925;
chain/program.mjs:195-202). The budget checks the launch timestamp, whereas boundary_alive checks the
lease timestamp. `pidAlive` rejects a start more than two seconds before the launch timestamp
(chain/run.mjs:740-759), and programBudget correctly settles a dead identity at its unknown allowance
(chain/program-model.mjs:148-150). Production boundaryProgram captures one pre-launch clock for both
records (chain/program-runtime.mjs:522-523).

Confirmation: controlled readiness-to-publication delay yields the traced live-lease/dead-launch split and
the exact cost mismatch. Refutation would be a separate settled invocation or known boundary cost; the trace
has neither. This confirms the fixture defect and refutes reservation leakage in accounting. The historical
CI log does not record the OS start reading, so its precise scheduling/clock observation cannot be recovered.
The fix will preserve one pre-launch identity timestamp and explicitly control the accounting observations;
it will not change the documented dead/unknown-cost fallback.

## Fix and sibling search

The report fixture now captures one timestamp before spawn and uses it for both records, matching the runtime.
Its child stays alive on an owned input pipe until teardown kills and reaps it, without a timed self-exit.
The existing CLI export case retains all its numeric assertions and additionally checks the boundary
invocation, liveness and unchanged state/log. The retained delayed-readiness regression fails on the parent
and passes with the fix. Four direct status/export cases control process identity and end records: live with
missing usage, dead with missing usage, ended with null usage, and ended with known usage. The unknown/dead
cases retain the allowance with cost_unknown true; no unknown figure is labelled actual usage.

Searched boundary-launched and boundary lease assignments in chain/program*.mjs, tests/program*.mjs and
tests/helpers. The production writer already shares opts.at; nearby accounting callers consume that identity.
Other hand-built fixture leases use controlled isAlive predicates, deliberately dead pids or explicit
boundary-ended records. No additional instance of the real-child/post-readiness timestamp defect was found.
Found work: none. Lesson: none (the violated invariant is captured by the regression).

Agent decision (2026-10-30, yolo): fix the report fixture's launch identity and lifecycle while retaining runtime accounting. Why: the controlled parent reproduction proves an invalid fixture identity and docs/PROGRAM.md requires unknown dead invocations to settle at their allowance. Alternatives: exclude all unended boundaries from settled cost (rejected: violates dead-lease accounting); widen the numeric assertion or pid start tolerance (rejected: masks the fixture defect and weakens identity protection).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then one per domain; all used the assigned session id and --hybrid --rerank):
- project: What broke when program boundary lease timestamps and process identity changed?
- testing-and-verification: Prefer controlled lifecycle events and clocks over elapsed-time assumptions when testing boundary accounting
- code-design-and-refactoring: Prefer correcting an invalid fixture over changing accounting policy when a deterministic reproduction violates the launch protocol
- reliability-and-operations: Prefer explicit unknown usage and separate reservations over treating an unobserved active invocation as actual settled spend

Three entries read before the fix, within the four-entry/two-per-domain limits:
- SEAG-13B-CONTROL_NONDETERMINISM_SOURCES: applied: clock replay, owned pipe lifetime and injected liveness/usage in the report tests.
- POSD-17-CONSISTENCY_COGNITIVE_LEVERAGE: applied: the report fixture now follows boundaryProgram's single pre-launch timestamp convention.
- PH90A8A6186A9460BF147F-S1-LEASE_NOT_REPAIRED_BY_RECONCILE: not applicable: its directive changes boundary-session settlement procedure; this fix only corrects a reporting fixture and preserves unended/dead accounting.
- none found (reliability-and-operations design query): returned budget-enforcement and production operations directives do not apply to a test-fixture correction.

## Validation and proposed closure

AC1's exact check passed (5 tests); AC2's exact combined check passed. The affected backlog and inventory
tests plus environment, clock and process-ownership guards passed (104 tests). The new regression also
passed with the CI backlog-read audit enabled. No full suite was run locally; AC3 remains unset locally
and is discharged only by the final PR head's ci-ok, whose run, head and result are recorded in the PR body.
Closure is proposed conditional on that green CI and merge.

CI follow-up: run 41018766741 stopped at PR-body design-map formatting before tests; the corrected body was
republished without a code change. Run 41018976354 passed the report regressions but caught omitted
test-selection mappings on macOS and Ubuntu shard 2. The earlier local inventory check saw only tracked
tests and ran before the new regression was staged. Added program-report-cost.json coverage rows for its
imported modules, clock preload and spawned test file; reran the inventory against the tracked regression.
