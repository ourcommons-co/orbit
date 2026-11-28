---
id: BF-MV3SC904FAPG
title: A DONE plan task blocks a program lane start instead of dropping
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With a lane whose remaining units include a task the backlog records as DONE (not routed) and the run pre-flight lists under drop, `checkProgramClaims` (chain/program-claims.mjs) returns null and the start goes on with --yes-drops leaving that unit out; a task that is IN_PROGRESS, routed, held by an open PR or dispatched in a worktree still refuses as before."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Seen 2026-10-11 starting program 2026-10-11-3: its `tooling` plan's unit 2 task EN-MV3G8QA2MB3H had landed through
program 2026-10-11-2's last unit (#170) while the new program was being planned, exactly as
batches/2026-10-11-3/PROGRAM.md says ("if it lands first, this program's unit 2 of `tooling` drops at fire time").
`orbit chain start ... --yes-drops --program 2026-10-11-3` ran the pre-flight, which listed the unit under DROP as
expected, then refused: `not started: plan-invalid: program task claims: EN-MV3G8QA2MB3H: backlog status DONE`.
The program logged `start-refused` and `next` turned into a `run-fault` re-plan, for a task nobody holds.

`checkProgramClaims` treats every status but TODO as a claim. A DONE task is the opposite of claimed: it is
finished, and the pre-flight already drops its unit. The check should let such a task through and leave the real
claims (IN_PROGRESS, routed, an open PR, a worktree, a live batch) as they are.
