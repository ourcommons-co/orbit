---
id: BF-MX43XD4HQIMG
title: Await child exit event before asserting exitCode in aristotle-player-leak tests
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22fe2-e756-7331-a779-85a9a62ed222, usage: { input: 36368, cache_read: 256640, output: 3128 }, context_pct: 10.5 }
---

Observed in CI on PR #89 and PR #90 (run 46555790331, Ubuntu shard 1 job 142330469693, plus Wave 2 REPORT.md line 67).

Root cause: tests/aristotle-player-leak.test.mjs:77-79 (`a held player rejects a reused owner PID`) and :93-95 (`an unreadable owner probe still bounds the held player lifetime`) await `exited(child.pid)` (`process.kill(pid, 0)`) and then immediately assert `child.signalCode === null` and `child.exitCode === 0`. After the OS reaps the PID, Node libuv has not always dispatched the ChildProcess `exit` event yet, so `child.exitCode` is briefly `null`.

Fix: await the ChildProcess `exit` / `close` event via a shared `waitForExit(child, timeoutMs)` helper (failing closed with timeout details if the process survives), and keep a deterministic unit/regression test proving `waitForExit` waits for Node exit settlement after OS PID disappearance.

## Investigation

Hypothesis before the fix: the OS probe in tests/aristotle-player-leak.test.mjs:77 and :93 can return true while Node has not dispatched ChildProcess exit and exitCode remains null. Confirm by synchronously probing a real short-lived child until OS exit, then running the existing poll-and-assert sequence; refute if exitCode is already settled before Node can dispatch events.

Agent decision (2026-12-01, yolo): keep the ChildProcess wait helper local to this test file and reproduce with a real child while event dispatch is blocked by synchronous OS probes. Why: this confines the fix to the specified output and deterministically exercises the reported race. Alternatives: increase polling delays (rejected: timing does not guarantee Node settlement); export a repository-wide helper (rejected: broadens this task without another caller).

Reproduction against the unchanged parent behavior: added a test-only wrapper around the original `until(() => exited(child.pid), ...)` sequence, then ran `node --test --test-name-pattern='waitForExit waits' tests/aristotle-player-leak.test.mjs`. It failed deterministically with `null !== 0` at the exitCode assertion, after the OS probe returned true. No implementation fix had been applied.

Confirmed cause: synchronous OS probes can see the child ended while preventing libuv from dispatching exit, leaving exitCode null. The shared local helper now waits on Node's exit event, handles already-settled normal/signalled exits, rejects on spawn errors, and rejects with PID, deadline and exit state on timeout. Both held-player tests use it within their original time bounds. The fixture is unchanged.

## Validation and closure

AC1 command passed (all five player-leak tests). The deterministic real-child regression is retained as the durable invariant; timeout and already-settled signal paths are covered too. Sibling search across tests and nearby Aristotle callers found no additional OS-exit-then-exitCode assertions; other PID probes only assert OS disappearance. No found work was minted.

Proposed closure is conditional on final-head ci-ok and merge. AC2 remains locally unset; the full suite is not run locally under AGENTS.md. Final-head CI evidence belongs in the pull request body.
