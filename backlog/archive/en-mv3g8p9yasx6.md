---
id: EN-MV3G8P9YASX6
title: Stamp each task's origin when it is minted
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`backlog_cli.mjs new` writes `origin: {by: agent, program, run, unit}` when CHAIN_RUN_ID and CHAIN_UNIT are set (chain/launch-agent.sh exports them; program only when the run belongs to one), else `origin: {by: operator}`. Lint accepts the field and refuses a malformed one; old tasks without it stay valid."
    check:
      command: "node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`list --json` carries origin, and the BACKLOG view can filter by it."
    check:
      command: "node --test tests/backlog-cli.test.mjs tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md (the built-in backlog) describes the origin field and its values."
    check:
      command: "grep -q 'by: agent' docs/CONFIG.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Nothing on a task says who minted it or from where, so an agent mint cannot be told from an operator's. Stamp it at
mint. It feeds EN-MV3G8P5G3HS2's intake report, the found-work sweep (EN-MV3G8PJ55TNX), seedling provenance
(EN-MV3G8Q15H3WU) and estimates against actuals (EN-MV3G8QEMXMRP).

Touches the task schema (an optional front-matter field).

Source: draft D5b of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-11, yolo): BACKLOG filters by origin through its existing fzf query: each row with an origin
ends with a dim `by:agent` or `by:operator`, which fzf matches (`--with-nth=3..`), and the preview's state line says
`minted by run <run> unit <n> (program <p>)` or `minted by the operator`. Why: the view has no other filter; the type
code is filterable the same way, so no new key or lens. Alternatives: a new lens or a filter key.

Agent decision (2026-10-11, yolo): the unit is the last `unit-start` the agent's own session logged in the run log,
CHAIN_UNIT before its first one; Ops → MINT (backlog_mint.mjs) stamps the same way as `new`; `create()` defaults to
`{ by: operator }`, and the origin is written as one flow line like `route`. Why: run.mjs's own recovery reads the
current unit the same way, and every mint path then stamps. Alternatives: a CHAIN_CURRENT_UNIT variable the agent
must export, which a continuing agent can forget.
