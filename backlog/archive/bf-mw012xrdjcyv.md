---
id: BF-MW012XRDJCYV
title: orbit test affected selects the repo-wide test scanners when a test file changes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`selectAffected` (ops/test_affected.mjs) adds the tests that scan every test file, tests/child-status.test.mjs and tests/static-safety.test.mjs, whenever a tests/*.test.mjs file is added or changed, as it already adds tests/review-inventory.test.mjs. A named test in tests/test-affected.test.mjs fails on the parent commit: a change to one new test file selects neither scanner today."
    check: { command: "node --test tests/test-affected.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 86.197064, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1259, cache_creation: 914171, cache_read: 341549598, output: 528437 } }
---

Found during the Router BATCH of 2026-11-03. Twice a new test file passed `orbit test affected` locally and then
failed CI: tests/child-status.test.mjs rejected a raw `spawnSync` status check (PR #1036), and tests/static-safety.test.mjs
rules R8 (inherited PATH) and R2 (hermetic fixture git) apply to every test file. `selectAffected` adds
tests/review-inventory.test.mjs for a changed test file but not these two scanners, so a unit agent following
AGENTS.md ("run the listed files") never runs them and each miss costs a full CI round.

## Cause and fix (2026-11-03)

Confirmed: for a changed test file `selectAffected` added only tests/review-inventory.test.mjs; the new named test
failed on the parent commit. It now adds every scanner that holds a rule over all test files:
tests/child-status.test.mjs, tests/static-safety.test.mjs and tests/no-clock-coordination.test.mjs (R4 wall-clock
pauses, which also cost a CI round on PR #1043). A docs-only change still selects none of them.

Lesson: none. The selection now runs the rules that a new test file can break.
