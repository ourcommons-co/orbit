---
id: NF-MVG4OFU8MLYQ
title: verify-intake can confirm a blocks claim on a suite-green criterion
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: agent, program: 2026-10-20-1, run: 2026-10-20-1-fixtures-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit chain program verify-intake` confirms a found task whose `blocks` claim names a target's suite-green AC (check `npm test`) with file:line evidence in a test file, when that named test fails at the referenced line, without running the whole suite inside the two-minute limit; and it still rejects the claim when the named test passes, when the line is outside a test, and when the run times out. A test drives `verifyProgramIntake` (chain/program-intake.mjs) over a fixture program and backlog for each case, and fails on the current code, which rejects every such claim as `evidence command unavailable or incomplete`."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md's 'Verified blockers and critical intake' says how a claim on a suite-green criterion is checked (which command runs for file:line evidence in a test file, and its limit), and nothing it says about the two-minute limit is now wrong."
    check:
      command: grep -n -i 'suite-green' docs/PROGRAM.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-program-runtime-0-1, unit: 5, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 643, cycle_minutes: 30, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

`checkBlockingEvidence` (chain/program-intake.mjs:27) runs the target AC's own check with a 120 s timeout and, at
line 50, rejects a killed or timed-out run as `evidence command unavailable or incomplete`. A suite-green AC's check
is `npm test`, about ten minutes on Orbit, so a `blocks` claim against it is always rejected, whatever the evidence.
That is the commonest claim a fixture flake makes: at program 2026-10-20-1's boundary after unit 2 (run
2026-10-20-1-fixtures-0-1), T-MVG44YQFNNVZ (evidence tests/handoff.test.mjs:98) and T-MVG44YUNBBCO (evidence
tests/ops-codex.test.mjs:142) both claim T-MV46V1SL0M3S AC2 (`npm test`), and the boundary could only skip the unit.

Design note for the unit: the spec forbids discovery text supplying a shell command, so derive the narrower command
from the evidence path itself (for a file:line under tests/, the test runner on that file, optionally scoped to the
test enclosing the line), and keep a target's own check for every other AC. A flaky test may pass on the rerun: say
in the docs what a pass then means (the claim is rejected, as today) and do not add retries. The existing verify-intake
tests are in tests/program.test.mjs; extend them there.

Found by program 2026-10-20-1 at the boundary after run 2026-10-20-1-fixtures-0-1 ended in unit 2; minted through
program mint slot 6.

Agent decision (2026-10-20, yolo): typed NF with kind feature, 2 points. Why: the verifier works as docs/PROGRAM.md describes, so this is a new capability (a bounded check for suite-green claims), not a defect. Alternatives: bugfix (rejected: no documented behaviour is wrong); raising the timeout to the suite's length (rejected: a boundary would block for ten minutes per claim and still race the flake).

Agent decision (2026-10-23, yolo): run the cited Node test file for tagged suite-green evidence and match structured failure locations, keeping the two-minute bound and rejecting passing reruns. Why: this proves the cited failure without parsing JavaScript or accepting commands from discovery text. Alternatives: raise the full-suite timeout (rejected: slow boundary checks still race flakes); parse source and run a test-name filter (rejected: adds a parser and ambiguity for dynamic or duplicate test names).
