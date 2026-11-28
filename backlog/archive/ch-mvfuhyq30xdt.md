---
id: CH-MVFUHYQ30XDT
title: Split tests/program.test.mjs so no one file sets the shard balance
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "tests/program.test.mjs's tests move into two or three files by their existing groups, with no test added, removed or changed: the union of test names before and after is identical (a recorded comparison of `node --test --test-reporter=tap` names), and each new file runs alone. No assertion is edited. The timing snapshot gains rows for the new files only through the documented refresh (a follow-up refresh task if the new files need a hosted measurement first, as CH-MVF6ODMFXRV3 did)."
    check:
      command: node --test tests/program*.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-2-ci-levers-0-1, unit: 5, model: gpt-6.1-sol, pr: 481, cycle_minutes: 22, ci_attempts: 1, first_pass: true }
---

Found by the cross-model critique of RS-MVEMUCQO4FEG's gate study (docs/research/gate-reachability.critique-fable.md,
finding 10). tests/program.test.mjs is predicted at 80.5 s and measured 90.7 to 113.5 s on Ubuntu (142 to 156 s on
macOS); at about 40% of a shard, greedy placement cannot balance finer than it. The file has 195 top-level tests in
2,906 lines with no describe blocks. Splitting it is the structural balance fix. Expected effect (estimate): roughly
halves the worst-shard overshoot, about 20 to 30 s.

Adding files triggers the documented timing refresh (docs/BATCH.md). Until it lands, the new files take the
partition's median fallback weight (a few seconds), so greedy placement can put two halves of about 50 s each on one
shard and worsen balance for a merge or two. Use this pull request's own ordinary run as the refresh's source and
land the refresh next (mint it as found work). The check runs every tests/program*.test.mjs, program-check and
program-spec included (about 25 s more than the new files alone).

## Tests that prove it

- The before/after test-name comparison, identical.
- The new files pass alone and together.

Agent decision (2026-10-20, yolo): Keep tests/program.test.mjs for dry-run/readiness/intake scenarios and move state/CLI and boundary/playbook groups into two new files with shared fixture setup. Why: the existing groups become independently schedulable while the documented plain-output pin retains its path. Alternatives: two equal line-count halves (rejected: coarser scheduling and arbitrary group cuts); rename all three files (rejected: unnecessary changes to the documented plain-output pin).
