---
id: BF-MV8R7PVW9E7U
title: Isolate malformed Einstein runs so healthy proposals remain readable and qualifiable
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: agent, via: einstein, note: "~/orbit-dev-ideas/einstein/2026-10-15-verification-gaps-bfe7b606/PROPOSALS.md", run: "2026-10-15-verification-gaps-bfe7b606" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: >-
      With one valid run and one malformed PROPOSALS.md beside it, readEinsteinSnapshot returns
      the healthy run's proposals and an explicit invalid-run record with its directory identity,
      note path and parse reason; countOpenProposals returns the healthy unqualified count plus one.
      Named regressions in tests/ops-einstein.test.mjs cover invalid YAML, incomplete records and a
      metadata run name that disagrees with its directory, and do not depend on directory order.
      Reproduce the mixed-pool failure against the pre-fix code and record its command and failure
      before fixing it; show the same regression passes afterwards. Keep parseProposals strict.
    check:
      command: node --test tests/ops-einstein.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: >-
      Pure view and rendering tests show a prominent INVALID entry naming each malformed run and
      its reason, alongside healthy proposals. Distinguish the invalid-run count from the known
      open-proposal count; invalid runs contribute neither fabricated proposals nor graduation-rate
      observations. runRows and the rows CLI still list healthy runs for Qualify and exclude invalid
      runs from normal qualification. Preview and rows CLI succeed on a mixed pool. Sanitize error
      text using the view's existing terminal-control handling. Digest fixtures before and after
      reads to prove neither notes nor host state are modified or renamed.
    check:
      command: node --test tests/ops-einstein.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: >-
      countOpenProposals counts each invalid run as exactly one backpressure item, in addition to
      healthy proposals not qualified, parked or rejected in host state. Malformed note verdicts
      cannot suppress that item. With a due schedule, eligible headroom and a stub investigator,
      mixed-pool scheduling below maxOpenProposals proceeds; at the limit it records a backpressure
      skip, not a parse failure. Test both thresholds in tests/einstein-schedule.test.mjs and make
      the skip reason describe items accurately when invalid runs contribute. A directory without
      PROPOSALS.md remains ignored. Once a malformed note is repaired in the fixture, the next read
      automatically uses its real unqualified count instead of the one-item placeholder.
    check:
      command: node --test tests/ops-einstein.test.mjs tests/einstein-schedule.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: regression-test
    text: >-
      Failure isolation is limited to note content validation and note/directory run-name mismatch.
      Existing path-containment failures, corrupt host qualifications or verdicts, corrupt run
      ledger, and filesystem read errors still fail visibly rather than being swallowed as ordinary
      invalid notes. Preserve the escaping-symlink test and add targeted corrupt-host-state cases
      for the readers. Keep parseProposals rejection coverage and the qualification authority
      checks: no invalid run qualifies itself, and the host still validates graduated task provenance.
    check:
      command: node --test tests/ops-einstein.test.mjs tests/einstein-schedule.test.mjs tests/einstein-brief.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    text: >-
      docs/EINSTEIN.md documents invalid-run visibility, retained evidence, automatic re-reading
      after repair, and the exact one-item scheduling policy, explicitly noting that it is not a
      bound on the unknown proposal count. docs/OPS-MENU.md's EINSTEIN section describes INVALID
      entries and healthy-run qualification, and its test list names tests/ops-einstein.test.mjs.
    check:
      command: "rg -q 'INVALID' docs/OPS-MENU.md && rg -q 'ops-einstein.test.mjs' docs/OPS-MENU.md && rg -q 'one backpressure item' docs/EINSTEIN.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes; run zsh -n on any zsh files changed by the implementation.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 7, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 607, cycle_minutes: 21, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Einstein proposal P2: one failed run's malformed note stops the entire pool. At c100dd2,
ops/einstein_pool.mjs:60-74 and ops/einstein_view.mjs:15-22 parse each run without isolating content
errors. Qualify obtains its picker rows from that view and returns on failure (ops/einstein.zsh:48).
Due scheduled runs call countOpenProposals at ops/einstein.mjs:131, so the same content error stops
preflight. Schedules already off or not yet due skip before reaching that check.

