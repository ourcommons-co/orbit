---
plan_version: 1
batch: p13-features
title: "Features: chained programs, the design map entries file, then the native Mirror adapter, dispatch and BATCH workers in dependency order"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p13-features/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p13-features-unit-{unit}"
  branch: "fix/p13-features-unit-{unit}"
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
    acceptance:
      - "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV5XYNR84HIN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "batches/PROGRAM-GRANT.md is unchanged; the operator decision of 2026-10-25 in the task is the design. No session or brief resumes a STOP-suspended queue."
    checks:
      - "grep -q 'program chain: queues, then inits the next program when this one ends' tests/program.test.mjs && grep -q 'program chain --tick is idempotent' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "grep -q 'program chain: STOP suspends the queue on terminal and on tick' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "grep -q 'program chain: a STOP scoped to program lets the queue continue' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "grep -q 'program chain: a suspended queue carries a recommendation and only the operator resumes it' tests/program.test.mjs && grep -q 'program watch: a suspended queue shows its recommendation and the resume command' tests/ops-program-watch.test.mjs && ! grep -rq 'queue resume' chain/briefs/ && node --test tests/program.test.mjs tests/ops-program-watch.test.mjs"
      - "grep -q 'program queue resume clears a STOP suspension and starts the head' tests/program.test.mjs && node --test tests/program.test.mjs"
      - "grep -q 'program chain' docs/PROGRAM.md && grep -q 'queue resume' docs/PROGRAM.md && grep -q 'queue resume' docs/OPS-MENU.md && grep -q 'per-project kill switch: no new work starts' batches/PROGRAM-GRANT.md && grep -q 'STOP and these caps remain binding under every grant' batches/PROGRAM-GRANT.md && node --test tests/program-spec.test.mjs tests/operator-docs.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvp7hqfgbq6a
    title: "Skip the YAML parse on record-validated reads with a build-time entries file"
    scope:
      tasks: [T-MVP7HQFGBQ6A]
    acceptance:
      - "Every acceptance criterion of T-MVP7HQFGBQ6A holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVP7HQFGBQ6A is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "grep -q 'entries file:' tests/design-map.test.mjs && node --test --test-name-pattern='entries file:' tests/design-map.test.mjs"
      - "grep -q 'entries file:' tests/design-map-mcp.test.mjs && node --test --test-name-pattern='entries file:' tests/design-map-mcp.test.mjs"
      - "grep -q 'T-MVP7HQFGBQ6A' docs/DESIGN-MAP.md && grep -q 'T-MVP7HQFGBQ6A' docs/research/dispatch-brief-latency.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mvoj06m8fwhs
    title: "Add a native Mirror process and session adapter for hosted Beam"
    scope:
      tasks: [NF-MVOJ06M8FWHS]
    acceptance:
      - "Implemented end: every acceptance criterion of NF-MVOJ06M8FWHS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "NF-MVOJ06M8FWHS is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "The native Mirror CLI is qualified from its official sources before flags are chosen; if a required native interface is unavailable, the unit ends routed with the specific constraint and no Codex-shaped flags are invented. No CLI is installed into the operator's environment."
    checks:
      - "node --test tests/mirror-adapter.test.mjs"
      - "grep -qF 'Mirror native adapter' docs/PROVIDERS.md && node --test tests/mirror-adapter.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: en-mvoj0anqa7fo
    title: "Dispatch backlog tasks to Mirror with native session resume and accounting"
    scope:
      tasks: [EN-MVOJ0ANQA7FO]
    acceptance:
      - "Implemented end: every acceptance criterion of EN-MVOJ0ANQA7FO holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "EN-MVOJ0ANQA7FO is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "After NF-MVOJ06M8FWHS in this lane (the adapter it uses). If that unit ended routed, this task has an unfinished dependency and is dropped at refresh (chain/briefs/AGENT.md); the program re-plans it."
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
    acceptance:
      - "Implemented end: every acceptance criterion of EN-MVOJ0ATHSDVY holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs."
      - "EN-MVOJ0ATHSDVY is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "After EN-MVOJ0ANQA7FO in this lane. If either predecessor ended routed, this task is dropped at refresh and the program re-plans it."
    checks:
      - "node --test tests/mirror-workers.test.mjs"
      - "node --test tests/mirror-workers.test.mjs tests/plan-check.test.mjs tests/harnesses.test.mjs tests/run.test.mjs tests/dispatch-headless.test.mjs"
      - "grep -qF 'Mirror workers' docs/BATCH.md && node --test tests/mirror-workers.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p13-features

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), stage `features`: 5 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
