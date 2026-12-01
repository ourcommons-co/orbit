---
id: EN-MWX9MMLK1GIH
title: Stop the backlog observer sending, storing and its subscribers re-parsing the whole snapshot on every publish
type: EN
status: DONE
owner: agent
stream: implement
kind: refactor
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-unchanged
    text: "tests/backlog-state.test.mjs and tests/ops-backlog.test.mjs pass with none of their existing assertions edited: a subscriber still sees a direct write through the watchers, a fresh snapshot is still fresh, and a stale source is still reported stale."
    check:
      command: "node --test tests/backlog-state.test.mjs tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: behaviour-unchanged
    text: "tests/backlog-state.test.mjs has the test 'a reconcile that changed nothing publishes nothing a subscriber must parse': with the real observer watching a fixture repository, a subscriber that has its first snapshot receives, across three reconciles in which no task file, worktree or base moved, no further full snapshot (at most a line of a few hundred bytes saying the state still holds), and after one task file changes it receives that change and ends with the same ledger a fresh `snapshot` request returns."
    check:
      command: "grep -q 'a reconcile that changed nothing publishes nothing a subscriber must parse' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: behaviour-unchanged
    text: "Review item, measured on macOS and recorded in the pull request: `node docs/research/harness-memory/observer.mjs --minutes 3` on this repository reports the observer at 200 MB or less and the subscriber at 130 MB or less at every minute (before this change, on 2026-11-26 with 24 worktrees and 1,208 task files: 327 to 354 MB and 230 to 274 MB), and its database_bytes does not grow between minute 1 and minute 3."
    check:
      command: "test -f docs/research/harness-memory/observer.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_observer.mjs }
    - { kind: path, ref: lib/backlog-index.mjs }
    - { kind: path, ref: lib/backlog-state.mjs }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: ops/backlog_observer.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: lib/backlog-index.mjs, ac: [AC1, AC3] }
    - { kind: path, ref: tests/backlog-state.test.mjs, ac: [AC2] }
  effects:
    writes: ["ops/backlog_observer.mjs", "lib/backlog-index.mjs", "lib/backlog-state.mjs", "ops/backlog_view.mjs", "ops/menu_state.mjs", "ops/unblock_view.mjs", "tests/backlog-state.test.mjs"]
    changes: []
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23154-ec5a-78c0-8fa1-7574f996e0db, usage: { input: 136294, cache_read: 10041984, output: 49897 }, context_pct: 38.7 }
---

## Review note (2026-11-27, checked at the head after #1584)

Agent decision (2026-12-01, yolo): keep full snapshot requests and the SQLite layout compatible, suppress unchanged generations by parsed-record identity and source/Git state, and request an explicit BACKLOG projection for the view. Why: existing callers and restart guarantees stay intact while quiet reconciles stop sending bodies and rewriting derived records. Alternatives: introduce a delta protocol (rejected: reconnect and recovery need additional state); compact the installed database automatically (rejected: retained free pages are reusable and changing the live database is outside this task).

Agent decision (2026-12-01, yolo): leave AC1 and AC4 local marks unset and propose closure conditional on the final head's full CI evidence. Why: the new socket and storage regressions and macOS memory probe pass, while unchanged five-second cold-read tests time out on the shared host at load averages above 200; CI supplies an independent check without altering their assertions. Alternatives: widen the existing deadlines (rejected: violates the refactor's unchanged assertions); stop other workers to obtain local green (rejected: outside this session's ownership).

One field changed: the tier hint said standard beside `complexity: complex`; it is now frontier. The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

AC1 and AC3 pass today, and that is by design: AC1 holds the existing tests unedited while the observer changes,
and AC3's check only confirms the measurement script is there. The measurement itself (the observer's and the
subscriber's memory over three minutes) is recorded in the pull request, as AC3's text says. AC2 names a new test
and fails today.

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F6). The backlog observer and each process that
subscribes to it hold several times what they retain. Measured on 2026-11-26 (16 GB laptop, 8 cores), by top's MEM
column and footprint(1), on this repository (24 worktrees, 1,208 task files):

