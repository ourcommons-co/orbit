---
id: EN-MV3G8QA2MB3H
title: Write actuals into a task's file when it closes
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`backlog_cli done <id>` (and the program's unit acceptance) writes `actuals: {cost_usd, cycle_minutes, ci_attempts, first_pass, pr, run, unit, model}` from the run log when present, omitting unknown fields: absent means unknown, never zero."
    check:
      command: "node --test tests/backlog-cli.test.mjs tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Lint accepts the actuals block and refuses a malformed one; old tasks without it stay valid."
    check:
      command: "node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md (the built-in backlog) describes the actuals block."
    check:
      command: "grep -q 'actuals' docs/CONFIG.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-2-tooling-0-1, unit: 3, model: "claude-opus-5-5[1m]", cycle_minutes: 30 }
---

Actuals are captured per unit and per program (unit-end cost, cycle time, CI attempts, a first-pass proxy;
docs/research/program-calibration.md), but not kept: run and program logs live in `.orbit/`, which is gitignored, and
never reach the task. The training data for estimates against actuals is generated and then lost.

Agent decision (2026-10-11, yolo): keep actuals in the archived task file. Why: it is committed, synced across
machines, and already the unit of analysis. Alternatives: copy logs off the machine (rejected: a second store and a
manual step); a task database (rejected: no concurrency failure on record; revisit on a recorded lost update or a
query the files cannot answer in seconds).

Touches the task schema (an optional front-matter block).

Source: draft D12 of the 2026-10-10 triage brainstorm.
