---
id: T-MUVYS2RONGP4
title: Isolate the chain tests from a chain agent's CHAIN_REPO_ROOT
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: >-
      tests/plan-check.test.mjs, tests/start.test.mjs and tests/run.test.mjs pass with the chain variables a launched
      agent inherits set to a real repository (CHAIN_REPO_ROOT, CHAIN_RUNS_DIR, CHAIN_RUN_ID, CHAIN_UNIT,
      CHAIN_SESSION_ID, CHAIN_PLAN), as they do without them. Today CHAIN_REPO_ROOT alone fails 7 of plan-check's,
      9 of start's and run.test.mjs's tests.
    check:
      command: >-
        env CHAIN_REPO_ROOT="$(mktemp -d)" CHAIN_RUNS_DIR="$(mktemp -d)" CHAIN_RUN_ID=x CHAIN_UNIT=1
        CHAIN_SESSION_ID=s CHAIN_PLAN=batches/x/PLAN.md
        node --test tests/plan-check.test.mjs tests/start.test.mjs tests/run.test.mjs
      expected_exit: 0
  - id: AC2
    text: >-
      One shared helper (for example in tests/helpers/) gives the chain tests a child-process env with every
      CHAIN_* variable removed, then the test's own values on top. plan-check, start and run tests build every
      spawned env through it, and run.test.mjs's chainEnv, whose list misses CHAIN_REPO_ROOT, uses it rather than a
      hand-kept list, so a CHAIN_* variable added later is stripped too.
    check: { command: node --test tests/plan-check.test.mjs tests/start.test.mjs tests/run.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      No test resolves, pulls or writes the repository named by an inherited CHAIN_REPO_ROOT or CHAIN_RUNS_DIR. A
      test proves it: with both set to a scratch directory holding a marker file, the three files run and the
      scratch directory is unchanged afterwards.
    check: { command: node --test tests/plan-check.test.mjs tests/start.test.mjs tests/run.test.mjs, expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Found by the backlog-review batch run (unit 1, 2026-10-06): the chain tests fail when a chain agent runs `npm test`.
`chain/launch-agent.sh` exports CHAIN_REPO_ROOT (and CHAIN_RUNS_DIR and the run's ids) to every agent it launches.
The tests spawn plan-check, start and run.mjs with the inherited environment, so the code under test takes the
agent's real repository as the project instead of each test's fixture. Run one at a time, CHAIN_REPO_ROOT is the only
variable that breaks them; ORBIT_* and the other CHAIN_* variables do not. They pass under `env -i` and on CI, where
none is set, so CI stays green while every chain agent sees a red local suite and has to explain it away.

It is a safety problem as well as a false red. `orbit chain start` pulls the main checkout and a run writes under its
runs dir, so a test that inherits an agent's CHAIN_REPO_ROOT or CHAIN_RUNS_DIR could act on the real repository or a
live run. Fix it in the tests: the chain code reading CHAIN_REPO_ROOT is the intended behaviour, and launched agents
need it.
