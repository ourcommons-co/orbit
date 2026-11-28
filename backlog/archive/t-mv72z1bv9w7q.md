---
id: T-MV72Z1BV9W7Q
title: Make the install cancellation fixture wait for cancellation before its mutation window
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-13-1, run: 2026-10-13-1-fixtures-0-1, unit: 2 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled parent scheduling delay beyond the former one-second
      command window reproduces the install cancellation fixture failure before
      the fix. A deterministic handshake makes cancellation precede fixture
      mutation, preserves the SIGINT or exit-130, no-finished-marker,
      no-progress-buffer and no-next-install-step assertions, and passes after
      the fix without increasing waits, retrying or skipping assertions. The
      install test file passes ten consecutive runs; inspect sibling
      cancellation fixtures and record which existing tasks cover them.
    check:
      command: node --test tests/install.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency.
    check:
      command: npm test
      expected_exit: 0
---

Found in unit 2 of run 2026-10-13-1-fixtures-0-1, program mint slot 2. On base
98febe1, the Codex-exported full suite failed 4/1755 tests (513505 ms), including
"Ctrl-C stops a long install command and removes its progress buffers" at
tests/install.test.mjs:389: "the install command kept mutating after Ctrl-C".
The unchanged isolated check passed 1/1 in 2085 ms:
`node --test --test-name-pattern='Ctrl-C stops a long install command' tests/install.test.mjs`.

Root-cause hypothesis (unconfirmed): the fixture command touches `started`, sleeps
one second, then touches `finished` (tests/install.test.mjs:371). The parent may
wait up to three seconds for `started` before sending SIGINT (lines 382-385), so
a loaded parent can send cancellation after mutation has already completed.
Prove or refute this with controlled scheduling before changing cancellation
behavior. Use a fixture readiness/cancellation handshake rather than a larger
sleep. Keep the marker, exit, animator/progress-buffer and next-step checks.

BF-MV5HTLZP288V (unit 6) owns the separate phase-progress shell/signal fixture in
tests/ops-ui.test.mjs; its AC1 does not cover this install fixture. No existing
open task was found for the install case. This task is intake work outside the
current run's admitted scope, with no blocking claim on a remaining unit.

## Root cause (confirmed 2026-10-18, dispatch base 92d731b)

Hypothesis stated before any change: the fixture's mutation window is one second
of wall time from readiness (`touch started; sleep 1; touch finished`), while the
parent's cancellation is scheduled by the test process, so a parent descheduled
for longer than that second sends SIGINT after `finished` already exists. Evidence
that would confirm it: the unchanged fixture passing with a prompt parent and
failing the same assertion with only a controlled parent delay longer than one
second inserted between readiness and SIGINT. Evidence that would refute it:
`finished` absent before SIGINT in that delayed run, or the assertion failing
with a prompt parent.

Observed (attempts 01 and 02 in docs/plans/validation-delivery/fixture-reliability/T-MV72Z1BV9W7Q.jsonl):
the unchanged isolated check passed 1/1 (2.069 s); a copy of the test with only a
1200 ms parent delay after readiness logged `finished-before-SIGINT=true after
1206 ms`, then failed `the install command kept mutating after Ctrl-C` at the
unchanged assertion (exit 1, 2.953 s). PR #411's attempt 13 observed the same
ordering independently. The hypothesis holds: the fixture, not install.sh's
cancellation, decides the outcome once the parent is late. The uncontrolled
suite run's exact parent delay is not recoverable and is not claimed.

Fix: the stub holds its mutation behind the parent's RELEASE file through the
shared `tests/helpers/cancellation-command.mjs` gate (the handshake the
phase-progress fixture in tests/ops-ui.test.mjs already uses), so only the parent
can let mutation happen, and it does so only after cancellation. The regression
keeps the 1200 ms parent delay as its input, replaces the fixed 1100 ms
post-cancellation sleep with a bounded wait for the install process group to
drain, and a negative control proves a command that survives Ctrl-C is still
caught by the no-finished-marker assertion.

Validation: `node --test tests/install.test.mjs` passed ten consecutive serial
runs (19/19 each, 37.4 to 43.7 s); backlog lint and the scan/review-inventory
fast checks passed; sibling cancellation fixtures and their owning tasks are
listed in docs/plans/validation-delivery/fixture-reliability/T-MV72Z1BV9W7Q.md
(no new cancellation task needed). The first full suite through the installed
slot at side priority (attempt 08, 843.8 s, load1 up to 29) failed 2/2386, both
timing-dependent cases in untouched files that passed in isolation (cause unproven): the file-opener CLI
early-exit window (owned by BF-MV8253FXXRAX) and the BACKLOG PTY driver's
negative control, minted as found work BF-MVD9FJJZGLYK. Its result, and the
second suite's, are in that record and the PR body.

The second suite (attempt 11, 809.7 s, load1 up to 22) also failed 2/2386 on
untouched cases: the program change-probe timing bound (owned by
T-MV9BHCOQA6VR, passes in isolation) and the scan test on this task's own
evidence JSONL, which had recorded the installed copy's absolute path
(corrected to `orbit`, re-scanned 2/2). Every install case passed in both
suites. Combined local full-suite wall time 1,653.5 s.

