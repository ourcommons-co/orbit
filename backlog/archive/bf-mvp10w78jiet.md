---
id: BF-MVP10W78JIET
title: Contain detached descendants when acceptance checks time out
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
    text: A named regression interrupts a ready check whose child creates a separate process group or PTY session. It fails on the parent because the descendant survives, and passes after containment reliably ends owned descendants on timeout. Use real execCheck, a temporary HOME/repository and bounded readiness; never kill unrelated processes.
    check:
      command: node --test tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Timeout, launch failure and ordinary nonzero completion preserve their exit/signal/timed_out evidence; successful checks retain output and exit status. An unrelated sentinel process survives cleanup, and fixture cleanup itself reaps its test-owned processes even when assertions fail.
    check:
      command: node --test tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head passes ci-ok; record its run ID, head SHA and result in the PR body.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a177be-49cd-7370-910e-8b1a5a8d440b, usage: { input: 147714, cache_read: 6525824, output: 35214 } }
---

Found while diagnosing T-MVOUATGG0HE9. In discovery CI run 40274741375,
acceptance evidence killed three invocations of the UI checks at 120 seconds.
The following map and token-pane performance steps slowed substantially.

Confirmed in a disposable Linux/Node 22 container with two CPUs: real
`ops/acceptance_evidence.mjs` execCheck interrupted the ready
`PTY teardown: ops-ui reports its deadline` case at 1250 ms. Nine zsh workers
survived in a separate PGID/SID, with the leader reparented to PID 1. The original
200-task map check changed from 308 ms (exit 0) to 2116 ms (exit 1); killing only
the escaped group restored 224 ms (exit 0). The nine workers accrued 187 CPU
ticks during the failing invocation. The container was cleaned up and removed.

Hypothesis: execCheck's negative-PID SIGKILL reaches only its original process
group, while detached/PTY descendants escape and SIGKILL prevents t.after from
cleaning them. Confirm with a ready escaped descendant and process census;
refute if the apparent survivor belongs to an unrelated group. Scope:
ops/acceptance_evidence.mjs and its acceptance-evidence tests/owned subprocess
helpers. Preserve check results and avoid PID-reuse or unrelated-group kills.

Tests that prove it: smallest ready detached/PTY-child timeout, ordinary nonzero
exit, missing executable/launch failure, normal success, and an unrelated
sentinel that must remain alive. Tests must clean up their own descendants in
finally/t.after, including on the red parent. Do not introduce a loaded
wall-clock performance assertion into the functional suite.

Related: T-MVNF9M2SDENI owns normal test fixture process ownership and teardown;
this task owns the outer acceptance-check interruption that prevents those
callbacks. T-MVOUATGG0HE9 moves isolated budgets before test/audit producers,
but intentionally does not repair acceptance runner containment.

Agent decision (2026-10-26, yolo): mint interruption containment as a separate bugfix. Why: it is a reproduced process-lifetime defect beyond map measurement. Alternatives: fold it into the timing fix (rejected: broader ownership and cleanup risk); rely solely on test t.after callbacks (rejected: SIGKILL prevents those callbacks from running).

## Reproduction and root cause

Before changing production code, on parent d21f8f9d5a8eb5a70dd1bb02955149dea09940fe:
`node --test --test-name-pattern='execCheck timeout contains' tests/acceptance-evidence.test.mjs`
failed with `owned detached descendant survived: 45837 1 45837 Ss`.
The readiness census established that worker PID/PGID 45837 was a child of the
check in a different process group before interruption. After interruption its
PPID was 1. The outer fixture reaper removed it even on this red assertion.

Root-cause hypothesis (confirmed before the fix): the negative-PID SIGKILL at
ops/acceptance_evidence.mjs:225 kills only the original group; a setsid child
escapes, and killing its parent destroys the ancestry needed for cleanup.
Confirmation: the ready, owned separate-group worker remains running after the
real execCheck reports SIGKILL/timed_out. Refutation would be a worker already
absent, or a census showing that the survivor was unrelated to the check.

