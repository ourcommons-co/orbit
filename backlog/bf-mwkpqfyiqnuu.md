---
id: BF-MWKPQFYIQNUU
title: Stop the backlog observer collecting harness observations for nobody, and probing every Claude project folder on each collection
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With no harness subscriber, the observer collects harness observations only when a request asks: tests/backlog-state.test.mjs waits past two timer periods and finds exactly one more collection for one more request. It fails on the code before the fix."
    check:
      command: "node --test --test-name-pattern='shared harness requests reuse one collection' tests/backlog-state.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The incremental transcript reader remembers which Claude project folders hold a session's transcript and probes every folder again only after LOCATE_MS, or on every collection while none is found; a direct collect with no reader still probes them all."
    check:
      command: "node --test --test-name-pattern='transcript folders are probed once' tests/harness-observations.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: "ops/backlog_observer.mjs", ac: [AC1] }
    - { kind: path, ref: "lib/harness-observations.mjs", ac: [AC2] }
  effects:
    writes: [ops/backlog_observer.mjs, lib/harness-observations.mjs, ops/agent_holds.mjs, tests/backlog-state.test.mjs, tests/harness-observations.test.mjs]
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 29.830299, session: 3b86543e-8440-4c09-9107-d48f1292bea6, usage: { input: 178, cache_creation: 273915, cache_read: 19353669, output: 99931 }, context_pct: 30.7 }
---

Route 2 of docs/research/machine-throttle.md, which the operator asked to have implemented (2026-11-18: "Land it - implement it").

The backlog observer used 26% of a core on the machine measured, for two reasons that note records:

- **It collected for nobody.** The 500 ms timer re-collected every harness entry whose sample was two seconds old, subscriber or not (`ops/backlog_observer.mjs`), for 60 seconds after each request. With two Ops menus open and no tab watcher, that was 313 collections for 14 reads. A `harness` request already refreshes a sample two seconds old, so the timer added nothing a reader could see. The plan collector beside it already requires a subscriber.
- **Each collection probed every Claude project folder for every live session** (`collect` in `ops/agent_holds.mjs`): 74.7% of a collection's CPU on a machine with 5,868 folders.

The fix: the timer and the file-event path collect only for a subscribed entry, and the incremental transcript reader remembers the folders that hold each session's transcript for `LOCATE_MS` (10 seconds, the cadence process discovery already has). No cadence a reader sees changes: a subscriber still gets a collection every two seconds, a request still gets a sample no older than two seconds, and an action-time `collect` (no reader) still probes every folder.

Measured after the change with the note's M5 probe: a warm collection costs 7 ms of CPU, down from 128 ms.
