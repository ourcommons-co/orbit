---
id: BF-MVKGNJKJHR6O
title: NOT LANDED fixture inherits foreign ORBIT_MAIN and hides every stranded task
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-bf-ops-0-1, unit: 6 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The NOT LANDED landing fixture isolates its repository facts from an inherited foreign ORBIT_MAIN. Running its stranded-task CLI test with ORBIT_MAIN naming the caller's checkout still lists the nine expected fixture tasks. The regression fails before the fix and passes after it."
    check:
      command: 'ORBIT_MAIN="$PWD" node --test --test-name-pattern="stranded tasks: every task file" tests/ops-ui.test.mjs'
      expected_exit: 0
  - id: AC2
    done: true
    text: "The same test passes without ORBIT_MAIN, retaining checks for archived, local-only, remote, detached, uncommitted and deleted-origin task cases. Production repository identity resolution remains covered by its existing tests."
    check:
      command: 'env -u ORBIT_MAIN node --test --test-name-pattern="stranded tasks: every task file" tests/ops-ui.test.mjs && node --test tests/review-chain.test.mjs'
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172e9-99bb-7cb0-9a9f-a56c5f0e4fd0, usage: { input: 80104, cache_read: 896768, output: 6574 } }
---

`landingFixture` in tests/ops-ui.test.mjs copies process.env, including a launcher-scoped ORBIT_MAIN,
while the test process sets ORBIT_BASE=staging and ORBIT_BACKLOG_DIR=docs/backlog. The fixture creates no
Orbit config. The `stranded tasks: every task file ...` case invokes the real stranded_tasks.mjs CLI with
--repo pointing at that fixture. Since unit 5's explicit-repository correction (#605), ensureProjectEnv
correctly detects the foreign identity, clears its associated facts and finds no fixture config. The
scanner sees no configured backlog and returns an empty task list instead of nine tasks.

Reproduction on merged base e25ab3b962137017d5b1092dfaa633e1b4f9c28b's unchanged exercised files:
`ORBIT_MAIN="$PWD" node --test --test-name-pattern="stranded tasks: every task file" tests/ops-ui.test.mjs`
fails the task-list assertion at tests/ops-ui.test.mjs:2059 (actual [], expected nine ids).
`env -u ORBIT_MAIN node --test --test-name-pattern="stranded tasks: every task file" tests/ops-ui.test.mjs`
passes (one test, zero failures). The ordinary affected run and isolated repeat both failed under the
unit launcher's inherited identity. `git diff e25ab3b -- ops/stranded_tasks.mjs ops/project.mjs tests/ops-ui.test.mjs tests/helpers/ops-fixture.mjs` was empty.

Root-cause hypothesis: this is fixture environment contamination, not a product scanner regression.
Confirm by testing both inherited-identity and absent-identity inputs against the fixture; the latter
already passes. Isolate or explicitly scope the fixture's own project facts using existing fixture
patterns; keep the foreign-repository identity correction and existing assertions intact. Do not widen
production fallback behavior to accommodate an unadopted test fixture.

Tests that prove it: retain the existing real scratch Git repository, bare origin, worktrees and
stand-in gh. Run the named case under both identity environments above; it must exercise the real CLI,
not a mocked scanner. Include the existing missing/read-failure assertions when changing shared fixture
setup. Related: BF-MV5A62U4NP7V (#605, DONE); it need not be a dependency because the correction is landed.

Boundary note (2026-10-25, program 2026-10-23-1, ops-features unit 1, #679): the same stranded-tasks test fails
locally when the session exports ORBIT_BASE=main, and other ORBIT_* variables, not only ORBIT_MAIN; it passes with
them unset. Isolate the fixture from every inherited ORBIT_* variable it does not set itself, and have the named
regression cover ORBIT_BASE beside ORBIT_MAIN. Six units across five stages of program 2026-10-23-1 have worked
around this fixture.

## Investigation (2026-10-25)

Parent `e9683c4bae6356b555ea8426c61893bcdd977265`, after `npm ci`:

- `ORBIT_MAIN="$PWD" node --test --test-name-pattern="stranded tasks: every task file" tests/ops-ui.test.mjs`
  failed at `tests/ops-ui.test.mjs:2116`: actual `[]`, expected nine task IDs.
- The same command with `ORBIT_BASE=main` also failed with the empty list.
- `env -u ORBIT_MAIN node --test --test-name-pattern="stranded tasks: every task file" tests/ops-ui.test.mjs`
  passed (one test, zero failures).

Root-cause hypothesis before the fix: `landingFixture` spreads the launcher environment at
`tests/ops-ui.test.mjs:1797`. Its foreign identity makes `ensureProjectEnv` discard the fixture's
unscoped base/backlog facts (`ops/project.mjs:28-33`); without fixture config, `scanStranded` returns
the no-backlog empty result (`ops/stranded_tasks.mjs:144`). The paired runs confirm that identity
contamination causes the reported failure. A regression injecting `ORBIT_BASE=main` directly at
the fixture boundary will separately test base contamination, which this file's top-level assignment
otherwise masks. Removing inherited Orbit facts and explicitly supplying fixture facts should make
both cases list their real CLI task; failure after isolation would refute this hypothesis.

The new named regression, run before the fixture fix with
`node --test --test-name-pattern="stranded tasks: every task file survives" tests/ops-ui.test.mjs`,
failed in both cases: foreign `ORBIT_MAIN` returned `[]` instead of the fixture task;
`ORBIT_BASE=main` without an identity exited 1 with `cannot read origin/main`.

Agent decision (2026-10-25, yolo): reuse `withoutOrbitEnv` and explicitly set the landing fixture's `ORBIT_MAIN`, `ORBIT_BASE` and `ORBIT_BACKLOG_DIR`. Why: it removes all launcher Orbit variables and scopes the fixture's existing facts without changing production behavior or Git contents. Alternatives: delete only `ORBIT_MAIN` (rejected: leaves base and other inherited facts); adopt the fixture with a config (rejected: adds unrelated fixture files when explicit facts suffice).

Sibling search found the same ambient-environment spread in `watcher`, `view`, and
`tests/helpers/open-view-fixture.mjs`. The broader conversion and guard are already tracked by
T-MVNF9LN4DL0Q, "Guard that every test child environment is built by a helper, not inherited (R1)";
no duplicate task was minted. Those helpers remain outside this fix.

After the fix, AC1 and AC2's exact commands both exited 0 (four stranded-task tests,
including the two injected-environment cases; all eight review-chain tests passed).
The additional `ORBIT_MAIN="$PWD" ORBIT_BASE=main` named-case run also passed all four tests.
This confirms isolation fixes both failure modes while preserving the nine-task inventory and
the existing missing-directory/read-failure and unavailable-gh assertions. AC3 remains pending
the final PR head's `ci-ok`; its command stays `npm test`, and no full suite was run locally.

Lesson: none — the violated environment-isolation invariant is captured by the regression.

Affected verification ran all 186 tests across backlog-lint, ops-ui and review-inventory: 184 passed.
The decision-note line wrapping caused a lint failure, corrected here; the lint/inventory rerun
passed all 25 tests. The unrelated configured Node MERGE QUEUE PTY reload case timed out after
showing only its initial row, then passed unchanged in isolation. Captured as found work
T-MVNS7WP4XXJD, "Make the configured Node MERGE QUEUE PTY reload check deterministic"; its
separate fixture and production paths are unchanged by this fix. Independent code review found
no issues. Final suite evidence remains the PR's required `ci-ok`.
