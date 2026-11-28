---
id: EN-MWKQ8G6M6F2L
title: "Make a LOAD pane poll cheap: read the history's tail, keep one forecast for every menu, and read only the task files units name"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A pane's append reads the history's tail, adds no sample when another menu's is under nine seconds old, and prunes only when the file's first line is a day past retention; a check always records. tests/load-forecast.test.mjs drives appendSample, readRecent and pruneDue over a fixture history."
    check:
      command: "node --test --test-name-pattern='a pane reads the tail of its history' tests/load-forecast.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The pane makes its forecast from the whole history once, keeps it for five minutes and shows its age; `orbit load check` neither reads nor writes the kept forecast. The test drives ops/load.mjs main."
    check:
      command: "node --test --test-name-pattern='the pane forecasts from the whole history once' tests/load-forecast.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "readLoadState reads a unit's kind from the task file its id names (open, archived, or a folder down in the archive) and leaves a missing or mismatched file unknown."
    check:
      command: "node --test --test-name-pattern='kind is read from the task file its id names' tests/load-forecast.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md, LOAD: machine load, names the kept forecast file and its age mark, and the one-sample-per-interval rule; the changelog fragment says what the next update changes."
    check:
      command: "grep -q 'load-forecast.json' docs/OPS-MENU.md && grep -q 'as of N min ago' docs/OPS-MENU.md && test -f changelog.d/en-mwkq8g6m6f2l.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: "ops/load_forecast.mjs", ac: [AC1] }
    - { kind: path, ref: "ops/load.mjs", ac: [AC2] }
    - { kind: path, ref: "ops/load_state.mjs", ac: [AC3] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC4] }
  effects:
    writes: [ops/load.mjs, ops/load_forecast.mjs, ops/load_state.mjs, tests/load-forecast.test.mjs, docs/OPS-MENU.md, docs/research/machine-throttle.md, changelog.d/en-mwkq8g6m6f2l.md]
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 41.916177, session: 3b86543e-8440-4c09-9107-d48f1292bea6, usage: { input: 238, cache_creation: 319741, cache_read: 29197827, output: 126423 }, context_pct: 35.4 }
---

Route 3 of docs/research/machine-throttle.md, which the operator asked to have implemented (2026-11-18: "Land it - implement it").

The LOAD pane polls every 10 seconds in every open Ops menu and used 24% of a core on the machine measured: 1.75 CPU seconds and 309 MB a poll. A profile of one poll found two costs:

- `readLoadState` parsed every task file of every adopted backlog to learn the kind of each unit (0.58 s of 1.25 s). The note had not found this one; it is corrected in this change.
- `appendSample` returned `pruneHistory`, which reads and parses the whole 14-day history (47 MB) to draw a one-hour chart and a forecast whose slots are 15 minutes wide.

The change: a pane reads the last hour from the end of the file and decides a prune from the first line; several menus add one sample per interval between them; the forecast is made once from the whole history and kept for five minutes for every menu, with its age shown; and a unit's kind is read from the one task file its id names.

Freshness: the sensor reading stays at 10 seconds. The forecast line is a convenience display and says how old it is. `orbit load check` is action-gating: it records its own sample and reads its sensors when it runs, and never reads the kept forecast.

Measured after the change against a copy of the real history: 0.5 CPU seconds and 97 MB a poll.

Agent decision (2026-11-18, yolo): a task id that names no file in the backlog folder, its archive or one folder below the archive is `unknown`, with no fall-back to reading every task. Why: the fall-back ran on every poll on the machine measured, because old runs name tasks that no longer exist, and removed the whole saving. Alternatives: fall back to a full read on any miss (rejected: measured, no saving); cache a full read between polls (rejected: each poll is a new process, so it needs a cache file and an invalidation rule for a case the file name already answers).
