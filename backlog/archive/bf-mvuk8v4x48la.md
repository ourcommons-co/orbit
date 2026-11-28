---
id: BF-MVUK8V4X48LA
title: Preserve the worktree refresh missing-acknowledgement diagnostic under delayed scheduling
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled scheduling regression reproduces the generic PTY deadline masking the missing worktree-key acknowledgement on the parent. After the fix both missing-acknowledgement cases report the expected wt-key-1-sent filename within bounded waits, never publish a pending generation, and retain owned-process cleanup. Keep production code and timeout values unchanged.
    check:
      command: "grep -q 'worktree picker refresh: delayed missing acknowledgement reports its filename' tests/ops-ui.test.mjs && node --test --test-name-pattern='worktree picker refresh: (delayed missing acknowledgement|missing key acknowledgement)' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c57-00cb-7cc3-b860-e09ac605fb85, usage: { input: 87026, cache_read: 1725056, output: 11512 } }
---

Found while validating BF-MVUHSYK6M9BF, on parent 13eddcd1358dad10913dd5fcc782066c84dc6e02 plus unrelated
help/BACKLOG elapsed-ceiling edits. tests/ops-ui.test.mjs:3378, "worktree picker refresh: missing key
acknowledgement fails within the bounded wait", failed in the affected-file run and in one isolated rerun:

`node --test --test-name-pattern='worktree picker refresh: (controlled child scheduling|missing key acknowledgement)' tests/ops-ui.test.mjs`

Expected `/missing acknowledgement: .*wt-key-1-sent/`; received a generic sibling-producer-pty.py:103 assertion:
`PTY deadline before all keys were sent; awaiting 'WT_GENERATION_1'; next publication 'WT_GENERATION_1', last observed 'WT_INITIAL'`.
The trace in the affected run was started/completed generation 0, then started generation 1 with no completion.
It failed after 13.157 s in the affected run and 12.271 s in isolation on macOS. These are observations, not
evidence that the production picker is broken. The test and its helpers are unchanged by BF-MVUHSYK6M9BF.

Investigate which bounded wait fires and whether the producer's acknowledgement error file exists when the PTY
driver exits. tests/helpers/worktree-refresh-fixture.mjs has a five-second acknowledgement wait and reads
wt-ack-error around siblingPicker; tests/helpers/sibling-producer-pty.py has its own publication deadline.
Prefer explicit readiness/error observation over extra sleeps, wider timeouts or accepting the generic deadline.

Backlog/archive and git-log searches found the introducing T-MVTSY2QFM8L2 (3e61e1da), but no open task for this
negative. BF-MVT5KLOACDTI separately owns the controlled-child-scheduling failure observed in the same run;
BF-MVSUJ8QNOGZA owns ctrl-r timing. Coordinate the shared fixture, without treating either as a prerequisite.

## Tests that prove it

- Add `worktree picker refresh: delayed missing acknowledgement reports its filename` with deterministic
  scheduling that exposes the missing diagnostic. Run it against the unchanged parent and record the failure.
- Keep the existing missing-key case, exact filename diagnostic, generation-started evidence and prohibition
  on completion after expiry. A fixture without the expected error must fail, and no owned process may survive.
- Run the existing delayed-driver and successful acknowledgement cases to ensure the fix preserves their
  ordering and cancellation properties; do not retry away the negative or weaken its error assertion.

## How

Follow the bugfix template: reproduce first, state one root-cause hypothesis with confirming/refuting evidence,
consult routed design domains, make the smallest fixture fix, rerun the regression and affected files, search
siblings without expanding scope, and record the confirmed cause. Suite-green comes from the final PR head's ci-ok.

## Reproduction and hypothesis

Parent: `f481b9529fbb7c82d3932412299cfd9af19a43b1`. Added only the named
`delayed missing acknowledgement reports its filename` test, using the existing
ready-action reservation and six-second driver fault injection before ctrl-r.
`node --test --test-name-pattern='worktree picker refresh: delayed missing acknowledgement' tests/ops-ui.test.mjs`
failed (exit 1): generic `PTY deadline before all keys were sent; awaiting
'WT_GENERATION_1'; next publication 'WT_GENERATION_1', last observed 'WT_INITIAL'`.
The test took 11.837 seconds; the trace was started/completed generation 0 then
started generation 1, 6702 ms after generation 0 completed. `wt-ack-error` did
not exist when siblingPicker returned. Owned-process cleanup passed.

