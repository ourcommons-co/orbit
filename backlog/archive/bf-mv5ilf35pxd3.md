---
id: BF-MV5ILF35PXD3
title: Let a test-failure retry start while the unit's own pull request is open
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-program-yolo-0-2, unit: 4 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "chain/program-claims.mjs does not refuse a program start whose first unit's task is held only by an open
      pull request from that unit's own plan branch (the plan's `workspace.branch` with the unit's number, for
      example feat/p3-program-yolo-unit-4). The playbook's `test-failure` retry (docs/PROGRAM.md section 10: a
      fresh agent from `first_unit`, the pull request left open) then starts and resumes that pull request. An
      open pull request from any other branch, or one holding a task of a later unit, still refuses as now. A test
      in tests/program.test.mjs (or the file that covers program claims) gives both cases with a stubbed PR list;
      the own-branch case fails on the code before the fix."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-15-1-pipeline-0-1, unit: 2, model: gpt-6.1-sol, pr: 367, cycle_minutes: 39, ci_attempts: 1, first_pass: true }
---

Found by program 2026-10-11-3's boundary; minted under mint slot 19.

Run 2026-10-11-3-program-yolo-0-1 ended with `test-failure` at unit 4: PR #232 (EN-MV3G8OWFKNEZ) failed CI twice on
known flaky fixtures and was left open, as the playbook says. `program next` answered `retry`, then `start` from unit 4,
and `orbit chain start --program` refused with `plan-invalid: program task claims: EN-MV3G8OWFKNEZ: open PR #232`.
The open-PR claim in chain/program-claims.mjs counts the unit's own pull request as another holder, so a
`test-failure` retry can never start; `next` then asks for a run-fault re-plan. The boundary instead merged #232 once
a third CI run passed, closed the task and retried from the dropped unit.

Implementation investigation (2026-10-15): the paginated PR loop in `chain/program-claims.mjs` rejects every
extracted in-scope task without comparing the PR head to the first unit's plan branch. Hypothesis: excluding
only first-unit tasks on that exact branch will admit the retry while retaining other claim checks. Confirming
check: `node --test --test-name-pattern='BF-MV5ILF35PXD3' tests/program.test.mjs`. Before the fix, its unit-4
own-branch case failed with `plan-invalid: program task claims: BF-000000000001: open PR #42`; the additional
holder and malformed-later-record cases also failed because that own PR was rejected first.

The focused regression and existing claim/query-failure checks now pass (16 tests). The filter exempts only
first-unit task IDs when the PR head equals the snapshotted plan's expanded first-unit branch, and continues
through the remaining pages. Other branches, later-unit and mixed claims, adapter holds, missing branch
ownership and malformed records are covered. Caller/nearby-code search found no sibling requiring a change:
`startMemberRun` supplies the eligible first unit and recorded workspace; pre-flight adapter and worktree holds
remain authoritative. The independent read-only review reported no findings. Lesson: none; the invariant is
covered by the regression and documented in `docs/PROGRAM.md`.

Verification: the full program test file passed 279/279; `npm test` passed 2130/2130. The plan's
scan/review-inventory checks passed 3/3 and backlog lint passed for all 304 task files. Both required kind tags
are covered by the existing criteria; no acceptance criterion was changed.