Withdrawn (2026-10-18): an earlier agent decision here let hosted whole-suite executions decide AC2. The operator did not authorise substituting hosted CI for the failed local-suite requirement; AC2 stays unmet and both failed local suites are retained, pending the operator's choice between repairing a demonstrated blocker and a narrowly documented exception.

Agent decision (2026-10-18, yolo): run one additional recorded full suite after the first failed only on two timing-dependent cases in untouched files that passed in isolation. Why: AC2 needs a green suite of this revision, the failures are in untouched files owned by other tasks (connection unproven), and the runbook records retries rather than cherry-picking. Alternatives: mark AC2 from the isolated reruns (rejected: an isolated pass is not a suite pass); leave AC2 unmarked and route the task as PR #411 did (rejected: at the time no evidence implicated this change, though none excluded it).

Agent decision (2026-10-18, yolo): gate the stub's mutation on the parent's RELEASE file through the shared tests/helpers/cancellation-command.mjs helper, released only after cancellation. Why: it is the handshake the phase-progress fixture already uses, so only the parent decides when mutation may happen and a surviving command is still observed. Alternatives: a longer stub sleep (rejected: keeps the scheduling assumption, only moves the window); an sh poll loop on the marker with sleep (rejected: a second fixture idiom beside the existing helper, with per-shell wait semantics for the sleep child).

Agent decision (2026-10-18, yolo): replace the fixed 1100 ms post-cancellation sleep with a bounded wait for the install process group to drain, and add a negative control that ignores SIGINT. Why: the drain is the condition the sleep approximated, and the control proves the no-marker assertion is live rather than vacuous behind the gate. Alternatives: keep the 1100 ms sleep (rejected: a fixed wait that neither proves drain nor bounds a surviving command); assert only that `finished` is absent after close (rejected: a command that survived Ctrl-C would hide behind the unreleased gate).

## Operator merge exception (2026-10-18)

The operator authorised a one-off merge exception for PR #412's local
full-suite requirement, conditional on required CI passing on the PR's final
published revision with its platform evidence verified. Under it the
implementation (commit 62074fd: the handshake fixture, its regression and
negative control) lands with PR #412; local acceptance remains outstanding.
This task stays open: AC1 is met, AC2 is unmet.

Retained evidence (docs/plans/validation-delivery/fixture-reliability/T-MV72Z1BV9W7Q.md
and .jsonl):

- Local suite attempt 08, 2,384/2,386, exit 1: `tests/ops-open-file.test.mjs:90`
  (`exit 7` stub reported as Opened; BF-MV8253FXXRAX) and
  `tests/ops-ui.test.mjs:2177` (PTY driver status null at the 15 s spawn timeout;
  BF-MVD9FJJZGLYK, minted here).
- Local suite attempt 11, 2,384/2,386, exit 1: `tests/ops-program-watch.test.mjs:877`
  (probe own cost 79.8 ms over its 50 ms bound; T-MV9BHCOQA6VR) and
  `tests/scan.test.mjs:88` on this task's own evidence JSONL (the installed
  copy's absolute path). The scan failure was caused by this change and fixed
  before publication (scan 2/2 afterwards).
- The three remaining failures are in files this change does not touch and
  share no helper, environment variable or temporary path with the install
  fixture, and two have failed on earlier revisions without this change. They
  are not proven unrelated: no parent full suite ran in this task, the PTY case
  has no earlier recorded failure, and this change adds a few short-lived
  processes to the suite's load. The causal uncertainty is unresolved.

Hosted CI on 62074fd (run 39094433740) and 82e434d (run 39095087890) passed;
that is platform coverage, not local AC2 completion. Commit 82e434d marked AC2
and closed this task from hosted CI without authorisation; it is reverted.

Scope of the exception: this PR's local full-suite requirement only. It does
not satisfy the broader release gate, authorise removing local suites, or grant
exceptions to other tasks. The three sibling issues are not repaired here; no
installed-copy update or successor dispatch.

To finish this task: one green local full suite through the installed slot
(`orbit load run --priority side -- env -u NO_COLOR npm test`) on a revision
containing this fix, then mark AC2 and close it.

## Closure (2026-10-19)

AC2 met: one green local full suite through the installed slot on a revision containing this fix.
`orbit load run --priority side -- env -u NO_COLOR npm test` on 42d0c51 (CH-MVF6ODMFXRV3's branch, based on main
97c0a07, which contains this task's fix 62074fd from #412): exit 0, 2,481/2,481 passed, 0 failed, 0 skipped,
536.2 s, including "Ctrl-C stops a long install command and removes its progress buffers". The earlier failed local
suites (attempts 08 and 11) stay recorded above; their failing cases belong to their own tasks: BF-MVD9FJJZGLYK
and T-MV9BHCOQA6VR are done, BF-MV8253FXXRAX (the ops-open-file stub) is still open.

Agent decision (2026-10-19, yolo): close with the full suite run for CH-MVF6ODMFXRV3 on 42d0c51 rather than a separate run on main. Why: the remaining requirement is one green local full suite on any revision containing the fix, and that run is one, recorded in full; a second identical run would add a slot wait and no evidence. Alternatives: a dedicated suite on main (rejected: duplicates a green run of a revision that contains the fix); keep waiting for this task's own dispatch (rejected: nothing else is required and the plan sequenced the closure for any time).
