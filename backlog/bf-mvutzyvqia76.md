---
id: BF-MVUTZYVQIA76
title: Preserve the LOAD missing-acknowledgement diagnostic under delayed scheduling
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
spec:
  inputs:
    - { kind: path, ref: tests/ops-ui.test.mjs }
    - { kind: path, ref: tests/helpers/sibling-producer-fixture.mjs }
    - { kind: path, ref: tests/helpers/sibling-producer-pty.py }
  outputs:
    - { kind: path, ref: tests/ops-ui.test.mjs, ac: [AC1] }
  effects:
    writes:
      - tests/ops-ui.test.mjs
      - backlog/bf-mvutzyvqia76.md
  capabilities: { required: [node-tests, shell-zsh], tier_hint: standard }
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled delayed LOAD reload reproduces the publication deadline masking the missing pending-key acknowledgement on the parent. After the fixture fix the existing and delayed negatives report the exact reload-key filename, never publish a pending generation or salvage, and retain owned-session cleanup. An absent expected error must fail. Keep production code and timeout values unchanged.
    check:
      command: "grep -q 'remaining producer: LOAD delayed missing acknowledgement reports its filename' tests/ops-ui.test.mjs && node --test --test-name-pattern='remaining producer: LOAD (delayed missing acknowledgement|missing pending-key acknowledgement|pending salvage)' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ed8-5f6d-70b2-93b5-6087e5441af0, usage: { input: 57990, cache_read: 965760, output: 5813 }, context_pct: 15.2 }
---

## Review note (2026-11-27, checked at the head after #1584)

One addition: the spec block had no capabilities. It now names `node-tests` and `shell-zsh` (its test is in
tests/ops-ui.test.mjs, which drives the zsh menu) with a standard tier hint, for a low, ordinary task.

Its check greps for its named test and runs it by name; it fails today, as it should.

Found by BF-MVUK8V4X48LA's sibling search. `remainingRefreshPicker` in
tests/ops-ui.test.mjs starts a five-second acknowledgement wait at reload
startup, then reads `reload-ack-error` only after synchronous siblingPicker
returns. The shared PTY publication deadline begins at the preceding visible
LOAD_GENERATION_0. This is the same competing-wait structure reproduced for
worktrees, but LOAD has not been reproduced red locally or in CI: retain the
operator's DEFERRED cutoff until there is CI-red evidence.

