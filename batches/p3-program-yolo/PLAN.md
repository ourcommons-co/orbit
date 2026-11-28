---
plan_version: 1
batch: p3-program-yolo
title: "The dispatch environment and program pane fixes, the yolo scoping role and the decisions it governs, the lesson step, the idea-note decisions log, dropped-discovery sweeps, fixed program scope and mid-program admission"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p3-program-yolo/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p3-program-yolo-unit-{unit}"
  branch: "feat/p3-program-yolo-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: dispatched-orbit-task-sessions
    title: "Dispatched Orbit task sessions inherit another project's ORBIT_* environment"
    scope:
      tasks: [BF-MV3K4HKXAPYN]
    acceptance:
      - "Every acceptance criterion of BF-MV3K4HKXAPYN holds and its check commands pass."
      - "BF-MV3K4HKXAPYN is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: show-stopping-and-the
    title: "Show stopping and the terminal reason in the Ops program status pane"
    scope:
      tasks: [BF-MV3QT28J3033]
    acceptance:
      - "Every acceptance criterion of BF-MV3QT28J3033 holds and its check commands pass."
      - "BF-MV3QT28J3033 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: give-yolo-a-scoping
    title: "Give yolo a scoping role so BRAINSTORM, MINT and /unblock consult the operator"
    scope:
      tasks: [NF-MV3G8ORUXYLF]
    acceptance:
      - "Every acceptance criterion of NF-MV3G8ORUXYLF holds and its check commands pass."
      - "NF-MV3G8ORUXYLF is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: require-considered-options-with
    title: "Require considered options with reasons in every yolo agent decision"
    scope:
      tasks: [EN-MV3G8OWFKNEZ]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8OWFKNEZ holds and its check commands pass."
      - "EN-MV3G8OWFKNEZ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: give-dispatched-sessions-the
    title: "Give dispatched sessions the same found-work step as BATCH units"
    scope:
      tasks: [EN-MV3G8P0X9CBE]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8P0X9CBE holds and its check commands pass."
      - "EN-MV3G8P0X9CBE is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: ask-every-unit-and
    title: "Ask every unit and dispatched task for one lesson at its end"
    scope:
      tasks: [EN-MV3G8REXSNH5]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8REXSNH5 holds and its check commands pass."
      - "EN-MV3G8REXSNH5 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "Tests write memory only under a temporary HOME; no test or check touches the operator's ~/.claude."
    checks:
      - "npm test"
  - id: keep-a-decisions-log
    title: "Keep a decisions log in the idea note and carry it, with provenance, into minted tasks"
    scope:
      tasks: [EN-MV3G8Q15H3WU]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8Q15H3WU holds and its check commands pass."
      - "EN-MV3G8Q15H3WU is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: sweep-dropped-discoveries-into
    title: "Sweep dropped discoveries into /unblock"
    scope:
      tasks: [EN-MV3G8PJ55TNX]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8PJ55TNX holds and its check commands pass."
      - "EN-MV3G8PJ55TNX is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: record-fixed-program-scope
    title: "Record fixed program scope and add the intake report"
    scope:
      tasks: [EN-MV3G8P5G3HS2]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8P5G3HS2 holds and its check commands pass."
      - "EN-MV3G8P5G3HS2 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: admit-a-found-task
    title: "Admit a found task mid-program only on a verified blocking claim, and route critical ones"
    scope:
      tasks: [EN-MV3G8PEKU47S]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8PEKU47S holds and its check commands pass."
      - "EN-MV3G8PEKU47S is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
---

# p3-program-yolo

Stage `program-yolo` of program 2026-10-11-3 (batches/2026-10-11-3/PROGRAM.md). 10 units, one task each, in dependency order, on Codex `gpt-6.1-sol`.
