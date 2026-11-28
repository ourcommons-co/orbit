---
id: BF-MVUJN80Y4JMV
title: Replace remaining Ops PTY elapsed aliases with observable outcomes
type: BF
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
    text: BACKLOG negatives and Ops menu teardown retain refusal and timeout diagnostics, input/progress evidence, meaningful lower bounds and no-survivor checks without the eight recorded ms and diagnostic.step_elapsed ceilings. Keep all driver and caller deadlines unchanged.
    check:
      command: "! grep -Eq 'r[.]ms < (10000|4000|5000)' tests/ops-ui.test.mjs && ! grep -Eq 'ms < 8000|diagnostic[.]step_elapsed < 5' tests/ops-menu-pty-teardown.test.mjs && node --test --test-name-pattern='BACKLOG PTY|Ops menu PTY' tests/ops-ui.test.mjs tests/ops-menu-pty-teardown.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: A named R4 regression rejects the actual remaining PTY elapsed aliases with file/line diagnostics, fails on the parent guard, and preserves lower bounds, property-to-property progress ordering and bounded readiness polls. Document the deliberately lexical scope; no general data-flow analysis.
    check:
      command: "grep -q 'R4: remaining PTY elapsed ceilings are rejected' tests/no-clock-coordination.test.mjs && node --test tests/no-clock-coordination.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c3b-7698-7210-855e-70fb33dd988f, usage: { input: 76161, cache_read: 1055744, output: 10082 } }
---

Found during BF-MVUHSYK6M9BF's sibling search and guard scan. This is a source finding, not a captured runtime
failure. The following real elapsed-time ceilings can fail after correct refusal/timeout and process cleanup
when the parent is descheduled:

- tests/ops-ui.test.mjs:4240, assertBacklogPtyRefusal: r.ms < 10000.
- tests/ops-ui.test.mjs:4271 and 4317, incomplete output-first and echo-unread hooks: r.ms < 4000.
- tests/ops-ui.test.mjs:4327, EOF before the Opened line: r.ms < 10000.
- tests/ops-ui.test.mjs:4351, writing shell that never exits: r.ms < 5000.
- tests/ops-menu-pty-teardown.test.mjs:117 and 155: ms < 8000 for teardown and stalled-step completion.
- tests/ops-menu-pty-teardown.test.mjs:162: diagnostic.step_elapsed >= 3 && diagnostic.step_elapsed < 5.

backlogPtyRun at tests/ops-ui.test.mjs:3956-3964 records r.ms as Date.now() - started when the child closes.
The Ops menu cases also compute ms from Date.now() - started. BF-MVUHSYK6M9BF deliberately covers only the
reported event/failure elapsed properties and Python chained assertion; its initial broader property matcher
exposed diagnostic.step_elapsed. Do not weaken noSurvivors, reaping, unrelated-sentinel checks, last-progress
diagnostics, exact unread output, or the mid-fork/short-read controls. Keep production code unchanged.

Backlog/archive and git-log searches found no task owning these remaining ceilings. Related landed tasks:
BF-MVTHB30KYNOC (Ops menu driver), BF-MVF3QINTK7WU (short-read echo control), T-MVERDQ0BY13U (output-first
refusal), BF-MVD9FJJZGLYK (BACKLOG teardown). BF-MVUHSYK6M9BF touches the same guard: coordinate edits,
but no ordering dependency is required.

## Tests that prove it

First add `R4: remaining PTY elapsed ceilings are rejected` with the eight actual expressions as inputs to
elapsedCeiling/clockHits; run against the unchanged parent guard and record its missing file/line diagnostics.
Keep lower-bound, progress-ordering and readiness-poll acceptance cases. Run all BACKLOG PTY negatives and Ops
menu teardown/stalled-step tests, proving expected errors and owned-process exit while unrelated processes live.
A missing timeout, accepted premature return or survivor must still fail after removing elapsed ceilings.

## How

Follow the bugfix template: reproduce first, record one hypothesis and its evidence, consult routed design
domains, make the smallest fixture/guard fix, rerun the regression and affected tests, search siblings without
expanding scope, and record the confirmed cause. Suite-green comes from the final PR head's ci-ok.

## Reproduction and root-cause hypothesis (2026-10-30)

