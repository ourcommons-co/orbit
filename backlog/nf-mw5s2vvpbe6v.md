---
id: NF-MW5S2VVPBE6V
title: Ops DIAGRAMS row and daily model-free diagram staleness check
type: NF
status: DONE
owner: agent
stream: ops
kind: ops-view
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-07
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: What the DIAGRAMS row and view show is built by pure functions in ops/diagrams.mjs (checkState, rowFor, statusText) tested over fixtures. orbit diagrams check runs the configured command's `check <rules>` per diagram and records fresh (exit 0), stale (exit 1) or could-not-be-checked (anything else) in <state>/diagrams/status.json, row, status.txt and an appended check-log.jsonl line; open renders through `render <rules>` and refuses a printed path that is not an existing absolute .html file.
    check:
      command: node --test tests/diagrams.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: The diagrams config key is validated (command string, non-empty items with unique ids, a label, and a rules file inside the checkout that exists) and documented in docs/CONFIG.md's Keys table.
    check:
      command: node --test tests/diagrams.test.mjs tests/config.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: Ops MAINTAIN shows a DIAGRAMS row after MEMORY, read from <state>/diagrams/row with no Node start, unavailable when the project names no diagrams; the help and glossary name it.
    check:
      command: node --test tests/ops-menu-sections.test.mjs tests/ops-help.test.mjs tests/operator-docs.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: docs/OPS-MENU.md has a DIAGRAMS section (row, badge levels, keys) and its "Behaviour the tests pin" list names tests/diagrams.test.mjs; docs/DIAGRAMS.md states the project-command contract.
    check:
      command: "grep -q '## DIAGRAMS: architecture, checked against the code' docs/OPS-MENU.md && grep -q 'tests/diagrams.test.mjs' docs/OPS-MENU.md && grep -q 'render <rules>' docs/DIAGRAMS.md"
      expected_exit: 0
---

A project lists its architecture diagrams and a check/render command in .orbit/config.json. orbit diagrams runs a daily model-free staleness check (installSchedule), records status, and the Ops MAINTAIN section shows a DIAGRAMS row with a fresh/stale badge that renders and opens a chosen diagram.

Sweep (2026-11-27, DO-MWXJLF7QVFTQ): landed, closed by proof. Its work merged in #1169 (merge 71958909, head ae7cafa9). At the sweep head 2f86f7a7 the non-suite checks AC1, AC2, AC3 and AC5 each exited 0; suite-green (AC4) is #1169's ci-ok run 42337614464 (success) and the push run 42342231031 on 71958909 (success). Closed with status DONE, not done, so no actuals were recorded for the sweep.
