---
plan_version: 1
batch: p14-features
title: "Features: chained programs, then the native Mirror adapter, dispatch and BATCH workers"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p14-features/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p14-features-unit-{unit}"
  branch: "fix/p14-features-unit-{unit}"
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
  - id: nf-mv5xynr84hin
    title: "Chain programs durably: start the next program when this one ends, under the same grant and caps"
    scope:
      tasks: [NF-MV5XYNR84HIN]
      paths: ["chain/program.mjs","chain/program-runtime.mjs","chain/program-model.mjs","chain/program-events.mjs","chain/program-check.mjs","chain/program-boundary.mjs","chain/program-state.mjs","chain/briefs/**","ops/program_watch.mjs","lib/operator-help.mjs","tests/program.test.mjs","tests/program-boundary.test.mjs","tests/ops-program-watch.test.mjs","tests/program-spec.test.mjs","tests/operator-docs.test.mjs","docs/PROGRAM.md","docs/OPS-MENU.md","docs/research/program-intake-policy.md","backlog/nf-mv5xynr84hin.md"]
    acceptance:
      - "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV5XYNR84HIN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "batches/PROGRAM-GRANT.md is unchanged; the operator decision of 2026-10-25 in the task is the design. No session or brief resumes a STOP-suspended queue. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
    checks:
      - "grep -q 'program chain: queues, then inits the next program when this one ends' tests/program.test.mjs && grep -q 'program chain --tick is idempotent' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "grep -q 'program chain: STOP suspends the queue on terminal and on tick' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "grep -q 'program chain: a STOP scoped to program lets the queue continue' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "grep -q 'program chain: a suspended queue carries a recommendation and only the operator resumes it' tests/program.test.mjs && grep -q 'program watch: a suspended queue shows its recommendation and the resume command' tests/ops-program-watch.test.mjs && ! grep -rq 'queue resume' chain/briefs/ && node --test tests/program.test.mjs tests/ops-program-watch.test.mjs"
      - "grep -q 'program queue resume clears a STOP suspension and starts the head' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "grep -q 'program chain' docs/PROGRAM.md && grep -q 'queue resume' docs/PROGRAM.md && grep -q 'queue resume' docs/OPS-MENU.md && grep -q 'per-project kill switch: no new work starts' batches/PROGRAM-GRANT.md && grep -q 'STOP and these caps remain binding under every grant' batches/PROGRAM-GRANT.md && node --test tests/program-spec.test.mjs tests/operator-docs.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mvoj06m8fwhs
    title: "Add a native Mirror process and session adapter for hosted Beam"
    scope:
      tasks: [NF-MVOJ06M8FWHS]
      paths: ["chain/harnesses.mjs","chain/transports/**","chain/launch-agent.sh","tests/mirror-adapter.test.mjs","tests/harnesses.test.mjs","tests/dispatch-headless.test.mjs","tests/operator-docs.test.mjs","tests/operator-help.test.mjs","tests/helpers/ops-fixture.mjs","docs/PROVIDERS.md","lib/operator-help.mjs","backlog/nf-mvoj06m8fwhs.md"]
    acceptance:
      - "Implemented end: every acceptance criterion of NF-MVOJ06M8FWHS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "NF-MVOJ06M8FWHS is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "The native Mirror CLI is qualified from its official sources before flags are chosen; if a required native interface is unavailable, the unit ends routed with the specific constraint and no Codex-shaped flags are invented. No CLI is installed into the operator's environment. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
    checks:
      - "node --test tests/mirror-adapter.test.mjs"
      - "grep -qF 'Mirror native adapter' docs/PROVIDERS.md && node --test tests/mirror-adapter.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mvoj0anqa7fo
    title: "Dispatch backlog tasks to Mirror with native session resume and accounting"
    scope:
      tasks: [EN-MVOJ0ANQA7FO]
      paths: ["chain/**","ops/agents.zsh","ops/backlog.zsh","ops/stranded_resume.mjs","ops/task_actuals.mjs","ops/dispatch_headless.mjs","tests/mirror-dispatch.test.mjs","tests/ops-tooling.test.mjs","tests/ops-tooling-agent-holds.test.mjs","tests/ops-backlog.test.mjs","tests/backlog-cli.test.mjs","tests/dispatch-headless.test.mjs","tests/helpers/ops-fixture.mjs","tests/operator-docs.test.mjs","tests/operator-help.test.mjs","docs/OPS-MENU.md","docs/PROVIDERS.md","lib/operator-help.mjs","backlog/en-mvoj0anqa7fo.md"]
    acceptance:
      - "Implemented end: every acceptance criterion of EN-MVOJ0ANQA7FO holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "EN-MVOJ0ANQA7FO is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "After NF-MVOJ06M8FWHS in this lane (the adapter it uses). If that unit ended routed, this task has an unfinished dependency and is dropped at refresh (chain/briefs/AGENT.md); the program re-plans it. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
    checks:
      - "node --test tests/mirror-dispatch.test.mjs"
      - "node --test tests/mirror-dispatch.test.mjs tests/ops-tooling.test.mjs tests/ops-tooling-agent-holds.test.mjs tests/ops-backlog.test.mjs tests/backlog-cli.test.mjs"
      - "grep -qF 'Beam (Mirror)' docs/OPS-MENU.md && node --test tests/mirror-dispatch.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mvoj0athsdvy
    title: "Run BATCH workers through the native Mirror adapter"
    scope:
      tasks: [EN-MVOJ0ATHSDVY]
      paths: ["chain/**","ops/dispatch_headless.mjs","tests/mirror-workers.test.mjs","tests/plan-check.test.mjs","tests/harnesses.test.mjs","tests/run.test.mjs","tests/dispatch-headless.test.mjs","tests/helpers/ops-fixture.mjs","tests/operator-docs.test.mjs","tests/operator-help.test.mjs","docs/BATCH.md","docs/PROVIDERS.md","lib/operator-help.mjs","backlog/en-mvoj0athsdvy.md"]
    acceptance:
      - "Implemented end: every acceptance criterion of EN-MVOJ0ATHSDVY holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "EN-MVOJ0ATHSDVY is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
      - "After EN-MVOJ0ANQA7FO in this lane. If either predecessor ended routed, this task is dropped at refresh and the program re-plans it. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
    checks:
      - "node --test tests/mirror-workers.test.mjs"
      - "node --test tests/mirror-workers.test.mjs tests/plan-check.test.mjs tests/harnesses.test.mjs tests/run.test.mjs tests/dispatch-headless.test.mjs"
      - "grep -qF 'Mirror workers' docs/BATCH.md && node --test tests/mirror-workers.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p14-features

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), re-plan of 2026-10-28: 4 units, one task each, in order. Each unit's `scope.paths` lists the files it is expected to change so the queued-pull-request handover can judge overlap. The program file holds the why, the order's reasons, the surfaces and the appetite.
