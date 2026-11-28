---
id: EN-MWKRJQUH59IO
title: Reuse the PROGRAMS pane's reading while no run or program record changed and nothing is live
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The stamp of the run and program records changes when a record is appended to, added, removed or written two folders down; a reading is quiet only with no live run and every program ended or unreadable; a kept reading is reused only while quiet, unchanged and under a minute old; and ops/menu_programs.mjs reads the records only when the kept reading does not stand."
    check:
      command: "node --test --test-name-pattern='quiet reading' tests/ops-chain-watch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md, Live refresh, says when the pane keeps a reading and when it reads every pass."
    check:
      command: "grep -q 'at least once a minute; with a live run or an open program' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: "ops/menu_programs.mjs", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: [changelog.d/en-mwkrjquh59io.md, ops/menu_programs.mjs, ops/chain_watch.mjs, tests/ops-chain-watch.test.mjs, docs/OPS-MENU.md]
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 56.640193, session: 3b86543e-8440-4c09-9107-d48f1292bea6, usage: { input: 307, cache_creation: 357359, cache_read: 41882493, output: 152149 }, context_pct: 39.4 }
---

Route 5 of docs/research/machine-throttle.md, which the operator asked to have implemented (2026-11-18: "Land it - implement it").

The PROGRAMS pane re-read every chain run's log and re-evaluated every program every 3 seconds in every open Ops menu: 10% of a core for two menus on the machine measured, with no run live. A profile of one pass (0.35 s) put 0.19 s in evaluating ten ended programs and 0.13 s in reading 55 run logs.

The change: while no run is live and every program has ended (or is unreadable), the pane keeps its reading until the size or modification time of a run or program file changes, and for at most a minute, since an idle tile's age is drawn to the minute.

Freshness: with a live run or an open program the pane reads every pass, as before, so the tile an operator acts on keeps its 3 seconds. A quiet reading can only change when a record is written, which the stamp sees on the next pass.

Measured over 20 passes against the main checkout's records: 0.93 s of CPU, down from 5.27 s.

Agent decision (2026-11-18, yolo): reuse the whole reading when quiet, not a per-run parse cache as the note proposed. Why: the profile showed program evaluation, not log parsing, was the larger share, and a per-run cache would not touch it. Alternatives: cache each run's parsed log by stamp (rejected: leaves the 0.19 s of program evaluation); slow the poll to 10 seconds (rejected: a live run's tile is what the operator acts on).
