---
id: BF-MVTHOF42T3CB
title: Isolate the caching handover docs test from live checkout configuration
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: The caching-handover documentation test uses an isolated fixture project. A named regression with an invalid caller checkout configuration fails before the fix and passes after it, retaining the documented handover prefix, reading order and deterministic rendering assertions. Record the parent failure and ensure the test never reads or writes the caller's live project configuration.
    check:
      command: "node --test --test-name-pattern='caching.*handover|handover.*config' tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: Malformed configuration in the intentionally selected fixture is still rejected; the test restores any temporary environment override and deletes its fixture. Existing config and operator-documentation checks pass.
    check:
      command: node --test tests/operator-docs.test.mjs tests/config.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, evidenced by the final PR head's required ci-ok run.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18a75-b857-7471-b6a9-1a14acb8ed97, usage: { input: 69946, cache_read: 1297792, output: 8577 } }
---

Found while validating T-MVRLS1M9YVW2 on base `2128311ad6ec9d80e8ba7c50b1b2bcfb81b950e0`.
`tests/operator-docs.test.mjs:939` constructs an in-memory run context, but calls
`renderHandover` at :955 without selecting a fixture repository. The renderer
calls `optionalProject(repoRoot())` at `chain/run.mjs:932`, whose worktree
resolution reads the main checkout's live `.orbit/config.json`. That file can
contain unrelated uncommitted settings. The test's no-chain-env import clears
inherited CHAIN_REPO_ROOT, so it cannot inherit an existing fixture selection.

Observed twice locally: `caching research describes the actual handover prefix
and reading order` fails with `designMap.rerank.jev: unknown (model, command, k)`
from the live main checkout config. No changes to operator-docs, chain/run or the
config loader were present. The first affected run passed 126/127 tests; a second
run of backlog-lint/operator-docs/review-inventory passed 109/110 with the same
failure. This task does not authorize editing the live checkout configuration.

Scope: isolate this documentation fixture using the existing project/chain test
patterns, preserving runtime config validation. Add a controlled invalid external
config reproduction and a malformed selected-fixture negative control. Do not
relax schema validation, alter production handover behavior, or copy/filter the
operator's config to get a green test.

## How

Follow the bugfix template: reproduce with controlled fixtures against the parent,
record the failure and root-cause hypothesis, consult the routed design map before
the smallest test-isolation fix, rerun the named regression and affected files,
search sibling direct renderHandover test calls, and record the confirmed cause.

## Tests that prove it

- A named handover/config isolation regression in tests/operator-docs.test.mjs
  that fails before the fix with an invalid caller checkout configuration.
- A selected-fixture malformed-config failure that remains an explicit error.
- Whole operator-docs and config files locally; suite-green from final-head CI.

## Investigation

Parent: `d6bb6a7fe18dc62b4338a44c49089639569e990e`. With only the named
regression added, before the isolation fix:

`node --test --test-name-pattern='^caching handover ignores invalid caller checkout config$' tests/operator-docs.test.mjs`

Exit 1: the child running the original documentation assertions failed with
`designMap.rerank.jev: true or false` in its temporary caller checkout. The current
schema accepts boolean `jev`, so the controlled fixture supplies the invalid
string `invalid`; no operator configuration is copied or changed. Stack:
`plugin/lib/config.mjs:512` (loadProject), `:525` (optionalProject),
`chain/run.mjs:939` (renderHandover), original documentation assertions.

Root-cause hypothesis, before the fix: clearing inherited CHAIN variables without
selecting a fixture leaves chain's import-time repository default pointing at the
caller checkout. The in-memory run context does not select a repository, so the
handover renderer validates that external project's config. Selecting the existing
chain project fixture before imports should make the same regression pass while
an explicitly selected malformed fixture still throws. Either continued external
config access or acceptance of the malformed selected fixture would refute this.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries (project first, then one per domain; all hybrid/reranked):

- Project: "what broke when handover tests inherited caller checkout configuration"
- testing-and-verification: "Prefer isolated fixture projects over caller configuration when documentation tests render handovers"
- code-design-and-refactoring: "Prefer reusing test fixture helpers over changing production validation when isolating a test"
- reliability-and-operations: "Prefer rejecting malformed selected configuration over silently falling back when rendering a handover"

- PH284894FFAD988AAD3A8E-S1-INHERITED_REPO_PATHS_TOUCH_REAL_CHECKOUT: applied: child environment selects a controlled caller fixture, whose config remains unchanged.
- CLAG-04-TEST_HELPER_WITH_CLEANUP: applied: fresh fixture projects and test cleanup hooks; selected-fixture override restored in finally.
- SEAG-09-CODE_IS_A_LIABILITY: applied: reuse chain-project and makeProject helpers; no production seam or validation changes.
- none found (reliability-and-operations): no result's applies_when fits this test-only isolation change.

## Confirmed cause and fix

The regression failed on the unchanged parent renderer because no-chain-env only
removed the inherited selection. `chain/plan-check.mjs:35` then captured the caller
checkout; `chain/run.mjs:65` used that fallback and `:939` validated its config.
Importing chain-project first selects a fresh project before the import-time config
load as well as before rendering. The identical regression then passed, retaining
all original documentation assertions. The selected-fixture negative control
rejects both an invalid nested schema value and malformed JSON, identifying the
selected file. No production code or live project configuration changed.

Sibling search: `rg -n 'renderHandover\(' tests` found tests/run.test.mjs (already
imports chain-project) and tests/templates.test.mjs (sets and restores the fixture
root around rendering). No additional unisolated callers found.

## Agent decisions

Agent decision (2026-10-30, yolo): select the existing chain fixture before module imports and clean it up after the documentation file. Why: isolates both import-time config resolution and rendering using established helpers. Alternatives: override only around renderHandover (rejected: import-time config would still reach the caller); add a production root argument or suppress validation (rejected: expands scope and changes runtime behavior).

## Found work

T-MVUBVYXRWJHR — Reproduce and fix the persistent-view EOF PTY timeout. Ubuntu
shard 1 of run 40987953691 timed out in tests/agent-deck-recovery.test.mjs:235;
the same run's macOS suite and the whole failing file locally passed. Captured
separately; no Agent Deck or PTY code changed here.

Agent decision (2026-10-30, yolo): include the newly captured PTY timeout task in this PR and use one flaky republication for final-head CI. Why: local reproduction passed and found work must land with this task. Alternatives: change unrelated PTY code (rejected: the cause is unconfirmed and outside scope); retry only the old head (rejected: the required found-work task would remain unlanded).

Lesson: none. The violated isolation invariant is captured by regression tests.

## Validation and proposed closure

- AC1 check: exit 0, 3/3 tests after the fix; parent failure recorded above.
- AC2 check: exit 0, 85/85 operator-docs and config tests.
- AC3 remains pending final-head ci-ok evidence in the PR body; npm test is not
  run locally. This archived closure is conditional on green CI and merge.
