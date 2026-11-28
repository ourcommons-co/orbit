---
id: T-MVNF9LUWJEBU
title: "Guard that no test coordinates by the wall clock (R4)"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/no-clock-coordination.test.mjs statically fails on a literal sleep used as coordination (setTimeout/sleep of 500 ms or more awaited before an assertion) and on a real elapsed-time assertion outside ORBIT_PERF_CHECK, naming file and line; it fails on the parent commit (seven files) and passes after they are converted to handshakes (a file the child writes atomically, an event, a pipe)."
    check:
      command: "test -f tests/no-clock-coordination.test.mjs && node --test tests/no-clock-coordination.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The converted files pass: every test file the guard named on the parent commit is in this unit's diff and its own node --test run passes; the ORBIT_PERF_CHECK performance budgets still run only in their isolated steps."
    check:
      command: "node --test tests/no-clock-coordination.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 18.93215, session: ed70be21-f5bc-42ba-ae2b-63c63ea40838, usage: { input: 2276, cache_creation: 338786, cache_read: 16231081, output: 161518 } }
---

Rule R4 and recommendation F2 of docs/research/test-reliability.md (RS-MV6CIQ15LUIL, #689): time as the coordinator is the largest class in the record (30 failures), and the report orders this guard first. It turns BF-MVLHWQVF83I6 and T-MVG44YQFNNVZ from investigations into conversions under the guard.

Found at the project-map stage end of program 2026-10-23-1, from a deferred unit-end item, and minted under program slot 22.

Agent decision (2026-10-25, yolo): mint this as an agent-owned bugfix at the project-map stage end. Why: the unit could not mint (plan mint: none), and the item names a concrete failing rule or defect with its evidence. Alternatives: hold it as found-held for a brainstorm (rejected: the report already specifies it and the slots allow it); fold several rules into one task (rejected: each guard converts its own files and closes its own open rows).

## Cause (confirmed, 2026-10-30)

The suite had no rule against coordinating by the wall clock, so each of the record's 30 conversions was local and
the next fixture slept again. The guard written here, tests/no-clock-coordination.test.mjs, reproduces that on the
parent commit 8357089a: run against that tree it names 66 lines in 30 files (45 literal pauses of 500 ms or more,
21 upper bounds on a real elapsed time), seven of them in the two open rows' neighbours and the rest in fixtures the
report never counted (it said seven files). Command: `node --test tests/no-clock-coordination.test.mjs` on the parent
tree, failing in `R4: no test coordinates by the wall clock` with every file:line listed. After the conversions the
same command passes, and each named file's own `node --test` run passes (ops-ui 251/251, group runs 149, 215, 549,
429 and 79 tests green).

Fix: the rule (literal pauses from 500 ms up to the 30 s hang threshold, deadline timers excepted; elapsed ceilings,
`ORBIT_PERF_CHECK` lines excepted; `clock-allow: <reason>` on the line or the line above exempts a real-time negative
or a claim about production source) and the conversions: a child that publishes its pid and a bounded `exited` poll
(backlog-lint, design-map-project, aristotle), an observed poll count (the landed mint watcher), a drawn frame or
focus marker (install, the FOR YOU PTY), a forked-children count (cache stop), a sent-file gate for a signal landing
inside a locked section (load-forecast, state-safety), a second run a later watch round picks up (ops-tooling), a
rejecting deadline in place of a resolving pause (state-safety), hangs that only the kill ends (einstein, program,
program-dry-launch, PTY deadline, tokens hang loop) and, for the ceilings, the semantic assertion that already stood
beside them (timeout outcome, ETIMEDOUT, signal, retry count, the single observed publication).

## Agent decisions

Agent decision (2026-10-30, yolo): keep the two refresh-fixture windows (600 ms, 3600 ms) under `clock-allow` and mint T-MVTSY2QFM8L2 for them. Why: the windows are load-bearing in nine tests across three files and the conversion needs the PTY driver to acknowledge a sent key; that is a unit of its own, not a line in this one. Alternatives: convert them here (rejected: it changes the driver and eight PTY tests, beyond the guard's unit); drop the windows (rejected: the tests that send a key inside a pending reload would prove nothing).

Agent decision (2026-10-30, yolo): a pause of 30 s or more is read as a hang stand-in and not refused. Why: every real deadline in the record is under 30 s, and such a pause ends only by a kill, so it coordinates nothing; requiring a reason on each of the fourteen hangs would add comments that say the same thing. Alternatives: refuse every literal (rejected: fourteen identical annotations); refuse none above the production deadlines (rejected: no single number).

Agent decision (2026-10-30, yolo): do not add a `tests/`-change selection rule for the new guard in ops/test_affected.mjs. Why: tests/static-safety.test.mjs's rules on `tests/` (raw pgrep, raw ps) are enforced the same way, by the pull request's full CI run, and the selection tests pin exact arrays that the rule would change in many places. Alternatives: select the guard on every tests/ change (rejected: a dozen expectation edits in selection tests for a rule CI already applies); a coverage row per test file (rejected: the guard reads every file by design).

## Found work

- T-MVTSY2QFM8L2: Gate the refresh fixtures' pending windows on an observed poll instead of a literal sleep.
