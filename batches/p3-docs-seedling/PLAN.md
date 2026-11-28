---
plan_version: 1
batch: p3-docs-seedling
title: "Doc corrections, the Einstein method, the memory gate, resuming worktrees and seedling access with its second opinion"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p3-docs-seedling/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p3-docs-seedling-unit-{unit}"
  branch: "feat/p3-docs-seedling-unit-{unit}"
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
  - id: ops-menu-plan-debate
    title: "Drop the missing tools/plan-debate reference from OPS-MENU"
    scope:
      tasks: [DO-MV3FHHSSV6TF]
    acceptance:
      - "Every acceptance criterion of DO-MV3FHHSSV6TF holds and its check commands pass."
      - "DO-MV3FHHSSV6TF is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: yolo-spec-built
    title: "Mark the yolo design spec as built"
    scope:
      tasks: [DO-MV3FHHBJWU04]
    acceptance:
      - "Every acceptance criterion of DO-MV3FHHBJWU04 holds and its check commands pass."
      - "DO-MV3FHHBJWU04 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: program-plan-subjects
    title: "Make program-plan cover both subjects and mark proposed claims in docs"
    scope:
      tasks: [DO-MV3FHHOIOJHG]
    acceptance:
      - "Every acceptance criterion of DO-MV3FHHOIOJHG holds and its check commands pass."
      - "DO-MV3FHHOIOJHG is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: einstein-method
    title: "Einstein: research its method: lenses, evidence sources, the investigation cycle, agent configuration"
    scope:
      tasks: [RS-MV3GIZOBQST7]
    acceptance:
      - "Every acceptance criterion of RS-MV3GIZOBQST7 holds and its check commands pass."
      - "RS-MV3GIZOBQST7 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: memory-gate
    title: "Gate memory capture at inbox-add and tell agents when a memory is the right tool"
    scope:
      tasks: [EN-MV3G8QWSWHJZ]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8QWSWHJZ holds and its check commands pass."
      - "EN-MV3G8QWSWHJZ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: worktree-resume
    title: "Resume a worktree from its previous conversation, handoff or task record"
    scope:
      tasks: [EN-MV3G8PNPWKN9]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8PNPWKN9 holds and its check commands pass."
      - "EN-MV3G8PNPWKN9 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: worktrees-actions
    title: "Act on rows in the WORKTREES view: go to a live agent's tab, resume an idle worktree"
    scope:
      tasks: [EN-MV3G8PS98Q9W]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8PS98Q9W holds and its check commands pass."
      - "EN-MV3G8PS98Q9W is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: seedling-label
    title: "Label BRAINSTORM as SEEDLING and let a seedling resume its conversation"
    scope:
      tasks: [EN-MV3G8PWSIK5U]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8PWSIK5U holds and its check commands pass."
      - "EN-MV3G8PWSIK5U is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: seedling-access-open-web
    title: "Seedling access: open web, read everything, write Markdown only"
    scope:
      tasks: [EN-MV3G8Q5KY5XI]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8Q5KY5XI holds and its check commands pass."
      - "EN-MV3G8Q5KY5XI is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
  - id: run-the-second-opinion
    title: "Run the second opinion on triggers: from inside a seedling, and on a program file before it lands"
    scope:
      tasks: [EN-MV3G8R5VERFG]
    acceptance:
      - "Every acceptance criterion of EN-MV3G8R5VERFG holds and its check commands pass."
      - "EN-MV3G8R5VERFG is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
    checks:
      - "npm test"
---

# p3-docs-seedling

Stage `docs-seedling` of program 2026-10-11-3 (batches/2026-10-11-3/PROGRAM.md). 10 units, one task each, in dependency order, on Codex `gpt-6.1-sol`.
