---
plan_version: 1
batch: p14-design-map
title: "The design map: the subprocess-ownership and query-log bug fixes, then the entries file"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p14-design-map/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p14-design-map-unit-{unit}"
  branch: "fix/p14-design-map-unit-{unit}"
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
  - id: bf-mvprl0imccqm
    title: "Verify design-map subprocess ownership before completion cleanup"
    scope:
      tasks: [BF-MVPRL0IMCCQM]
      paths: ["ops/design_map_distill.mjs","ops/design_map_resident.mjs","tests/design-map-dev.test.mjs","tests/design-map.test.mjs","tests/design-map-mcp.test.mjs","backlog/bf-mvprl0imccqm.md"]
    acceptance:
      - "Every acceptance criterion of BF-MVPRL0IMCCQM holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVPRL0IMCCQM is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
    checks:
      - "node --test tests/design-map-dev.test.mjs tests/design-map.test.mjs"
      - "node --test tests/design-map-dev.test.mjs tests/design-map.test.mjs tests/design-map-mcp.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvob2khyx0de
    title: "Protect remaining generated map outputs from query-log targets"
    scope:
      tasks: [T-MVOB2KHYX0DE]
      paths: ["ops/design_map_merge.mjs","ops/design_map_assemble.mjs","ops/design_map_lint.mjs","ops/design_map_refresh.mjs","tests/design-map-mcp.test.mjs","docs/DESIGN-MAP.md","backlog/t-mvob2khyx0de.md"]
    acceptance:
      - "Every acceptance criterion of T-MVOB2KHYX0DE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVOB2KHYX0DE is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
    checks:
      - "grep -q 'query log protects remaining generated outputs' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvp7hqfgbq6a
    title: "Skip the YAML parse on record-validated reads with a build-time entries file"
    scope:
      tasks: [T-MVP7HQFGBQ6A]
      paths: ["ops/design_map.mjs","ops/design_map_mcp.mjs","ops/design_map_maps.mjs","ops/design_map_assemble.mjs","ops/design_map_lint.mjs","ops/design_map_merge.mjs","ops/design_map_refresh.mjs","ops/design_map_repair.mjs","ops/design_map_setup.mjs","lib/design-map-brief.mjs","tests/design-map.test.mjs","tests/design-map-mcp.test.mjs","tests/helpers/count-readmap-hook.mjs","tests/helpers/dispatch-brief-benchmark.mjs","tests/helpers/project-map-benchmark.mjs","docs/DESIGN-MAP.md","docs/research/dispatch-brief-latency.md","backlog/t-mvp7hqfgbq6a.md"]
    acceptance:
      - "Every acceptance criterion of T-MVP7HQFGBQ6A holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVP7HQFGBQ6A is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "After T-MVOB2KHYX0DE in this lane (the design-map modules it reads). tests/helpers/ops-fixture.mjs belongs to lane 0 of this stage: this unit uses it and does not change it. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
    checks:
      - "grep -q 'entries file:' tests/design-map.test.mjs && node --test --test-name-pattern='entries file:' tests/design-map.test.mjs"
      - "grep -q 'entries file:' tests/design-map-mcp.test.mjs && node --test --test-name-pattern='entries file:' tests/design-map-mcp.test.mjs"
      - "grep -q 'T-MVP7HQFGBQ6A' docs/DESIGN-MAP.md && grep -q 'T-MVP7HQFGBQ6A' docs/research/dispatch-brief-latency.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p14-design-map

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), re-plan of 2026-10-28: 3 units, one task each, in order. Each unit's `scope.paths` lists the files it is expected to change so the queued-pull-request handover can judge overlap. The program file holds the why, the order's reasons, the surfaces and the appetite.