Parent: `273e5118` (BF-MVUHSYK6M9BF's guard extension is already landed). Added only
`R4: remaining PTY elapsed ceilings are rejected`, then ran
`node --test --test-name-pattern='R4: remaining PTY elapsed ceilings are rejected' tests/no-clock-coordination.test.mjs`.
Exit 1: all eight expression subtests failed; clockHits returned [] instead of `upper bound on a real elapsed time`
at tests/ops-ui.test.mjs:4587, :4618, :4664, :4674, :4698 and
tests/ops-menu-pty-teardown.test.mjs:117, :155, :162. The inclusive-alias assertion also failed.

Hypothesis: CEILING in tests/no-clock-coordination.test.mjs recognizes inline clock differences, duration_ms,
event/failure elapsed properties and a Python chained assertion, but omits the reported r.ms, bare ms and
diagnostic.step_elapsed lexical forms. Those aliases measure real elapsed time, so a descheduled observer can
fail after the required refusal/timeout and cleanup. Adding only these lexical forms should reject all eight
inputs with file/line diagnostics while preserving lower bounds, property ordering and readiness polls;
any missed input or refused acceptance case would refute that guard fix. Retained error, progress and process
exit assertions must still reject missing timeouts, premature returns and survivors without elapsed ceilings.

## Agent decisions

Agent decision (2026-10-30, yolo): Extend the existing lexical guard for r.ms, bare ms and diagnostic.step_elapsed and replace the eight reported ceilings with observable refusal, timeout and cleanup evidence. Why: this covers the source finding while retaining production and fixture deadlines. Alternatives: raise or exempt the ceilings (rejected: scheduling can still invalidate a correct outcome); trace arbitrary aliases with data-flow analysis (rejected: exceeds the deliberately lexical scope).

Agent decision (2026-10-30, yolo): Scope ambiguous ms alias scanning to the two assigned PTY files. Why: sibling inspection found controlled sleep values, option validation and an out-of-scope help teardown ceiling under the same lexical name. Alternatives: flag every ms comparison (rejected: misclassifies non-clock values and expands scope); add exemptions to unrelated tests (rejected: unnecessary edits and conceals the separate help finding).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then domains; all used the supplied session id and --hybrid --rerank):
- project: "what broke when Ops PTY tests used elapsed ceilings instead of timeout diagnostics and process cleanup"
- testing-and-verification: "Prefer observable refusal timeout and process-exit evidence over elapsed ceilings in PTY tests"
- code-design-and-refactoring: "Prefer extending existing lexical guard patterns over general data-flow analysis for known elapsed aliases"
- reliability-and-operations: "Prefer bounded process cleanup and timeout diagnostics over observer elapsed ceilings under delayed scheduling"
- PHB8EA898F53067B36FB80-S1-BUILD_ELAPSED_CEILING_FLAKE: applied: remove total elapsed assertions around BACKLOG runs and Ops menu teardown.
- PH470130A121B8BA1DE751-S1-DESCENDANT_CLEANUP_ON_TIMEOUT_CONVENTION: applied: retain BACKLOG noSurvivors and Ops menu descendant/sentinel checks after deadlines and teardown.
- SEAG-14-DRIVE_OUT_LARGE_TEST_FLAKINESS: applied: retain explicit refusal/timeout diagnostics and add meaningful phase lower bounds to the incomplete-output and writing-shell negatives.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: extend the existing lexical R4 guard with documented alias/file boundaries.

## Found work

BF-MVUSUKMEAZY0 — Replace help PTY teardown elapsed ceiling with process-exit evidence (DEFERRED, 2 points).
tests/ops-help.test.mjs:405 still asserts ms < 8000 around teardown hooks. No open owner found; the related
help teardown and prior elapsed-property tasks are archived. Deferred under the operator's test-reliability
cutoff because no CI-red failure was observed. Controlled ms values in jev-client and ci-shard and explicit
ORBIT_PERF_CHECK budgets are not siblings. The BACKLOG phase/total timestamp identity tolerance is retained;
it compares recorded timestamps rather than bounding an operation's runtime.

## Confirmed cause and validation

The hypothesis held: the parent omitted all eight reported lexical forms; the updated guard reports every
original file/line while retaining lower bounds, property-to-property ordering, bounded readiness polls and
clock/performance exemptions. The ambiguous ms aliases are checked only in the two assigned PTY files;
diagnostic.step_elapsed is a named property rule. Other receivers, aliases, bracket access, reversed comparisons
and multiline expressions are not traced. This is deliberately lexical, not data-flow analysis.

Removed only the eight reported ceilings and the two now-unused Ops menu stopwatch measurements. BACKLOG
incomplete-output negatives now require the readiness phase to reach its one-second budget; the writing-shell
negative requires the opening phase to reach its two-second budget. All refusal/timeout error checks, exact unread
output, mid-fork/short-read controls, input/progress evidence, reaping, noSurvivors and unrelated-sentinel checks
remain. Existing driver/caller deadlines still fail on a hang or missing timeout. No production or helper changed.

AC1's exact command passed 18/18 tests with no skips. AC2's exact command passed 24/24 tests with no skips,
including all eight new inputs and the repository scan. Found-work lint passed, and the deferred sibling's
non-suite criterion preconditions both fail before implementation as expected. Affected-file results are recorded
in the PR. AC3 stays locally unset; proposed closure is conditional on final-head ci-ok and merge. No local
full suite is run.

Lesson: none. The violated invariant is captured by the regression and guard.
