---
plan_version: 1
batch: beam-trial
title: "The bounded open-weight trial: Beam 1.0 through the Codex door, five low-risk units under the evaluation gate"
engine:
  provider: codex
  model: "reflection/beam-1.0-501b-a23b"
  model_provider: openrouter
  reason: "gate-trial: stage 2 of the evaluation gate on the candidate the intake research ranked first"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/beam-trial/CURSOR.md
workspace:
  worktree: ".claude/worktrees/beam-trial-unit-{unit}"
  branch: "feat/beam-trial-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 5
  wall_clock_hours: 12
  budget_usd_per_agent: 50
  agent_minutes: 60
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: live-scan-counters-atomic
    title: "Publish BACKLOG live-scan generation counters atomically"
    scope:
      tasks: [BF-MVTEXCPRUDP7]
    acceptance:
      - "Every acceptance criterion of BF-MVTEXCPRUDP7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVTEXCPRUDP7 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
    checks:
      - "node --test tests/scan.test.mjs tests/ops-backlog.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: docs-test-live-config
    title: "Isolate the caching handover docs test from live checkout configuration"
    scope:
      tasks: [BF-MVTHOF42T3CB]
    acceptance:
      - "Every acceptance criterion of BF-MVTHOF42T3CB holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVTHOF42T3CB is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
    checks:
      - "node --test tests/scan.test.mjs tests/operator-docs.test.mjs tests/config.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: latency-calibration
    title: "Refresh stale latency calibration in the remaining Ops and MEMORY timing tests"
    scope:
      tasks: [BF-MVTFBPFS5XYS]
    acceptance:
      - "Every acceptance criterion of BF-MVTFBPFS5XYS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVTFBPFS5XYS is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
    checks:
      - "node --test tests/scan.test.mjs tests/ops-latency.test.mjs tests/ops-memory-view.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: affected-eval-imports
    title: "Select tests that import ops modules inside spawned node eval programs"
    scope:
      tasks: [BF-MVTHB3NU2BYH]
    acceptance:
      - "Every acceptance criterion of BF-MVTHB3NU2BYH holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "BF-MVTHB3NU2BYH is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
    checks:
      - "node --test tests/scan.test.mjs tests/test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: affected-lib-imports
    title: "Select tests that directly import lib modules without coverage routes"
    scope:
      tasks: [T-MVTP1RMMMNKM]
    acceptance:
      - "Every acceptance criterion of T-MVTP1RMMMNKM holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVTP1RMMMNKM is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# The bounded open-weight trial

Stage 2 of the evaluation gate (docs/research/routing-evidence.md, "Evaluation gate") on the candidate the intake
research ranked first (docs/research/model-intake-harnesses.md, "Bounded trial"): Reflection's Beam 1.0 501B-A23B,
served by OpenRouter and run by Codex through the open-weight door (docs/BATCH.md, "The open-weight door"). The task
is CH-MVHREO6SD9QN; the grant (given 2026-10-22), the dollar cap and the stop rule are in `authorisation.md` beside
this plan. Stage 0 was recorded in the research note on 2026-10-22, and the operator said go on 2026-10-30.

## Why these five

The gate's stage 2 takes at most five real units of low-risk kinds: docs, or bugfixes at two points or fewer. The
five first named here (DO-MV4DWZQNE2IM, DO-MV8PXAKBYIK7, BF-MV60OAWALZ9T, T-MVI3YB5ZDS78, T-MVIAADD8LA9H) all closed
before the run could start, so on 2026-10-30 they were replaced by five open bugfixes of one or two points that no
other lane was working on: BF-MVTEXCPRUDP7 (1), BF-MVTHOF42T3CB (1), BF-MVTFBPFS5XYS (2), BF-MVTHB3NU2BYH (2) and
T-MVTP1RMMMNKM (2). The last two share tests/test-affected.test.mjs, so they run in this order, one after the other;
the run is serial. Each task carries its own acceptance criteria and checks; the unit's checks above are its affected
tests, and the full suite is CI's.

## How the trial is read

Each unit lands or fails like any BATCH unit and its task's `actuals` become a routing-ledger row carrying this
plan's `engine.reason`. After the run, `ops/backlog_cli.mjs ledger --gate codex/reflection/beam-1.0-501b-a23b`
computes the stage-2 verdict against the incumbent on the same kinds; the admit-or-reject decision is the operator's
and is recorded, with its reason, in the research note's `## Trial record`.

## Standing decisions

1. Flaky reds (program 2026-10-21-3's standing decision 1): if a CI attempt fails only on tests/ops-backlog.test.mjs
   `view writes nothing` (BF-MVFC51PRDC2J) or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on
   macOS (BF-MVHBIAXJUL0X), and the unit's diff does not change that file, the agent reruns the failed jobs once
   (`gh run rerun <run> --failed`) and lists the rerun under "CI attempts" as a flaky retry. Any other red follows
   the agent brief.
2. The stop rule in `authorisation.md` outranks the plan: a unit that trips it ends the run at that unit boundary,
   and the operator decides whether the run resumes.