The existing `remaining producer: LOAD missing pending-key acknowledgement fails
without publication or salvage` test expects `reload-key-0-sent`. Its introducer
BF-MVU7K3OASDD2 is archived (#971, 21b82edb); backlog, archive and git-log searches
found no open owner for diagnostic masking. BF-MVUK8V4X48LA changes only the
worktree opt-in to the shared driver's expected-error phase; inspect that seam
before adding another. No dependency is needed and no production fault is claimed.

## How

Follow the bugfix template: add and run the named delayed regression against
the unchanged parent, record which deadline fires and whether the actual error
file exists, state one root-cause hypothesis with confirming/refuting evidence,
then consult routed design domains before the smallest fixture-only fix. Record
the confirmed cause, search siblings without expanding scope, and use final-head
ci-ok for suite-green. Do not widen timeouts or synthesize the expected diagnostic.

## Tests that prove it

- Add `remaining producer: LOAD delayed missing acknowledgement reports its filename`
  next to the existing missing pending-key case. Control reload scheduling so its
  acknowledgement wait starts late in the publication phase; reproduce the lost
  filename before fixing it. Preserve the exact filename and pending-input order.
- Suppress the producer's error publication: the fixture must fail boundedly,
  without inventing the missing acknowledgement or reporting success.
- Preserve no reload completion or salvage on expiry, owned-process cleanup,
  and the successful/delayed pending-salvage ordering cases.

Agent decision (2026-10-30, yolo): return this cutoff-deferred row to TODO for the overnight lanes. Why: the main Codex queue is empty and the operator asked to clear as much backlog as possible overnight; the cutoff existed to keep siblings from crowding out priority work, which is now done. Alternatives: leave it DEFERRED (rejected: lanes would idle overnight); un-defer every DEFERRED row including CH-MV9F0FMXJBYP (rejected: that row was deferred on 2026-10-15 for its own reason, not the cutoff).

## Verified spec scope (2026-11-16)

The proposed fixture-only repair is in remainingRefreshPicker and its LOAD cases in tests/ops-ui.test.mjs. tests/helpers/sibling-producer-fixture.mjs already forwards expectedError, and tests/helpers/sibling-producer-pty.py already implements the bounded expected-error phase; reuse that seam. Production LOAD and the shared driver are not writes.

The task file itself is included for criterion marks and closure. Any implementation that needs other writes must
update this characterization from code evidence before using the expanded scope.

## Reproduction and root-cause hypothesis (2026-12-01)

Parent: `1e1dde574e83f9cc937e63a4e64ddbc2807558e1`. With only the regression and controlled reload-start delay added, ran `node --test --test-name-pattern='remaining producer: LOAD delayed missing acknowledgement' tests/ops-ui.test.mjs`: FAIL (1 test, approximately 11 seconds). The driver reported `PTY deadline awaiting action readiness 'LOAD_ACTION_READY_1' after 'LOAD_GENERATION_1'`; only LOAD_GENERATION_0 and input-0 were observed. `reload-ack-error` did not exist at driver exit. The pending key was sent, but its acknowledgement was deliberately withheld.

Hypothesis before the fix: remainingRefreshPicker omits expectedError when calling siblingPicker (tests/ops-ui.test.mjs, around line 4138), so the publication budget started at LOAD_GENERATION_0 expires before the five-second wait started at the deliberately late reload. The driver kills the owned session before its producer can write reload-ack-error. Confirm by opting this negative into the existing reload-started/error-file phase and observing the exact producer-written reload-key-0-sent diagnostic; refute if the error file is already present on the parent or the phase cannot observe it without changing deadlines.

Consultation: docs/DESIGN-MAP.md says routed design domains and their engine are retired; inspected the current worktree fixture's expectedError opt-in and shared driver's one-time error phase (tests/helpers/sibling-producer-pty.py:74-90). No production or shared-driver changes are needed.

Agent decision (2026-12-01, yolo): reuse the existing expected-error phase for LOAD missing-acknowledgement fixtures and delay only reload startup in the regression. Why: this preserves producer-owned diagnostics and bounded waits using the worktree sibling's established pattern. Alternatives: widen the publication timeout (rejected: prohibited and masks competing deadlines); manufacture the filename in the parent catch (rejected: could falsely pass when producer error publication is absent).

## Confirmed cause and verification

The hypothesis is confirmed: the unchanged fixture died at its publication deadline without reload-ack-error; after forwarding expectedError, the shared driver records awaiting-expected-error at reload-started and expected-error-observed after the real error file appears. The delayed producer reports exactly `missing acknowledgement: <fixture>/reload-key-0-sent`. The five-second acknowledgement and ten-second driver deadlines are unchanged. The opt-in is restricted to missingAcknowledgement fixtures, preserving successful and cancellation paths.

The AC1 check passes all three negatives (existing missing acknowledgement, controlled delayed diagnostic, suppressed error publication). The suppressed file fails with `PTY deadline awaiting expected error file`, with no fabricated acknowledgement, pending publication, salvage or second input. Both new cases verify owned producer cleanup and fixture removal. Deliberate scheduling is a fault injection, not readiness coordination.

Sibling search: searched ackError, missing acknowledgement and expectedError across tests/helpers and tests/ops-ui.test.mjs. The worktree fixture already opts into the same phase; LOAD/TOKENS share remainingRefreshPicker, now covered by the fix. No new outside-scope work was found. docs/DESIGN-MAP.md records retirement of routed design-domain consultation; the current implementation seams were inspected directly.

Closure is proposed conditional on final-head ci-ok and merge. AC2 remains unmarked locally and its npm test command is unchanged; the required CI run supplies suite-green evidence. The durable lesson is preserved by the delayed regression and absent-error control; no separate skill or production documentation change is needed.
