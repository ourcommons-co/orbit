---
id: BF-MVR13F2C3DO7
title: Strip CHAIN_* from tests/backlog-refresh.test.mjs fixture environments
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-chain-fixes-0-1, unit: 7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The environment `project(t)` in tests/backlog-refresh.test.mjs gives its fixture children carries none of the caller's CHAIN_* variables: a named test, 'backlog-refresh fixtures carry no CHAIN_* from the caller', sets CHAIN_RUN_ID, CHAIN_UNIT and CHAIN_SESSION_ID in the test process, builds a fixture and asserts a child spawned with its environment sees none of them. It fails on the parent commit, where `project(t)` spreads `withoutOrbitEnv()`, which strips only ORBIT_*."
    check:
      command: "grep -q 'backlog-refresh fixtures carry no CHAIN_\\* from the caller' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The file's tests still pass inside a batch agent's environment (CHAIN_RUN_ID, CHAIN_UNIT and CHAIN_SESSION_ID set to a run the fixture's CHAIN_RUNS_DIR does not hold), and its environment is built the way tests/helpers/backlog-fixture.mjs builds one. This check's run part passes before the change, legitimately (see the body); the grep part fails until `project(t)` stops spreading `withoutOrbitEnv()`."
    check:
      command: "CHAIN_RUN_ID=2026-01-01-1-fixture-0-1 CHAIN_UNIT=1 CHAIN_SESSION_ID=00000000-0000-0000-0000-000000000000 node --test tests/backlog-refresh.test.mjs && ! grep -nE 'env = \\{ \\.\\.\\.withoutOrbitEnv\\(\\)' tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1873e-875d-7451-a36d-c90f59e7c9f9, usage: { input: 60749, cache_read: 1265408, output: 7583 } }
---

**What is wrong.** tests/backlog-refresh.test.mjs `project(t)` (line 154) builds its child environment as
`{ ...withoutOrbitEnv(), HOME, ..., CHAIN_RUNS_DIR, CHAIN_PROGRAMS_DIR }`. `withoutOrbitEnv` strips only ORBIT_*, so
the caller's CHAIN_RUN_ID, CHAIN_UNIT and CHAIN_SESSION_ID reach the fixture. Inside a batch agent, a fixture
`backlog done` then looks the agent's own run up under the fixture's CHAIN_RUNS_DIR. Unit 7's parent-commit `--pick`
case failed on `lstat <fixture runs>/2026-10-27-1-chain-fixes-0-1`. tests/helpers/backlog-fixture.mjs:19 already
strips CHAIN_* for this reason.

Found by run 2026-10-27-1-chain-fixes-0-1, unit 7 (T-MVQBS29NWSAF). Minted at the chain-fixes stage-end boundary of
program 2026-10-27-1 (mint slot 7).

**Related.** T-MVNF9LN4DL0Q (test-guards stage, R1) adds a static guard that every test child environment is built by
one helper that strips CHAIN_*. If it has landed when this task starts, check AC1 first: it may already pass, and then
this task closes with that evidence. It is not a dependency: this fix is one line and stands alone.

**The reported failure no longer reproduces; the leak does.** At the stage-end boundary (main at e1408bed, after
T-MVQBS29NWSAF), `CHAIN_RUN_ID=2026-01-01-1-fixture-0-1 CHAIN_UNIT=1 CHAIN_SESSION_ID=<uuid> node --test
tests/backlog-refresh.test.mjs` passed 41/41. So the leak is latent: the next change that reads CHAIN_* in a backlog
command run by these fixtures fails the same way. AC1 tests the leak itself, not the symptom.

**Root-cause hypothesis.** `project(t)` inherits CHAIN_*. Confirm with AC1's test on the parent commit.

## Tests that prove it

- AC1's named test: CHAIN_* set in the test process, absent in the fixture child (red on the parent commit).
- A failure mode: the whole file under a batch agent's CHAIN_* still passes (AC2).

## Investigation

