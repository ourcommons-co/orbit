---
id: T-MVI3JWQZ7FET
title: orbit test affected misses the extra-map readers for a new file in tests/fixtures/review-coverage-extra/
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change that adds only a new file under tests/fixtures/review-coverage-extra/ (with no row for itself) selects tests/review-inventory.test.mjs and tests/operator-docs.test.mjs, the tests that read every extra map, without a per-file row. A named CLI case in tests/ops-test-affected.test.mjs fails before the fix (only what the new file's own rows select) and passes after it; a malformed new file is still refused (exit 2, a diagnostic, no selection) as the existing cases assert."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-0-2, unit: 5, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 635, cycle_minutes: 16, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 7 of run 2026-10-21-2-affected-loop-0-1 (CH-MVHVEQ9A9D2D, PR #541), recorded in its unit-end: "a new
file in tests/fixtures/review-coverage-extra/ selects tests/review-inventory.test.mjs and
tests/operator-docs.test.mjs (which read every extra map) only if its pull request adds a row for that file, so a
malformed new file can pass orbit test affected and fail first in CI; a reader rule for the directory would close
it."

Verified at the program boundary on 13215cd: tests/fixtures/review-coverage-extra/repository.json:18-22 rows each
of the five existing files to review-inventory, operator-docs and ops-test-affected, and `selectAffected`
(ops/test_affected.mjs:21-35) has rules only for test files and backlog.dir; a new file in the directory is
selected through a row only. The directory form invites a new file per pull request, so the gap is on the common
path.

The fix is a rule beside `BACKLOG_LINT`'s: a path under `EXTRA_DIR` selects the extra map's readers. A reader change
reaches agents only after the operator's `orbit update`; say so in the pull request body. The five per-file rows
can then go, or stay for older readers; record the choice. Related: T-MVI0VH8PMW1S and T-MVHZZW3LYFCV (prefix
rules for walked docs and chain modules), which may share the rule's shape.

## Tests that prove it

- A named CLI case in tests/ops-test-affected.test.mjs: a scratch new file under the directory with no row selects
  review-inventory and operator-docs; run it red before the rule.
- The failure mode: a malformed new file still exits 2 with a diagnostic and no selection.

## Implementation evidence

Root-cause hypothesis: `selectAffected` in `ops/test_affected.mjs` selects extra-map readers only through exact-path rows. A newly added directory map without its own row therefore selects none of its readers; a CLI regression that changes only that new map will confirm this if it returns an empty selection before the rule.

Confirmed before the fix: `node --test --test-name-pattern='R16: extra-map directory' tests/ops-test-affected.test.mjs` failed all six cases. The five CLI cases (untracked, staged, committed, unstaged and deleted maps) returned `[]`; the explicit-row case returned only its mapped test. The rule unions the directory's four readers with those rows and leaves parsing and malformed-map refusal unchanged.

Agent decision (2026-10-24, yolo): Add a directory reader rule for all four current consumers (review-inventory, operator-docs, ops-test-affected and test-affected), and retain existing per-file rows for older installed readers. Why: each consumer reads every extra map, and existing rows preserve compatibility until orbit update installs the new reader. Alternatives: add a self-row to each new map (rejected: repeats the omission-prone requirement); remove existing rows with the fix (rejected: older readers would lose selection before orbit update).
