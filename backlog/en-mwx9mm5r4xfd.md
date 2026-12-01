---
id: EN-MWX9MM5R4XFD
title: "Stop long-lived backlog readers parsing every task file on every tick: reuse unchanged tasks across ledger reads"
type: EN
status: DONE
owner: agent
stream: implement
kind: refactor
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "tests/backlog-cli.test.mjs, tests/ops-backlog.test.mjs and tests/drain.test.mjs pass with none of their existing assertions edited."
    check:
      command: "node --test tests/backlog-cli.test.mjs tests/ops-backlog.test.mjs tests/drain.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: behaviour-unchanged
    text: "tests/ops-backlog.test.mjs has the test 'a second ledger read in one process sees every change to the task files': between two reads of a fixture backlog in one process, a task rewritten with a new status at the same byte length, a task whose criterion was marked done, a task moved into archive/, a new task and a deleted task each show in the second read exactly as a fresh process reads them, and a row returned by the first read is not altered by the second."
    check:
      command: "grep -q 'a second ledger read in one process sees every change to the task files' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: behaviour-unchanged
    text: "Review item, measured on macOS and recorded in the pull request: `node docs/research/harness-memory/backlog-ticks.mjs --reader drain --ticks 68 --nap 60 --every 4` on this repository's backlog reports cpu_ms of 150 or less and a footprint of 200 MB or less on every sample after tick 1 (before this change, on 2026-11-26 with 1,208 task files: 650 to 1,000 ms of CPU for each read and 227 to 314 MB)."
    check:
      command: "test -f docs/research/harness-memory/backlog-ticks.mjs && node docs/research/harness-memory/backlog-ticks.mjs --reader drain --ticks 3 --nap 0 --every 1 | node -e \"const s=require('fs').readFileSync(0,'utf8').split('\\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l));process.exit(s.length>1&&s.slice(1).every(x=>x.cpu_ms<=300)?0:1)\""
      expected_exit: 0
      timeout_s: 120
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: lib/backlog-index.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: ops/backlog_cli.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/ops-backlog.test.mjs, ac: [AC2] }
  effects:
    writes: ["ops/backlog_cli.mjs", "lib/backlog-source.mjs", "tests/ops-backlog.test.mjs", "tests/backlog-cli.test.mjs", "docs/research/harness-memory/backlog-ticks.mjs"]
    changes: []
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23154-b43e-70d0-bd26-809c94d64da8, usage: { input: 144172, cache_read: 13360896, output: 62176 }, context_pct: 37.3 }
---

## Review note (2026-11-27, checked at the head after #1584)

The spec block and routing fields were right. One check changed.

AC3's check ran the measurement script for three ticks and passed whatever it printed. It now reads the samples
and requires every one after the first to use 300 ms of CPU or less. Today each uses 700 to 1,050 ms (measured at
this head, 1,253 task files), so it fails; the criterion's own bar, 150 ms over the longer run on macOS, is still
measured and recorded in the pull request, and 300 leaves room for a loaded machine.

AC1 passes today and should: it holds the existing tests unedited while the reader changes.

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, findings F3 and F4). Orbit's long-lived backlog readers
hold 250 to 500 MB each although they retain about 70 MB. Measured on 2026-11-26 (16 GB laptop, 8 cores), by top's
MEM column and footprint(1), on this repository's backlog of 1,208 task files (11 MB, 723 of them archived):

- The Morse host of the dev copy, 43 minutes to 82 minutes old: 433 to 517 MB on 38 samples over 20 minutes, flat.
- A probe that repeats the drain supervisor's read once a minute for an hour: 227 to 314 MB, flat.
- The same read 600 times with no pause: 390 to 700 MB between collections, and 70 MB of heap after every forced
  collection, at tick 1 and at tick 600. Nothing leaks; the footprint is garbage V8 has not collected or returned.

## Root cause

`ledger()` (`ops/backlog_cli.mjs:263`) calls `readTasks` (`ops/backlog_cli.mjs:244`), which reads and parses every
task file, archive included, on every call: about 70 MB of allocation and 0.65 to 1.0 s of CPU each time. Two
processes call it on a timer for as long as they live:

- the Morse host, every 30 s: `ops/morse.mjs:274` calls `scheduleInputs`, which calls `ledger(b)` at
  `lib/morse/schedule.mjs:131`;
- the drain supervisor, every 60 s: `ops/drain.mjs:548`, in `gather`.

The observer already avoids this with a parse cache keyed by content hash (`lib/backlog-index.mjs:164`).

## What to change

Reuse a task's parsed record across reads in one process when its file has not changed (size, modification time in
nanoseconds and inode, or a content hash where the stat cannot tell), so a tick with no change allocates and parses
almost nothing. A one-shot command is unaffected. Rows handed out must not be shared mutable objects: AC2's last
clause. Rejected here with a measurement: a V8 heap cap on the readers (`--max-old-space-size=128` crashed the read
with an out-of-memory error; 192 held 280 MB and removes none of the CPU).

## Out of scope

A project's own backlog CLI, which the Morse host runs as a child (EN-MWX9MMD2PPTS). The observer and its
subscribers (EN-MWX9MMLK1GIH).

## Tests that prove it

The named test in tests/ops-backlog.test.mjs over a scratch backlog (`project()` in tests/backlog-cli.test.mjs shows
the fixture). The failure mode it must hold: a file rewritten within the same second at the same length, which a
cache keyed on whole-second modification time would miss.

## Checks that pass before the work

AC1 and AC3 pass before the work (`orbit backlog lint --run-checks`, 2026-11-26), and rightly: AC1 is a refactor's
promise that the existing tests pass unedited, and AC3's command only shows the probe runs. AC3's figures are the
review item, measured with the full command in its text and recorded in the pull request. AC2 fails until its named
test exists.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Only the drain reader remains in the measurement and regression scope; the Morse measurements are historical.


## Agent decisions

Agent decision (2026-12-01, yolo): cache parsed tasks per backlog with a bounded eight-backlog LRU, clone containers on hand-out, and repair the measurement probe to read drain only. Why: this preserves mutable caller records, limits retained checkouts and makes the reconciled drain measurement executable after Morse retirement. Alternatives: freeze returned rows (rejected: changes callers' mutation contract); retain the retired Morse import (rejected: prevents the required drain probe from starting).
