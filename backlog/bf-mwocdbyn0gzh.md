---
id: BF-MWOCDBYN0GZH
title: "The backlog observer's startup wait tells a slow-starting observer from a missing one, so a loaded runner does not fail REFRESH"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWOCD5PE7MDU
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A backlog-state client that starts the observer waits for one that is still starting: with a stand-in observer (spawned through an injected `spawn`) that takes the owner lock at once and answers `ping` only after the startup wait has passed the old bound of 40 polls of 50 ms (counted on an injected `now` and `pause`, never a sleep), `ensureObserver` (lib/backlog-state.mjs) resolves once the stand-in answers, and a request then gets the stand-in's reply. The case 'a client waits for an observer that is still starting' in tests/backlog-observer-startup.test.mjs holds it. On the parent commit the same scenario with the real spawn and a stand-in that answers after three seconds rejects with 'backlog observer unavailable; inspect collector ownership in the state directory'; record that run in this file."
    check:
      command: "grep -q 'a client waits for an observer that is still starting' tests/backlog-observer-startup.test.mjs && node --test tests/backlog-observer-startup.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "The wait stays bounded and its failures say why: a spawned observer that exits while no live owner holds the lock ends the wait at once with a message naming its exit code; a live owner that never answers ends it at the startup bound (a named constant, counted on the injected `now`) with a message naming the owner's pid and that it did not answer; neither message is the old 'inspect collector ownership' text alone. The cases 'a client reports an observer that exited before it answered' and 'a client gives up on an owner that never answers' in tests/backlog-observer-startup.test.mjs hold them, and tests/backlog-state.test.mjs and tests/backlog-refresh.test.mjs pass unchanged."
    check:
      command: "grep -q 'a client reports an observer that exited before it answered' tests/backlog-observer-startup.test.mjs && grep -q 'a client gives up on an owner that never answers' tests/backlog-observer-startup.test.mjs && node --test tests/backlog-observer-startup.test.mjs tests/backlog-state.test.mjs tests/backlog-refresh.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/backlog-state.mjs }
    - { kind: path, ref: ops/backlog_observer.mjs }
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: path, ref: tests/backlog-state.test.mjs }
    - { kind: path, ref: tests/backlog-refresh.test.mjs }
    - { kind: path, ref: tests/helpers/owned-processes.mjs }
    - { kind: doc, ref: docs/research/test-reliability.md }
  outputs:
    - { kind: interface, ref: "ensureObserver's startup wait: waits for a live, starting owner up to a named bound; ends at once, saying why, when the spawned observer exits with no live owner", ac: [AC1, AC2] }
  effects:
    writes: ["lib/backlog-state.mjs", "tests/backlog-observer-startup.test.mjs", "tests/fixtures/review-coverage-extra/backlog-observer-startup.json"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1fdda-ca39-7b72-8517-1f1101838eb0, usage: { input: 93675, cache_read: 2701952, output: 16210 }, context_pct: 40.6 }
---

A backlog-state client that has to start the observer gives it two seconds, and a cold start on a loaded machine can
take longer, so a command that reads the backlog fails with 'backlog observer unavailable'. Seen on main's push run
44483503956 (commit c21dcf56, 2026-11-19), attempt 1, shard `test (ubuntu-latest, 1)`: tests/backlog-refresh.test.mjs,
'REFRESH releases terminal programs, ended stages and disposed tasks', subtest 'ended stage', failed with

```
Error: live backlog scan failed: backlog-state: backlog observer unavailable; inspect collector ownership in the state directory
    at scanLive (file:///home/runner/work/orbit/orbit/ops/backlog_refresh.mjs:164:40)
```

and the rerun passed. No open task covers it: BF-MWESTRQOJVVM is a watch update that arrives late, BF-MWEUQWFZFIEG a
BACKLOG subscriber whose startup error is lost, BF-MWG7D4XQ1M07 slow watcher closes on macOS. A red push run on main
blocks that commit's version tag.

## What is wrong

Confirmed in the code on origin/main (b0752c35):

- `ensureObserver` (lib/backlog-state.mjs:74-91) pings with a 1 s deadline; on ENOENT or ECONNREFUSED it spawns
  ops/backlog_observer.mjs detached and unref'd, then polls 40 times: a 50 ms pause, then a ping with a 500 ms deadline,
  retrying only ENOENT and ECONNREFUSED. After the 40th it throws 'backlog observer unavailable; inspect collector
  ownership in the state directory' (:90). The bound is about two seconds of wall time, whatever the machine's load.
- The spawned observer (ops/backlog_observer.mjs `serve`, :42-60) loads its modules, takes the owner lock (`claim`,
  :18-41), imports `node:sqlite`, opens its index and only then listens on the socket. On a loaded runner that cold
  start is what the two seconds must cover.
- The wait does not watch the child it spawned. If `claim` returns null (another live process holds the owner lock) the
  child returns at once and the client polls on for two seconds; if the child crashes, the same. The message is the same
  in all three cases, and none of them says which.
