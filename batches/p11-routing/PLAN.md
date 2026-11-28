---
plan_version: 1
batch: p11-routing
title: "Routing evidence: actuals carry the harness, the harness registry, the open-weight door, then the ledger export and gate runner"
engine:
  provider: claude
  model: "claude-fable-5-1[1m]"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p11-routing/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p11-routing-unit-{unit}"
  branch: "feat/p11-routing-unit-{unit}"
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
  - id: actuals-harness
    title: "Actuals carry the harness and the routing reason beside the model, and the outcome signals the record already logs"
    scope:
      tasks: [EN-MVHPYYXR8AG7]
    acceptance:
      - "Every acceptance criterion of EN-MVHPYYXR8AG7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVHPYYXR8AG7 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Actuals already committed in backlog/archive/ are read as they are and never rewritten; a field the old record lacks reads as absent, not zero. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/backlog-cli.test.mjs tests/plan-check.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: harness-registry
    title: "Harness registry: capability fields replace the run-log provider enum and the codex forks in metering, headroom and plan limits"
    scope:
      tasks: [EN-MVHPYZ2OF657]
    acceptance:
      - "Every acceptance criterion of EN-MVHPYZ2OF657 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVHPYZ2OF657 is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The registry chooses nothing: every launch, metering, headroom and plan-limit decision is the same before and after for the two harnesses that exist, proved by the existing suites named in the task passing unchanged beside the new tests/harnesses.test.mjs. The pull request lists each `'codex'` literal it replaced, file and line. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/backlog-cli.test.mjs tests/plan-check.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: open-weight-door
    title: "Open-weight door: a per-plan Codex model provider reaches the launch, and plan-check's codex model pattern becomes an allow-list"
    scope:
      tasks: [EN-MVHRENGU7JFE]
    acceptance:
      - "Every acceptance criterion of EN-MVHRENGU7JFE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVHRENGU7JFE is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The allow-list's model rows are this unit's to add if chain/harnesses.mjs has none when it starts (the registry unit's task specifies harness rows only): one row per model id each harness accepts today, naming its harness and provider id, `DEFAULT_CODEX_MODEL` and every engine model in a plan on `main` included, tested in tests/harnesses.test.mjs; the harness rows are unchanged. No unit of this stage runs a model through OpenRouter or any provider beyond the account's Claude and Codex, sets or reads a provider key, or changes CH-MVHREO6SD9QN beyond a note that its door has landed; the door is proved with the task's fixtures only. The trial is the operator's. Every plan already on `main` (`batches/*/PLAN.md`) still passes `orbit chain plan-check` under the allow-list; the pull request names the command and its result. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
    checks:
      - "node --test tests/scan.test.mjs tests/backlog-cli.test.mjs tests/plan-check.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: ledger-gate
    title: "Routing ledger export and the model evaluation gate runner over committed actuals and run logs"
    scope:
      tasks: [NF-MVHPYZ7FAHYF]
    acceptance:
      - "Every acceptance criterion of NF-MVHPYZ7FAHYF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MVHPYZ7FAHYF is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The ledger and the gate read committed actuals and run logs only, write nothing outside the command's stated output, and print unknown as unknown, never zero. The pull request shows the gate's output over the current backlog's committed actuals."
    checks:
      - "node --test tests/scan.test.mjs tests/backlog-cli.test.mjs tests/plan-check.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p11-routing

Stage plan of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): 4 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
