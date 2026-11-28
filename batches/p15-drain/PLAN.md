---
plan_version: 1
batch: p15-drain
title: The continuation study, then the opt-in drain loop built on what it recommends
engine:
  provider: claude
  model: claude-opus-5-5[1m]
  reason: "operator: approved candidate A on 2026-11-04; models.prefer is claude; Claude 7d window 27% (resets 2026-11-09T18:00:00Z), Codex 7d window 90% (resets 2026-11-08T01:15:53Z)"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p15-drain/CURSOR.md
workspace:
  worktree: .claude/worktrees/p15-drain-unit-{unit}
  branch: feat/p15-drain-unit-{unit}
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
  - id: t-mw1m7leimiz5
    title: Study same-session continuation against relaunch from a handover in the chain run logs
    scope:
      tasks:
        - T-MW1M7LEIMIZ5
      paths:
        - docs/research/handover-continuation.md
        - docs/README.md
        - backlog/t-mw1m7leimiz5.md
    acceptance:
      - Every acceptance criterion of T-MW1M7LEIMIZ5 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.
      - T-MW1M7LEIMIZ5 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.
      - The unit's pull request is merged with its checks green.
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.
      - Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "The Findings say that unit `ci_attempts` since #727 sum every non-cancelled branch run rather than the contract's definition (T-MW1G3UHXXI25 is open and outside this program), so that measure is read with that caveat."
    checks:
      - test -f docs/research/handover-continuation.md && grep -q '^## Method' docs/research/handover-continuation.md && grep -q '^## Findings' docs/research/handover-continuation.md && grep -q '^## Recommendations' docs/research/handover-continuation.md && grep -qi 'cumulative' docs/research/handover-continuation.md && grep -q 'unit-end' chain/run.mjs
      - grep -q 'T-MW1M7LR0RHTS' docs/research/handover-continuation.md && grep -q 'proposed' docs/research/handover-continuation.md && node --test tests/scan.test.mjs
      - node --test tests/scan.test.mjs
      - node ops/backlog_cli.mjs lint
  - id: t-mw1m7lr0rhts
    title: Build an opt-in drain loop that dispatches an umbrella task's ready children unattended
    scope:
      tasks:
        - T-MW1M7LR0RHTS
      paths:
        - docs/research/handover-continuation.md
        - ops/drain.mjs
        - ops/backlog_cli.mjs
        - bin/orbit
        - lib/operator-help.mjs
        - tests/drain.test.mjs
        - tests/drain-stop.test.mjs
        - tests/drain-scope.test.mjs
        - tests/backlog-cli.test.mjs
        - docs/DRAIN.md
        - docs/README.md
        - docs/AGENT-REFERENCE.md
        - docs/OPS-MENU.md
        - backlog/README.md
        - CHANGELOG.md
        - batches/DRAIN-GRANT.md
        - backlog/t-mw1m7lr0rhts.md
    acceptance:
      - Every acceptance criterion of T-MW1M7LR0RHTS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.
      - T-MW1M7LR0RHTS is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.
      - The unit's pull request is merged with its checks green.
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.
      - Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - The unit reads docs/research/handover-continuation.md from the merged base before designing the drain's per-task launch and retry, and the pull request body says which of its recommendations the drain follows and why any is not followed. Its `scope.paths` name that file so the run gate holds this unit until the study has landed.
      - "batches/DRAIN-GRANT.md records the terms the operator approved on 2026-11-04 in the plan of program 2026-11-04-1 (batches/2026-11-04-1/PROGRAM.md, section Operator approval), and no wider ones: unattended drain launches on Orbit's backlog only, at most 2 workers, the standing grant's terms per task, no `--hard` default."
      - "Retry eligibility is defined apart from the hand-out rule, which refuses the IN_PROGRESS, IN_REVIEW and held states an unfinished attempt can leave: a task this drain launched, whose run has ended without landing and which no live agent holds, is eligible for its one continuation, and an open pull request is waited on, never relaunched. Tests cover a kill between launch and the attempt row, an existing worktree, and an open pull request."
      - Every member lands in exactly one report outcome. A member never started because it is operator-owned, DEFERRED or BLOCKED, or because STOP or a hard limit came first, is reported under blocked with that reason named, and the loop does not call the drain complete while one remains; tests cover STOP with unlaunched members and an operator-owned member.
      - "Fold-in stays finite and visible: only mints stamped with this drain's id enter scope, and when folded-in tasks outnumber the initiative's members the loop writes a `limit-warning` row and a report line; under `--hard` it stops launching, as with the other limits."
    checks:
      - node --test tests/drain.test.mjs
      - node --test tests/drain-stop.test.mjs
      - node --test tests/drain-scope.test.mjs tests/backlog-cli.test.mjs
      - "test -f docs/DRAIN.md && test -f batches/DRAIN-GRANT.md && grep -q 'orbit drain' docs/AGENT-REFERENCE.md && grep -q 'via: drain' backlog/README.md && grep -q 'drain' CHANGELOG.md && grep -q 'grant_sha256' docs/DRAIN.md"
      - node --test tests/scan.test.mjs
      - node ops/backlog_cli.mjs lint
---

# p15-drain

Stage plan of program 2026-11-04-1 (batches/2026-11-04-1/PROGRAM.md), stage `drain`: 2 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