## Implementation plan

- [x] Reproduce with a ready detached child, real execCheck and an independent reaper.
- [x] Add bounded timeout-only tree cleanup in ops/acceptance_evidence.mjs: stop
  parents before discovering children, verify PID/start identity before individual
  signals, kill children before parents, and retain the existing result contract.
- [x] Cover success/output, ordinary failure, signal exit, missing command and
  shell launch failure; verify an unrelated sentinel and failed-test teardown.
- [x] Run affected/criterion checks, record siblings as found work, and close
  conditionally on final-head CI through the authorized pull request.

Agent decision (2026-10-26, yolo): contain the live descendant tree at the timeout before destroying ancestry. Why: detached workers retain parent links until the outer runner kills them, and individual identity-checked signals avoid unrelated groups. Alternatives: rely on process-group SIGKILL (rejected: the red regression proves it misses setsid children); add a platform-specific cgroup/subreaper runtime dependency (rejected: unnecessary for this reproduced tree and not portable to macOS).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then routed domains; every CLI search used the assigned session):
- Project: what broke when acceptance evidence killed timed out subprocess groups and detached descendants
- testing-and-verification: Prefer readiness handshakes and process census over elapsed-time assertions when testing subprocess timeout cleanup
- code-design-and-refactoring: Prefer a small owned process cleanup helper over changing result semantics when fixing timeout containment
- reliability-and-operations: Prefer freezing and identifying owned descendants before killing their parents when process groups can escape timeout cleanup
- PH9BF2721FC70ADB98318E-S1-PTY_TEARDOWN_EPERM_PID_REUSE: applied: timeout cleanup rechecks UID/birth/parent and uses an inherited random owner token before following reparented records; same-second replacement regression preserves the unrelated process.
- DDIA-09C-DST_SIMULATED_TIME_SPEEDUP: applied: the regression advances only execCheck's timeout after real bounded readiness; no performance assertion.
- TF-32-EXTRACT_COHESIVE_SUBELEMENT: applied: terminateCheckTree isolates process ownership and cleanup from execCheck's evidence formatting.
- AAPM-S009-TIMEOUT_CANCELLATION_CLEANUP: applied: the outer runner owns interruption cleanup, independent of callbacks killed inside the check.

## Fix and validation

At interruption, capture the complete observed descendant tree, then stop its
members before discovering further children and kill in reverse ancestry order.
Recheck each individual process before signalling; do not broadcast to detached
groups. Retain observed ownership if an intermediate exits, but require the
inherited random check-owner token to corroborate a changed PPID because ps
start times have only second precision. Per-PID inspection is independent from
the full census, so a failed census cannot skip cleanup of stopped known children.
Wait until the recorded live processes have ended; preserve inspection errors
in timeout evidence instead of guessing ownership. This covers the live tree
at interruption; already orphaned daemons and env-clearing orphans are not claimed.

The final named regression was rerun with the original parent implementation:
exit 1, `owned detached descendant survived: 76085 1 76085 Ss`; its independent
reaper cleaned the failed run. Fixed-code checks cover timeout, success output,
ordinary failure, signal exit, missing command, missing sh, PID reuse (including
same-second birth collisions), intermediate exit, census failure after SIGSTOP,
and deliberate assertion failure in the fixture driver.

Sibling: BF-MVP4EYM29KK5 — Contain detached descendants in backlog lint criterion timeouts.
Normal fixture ownership remains T-MVNF9M2SDENI's scope.

Lesson: none — the ownership invariant is captured by regressions.

Local AC1/AC2: `node --test tests/acceptance-evidence.test.mjs` passed all 21 tests on macOS/Node 26 and in a disposable two-CPU Linux/Node 22.23.3 container. Independent review: no remaining findings after reparenting and fixture teardown regressions. AC3 remains unset locally; closure is proposed conditional on final-head ci-ok and merge.
