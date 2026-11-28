---
plan_version: 1
batch: p14-research-jev-gate
title: "The Jev injection gate on the brief-time retrieval sample"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p14-research-jev-gate/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p14-research-jev-gate-unit-{unit}"
  branch: "fix/p14-research-jev-gate-unit-{unit}"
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
  - id: t-mvqbnm05yqek
    title: "Measure a Jev yes/no injection gate on the brief-time retrieval sample before any injection trial"
    scope:
      tasks: [T-MVQBNM05YQEK]
      paths: ["docs/research/design-map-brief-gate.md","docs/research/design-map-brief-gate/**","docs/research/design-map-jev-rerank/**","docs/research/design-map-dev/**","docs/README.md","backlog/t-mvqbnm05yqek.md"]
    acceptance:
      - "Implemented end: every acceptance criterion of T-MVQBNM05YQEK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "T-MVQBNM05YQEK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "T-MVQBNLWO24T9 landed in stage test-guards (lane 1). If that unit ended routed, this task has an unfinished dependency and is dropped at refresh; the program re-plans it. The OpenRouter key is read from one named environment variable; if it is absent, the unit ends routed ops with `access:` whatever the predecessor's outcome, and lands no report as a result. When it runs, the gate's question text and its sha256, the development/held-out split by seed and the decision rule are committed before the first request; the committed replay and metric files recompute every figure in the report without network, the threshold is chosen on the development half and reported on the other, and the pull request body names the replay command and its output."
    checks:
      - "f=docs/research/design-map-brief-gate.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q 'nine in ten' $f && grep -qi 'p95' $f"
      - "f=docs/research/design-map-brief-gate.md; grep -q 'bounded-model-routing.md' $f && grep -q 'program-caching.md' $f && grep -q 'design-map-brief-gate.md' docs/README.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p14-research-jev-gate

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), re-plan of 2026-10-28: 1 unit, one task each, in order. Each unit's `scope.paths` lists the files it is expected to change so the queued-pull-request handover can judge overlap. The program file holds the why, the order's reasons, the surfaces and the appetite.
