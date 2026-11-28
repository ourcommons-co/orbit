---
plan_version: 1
batch: docs-memory
title: "Doc corrections, the Einstein method, the memory gate and resuming worktrees"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/docs-memory/CURSOR.md
workspace:
  worktree: ".claude/worktrees/docs-memory-unit-{unit}"
  branch: "feat/docs-memory-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 8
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
---

# docs-memory

Stage `docs-memory` of program 2026-10-11-2 (planned and reviewed for program 2026-10-11-1, which was never initialised). The three one-point doc corrections first (DO-MV3FHHSSV6TF clears the
OPS-MENU reference the Socrates rename waits on); the Einstein method research, which opens the Einstein chain; the
memory gate at inbox-add; then resuming a worktree from its conversation, handoff or task record, before the two
tasks that depend on it: acting on WORKTREES rows and the SEEDLING label with a seedling's resume.
