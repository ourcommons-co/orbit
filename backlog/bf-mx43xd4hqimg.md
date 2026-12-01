---
id: BF-MX43XD4HQIMG
title: Await child exit event before asserting exitCode in aristotle-player-leak tests
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Both `a held player rejects a reused owner PID` and `an unreadable owner probe still bounds the held player lifetime` in `tests/aristotle-player-leak.test.mjs` await Node ChildProcess exit settlement via `waitForExit` instead of reading `child.exitCode` immediately after OS `exited(child.pid)`, and a named regression test proves `waitForExit` avoids the `exitCode === null` race.
    check:
      command: grep -Fq 'waitForExit' tests/aristotle-player-leak.test.mjs && node --test tests/aristotle-player-leak.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: tests/aristotle-player-leak.test.mjs
    - kind: path
      ref: tests/fixtures/aristotle-player.mjs
  outputs:
    - kind: path
      ref: tests/aristotle-player-leak.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/aristotle-player-leak.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Observed in CI on PR #89 and PR #90 (run 46555790331, Ubuntu shard 1 job 142330469693, plus Wave 2 REPORT.md line 67).

Root cause: tests/aristotle-player-leak.test.mjs:77-79 (`a held player rejects a reused owner PID`) and :93-95 (`an unreadable owner probe still bounds the held player lifetime`) await `exited(child.pid)` (`process.kill(pid, 0)`) and then immediately assert `child.signalCode === null` and `child.exitCode === 0`. After the OS reaps the PID, Node libuv has not always dispatched the ChildProcess `exit` event yet, so `child.exitCode` is briefly `null`.

Fix: await the ChildProcess `exit` / `close` event via a shared `waitForExit(child, timeoutMs)` helper (failing closed with timeout details if the process survives), and keep a deterministic unit/regression test proving `waitForExit` waits for Node exit settlement after OS PID disappearance.
