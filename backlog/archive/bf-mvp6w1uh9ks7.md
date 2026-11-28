---
id: BF-MVP6W1UH9KS7
title: Verify ownership before acceptance completion cleanup signals process groups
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
    text: A named execCheck normal-completion regression demonstrates that an exited shell's PID alone cannot authorize a group signal. The regression fails on the parent and passes with no signals to an unrelated or recycled process group; an independently owned sentinel survives and fixture cleanup reaps owned children on red and green runs.
    check:
      command: node --test tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Success output, ordinary nonzero completion, shell launch failure and timeout evidence remain unchanged. The ready detached-child timeout, reparenting and PID-reuse regressions still pass, and inspection or permission failures are not silently treated as proof of absence.
    check:
      command: node --test tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head passes ci-ok with run ID, head SHA and result recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17a15-fe6a-7f61-8ec7-118cf0b51822, usage: { input: 88179, cache_read: 2201344, output: 9948 } }
---

Found during BF-MVP4EYM29KK5's sibling search. In ops/acceptance_evidence.mjs,
execCheck's exit handler still calls process.kill(-child.pid, 'SIGKILL') on
non-timeout completion (line 323 at 7c40cd3). The shell has already been
reaped, so its numeric PID alone does not prove current process-group ownership.
BF-MVP10W78JIET hardened interruption, not this normal-completion branch.
The analogous lint broadcast is removed by BF-MVP4EYM29KK5; acceptance is
outside that task's scope. No real unrelated process was deliberately signalled
to reproduce this finding.

Scope: execCheck completion cleanup and its owned regression fixtures. First
reproduce through real execCheck with a controlled OS signal boundary; do not
kill an actual unrelated process to prove PID reuse. State the ownership
hypothesis and consult the routed design map before the fix. Preserve existing
result evidence and explicitly establish which still-live processes, if any,
normal completion may claim. Do not expand into all runners or the general
test-fixture ownership migration (T-MVNF9M2SDENI).

Tests that prove it: a named regression demonstrating the unverified completion
broadcast on the parent; ordinary nonzero and launch-failure evidence; existing
detached timeout/PID-reuse coverage; an unrelated sentinel; independent finally
cleanup. Use controlled completion/readiness rather than scheduling or elapsed
performance assertions.

Agent decision (2026-10-26, yolo): mint the acceptance normal-completion broadcast as separate found work. Why: the same unverified group-addressing pattern remains in a caller outside lint's assigned scope. Alternatives: change acceptance in BF-MVP4EYM29KK5 (rejected: expands the task beyond criterionExit); omit the finding (rejected: leaves the concrete sibling without a tracked owner).

## Reproduction and ownership hypothesis

Parent: a7b87be3fd0e5708d2c89f73578aca6c89ef80f2. Before any production edit,
`node --test --test-name-pattern='execCheck normal completion cannot authorize' tests/acceptance-evidence.test.mjs`
failed (exit 1): real execCheck requested `[-10328, 'SIGKILL']` after shell
completion, where the expected signal list was empty. The controlled OS
boundary withheld the signal and returned EPERM; the exit handler silently
ignored it. The fixture proved the shell was reaped, a ready orphan remained
in its group, and the separately owned sentinel survived. Its outer supervisor
reaped the recorded fixture processes before surfacing the red assertion.

Hypothesis: ops/acceptance_evidence.mjs:323 treats the exited direct child's
numeric PID as continuing authority over a process group. At normal completion
execCheck retains no observed live descendant identities, so it can claim no
still-live processes. The inherited owner token alone is not a captured tree.
Removing this unverified broadcast should preserve the shell result while
issuing no completion signals, including to a recycled group address. Refute
if the failing call comes from timeout cleanup, or normal completion actually
retains verified live descendant ownership. Timeout containment remains the
separate live-tree contract; fixture teardown belongs to the outer supervisor.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first; CLI session 10ad2ed7-ab67-4067-b363-14990a9563c0, hybrid and rerank):
- Project: what broke when acceptance execCheck normal completion signalled exited shell process groups
- testing-and-verification: Prefer controlled signal boundaries and readiness handshakes over real PID reuse when testing process completion ownership
- code-design-and-refactoring: Prefer removing an unverified completion signal over adding a new process ownership mechanism when the runner retains no live descendant identities
- reliability-and-operations: Prefer verified live process identity over an exited shell PID before authorizing cleanup signals
- PH06B98B93626F0381EAB7-S1-MACOS_EPERM_ON_EXITING_GROUP: applied: the regression injects EPERM at the group-signal boundary without treating it as evidence of absence; remove the unowned broadcast instead of swallowing errors.
- SEAG-13B-PREFER_REAL_IMPLEMENTATIONS: applied: real execCheck, shell and worker; only destructive signal delivery is intercepted to avoid harming a reused group.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: remove the one normal-completion broadcast while keeping existing timeout containment and evidence.
- PP-04-CLEANUP_WITH_EXCEPTIONS_CORRECTLY: applied: the independent fixture supervisor retains finally kill/wait on success and assertion failure; verify its reaped receipt before reporting the regression result.

Agent decision (2026-10-27, yolo): issue no cleanup signals on normal completion because execCheck has no retained live descendant ownership then. Why: the parent-red regression proves it broadcasts using only the reaped shell PID. Alternatives: discover descendants after shell exit (rejected: ancestry is already lost and no prior identities were retained); add continuous ownership tracking or platform containment (rejected: a new lifecycle mechanism is beyond the narrow completion fix).

## Fix and validation

The hypothesis was confirmed: removing the exit handler's negative-PID signal
makes the same real execCheck regression pass without any completion signals.
Normal completion claims no live processes; the orphaned worker stays alive
until its independently owned supervisor verifies and reaps it. No unrelated
or actually recycled process group is deliberately signalled in the test.
The supervisor checks the sentinel separately and writes its reap receipt in
finally on both red and green runs. Existing timeout containment is unchanged.

`node --test tests/acceptance-evidence.test.mjs`: 24 passed, 0 failed. This
includes success output, exit 7, signal exit, missing command, shell launch
failure, ready detached timeout, reparenting, both PID-reuse cases, failed
census and explicit inspection/signal EPERM failure cases. Independent review
reported no findings and passed its 11 focused cases. AC1 and AC2 are marked;
AC3 remains pending final-head ci-ok, recorded in the PR without an evidence
commit. Closure is proposed conditional on that CI evidence and merge.
The affected-test set passed 148 tests with no failures; backlog lint and
`git diff --check` also passed. No full suite was run locally.

Sibling search: backlog lint's completion path was already corrected by
BF-MVP4EYM29KK5. Other live timeout/cancel runners were not changed. The concrete
post-exit group broadcasts in design-map distillation and resident exit cleanup
are tracked as found work BF-MVPRL0IMCCQM — Verify design-map subprocess
ownership before completion cleanup. No general fixture migration was attempted.

Lesson: none — the violated ownership invariant is captured in the regression.
