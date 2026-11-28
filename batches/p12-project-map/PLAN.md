---
plan_version: 1
batch: p12-project-map
title: "The project map in dependency order, then two design studies"
engine:
  provider: claude
  model: "claude-fable-5-1[1m]"
  reason: "capability: high-complexity design across several modules, the operator's engine rule (Fable for design)"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-project-map/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-project-map-unit-{unit}"
  branch: "feat/p12-project-map-unit-{unit}"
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
  - id: nf-mv8s9j43mm98
    title: "Project-history intake for the project map: decisions, incidents, findings, conventions and gotchas distilled from a project's own tasks, pull requests, research and memory"
    scope:
      tasks: [NF-MV8S9J43MM98]
    acceptance:
      - "Every acceptance criterion of NF-MV8S9J43MM98 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV8S9J43MM98 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The tests run on a fixture corpus with a stub provider (AC1, AC2); the acceptance run is the real one the task asks for: the unit builds Orbit's own project map from this repository's archive, merged pull requests, research reports and memory topics into the configured project-map location (outside the repository, per AC3; a scratch location under the unit's HOME if none is configured on the machine, named in the pull request), within the unit's budget cap, and records its size, cost and refused units in the task body. If the provider or the location is refused from the unit's sandbox, the unit records the exact refusal and routes the task `ops` rather than substituting the fixture run for the acceptance run."
    checks:
      - "node --test tests/design-map-project.test.mjs"
      - "grep -q 'class project' docs/DESIGN-MAP.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mv8s9jgbz5ok
    title: "Serve the project map beside the design map: search and MCP tools by source, and one brief pointer"
    scope:
      tasks: [NF-MV8S9JGBZ5OK]
    acceptance:
      - "Every acceptance criterion of NF-MV8S9JGBZ5OK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV8S9JGBZ5OK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "After NF-MV8S9J43MM98 in this lane."
    checks:
      - "node --test tests/design-map-mcp.test.mjs"
      - "node --test tests/design-map-brief.test.mjs"
      - "grep -q 'project map' docs/DESIGN-MAP.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mv8s9jxftihn
    title: "Keep the project map current: distill tasks closed and pull requests merged since the last build"
    scope:
      tasks: [NF-MV8S9JXFTIHN]
    acceptance:
      - "Every acceptance criterion of NF-MV8S9JXFTIHN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV8S9JXFTIHN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "After NF-MV8S9J43MM98 in this lane."
    checks:
      - "node --test tests/design-map-project.test.mjs"
      - "grep -q 'refresh --class project' docs/DESIGN-MAP.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: rs-mv8s9jq05zlw
    title: "Measure whether project-map retrieval improves answers about the project, with a pre-registered headroom pilot"
    scope:
      tasks: [RS-MV8S9JQ05ZLW]
    acceptance:
      - "Every acceptance criterion of RS-MV8S9JQ05ZLW holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "RS-MV8S9JQ05ZLW is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "After NF-MV8S9JGBZ5OK in this lane. The pilot is pre-registered in the report before any answer is scored; model calls stay within the unit's budget cap."
    checks:
      - "grep -q '^## Pre-registered' docs/research/project-knowledge-value.md"
      - "grep -q '^## Results' docs/research/project-knowledge-value.md && grep -q '^## Decision' docs/research/project-knowledge-value.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: rs-mv6ciq15luil
    title: "Test reliability and hermeticity: the cost of a flake in CI minutes and agent tokens, why the suite slows under a live session, and the isolation rules that would end the class"
    scope:
      tasks: [RS-MV6CIQ15LUIL]
    acceptance:
      - "Every acceptance criterion of RS-MV6CIQ15LUIL holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "RS-MV6CIQ15LUIL is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "A research report under docs/research/ with the evidence it names; it changes no test. Where it recommends isolation rules, it lists them as found work, each as its own task."
    checks:
      - "f=docs/research/test-reliability.md; test -f $f && for s in 'The record' 'Cost' 'Why the suite slows under a live session' 'Isolation rules' 'Recommendation' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done"
      - "f=docs/research/test-reliability.md; test \"$(grep -oE '(BF|T)-[A-Z0-9]{12}' $f | sort -u | wc -l)\" -ge 10 && grep -q 'chain-env-isolation' $f && grep -qi 'flake' $f"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: nf-mv5xynr84hin
    title: "Chain programs durably: start the next program when this one ends, under the same grant and caps"
    scope:
      tasks: [NF-MV5XYNR84HIN]
    acceptance:
      - "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "NF-MV5XYNR84HIN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
      - "The chained program runs under the same recorded grant and caps and never widens them: the design keeps the one-program-per-project lock's meaning (the next program starts only when this one is terminal), records the chain in the program log, and routes a product question if the design needs a grant term that does not exist."
    checks:
      - "node --test tests/program.test.mjs"
      - "grep -q 'program chain' docs/PROGRAM.md && grep -q 'queue' docs/OPS-MENU.md"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-project-map

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `project-map`: 6 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
