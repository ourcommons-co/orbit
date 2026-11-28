---
plan_version: 1
batch: p15-dispatch-path
title: "Keep the live scan answering under repeated launches: observer pings, a narrow associations reply, and a refusal that names its cause"
engine:
  provider: claude
  model: claude-opus-5-5[1m]
  reason: "operator: approved candidate A on 2026-11-04; models.prefer is claude; Claude 7d window 27% (resets 2026-11-09T18:00:00Z), Codex 7d window 90% (resets 2026-11-08T01:15:53Z)"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p15-dispatch-path/CURSOR.md
workspace:
  worktree: .claude/worktrees/p15-dispatch-path-unit-{unit}
  branch: feat/p15-dispatch-path-unit-{unit}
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
  - id: t-mw1f5q4l989s
    title: Answer observer pings outside its queue and skip fresh work for clients that have gone
    scope:
      tasks:
        - T-MW1F5Q4L989S
      paths:
        - ops/backlog_observer.mjs
        - tests/backlog-state.test.mjs
        - backlog/t-mw1f5q4l989s.md
    acceptance:
      - Every acceptance criterion of T-MW1F5Q4L989S holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.
      - T-MW1F5Q4L989S is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.
      - The unit's pull request is merged with its checks green.
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.
      - Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
    checks:
      - grep -q 'a ping is answered during a reconcile and a departed client costs no reconcile' tests/backlog-state.test.mjs && node --test --test-name-pattern 'a ping is answered during a reconcile' tests/backlog-state.test.mjs
      - node --test tests/scan.test.mjs
      - node ops/backlog_cli.mjs lint
  - id: t-mw1aqk9g3j2e
    title: Ask the backlog observer for only the worktree and branch lists when the live scan needs associations
    scope:
      tasks:
        - T-MW1AQK9G3J2E
      paths:
        - ops/backlog_observer.mjs
        - ops/backlog_state.mjs
        - lib/backlog-state.mjs
        - tests/backlog-state.test.mjs
        - tests/backlog-refresh.test.mjs
        - backlog/t-mw1aqk9g3j2e.md
    acceptance:
      - Every acceptance criterion of T-MW1AQK9G3J2E holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.
      - T-MW1AQK9G3J2E is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.
      - The unit's pull request is merged with its checks green.
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.
      - Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "The pull request body reports a repeated-request measurement on this machine's real worktree count, against an observer started from the unit's code: back-to-back no-op fetch and fresh request rounds, at least 15, with the worktree count, the failures and the median and worst latency, beside T-MW1F5Q4L989S's baseline of 9 of 15. A result no better than the baseline is reported as a routed end, not a close."
    checks:
      - grep -q 'associations asks the observer for a narrow reply' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs tests/backlog-refresh.test.mjs
      - node --test tests/scan.test.mjs
      - node ops/backlog_cli.mjs lint
  - id: t-mw1aqk47vs1z
    title: Show why the live agent scan failed instead of asking the operator to try again
    scope:
      tasks:
        - T-MW1AQK47VS1Z
      paths:
        - lib/backlog-state.mjs
        - ops/backlog_view.mjs
        - ops/backlog.zsh
        - tests/ops-backlog.test.mjs
        - backlog/t-mw1aqk47vs1z.md
    acceptance:
      - Every acceptance criterion of T-MW1AQK47VS1Z holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.
      - T-MW1AQK47VS1Z is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.
      - The unit's pull request is merged with its checks green.
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.
      - Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
    checks:
      - grep -q 'a failed live scan names its cause in the dispatch refusal' tests/ops-backlog.test.mjs && node --test --test-name-pattern 'a failed live scan names its cause' tests/ops-backlog.test.mjs
      - node --test tests/scan.test.mjs
      - node ops/backlog_cli.mjs lint
---

# p15-dispatch-path

Stage plan of program 2026-11-04-1 (batches/2026-11-04-1/PROGRAM.md), stage `dispatch-path`: 3 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
