---
id: BF-MVP4EYM29KK5
title: Contain detached descendants in backlog lint criterion timeouts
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
    text: A named backlog lint regression interrupts a ready detached child through real lint --run-checks, fails on the parent because that child survives, and passes when all owned live descendants are contained. An unrelated sentinel survives and independent fixture cleanup reaps children even on the red assertion.
    check:
      command: node --test tests/backlog-lint.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Ordinary check success, nonzero completion and launch failure retain their lint warnings and exit behavior; containment never signals a recycled PID or unrelated process group.
    check:
      command: node --test tests/backlog-lint.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head passes ci-ok, with run ID, head SHA and result recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17800-9f2e-7620-9dd2-dc2bfa418c3f, usage: { input: 100327, cache_read: 3492352, output: 17265 } }
---

Found during BF-MVP10W78JIET's sibling search. `criterionExit` in
ops/backlog_cli.mjs:425-447 uses a detached shell and only negative-PID SIGKILL
at its ten-second deadline. The acceptance runner's ready setsid-child
regression proved that this pattern misses detached descendants after the
leader is killed. This sibling has not yet been reproduced through lint.

Scope: criterionExit and tests/backlog-lint.test.mjs/owned fixture helpers.
Reproduce through lint --run-checks first, state the ownership hypothesis,
consult the routed design map, then apply the smallest supported fix. Reuse
the acceptance containment primitive only if its ownership contract fits.
Do not expand into all command runners or normal fixture ownership.

Tests that prove it: a ready separate-session child interrupted by the real
lint timeout; ordinary nonzero exit and shell launch failure; unrelated
sentinel preservation; independent finally cleanup on the unfixed parent.
Use controlled deadlines and readiness, not loaded performance assertions.

Related T-MVNF9MQ53O29 owns EPERM handling in the same criterionExit kill path;
coordinate that overlap without interpreting EPERM alone as proof of absence.
BF-MVP10W78JIET owns acceptance evidence interruption, not backlog lint.

## Reproduction and ownership hypothesis

Parent: 7c40cd3. Before any production edit,
`node --test --test-name-pattern='run-checks timeout contains ready detached' tests/backlog-lint.test.mjs`
failed (exit 1): lint reported TIMEOUT and ran NEXT, but the ready worker
survived (`48134 48125 48134 Ss`). The outer supervisor's finally cleanup
reaped all three recorded fixture processes before the red assertion surfaced;
the unrelated sentinel survived. The real CLI timeout callback runs after an
explicit readiness handshake, advanced with the test clock, not a speed claim.

Hypothesis: criterionExit's negative-PID SIGKILL (ops/backlog_cli.mjs:436)
addresses only the shell's group, while setsid descendants retain ownership
through ancestry in other groups. Killing the leader first loses the root
needed to discover them. Confirm by containing the live, identity-verified tree
before killing the leader and observing all owned processes end while the
sentinel survives. Refute if the survivor was unrelated, not ready, or already
gone at the deadline.

Ownership scope: live descendants of this direct child at interruption; no
claim over daemons orphaned earlier or unrelated groups. A changed parent
requires the inherited random owner token as well as birth identity.
T-MVNF9MQ53O29 retains permission-error diagnosis: EPERM alone is not absence.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then domains; all CLI searches used the assigned session):
- Project: what broke when backlog lint criterionExit killed timed out subprocess groups and detached descendants
- testing-and-verification: Prefer readiness handshakes and controlled deadline clocks over elapsed time assertions for subprocess timeout regressions
- code-design-and-refactoring: Prefer reusing a process containment primitive when its live descendant ownership contract matches the caller
- reliability-and-operations: Prefer identity verified individual descendant signals before killing the owner over unverified process group broadcasts on timeout
- PH470130A121B8BA1DE751-S1-DESCENDANT_CLEANUP_ON_TIMEOUT_CONVENTION: applied: the real lint regression checks every recorded live descendant after timeout.
- DDIA-09C-DST_SIMULATED_TIME_SPEEDUP: applied: advance lint's deadline only after the detached worker reports readiness.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: reuse terminateCheckTree in criterionExit without replacing the check runner or changing other runners.
- AAPM-S009-TIMEOUT_CANCELLATION_CLEANUP: applied: lint owns interruption cleanup; the test supervisor independently reaps the failed regression.

Agent decision (2026-10-26, yolo): reuse terminateCheckTree for lint interruption with an inherited random owner token, and stop broadcasting after the shell exits. Why: its live direct-child ancestry contract fits lint, while a reaped shell's group has no verified owner. Alternatives: keep negative-PID kills (rejected: the red regression proves detached descendants escape and completion can address an unverified group); introduce a new runner or platform containment service (rejected: unnecessary scope and duplicate ownership policy).

## Fix and validation

The hypothesis was confirmed: stopping and verifying the live descendant tree
before killing its ancestors contains both separate-session generations; the
unrelated sentinel remains alive. criterionExit now delegates to the existing
terminateCheckTree primitive with a fresh inherited owner token. It no longer
broadcasts to the shell's unverified group after the shell exits. Normal check
success, expected nonzero completion, strict warnings, shell launch failure,
timeout continuation and SIGINT/SIGTERM/SIGHUP behavior pass the lint tests.

Independent review found an initial process-census failure could skip even
direct-child cleanup. The named census-failure case reproduced this before the
fallback (exit 1, owned root `17004 16956 17004 Ss` survived). A finally block
now terminates the retained ChildProcess while preserving the inspection
exception. Unknown descendants are not guessed at when inspection fails;
the error remains visible. The fixture's separate supervisor reaps the whole
test tree even on this failure path. Shared primitive tests cover changed birth
identity and same-second PID reuse with changed parentage.

`node --test tests/backlog-lint.test.mjs`: 16 passed, 0 failed.
The first broader affected run found R16's copied-test fixture lacked the new
helper path; resolving it through the real linked ops directory fixes that
fixture without changing R16. Its focused rerun passed. The final affected
set is rerun before commit; suite-green remains pending final-head ci-ok.

Found work: BF-MVP6W1UH9KS7 — Verify ownership before acceptance completion cleanup signals process groups.
T-MVNF9MQ53O29 now depends on this task and records that its old negative-PID
injection and EPERM-as-absence premise must be revalidated against the new path.
No general runner or normal fixture ownership migration was attempted.

Lesson: none — the ownership invariant and failure cleanup are captured in tests.
