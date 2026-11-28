---
id: T-MW1HX4QKAQR4
title: orbit test affected also selects the env-isolation scanner for any changed test file
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A changed test file selects tests/env-isolation.test.mjs, as it already selects the other repository-wide test scanners, so a test that inherits process.env fails locally instead of first in CI."
    check: { command: "node --test tests/test-affected.test.mjs tests/ops-test-affected.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 0.969721, session: a78ff67b-3dc7-4053-8540-7093e510f373, usage: { input: 20, cache_creation: 74463, cache_read: 585683, output: 12840 }, context_pct: 9.1 }
---

Found in PR #1071: tests/router-d5.test.mjs passed `env: process.env` to a child, and the R1 rule in
tests/env-isolation.test.mjs caught it only in CI, because `TEST_SCANNERS` in ops/test_affected.mjs (BF-MW012XRDJCYV)
does not list that scanner. Add it, and check no other scanner that holds a rule over every test file is missing.

Tests that prove it: the scanner lists in tests/test-affected.test.mjs and tests/ops-test-affected.test.mjs.

## Cause

Reproduced on the parent commit (8320f8cc): `node --test --test-name-pattern='T-MW1HX4QKAQR4|a changed test file selects the scanners' tests/test-affected.test.mjs`
failed with `tests/chain-env-isolation.test.mjs: ["tests/child-status.test.mjs","tests/review-inventory.test.mjs","tests/router-d5.test.mjs",...]`.

Hypothesis: `TEST_SCANNERS` (ops/test_affected.mjs:22) is a hand-kept list and omits the two environment scanners, so a
commit changing only a test never selects them. A CLI run selecting them after the list alone changes confirms it; a
test still missing them would refute it. Confirmed: the same tests pass with the list as the only code change.

Audit of every test that reads all of tests/ (`readdirSync` of the directory, `git ls-files`):

- Missing and added: tests/env-isolation.test.mjs (R1) and tests/chain-env-isolation.test.mjs (CHAIN_* cleared before a chain import).
- Already selected: child-status, static-safety, no-clock-coordination, review-inventory; jev-retrieval through the text rule in `affectedTests`.
- No rule over a test's contents: ci-workflow (reads file names only), operator-docs and memory-workflow-contract (read other files).
- Left out, see the decision: tests/test-affected.test.mjs and tests/scan.test.mjs.

Agent decision (2026-11-06, yolo): Leave tests/test-affected.test.mjs and tests/scan.test.mjs out of `TEST_SCANNERS`. Why: the first is a 120s functional suite whose three every-test rules cover only tests touching task_brief, templates or research scripts, and the second scans every file in the repository at 18s in CI and has its own CI step, so neither belongs on every changed test's local run. Alternatives: add both (rejected: adds over two minutes to the run the list exists to keep fast); extract the three rules into a small scanner here (rejected: a test refactor outside this one-point fix, listed as found work).
