---
plan_version: 1
batch: p13-affected-loop
title: "The affected-test loop: four selection gaps (standing grant, operator-docs walk, design-map dev set, task-kind templates)"
engine:
  provider: claude
  model: "claude-opus-5-5[1m]"
  reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p13-affected-loop/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p13-affected-loop-unit-{unit}"
  branch: "fix/p13-affected-loop-unit-{unit}"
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
  - id: t-mvkxjzq2138y
    title: "orbit test affected misses tests/batch-briefs.test.mjs for a standing grant change"
    scope:
      tasks: [T-MVKXJZQ2138Y]
    acceptance:
      - "Every acceptance criterion of T-MVKXJZQ2138Y holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVKXJZQ2138Y is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/test-affected.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvkys8cosvc5
    title: "orbit test affected misses chain/.mjs read by the operator-docs walk"
    scope:
      tasks: [T-MVKYS8COSVC5]
    acceptance:
      - "Every acceptance criterion of T-MVKYS8COSVC5 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVKYS8COSVC5 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvnf9lezuqle
    title: "orbit test affected misses tests/design-map-dev.test.mjs for a change to ops/design_map.mjs"
    scope:
      tasks: [T-MVNF9LEZUQLE]
    acceptance:
      - "Every acceptance criterion of T-MVNF9LEZUQLE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVNF9LEZUQLE is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
      - "tests/fixtures/review-coverage-extra/design-map-routing.json already selects tests/design-map-dev.test.mjs for ops/design_map.mjs on the planning base (Socrates, 2026-10-27): the unit proves that with the named regression test, records in the task that the row predates it, and changes the selector only if the test shows a gap."
    checks:
      - "grep -q 'design_map.mjs selects the dev-set test' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      - "node --test tests/test-affected.test.mjs tests/review-inventory.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: t-mvnsuqs6jgv7
    title: "Select dispatch regressions for task-kind template and task-brief changes"
    scope:
      tasks: [T-MVNSUQS6JGV7]
    acceptance:
      - "Every acceptance criterion of T-MVNSUQS6JGV7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVNSUQS6JGV7 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`."
      - "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
    checks:
      - "node --input-type=module -e \"import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; import {selectAffected,extraMaps} from './ops/test_affected.mjs'; const map=JSON.parse(readFileSync('tests/fixtures/review-coverage.json')); for(const kind of ['bugfix','feature','refactor','docs','hook','ops-view']) { const selected=selectAffected(['templates/kinds/'+kind+'.md'],map,null,extraMaps(process.cwd())).tests; for(const test of ['tests/templates.test.mjs','tests/yolo-briefs.test.mjs']) assert.ok(selected.includes(test),kind+': '+test); } assert.ok(selectAffected(['ops/task_brief.mjs'],map,null,extraMaps(process.cwd())).tests.includes('tests/dispatch-headless.test.mjs'));\""
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p13-affected-loop

Stage plan of program 2026-10-27-1 (batches/2026-10-27-1/PROGRAM.md), stage `affected-loop`: 4 units, one task each, in order. The program file holds the why, the order's reasons, the surfaces and the appetite.
