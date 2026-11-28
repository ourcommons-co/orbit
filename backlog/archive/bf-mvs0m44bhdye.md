---
id: BF-MVS0M44BHDYE
title: Reject missing node test operands during REFRESH criterion checks
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With only tests/a.test.mjs present, REFRESH refuses to close a task checking node --test tests/a.test.mjs tests/missing.test.mjs. A named fixture regression fails on the parent under Node 26 and passes after the fix, covering both omitted and explicit timeout_s."
    check:
      command: node --test tests/backlog-refresh.test.mjs tests/refresh-check-timeout.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Fully missing and quoted missing operands yield a criterion failure even with expected_exit 1. Existing files, matching globs, pattern/reporter values and genuine expected failures retain their real results; no check execution is added to done or plain lint."
    check:
      command: node --test tests/backlog-refresh.test.mjs tests/refresh-check-timeout.test.mjs tests/backlog-lint.test.mjs tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while fixing BF-MVRYKHI8F74V. `ops/backlog_refresh.mjs:198-212` (`failedCheck`)
accepts a criterion solely from its process exit. Node 26 silently skips a missing literal
test operand when another operand exists, so REFRESH can propose closure with incomplete evidence.

## Reproduction and hypothesis

On Node v26.3.0, directly calling `failedCheck` in a temporary directory containing only
`tests/a.test.mjs` (one passing `node:test` test), with the criterion command
`node --test tests/a.test.mjs tests/missing.test.mjs` and expected exit 0, returned `null`
(all checks passed). The temporary directory was removed after the probe.

Hypothesis: both the synchronous and bounded execution paths lack the literal-operand
validation already used by the acceptance audit and lint. Share `missingNodeTestFiles`
from `ops/acceptance_evidence.mjs` without broadening the supported shell grammar.
Confirm with a real failing fixture on the parent, clearing inherited `NODE_TEST_CONTEXT`,
then make the smallest fix. Preserve timeout, signal and process cleanup behavior.

## Tests that prove it

- In the existing isolated project fixture, retain a named regression for the exact
  existing-plus-missing command and verify REFRESH leaves the task open. Prove red on Node 26.
- Cover missing-only and quoted missing paths, expected exit 1, and both bounded and unbounded checks.
- Preserve valid quoted paths, matching globs, pattern/reporter values and real failing test exits.
- Run the affected tests and use final PR CI for suite-green; do not change kind templates.

Follow the bugfix template: reproduce first, record one evidence-backed hypothesis, consult
the routed design map before fixing, search nearby callers for siblings, and record the cause.

## Reproduction (2026-10-29, Node v26.10.0, parent c40e9542)

Direct `failedCheck` calls in a scratch directory holding only a passing `tests/a.test.mjs`, with
`NODE_TEST_CONTEXT` unset: `node --test tests/a.test.mjs tests/missing.test.mjs` (expect 0) returned `null` on
both the unbounded (`timeout_s` omitted) and bounded (`timeout_s: 30`) paths; `node --test tests/missing.test.mjs`
and `node --test 'tests/missing.test.mjs'` exit 1, so with `expected_exit: 1` they also returned `null` on both
paths. The named fixture regressions in tests/refresh-check-timeout.test.mjs failed on the parent: REFRESH printed
`committed on chore/refresh-…`, i.e. it archived the task as DONE.

## Hypothesis

`failedCheck` (ops/backlog_refresh.mjs) judges a criterion only by `r.status !== want`, on both its `spawnSync`
and `boundedCheck` paths, and never applies the literal-operand check (`missingNodeTestFiles`,
ops/acceptance_evidence.mjs) that the acceptance audit (`auditTask`) and `lint --strength` (`checkStrength`) apply
after running a check. Confirmed if adding that check after execution, ahead of the exit comparison, turns the
red fixture tests green while quoted existing paths, globs, option values and genuine failing exits keep their
real results; refuted if a missing operand still reaches `null` with the check in place.

## Cause

Confirmed: `failedCheck` accepted a criterion from its exit alone. Node 26 exits 0 for
`node --test tests/a.test.mjs tests/missing.test.mjs` after silently skipping the missing operand, and exits 1 for a
fully missing operand, which an `expected_exit: 1` criterion took as success. Both execution paths (`spawnSync`
when `timeout_s` is omitted, `boundedCheck` when it is set) fed the same exit-only comparison. The fix applies
`missingNodeTestFiles` from ops/acceptance_evidence.mjs to the command after it runs, after the timeout and spawn
error results and before the exit comparison, as `auditTask` and `checkStrength` already do. Timeout, signal and
process-group cleanup are untouched. Evidence: the named fixture regressions in tests/refresh-check-timeout.test.mjs
failed on c40e9542 (REFRESH committed the close-out) and pass with the fix; the case table there covers missing-only
and quoted missing operands with `expected_exit: 1` on both paths, and quoted existing paths, globs, pattern and
reporter values, and genuine `node --test` failures keep their real results.

Siblings: `auditTask` (ops/acceptance_evidence.mjs) and `checkStrength` (ops/backlog_cli.mjs) already apply the
check. `checkBlockingEvidence` (chain/program-intake.mjs) also runs criterion commands, but a passing check there
rejects intake, so a silently skipped operand errs toward refusal: not the same defect, nothing minted.

Agent decision (2026-10-29, yolo): check literal operands after the command runs, before comparing its exit. Why: it is where the acceptance audit checks them, so a check that generates its own test file is judged the same way in REFRESH and in CI. Alternatives: check before running the command (rejected: a command that creates its test file would be refused although the audit accepts it); check only when the exit matches the expected one (rejected: a missing operand would then be reported as an exit mismatch, hiding its cause, and the audit reports it whatever the exit).