- Each REFRESH test fixture has its own HOME, so each starts its own observer cold (`statePaths`, :12-24, is under the
  HOME's `.cache/orbit/backlog-state`).

## Root-cause hypothesis

The startup wait is a fixed wall-clock bound shorter than a cold start on a loaded runner, and it cannot tell an
observer that is still starting from one that is gone. Confirming evidence: a stand-in observer that takes the lock and
answers after three seconds makes `ensureObserver` reject on the parent commit, and a cold start of the real observer
timed on a loaded runner (or under `orbit load run` locally) approaches or passes two seconds. Refuting evidence would be the spawned observer recorded as exited, or
the lock held by another live process, at the time of the failure: then the fix is the ownership path, and this task
says so before changing code.

On parent `6642a344`, `node --test .orbit/startup-evidence/parent.test.mjs` failed. The temporary harness called
`snapshot(..., { fresh: true, reply: 'associations' })` in a private HOME and used a child preload to defer
`Server.listen` by 3000 ms after the real spawn and claim. At 2094 ms, lib/backlog-state.mjs:90 threw
`backlog observer unavailable; inspect collector ownership in the state directory`. The recorded owner was still
alive and the same pid and start identity answered a direct ping at 3153 ms. This confirms the polling failure
without requiring a guess about process ownership on the original CI runner.

`orbit load run --priority side -- node .orbit/startup-evidence/measure.mjs` timed eight concurrent, unmodified
observer processes from spawn to first ping, each with a new HOME. On eight local cores at load averages
6.22/15.95/21.26 they took 187–262 ms. This sample did not reach two seconds. A five-second deadline covers the
3153 ms slow-listen reproduction plus over six times the slowest local cold start in scheduling margin.

Agent decision (2026-11-21, yolo): allow five seconds from spawn for a ping, with early exit when no live owner remains. Why: this covers the three-second reproduction and leaves measured cold-start headroom. Alternatives: keep two seconds (rejected: the parent failed while its owner was alive); wait indefinitely while a pid exists (rejected: a hung owner would block REFRESH).

## How

Follow templates/kinds/bugfix.md: reproduce on the parent commit first.

1. Give `ensureObserver` seams: an injectable `spawn` (default: the real observer), `now` and `pause`, and a named
   startup bound. Keep the module's exports as they are otherwise.
2. After spawning, watch the child's `exit`. While the owner lock names a live process (its pid and start identity, as
   `claim` writes it) that has not answered, keep polling until the bound. When the child has exited and no live owner
   holds the lock, stop at once and say the observer exited (code or signal). Past the bound, name the owner's pid and
   that it did not answer. Choose the bound from evidence (a cold start's measured time on a loaded runner) and record
   it here; do not only raise the number.
3. tests/backlog-observer-startup.test.mjs, with tests/fixtures/review-coverage-extra/backlog-observer-startup.json
   mapping every module it imports to it, then run tests/review-inventory.test.mjs. Stand-in observers are real child
   processes owned through tests/helpers/owned-processes.mjs (R3), coordinated by handshakes (R4).
4. Search for siblings: another client-side spawn-then-poll with a fixed wall-clock bound goes under Found work.

Agent decision (2026-11-20, yolo): mint a new task rather than append the sighting to BF-MWESTRQOJVVM, BF-MWEUQWFZFIEG or BF-MWG7D4XQ1M07. Why: none of them is about the client's startup wait; this failure throws from `ensureObserver` before any watch, subscriber or close is involved. Alternatives: append to BF-MWESTRQOJVVM as another observer flake under load (rejected: its criteria are the watch update's, and a fix there would not touch this code path); record the sighting nowhere (rejected: a red main push run blocks a version tag).

Agent decision (2026-11-20, yolo): the new cases go in a new file, tests/backlog-observer-startup.test.mjs, not tests/backlog-state.test.mjs. Why: BF-MWESTRQOJVVM and BF-MWG7D4XQ1M07, both open, write tests/backlog-state.test.mjs, and this task has no `depends_on` on them. Alternatives: add the cases to tests/backlog-state.test.mjs (rejected: a rebase conflict with whichever lands second); depend on those tasks (rejected: holds a two-point fix behind two unrelated ones).

## Tests that prove it

- 'a client waits for an observer that is still starting', 'a client reports an observer that exited before it
  answered', 'a client gives up on an owner that never answers': tests/backlog-observer-startup.test.mjs, over a
  temporary HOME (and so a private state directory), with stand-in observers as AC1 and AC2 describe.
- tests/backlog-state.test.mjs and tests/backlog-refresh.test.mjs pass unchanged with the real observer.

## Checks

The fixed client received an indexed associations reply at 3209 ms with the same three-second listen delay and a
committed fixture base. Startup now watches the spawned child, checks a competing owner's pid and process birth,
and uses the remaining monotonic deadline for each ping. A child that exits during a ping is also reported by
its exit code. The deterministic regression file covers this alongside the slow, hung, contended and stale-owner cases.

PR run 44900400201 exposed an exit-delivery race on Node 22.23.5. With a silent detached child and no IPC
channel to keep the client alive, the exit case failed locally with “Promise resolution is still pending but
the event loop has already resolved”. The client now unreferences the child in a finally block after the
startup wait settles. Exit-only stand-ins have no IPC channel, so the test exercises that lifetime directly.

## Found work

`ops/keep_awake.mjs` (`control`, after `system.launch`) polls the helper's published port for five seconds.
A helper that exited and one that is still starting can both produce “keep-awake helper failed to start”.
Keep Awake is outside the drain initiative.

## Out of scope

- The observer's own startup time (module loading, the index).
- The watch, subscriber and close defects of BF-MWESTRQOJVVM, BF-MWEUQWFZFIEG and BF-MWG7D4XQ1M07.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on BF-MWOCD5PE7MDU for ordering only (lane order). It needs none of that task's behaviour.
