---
id: EN-MWX9MMD2PPTS
title: "Run a project's backlog CLI from the Morse host only when its backlog changed, not on every tick"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/morse-schedule.test.mjs has the test 'the host reads a project backlog CLI again only after a change': over a fixture project whose backlog CLI is a stub that appends one line for each call, five host ticks with nothing changed run `list --json` and `blockers --json` once each (before this change: five times each); a file changed under the project's backlog folder, a moved HEAD of the main checkout, and the staleness bound passing each cause one more pair of runs on the next tick; and a failed run is retried on the next tick, never cached."
    check:
      command: "grep -q 'the host reads a project backlog CLI again only after a change' tests/morse-schedule.test.mjs && node --test tests/morse-schedule.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MORSE.md, where it says Morse runs the CLI in the main checkout (`list --json` and `blockers --json`), says the host runs them again 'only when the backlog changed' (in those words) or the staleness bound passed, and names the bound."
    check:
      command: "grep -q 'only when the backlog changed' docs/MORSE.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: lib/morse/schedule.mjs, ac: [AC1] }
    - { kind: path, ref: tests/morse-schedule.test.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/MORSE.md, ac: [AC2] }
  effects:
    writes: ["lib/morse/schedule.mjs", "ops/morse.mjs", "tests/morse-schedule.test.mjs", "docs/MORSE.md"]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21c7d-e57f-7603-845e-d226dd176956, usage: { input: 59207, cache_read: 1050240, output: 8226 }, context_pct: 15.9 }
---

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F3 and question Q2). In a project with its own
backlog CLI, the Morse host starts that CLI twice on every tick, whether or not anything changed. The report that
opened the research saw a fresh `list --json` child at 54 to 176 MB and a quarter of a core on two samples four
minutes apart; this task's measurement settles the cadence.

## Measured (2026-11-26)

A fixture project whose `backlog.cli` is a stub that logs each call, read five times through this checkout's
`scheduleInputs`: five `list --json` and five `blockers --json` runs. With the default interval that is two child
processes every 30 s, 240 an hour, for as long as the host lives. The footprint of each child is the project's own
(its CLI, its backlog); the cadence is Orbit's.

## Root cause

- `ops/morse.mjs:274`: the host's loop calls `scheduleInputs` at the top of every iteration, unconditionally, and
  sleeps `DEFAULT_INTERVAL` (`lib/morse/host.mjs:32`, 30 s) between iterations.
- `lib/morse/schedule.mjs:134` and `:135`: for a backlog that is not Orbit's built-in one, `scheduleInputs` calls
  `cliRows` for `list --json` and again for `blockers --json`; `cliRows` (`lib/morse/schedule.mjs:106`) is a
  `spawnSync` of the project's CLI.

## What to build

Keep the last good rows in the host and run the CLI again only when the backlog may have changed: a change under the
project's backlog folder in the main checkout, a move of the main checkout's HEAD, or a staleness bound (a few
minutes; name it in docs/MORSE.md) for sources the two signals cannot see. A failed read is never kept. The
`orbit morse schedule` command reads fresh every time, as now.

## Out of scope

The built-in backlog, which the host reads in its own process (EN-MWX9MM5R4XFD).

## Tests that prove it

tests/morse-schedule.test.mjs, with a stub CLI in a scratch project. A stub stands in for the process boundary only:
the test asserts the rows the host acted on after each change, and counts the stub's log lines only to show the
runs that did not happen.

Agent decision (2026-11-27, yolo): Keep custom CLI rows in a host-owned cache for at most five minutes, invalidated by recursive folder metadata and main HEAD. Why: avoids idle subprocesses while bounding external-source staleness without watcher lifecycle management. Alternatives: filesystem watchers (rejected: missed events and platform-dependent lifecycle); TTL alone (rejected: delays local backlog edits).