Read-only qualification probe reused the investigator's malformed unknown-solution fixture and got
"P1 has no solutions or investigation verdict" from countOpenProposals. Both relevant source files
matched the snapshot. No live UI or mixed-pool test ran during qualification; AC1 must supply the
discriminating mixed-pool regression. The investigator reports one roughly 14-minute historical
window, with scheduling off: no actual missed scheduled run has been demonstrated. Confidence in
the mechanism is high; measured operational impact is limited.

Root-cause hypothesis: the readers conflate a single note's validation failure with failure to read
the pool. Confirm if a mixed good/bad fixture fails before the fix and retains healthy rows after
isolating note validation. Refute if the parent already isolates malformed notes; investigate again
instead of weakening tests. tests/ops-einstein.test.mjs:73-80 currently combines two assertions:
malformed content throws, and an escaping symlink throws. Deliberately revise the first expectation
while preserving the second. The parser's strictness protects individual records; it does not
require healthy runs to disappear when another record fails.

Operator decision (2026-10-15): Graduate P2 as the 2-point isolation fix: keep healthy proposals readable and qualifiable, prominently show each invalid run and its reason, retain its evidence, and count each invalid run as one backpressure item.

This scheduling count is an explicit policy approximation, not an upper bound on the number of
proposals in an unreadable note. At the configured threshold, scheduling still skips. Failed notes
remain at their original paths and recover on a later read after repair; there is no quarantine,
automatic content rewrite, invented proposal, qualification bypass or new repair UI.

Expected surfaces: ops/einstein_pool.mjs, ops/einstein_view.mjs, the scheduling reason in
ops/einstein.mjs if needed, tests/ops-einstein.test.mjs, tests/einstein-schedule.test.mjs, and the two
operator docs. Use a shared per-note read result if it keeps the readers consistent; internal result
shape is an implementation detail. Put containment and filesystem reads outside any content-error
catch, and keep host state failures visible. Pure view functions should retain their existing
valid-input behavior. Fixtures use temporary HOME/state and stub agents, never live scheduling.

Related DONE tasks: NF-MV3GIZXE2PNQ (runner/parser), NF-MV3GJ01WXBJB (view/qualification),
NF-MV3GJ06DWUC9 (scheduled backpressure). No recorded decision in them requires pool-wide failure.
P1's BF-MV8R40LVBSF8 addresses brief/parser agreement independently; neither task depends on the other.
Follow templates/kinds/bugfix.md: reproduce first, confirm the cause, record red/green results,
search nearby readers for siblings without expanding scope, and run the full suite.

Prior art: https://learn.microsoft.com/en-gb/azure/architecture/patterns/bulkhead explains isolating
faults so unrelated components keep functioning. Applying that principle per run is a design
inference; it introduces no cloud service or dependency.


Implementation evidence (unit 7, 2026-10-23): The mixed-pool regression command
`node --test --test-name-pattern='mixed pool|mixed-pool|pure view distinguishes|invalid notes count' tests/ops-einstein.test.mjs tests/einstein-schedule.test.mjs`
failed on base 16298fd before runtime changes. Invalid YAML, incomplete records and run-name mismatch
all aborted readEinsteinSnapshot in its per-directory parse, confirming the hypothesis above; due
mixed-pool schedules recorded failed rather than proceeding below the threshold or skipping at it.
The shared reader now catches only parsing and run-name validation, with filesystem reads and
containment outside the catch. Both projections use it; the strict parser and host qualification
validator retain their authority. Nearby parse callers in the runner and qualification importer
validate one chosen note and correctly stay strict; no additional sibling was found.

Green evidence: `node --test tests/ops-einstein.test.mjs` passes 38 tests;
`node --test tests/ops-einstein.test.mjs tests/einstein-schedule.test.mjs tests/einstein-brief.test.mjs`
passes all 73 tests, including the 16 formerly failing cases. Filesystem/containment refusals,
corrupt host state, repair, read-only digests, and healthy qualification beside an invalid run are
covered. AC5's original rg checks pass. AC6 is pending final-head ci-ok; no local full suite ran.