- The user's observer, two days old: 221 to 473 MB on 36 samples over 20 minutes.
- This checkout's observer under a scratch HOME with one subscriber: 322 to 366 MB within a minute of starting, and
  48 to 71 MB of heap after a forced collection. The gap is garbage, not data.
- Its subscriber, `ops/backlog_view.mjs subscribe`: 230 to 274 MB. On the live machine the same view read 255 MB at
  14 s old, `ops/menu_state.mjs --serve` 198 MB at 19 s and up to 317 MB, `ops/unblock_view.mjs` 182 MB at 18 s.
- 20 snapshots reached the subscriber in four minutes. One is a single JSON line of 12 MB; the subscriber keeps
  3.2 MB of it (`ledger.json`).

## Root cause

- `lib/backlog-index.mjs:397` builds a new snapshot on every reconcile, with a new `generation` whether or not
  anything changed, holding every landed row with its body, the projected ledger, every observation and every
  worktree.
- `ops/backlog_observer.mjs:206` publishes after every reconcile, and `ops/backlog_observer.mjs:124` sends each
  subscriber the snapshot through `send` (`ops/backlog_observer.mjs:72`), a `JSON.stringify` of the whole value for
  each subscriber.
- `lib/backlog-index.mjs:413` writes the same serialised snapshot to SQLite on every reconcile. On the measured
  machine the database file was 534 MB for 36 MB of rows.
- `ops/backlog_view.mjs:906`: the subscriber parses each line in full and republishes its own files from it.

## What to change

The agent chooses, with the probe as evidence: publish only when the content a subscriber reads changed (compare a
digest, keep the generation still); send a subscriber the projection it uses, not the landed rows with bodies; store
the snapshot only when it changed. AC2 fixes the observable contract. Say in the pull request what the database file
does over the probe's three minutes, and whether its size on a long-lived machine is free pages or growth.

## Related, and not the same cause

BF-MWG7D4XQ1M07 (TODO) is the observer's CPU: closing file watchers blocks its event loop. This task is its memory
and has a different cause, so it is not folded in. BF-MWAO0VWN2PXJ (TODO) is its socket folder under /tmp.
EN-MWX9MM5R4XFD is the same symptom in the processes that read the backlog without the observer.

## Tests that prove it

tests/backlog-state.test.mjs against the real observer, as 'observer concurrent startup and subscribers share a
collector; direct writes arrive through watchers' does. The failure mode: a subscriber that connects after a quiet
period still gets a full, fresh first snapshot.

## Checks that pass before the work

AC1 and AC3 pass before the work (`orbit backlog lint --run-checks`, 2026-11-26), and rightly: AC1 is a refactor's
promise that the existing tests pass unedited, and AC3's command proves only that the probe is there. AC3's figures
are the review item, measured with the probe and recorded in the pull request. AC2 fails until its named test
exists.

## Measurement (2026-12-01)

`node docs/research/harness-memory/observer.mjs --minutes 3`, macOS, this repository with 9 worktrees and 1,321 task files:

| Minute | Observer | Subscriber | database_bytes |
| --- | --- | --- | --- |
| 1 | 142 MB | 36 MB | 15114240 |
| 2 | 135 MB | 36 MB | 15114240 |
| 3 | 146 MB | 30 MB | 15114240 |

A diagnostic run also stayed at generation 2, the same base and 9 worktrees throughout, with 137/140/142 MB for the observer, 41 MB for the subscriber, and 15,114,240 database bytes throughout. Earlier runs during task/worktree changes grew by 24 KB; the quiet generation does not rewrite SQLite (also checked byte-for-byte in the socket regression). A read-only inspection of the long-lived database found 534,355,968 bytes total, of which 507,523,072 were free pages (123,907 of 130,458 pages, 4,096 bytes each). Those reusable pages are left in place; there is no migration or live compaction.
