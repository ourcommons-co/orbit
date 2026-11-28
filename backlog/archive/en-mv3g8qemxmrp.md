---
id: EN-MV3G8QEMXMRP
title: "Add backlog_cli actuals: estimate at mint against the final task and its actuals"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [EN-MV3G8QA2MB3H]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`backlog_cli actuals` reports, for each closed task, points at mint against points at close, criteria added, removed or reworded, depends_on changes, days open and reopen count (all from the task file's git history), beside its `actuals`. It prints a table, or JSON with `--json`, and filters by kind and by origin where tasks carry it. Tested over a scratch repo with a task edited after mint."
    check:
      command: "node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "backlog/README.md lists the verb, and docs/CONFIG.md says what it reports."
    check:
      command: "grep -q 'actuals' backlog/README.md && grep -q 'backlog_cli.mjs actuals' docs/CONFIG.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-tooling-0-4, unit: 3, model: gpt-6.1-sol, pr: 182, cycle_minutes: 40, ci_attempts: 2, first_pass: false }
---

Every task file's mint commit already holds its points, criteria and depends_on at mint, so git history gives estimate
against final without new logging. Combined with EN-MV3G8QA2MB3H's actuals, this is the estimates-against-actuals
report the operator asked for.

Agent decision (2026-10-11, yolo): a read-only report command first. Alternatives: snapshot fields written at mint
(rejected: duplicates git and can drift); a new Ops row now (rejected: no data yet to show).

Source: draft D13 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): compare the earliest reachable committed task with its closed scope at HEAD;
count lifecycle transitions along HEAD's first-parent history, and report unknown history as null. Why: sibling
branch edits must not invent reopenings, later actuals updates must not move the close date, and uncommitted or
shallow history cannot prove a mint estimate. Alternatives: treating adjacent topological-log entries as lifecycle
transitions (rejected by a branching-history regression); new snapshot fields (duplicate Git history).
