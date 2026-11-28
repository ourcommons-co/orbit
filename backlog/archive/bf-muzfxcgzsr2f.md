---
id: BF-MUZFXCGZSR2F
title: Isolate tests/program.test.mjs from the CHAIN_* environment of the session running it
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/program.test.mjs clears every inherited CHAIN_* variable before it builds fixtures (as tests/helpers/chain-project.mjs already does for the chain suites), so a test never reads the running session's CHAIN_PROGRAM_SESSION_ID, CHAIN_PROGRAM_LEASE, CHAIN_SESSION_ID or CHAIN_RUN_ID. Running the file with those variables set reproduces the report (9 to 10 lease and settlement tests failed, about 38 minutes) on the code before the fix and passes after it."
    check:
      command: "env CHAIN_PROGRAM_SESSION_ID=00000000-0000-4000-8000-000000000000 CHAIN_PROGRAM_LEASE=7 CHAIN_SESSION_ID=00000000-0000-4000-8000-000000000001 CHAIN_RUN_ID=leak-0-1 node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Every other test file that imports chain/program*.mjs or chain/run.mjs either clears CHAIN_* or imports a helper that does; the task records the files it checked and fixes any that leak."
    check:
      command: "node --test tests/program.test.mjs tests/run.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1, units 3 and 4 (runs 2026-10-08-1-research-0-3 and -0-4). Unit 3: "tests/program.test.mjs
reads the ambient CHAIN_* environment: 9 tests fail inside a batch agent session, 187/187 pass with the variables
unset". Unit 4: "tests/program.test.mjs reads inherited CHAIN_PROGRAM_SESSION_ID/CHAIN_PROGRAM_LEASE: in a program
member session 10 lease/settlement tests fail and the suite takes ~38 min instead of ~3; isolate it".

Every member-run unit runs `npm test`, so this slows or fails every program unit (unit 4's cycle time was 7643 s).
chain/program-runtime.mjs reads `process.env.CHAIN_PROGRAM_SESSION_ID` and `CHAIN_PROGRAM_LEASE` as defaults.

Agent decision (2026-10-08, yolo): minted by program 2026-10-08-2's planning session after the operator asked that found follow-ups no longer be skipped for the mint cap; program 2026-10-08-1 had reached its three slots and would have held this discovery. Criteria written by that session. Alternatives: leave it held for a brainstorm or /unblock.

Fix (2026-10-09): tests/helpers/no-chain-env.mjs drops every inherited CHAIN_* variable; tests/helpers/chain-project.mjs
now imports it, and each test file that loads chain/run.mjs or chain/program*.mjs imports one of the two before any
chain module. Reproduced first: with the four variables set, tests/program.test.mjs failed 9 of 212 before the fix
(lease and settlement tests, "settlement is not from the planning worktree holder"; ~3 min here, the ~38 min came
from a live session's lease) and passed 212 of 212 after it.

Files checked for AC2: chain-usage, operator-docs, ops-chain-watch, ops-program-watch, program-brief, program-check,
program-spec, program, review-chain (all imported a chain module with the session's CHAIN_* still set in process;
fixed with the helper); run, start (already cleared via chain-project.mjs); program-pm-practice (reads chain files as
text only, imports no chain module). tests/chain-env-isolation.test.mjs keeps it that way: it fails on any test file
that imports a chain module before clearing CHAIN_*.

Agent decision (2026-10-09, yolo): clear CHAIN_* in a shared side-effect helper imported first, not per file and not by
changing chain/program-runtime.mjs's env defaults, which member sessions rely on. Why: keeps the existing
chain-project.mjs pattern and is a test-only change. Alternatives: a `--import` flag in the npm test script (would not
cover `node --test <file>` runs).
