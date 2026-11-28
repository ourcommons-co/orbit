---
id: CH-MUW7E55C9GJ5
title: Add a program dry run over stub runs for tests
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [AR-MUW7E24G3OEG, NF-MUW7E3BY1O7Q]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      `orbit chain program supervise <program> --dry-run [--timeout-seconds S]` drives a whole program with no
      model, checkout or network: in a temporary runs dir and programs dir it loops on `program next`, runs each
      `start` as `run.mjs init` plus `run.mjs supervise --dry-run` on the lane's plan (the pre-flight's own grant
      text as the run's authorisation), logging `run-starting`, `run-started` and `run-ended`, and performs every
      other action of `next` as docs/PROGRAM.md section 12's table says: `stage-start` and `stage-end` logged (an
      empty report, `clean` computed); `blocked` ending in `dry-blocked`; `wait` with `pending` answered by
      `unit-accepted` (the simulated ledger: a plan task is DONE and its unit accepted once the unit has logged
      `unit-end`, since chain/dry-agent.mjs changes no ledger); `wait` with `runs` or `stopping` waited for (stub
      completion takes precedence over the clock); `wait` with `codes` and no live run consuming the next injected
      reading, or, with the readings exhausted, treated as untimed; any other `wait` with a `next_wake` advanced
      through the injected clock, or `dry-timeout` without one; a `wait` with `next_wake` null ending in
      `dry-held`; `retry`, `refresh`, `report`, `route` and `park` logged as `health` (with `unit-skipped` or `held`
      where the table says) and never executed; any `replan` logged (`attempted`, then `failed`) and ending with
      `dry-replan` (a dry run never plans); a `question-timeout` resolved by a `decision` in the run log, then
      `dry-replan`; `end` finishing the drain and logging `program-stop`. Exit 0 for `program-complete`, 1 for any
      other end, `dry-blocked`, `dry-replan`, `dry-held` or `dry-timeout`, 2 usage. Knobs for tests, in the
      pattern of chain/dry-agent.mjs: CHAIN_DRY_PROGRAM_STOP=<stage>
      (touch the program's STOP during that stage), CHAIN_DRY_PROGRAM_QUESTION=<stage> (log a `question` to the
      supervisor, which the dry supervisor answers, so the protocol's events are exercised),
      CHAIN_DRY_PROGRAM_COST=<usd per unit> (each dry session's n-th `unit-end` carries `cost_usd` n times that
      figure, cumulative as a real session's is, so the budget end is reachable), CHAIN_DRY_PROGRAM_FAULT=<stage>:<stop
      code> (end that stage's first run with that reason, so the playbook rows and the re-plan are exercised),
      CHAIN_DRY_PROGRAM_READINGS=<path> (a JSON file of headroom readings `next` uses instead of the machine's: one
      object, or a list consumed one per start attempt) and CHAIN_DRY_PROGRAM_CLOCK=<path> (a file holding the ISO
      time `next` and the driver use instead of the clock, so the wall clock, deadlines, retries and the waiter are
      tested without waiting). tests/program.test.mjs runs a two-stage fixture program to `program-complete`, one
      to `stop-file`, one to `budget`, one through a question and answer, one through a fault to `dry-replan`, one
      with an injected readings list that holds then admits, one with the clock through a retry, one ending
      `dry-held`, and a task-based fixture
      program (its plans name fixture tasks with a dependency across its two stages) to `program-complete`,
      asserting the program and run logs.
    check: { command: node --test tests/program.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      `orbit chain program ready <program>` is the program's fire-time pre-flight: program-check; the first
      stage's plans' full pre-flight (`chain/ready.mjs` gather and judge, with its dry run); plan-check and the
      dependency check alone for the later stages' plans (their cross-stage dependencies are not DONE until the
      earlier stage lands, so the hand-out rule would drop them); the grant; and the program dry run above, whose
      non-zero exit is a `dry-run-failed` block naming its reason. Its verdict uses the pre-flight's block, drop and
      warn classes and exit codes, and the program brief (NF-MUW7E2Q7RX8Y) runs it before `init`.
      tests/program.test.mjs covers a program that blocks on an invalid stage plan, one that passes with a
      cross-stage dependency not dropped, and one blocked by its dry run.
    check: { command: node --test tests/program.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/PROGRAM.md's command surface lists `program ready` and `program supervise --dry-run`, says a real program
      is driven by boundary sessions and the dry run exists for tests and plan authors, as docs/BATCH.md section 9
      says of `run.mjs supervise`; the new files have rows in tests/fixtures/review-coverage.json and docs/REVIEW.md.
    check: { command: "grep -q 'supervise' docs/PROGRAM.md && grep -q 'program ready' docs/PROGRAM.md", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

The program layer must be testable the way a run is: `run.mjs supervise --dry-run` exercises the supervisor's
decisions against chain/dry-agent.mjs with no model, and the pre-flight runs that dry run before every real start
(chain/ready.mjs dryRunPlan). The brainstorm note asks for the same at the program level, so the planner's
decision table, the stage sequencing, the budget and wall-clock ends and the message protocol are proved by tests
in CI rather than by a real program on a real backlog. It is also the program's own pre-flight: a program whose dry
run cannot finish must not be initialised.

Nothing in the dry run plans: `replan` ends it, because planning is the brief's (a model's) job and the dry run
exists to prove everything that is not. Keep it in chain/program.mjs beside `next`, sharing its code path, so the
decisions it exercises are the ones a real boundary session acts on, as `superviseDryRun` shares `decide` with the
real supervisor today.

Agent decision (2026-10-07, yolo): `supervise` reads a program file and returns the private program/run logs as JSON before removing its temporary directories; CLI `init` also requires a successful dry run. Why: plan authors need to exercise unlanded inputs, tests need durable evidence, and direct initialization must enforce the objective's dry-run gate. Alternatives: require an initialized program, retain temporary state, or rely only on the brief to run readiness.
