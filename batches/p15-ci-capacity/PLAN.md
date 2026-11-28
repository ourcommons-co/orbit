---
plan_version: 1
batch: p15-ci-capacity
title: "Read GitHub Actions spend against its budget: the CI-capacity signal the drain holds on"
engine:
  provider: claude
  model: claude-opus-5-5[1m]
  reason: "operator: approved candidate A on 2026-11-04; models.prefer is claude; Claude 7d window 27% (resets 2026-11-09T18:00:00Z), Codex 7d window 90% (resets 2026-11-08T01:15:53Z)"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p15-ci-capacity/CURSOR.md
workspace:
  worktree: .claude/worktrees/p15-ci-capacity-unit-{unit}
  branch: feat/p15-ci-capacity-unit-{unit}
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 60
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: bf-mvwzrr37rayf
    title: Show GitHub Actions spend against its budget in TOKENS, block BATCH on a spent budget, collapse the hourly API pools and show where each reset came from
    scope:
      tasks:
        - BF-MVWZRR37RAYF
      paths:
        - ops/tokens.mjs
        - chain/headroom.mjs
        - tests/ops-tokens.test.mjs
        - tests/headroom.test.mjs
        - docs/OPS-MENU.md
        - docs/CONFIG.md
        - CHANGELOG.md
        - backlog/bf-mvwzrr37rayf.md
    acceptance:
      - Every acceptance criterion of BF-MVWZRR37RAYF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.
      - BF-MVWZRR37RAYF is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.
      - The unit's pull request is merged with its checks green.
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.
      - Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "The unit starts from the code on its base, not the task's description of it: ops/tokens.mjs already reads `usage/summary` for a machine file's `github.billing` organization (ba4581a5), so the task's claim that only the dead endpoint is called is stale. A machine file with `github.billing` keeps working as the organization scope, tested, and the pull request records the reconciliation as an agent decision. Every behaviour the criteria's text names is delivered and tested; AC1's check passing on the base proves nothing by itself."
    checks:
      - grep -q 'settings/billing/usage/summary' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs
      - "! grep -q 'settings/billing/actions' ops/tokens.mjs && ! grep -q 'actions min' tests/ops-tokens.test.mjs && node --test tests/ops-tokens.test.mjs"
      - grep -q 'tokens-gh-billing.json' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs
      - grep -q 'usage blocked' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs
      - grep -q 'API/hr' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs
      - grep -q 'resets disagree' ops/tokens.mjs && node --test tests/ops-tokens.test.mjs
      - grep -q 'headroom-actions-budget' chain/headroom.mjs && node --test tests/headroom.test.mjs
      - grep -q 'usage/summary' docs/OPS-MENU.md && grep -q 'API/hr' docs/OPS-MENU.md && grep -q 'resets disagree' docs/OPS-MENU.md && grep -q 'actionsWarnPct' docs/CONFIG.md
      - sed -n '/## \[Unreleased\]/,/^## \[/p' CHANGELOG.md | grep -q 'Actions spend'
      - node --test tests/scan.test.mjs
      - node ops/backlog_cli.mjs lint
---

# p15-ci-capacity

Stage plan of program 2026-11-04-1 (batches/2026-11-04-1/PROGRAM.md), stage `ci-capacity`: 1 unit, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