Parent: `4ac1096090cd4ffe28a73e94a1bf7f7f7d825d35`. With only the named regression test added,
`node --test --test-name-pattern='backlog-refresh fixtures carry no CHAIN_' tests/backlog-refresh.test.mjs`
exited 1 (0 passed, 1 failed). The child's JSON contained the seeded `CHAIN_RUN_ID`, `CHAIN_UNIT` and
`CHAIN_SESSION_ID` alongside the two fixture directory variables.

Root-cause hypothesis, before the fix: `project(t)` at tests/backlog-refresh.test.mjs:154 spreads
`withoutOrbitEnv()`, whose filter at tests/helpers/ops-fixture.mjs:49 removes only `ORBIT_*`. Removing inherited
`CHAIN_*` before adding the fixture's own run/program directories should make the child expose exactly those
two directories. A child still carrying any seeded identity after that filtering would refute this hypothesis.
The parent regression failure confirms the inherited identities, independently of whether a backlog command
currently reads them. T-MVNF9LN4DL0Q remains open, so its broader environment guard has not supplied this fix.

The fix applies the same caller-environment filter as tests/helpers/backlog-fixture.mjs before assigning the
fixture's own `CHAIN_RUNS_DIR` and `CHAIN_PROGRAMS_DIR`. The identical named-test command now exits 0 (1 passed):
the child's complete `CHAIN_*` environment contains only those two fixture directories. The test restores each
seeded process variable after it runs.

Both complete acceptance checks passed (exit 0, 42/42 tests each): AC1's named-test presence plus normal run,
and AC2's synthetic batch environment plus rejection of the old direct spread. The affected backlog lint and
review-inventory files also passed (53/53). AC3 retains `npm test` and no local done mark: the PR's final-head
`ci-ok` supplies suite evidence. This task's closure is proposed conditional on that check passing and merge.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted through MCP after the red test and hypothesis, before the fix. Queries, in order:

- Project: "What broke when backlog-refresh fixture child environments inherited CHAIN_* from batch agents?"
- testing-and-verification: "Prefer asserting a spawned child's sanitized environment over waiting for command failures when testing inherited CHAIN_* contamination."
- code-design-and-refactoring: "Prefer the existing nearby fixture environment filtering pattern over changing shared helper semantics for a localized test isolation fix."
- reliability-and-operations: "Prefer stripping inherited execution identity before adding fixture-local configuration when subprocesses run inside an orchestrated agent."

- PH93AAC970DDE50D5F2123-S1-TEST_SANDBOX_STRIPS_CHAIN_ENV: applied: filter inherited identities in `project(t)` before adding fixture directories.
- AIST-S004-GENERATED_UNIT_TEST_ASSERTION_FOCUS: applied: assert the spawned child's observable environment, using the created fixture paths rather than incidental temporary-directory literals.
- none found (code-design-and-refactoring): returned applicability conditions concerned service boundaries, data columns, classes or extension refactors, not this fixture fix.
- none found (reliability-and-operations): returned applicability conditions concerned agent observability, operational maturity, configuration services or production access, not fixture environments.

## Agent decisions

Agent decision (2026-10-29, yolo): match the backlog fixture's local environment filter in `project(t)`. Why: it removes inherited run and session identities with the smallest change consistent with AC2. Alternatives: change `withoutOrbitEnv()` globally (rejected: broadens behavior for unrelated callers); replace refresh setup with the shared backlog sandbox (rejected: changes unrelated fixture setup).

## Found work

The sibling search found direct `withoutOrbitEnv()` spreads in tests/ops-backlog.test.mjs:856,
tests/helpers/installed-fixture.mjs:13 and tests/helpers/jev-project.mjs:101. Already tracked by
T-MVNF9LN4DL0Q, "Guard that every test child environment is built by a helper, not inherited (R1)";
its AC1 covers every test child environment. No duplicate task minted; these files remain outside this fix.

## Lesson

Lesson: none. The violated isolation invariant is captured by the regression test; the broader guard is already tracked.