Root-cause hypothesis (before the fix): sibling-producer-pty.py's publication
phase starts at WT_INITIAL and expires after ten seconds; the git wrapper's
five-second acknowledgement wait starts only when the later reload starts
(worktree-refresh-fixture.mjs:79). The PTY deadline kills the producer before
it can publish the diagnostic, so the catch at :192 cannot recover it. An
explicit expected-error phase, entered once after observing reload readiness,
should let the existing acknowledgement wait finish and observe its actual
error file. This is confirmed if the same delayed schedule reports the exact
wt-key-1-sent file with no completed pending generation; it is refuted if the
file already exists at the generic deadline or the diagnostic remains masked.
A missing expected error must still fail under the existing ten-second bound.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then domains; hybrid/rerank; session
`fbbc1b9c-b398-4f25-926b-9fdad8522662`):
- Project: "what broke when worktree refresh fixture acknowledgement waits competed with PTY publication deadlines"
- testing-and-verification: "Prefer explicit error readiness over publication deadlines when testing missing acknowledgements under delayed scheduling"
- code-design-and-refactoring: "Prefer a small opt-in fixture protocol over changing production timers to preserve negative-test diagnostics"
- reliability-and-operations: "Prefer bounded error observation after producer readiness over assuming nested timeouts expire in order"
- PH4C26BFE9B2E668651B98-S1-KEEP_ORIGINAL_DEADLINE_NO_RESET: not applicable: explicitly excludes separately defined phase budgets; only the missing-ack negative opts into an error phase, successful publication deadlines remain unchanged.
- SEAG-14-DRIVE_OUT_LARGE_TEST_FLAKINESS: applied: driver observes the actual producer diagnostic instead of inferring failure from an unrelated deadline.
- SDAE-22-SPECIFY_RETRY_RULES: applied: enter the error phase once, keep the ten-second wait and five-second producer bound, fail if the error is absent, and never retry the producer.
- none found (code-design-and-refactoring): returned C/function-pointer, class override and whole-system replacement guidance does not fit this local fixture protocol.

## Agent decisions

Agent decision (2026-10-30, yolo): give only the missing-acknowledgement negative an explicit expected-error phase after reload readiness. Why: it must observe the producer's error, while successful refresh tests must still prove visible publication. Alternatives: increase the publication timeout (rejected: hides the competing wait and changes the required bound); accept the generic deadline or synthesize the missing-file message (rejected: would pass when the producer never reports the required error).

## Confirmed cause and verification

The parent reproduction confirmed that the outer publication phase expired
before the producer's later acknowledgement deadline; the diagnostic file was
absent, so reading it after driver teardown could not repair the error.
The worktree missing-ack case now opts into `expectedError: { afterFile, file }`.
The driver enters that terminal phase once at reload readiness, observes the
actual nonempty error file, and fails with its contents. Ordinary publication
budgets, the producer's five-second wait, the driver's ten-second waits and
outer hard timeout are unchanged. No production file is modified.

- AC1's exact command passed (2 tests). The delayed case now sees wt-ack-error,
  the exact wt-key-1-sent diagnostic, both intended inputs and no publication.
- The control withholding error-file publication passed: it fails at the
  expected-error bound, does not invent a missing-ack message, and proves
  generation start, no pending completion and owned-process cleanup.
- Existing pending Escape, two-second delayed driver and successful ctrl-r
  acknowledgement cases passed (5 targeted cases including both negatives).
- `node --test tests/no-clock-coordination.test.mjs` passed (24 tests).
- Full affected-file validation is recorded in the PR body when complete.
- AC2 remains locally unset; final-head ci-ok is its evidence. No local full suite.

## Found work and shared-fixture coordination

- BF-MVUTZYVQIA76 — Preserve the LOAD missing-acknowledgement diagnostic under
  delayed scheduling (DEFERRED: test-reliability cutoff 2026-10-30: not observed
  red in CI). `remainingRefreshPicker` uses the same competing waits but has
  not been reproduced red; its introducer BF-MVU7K3OASDD2 is archived. No open
  duplicate appeared in backlog/archive and git-log searches. The new criterion
  fails before implementation because the named regression does not exist;
  backlog lint and `lint --run-checks` passed.
- BF-MVT5KLOACDTI and BF-MVSUJ8QNOGZA retain ownership of successful worktree
  scheduling and ctrl-r timing. The shared driver change is opt-in only through
  `missingAcknowledgement`; their publication deadlines, readiness reservations,
  input sequence and production timers are unchanged. Neither is a prerequisite.
- PROGRAMS already observes `acknowledgement-error` in its driver wait loop;
  no additional sibling is minted from that implementation.

Lesson: none. The regression and absent-error control capture the invariant.
