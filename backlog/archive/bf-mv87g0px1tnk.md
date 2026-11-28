---
id: BF-MV87G0PX1TNK
title: Make command-provider fixtures independent of host scheduling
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
    text: Controlled delayed command-provider fixtures verify successful output, failures, malformed JSON and output limits independently of host scheduling, while a separate test preserves real timeout and process cleanup behavior. A named regression fails before the fixture fix and passes afterward.
    check:
      command: env -u NO_COLOR node --test tests/ops-tokens.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The complete suite passes with all tests enabled.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
---

Found while fixing BF-MV82D6415KS5. The sibling `providers: a command provider
prints its windows` test in `tests/ops-tokens.test.mjs` measures the entire `build`
against a three-second wall-clock ceiling, despite that build spawning several
commands. Its success and malformed-output fixtures also inherit the production
five-second command deadline. The `R17: provider output is bounded` case relies
on `yes` producing 4 MiB before the same deadline. Host contention can turn
semantic assertions into timeout failures. This is a pattern inspection finding;
no failure of these sibling cases was observed in the targeted run.

Reproduce with controlled subprocess delay before fixing. Separate semantic
coverage from command deadline coverage using controlled clocks or condition
readiness; do not widen production deadlines or remove output/error assertions.
Keep temporary HOME, scratch command fixtures and withoutOrbitEnv. Search the
nearby build/CLI token-provider cases for the same issue, without changing UI or
design-map behavior.

Tests that prove it:
- Add a named smallest delayed-command regression next to the provider cases,
  and record its failure on the parent and success after the fix.
- Retain failure, malformed JSON, output bound, and real timeout/cleanup cases.
- Run the full suite once at the end.

The plan-limit fixtures already inject `now` and fake requests; their timeout
case uses a never-resolving promise without a host completion-time ceiling.
The local transcript performance check explicitly gates its timing assertion to
isolated performance runs. Neither needs to be folded into this task.

The neighboring GitHub auth-failure case also retains a real deadline: under
contention, a timeout can replace the expected not-logged-in diagnostic. Include
it in the sibling fixture audit while preserving failed-command coverage.

## Investigation

Hypothesis before fixing (parent `2ac835e`): semantic fixtures race the real
`setTimeout` in `ops/tokens.mjs:269`; the provider build also asserts total elapsed
time below three seconds (`tests/ops-tokens.test.mjs:393`). A scratch command
delayed six seconds before valid JSON should return `broken`/`timed out after
5000 ms` instead of its windows on the parent. Freezing only the fixture deadline
clock should let the same real command and assertions pass. A different failure,
or no failure on the parent, would refute this reproduction.

Confirmed before the fix: `env -u NO_COLOR node --test --test-name-pattern=BF-MV87G0PX1TNK tests/ops-tokens.test.mjs` failed on `2ac835e` with only the new regression and this investigation note added. At 5.019 s the assertion reported `broken !== ok`, note `timed out after 5000 ms` (command wall 5.215 s). The real shell was still in its controlled six-second delay. This localises the failure to the deadline callback, not JSON parsing or provider output.

Agent decision (2026-10-17, yolo): Freeze fixture setTimeout clocks for provider semantics, including a CLI-only preload, and arm the separate real command deadline after shell/descendant readiness. Why: real subprocesses, output/error checks and production deadlines remain intact. Alternatives: widen deadlines (rejected: scheduling still determines semantic results); mock command results (rejected: loses subprocess and output-bound coverage).

The fix removes the build-wide elapsed assertion and tests the timeout separately. Delayed success, stderr failure, nonzero exit without stderr, malformed JSON and finite oversized output retain explicit result checks. GitHub auth failure is delayed and asserted in both direct and CLI calls. The default GitHub real timeout/cache case remains unchanged. Sibling audit covers the other build/CLI call sites, the headroom reader's controlled caches and menu reader fixtures; no new out-of-scope defect was confirmed. Plan-limit and isolated transcript performance fixtures are unchanged. Detailed attempts and platform evidence: `docs/plans/validation-delivery/ci-evidence/BF-MV87G0PX1TNK.md` and the PR body.
