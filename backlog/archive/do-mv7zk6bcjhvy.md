---
id: DO-MV7ZK6BCJHVY
title: "The unit brief says a new runtime file needs its review inventory row and coverage entry, and that the suite proves it only once the file is tracked"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/BACKLOG-UNIT.md's verify step says to stage new files before the unit's full-suite run, that a new runtime file under the inventoried folders needs a row in docs/REVIEW.md and an entry in tests/fixtures/review-coverage.json, and that tests/review-inventory.test.mjs checks tracked files only, so an untracked file passes locally and fails in CI; tests/batch-briefs.test.mjs pins the lines, titled presence-only."
    check:
      command: node --test tests/batch-briefs.test.mjs && grep -q 'review-coverage.json' chain/briefs/BACKLOG-UNIT.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Three units on 2026-10-14 lost a CI round to the same fault: a new runtime file (chain/base-verdict.mjs in #293,
then the design-map modules in #303) without its row in docs/REVIEW.md's inventory and its entry in the coverage
fixture. Each time the local suite had passed, because tests/review-inventory.test.mjs reads `git ls-files` and the
new file was untracked when the suite ran. The rule is a stable repository fact that belongs in the brief every unit
reads at its verify step, not in one session's memory. Cost of the omission: one full CI round (about fifteen
minutes) and a fix commit per unit.

Agent decision (2026-10-14, yolo): a sentence in the unit brief's verify step rather than a change to the inventory test. Why: the test's rule (tracked files only) is right for CI, and the gap is the agent's habit of running the suite before staging. Alternatives: make the test read untracked files too (rejected: a scratch file in a worktree would then fail every local run); a pre-commit hook that checks the inventory (rejected: the hook runs after the suite, which is the round that is lost).
