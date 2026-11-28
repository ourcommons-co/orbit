---
id: BF-MVR6JAFCZHOW
title: Select the tests that spawn ops/task_brief.mjs or mint from a kind template
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-affected-loop-0-1, unit: 4 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A templates/kinds/<kind>.md-only change, for each of the six kinds, makes `orbit test affected` list tests/orbit-skills.test.mjs, and an ops/task_brief.mjs-only change lists each test that spawns it. A named test in tests/test-affected.test.mjs, 'CLI selects every test that spawns ops/task_brief.mjs or mints from a kind template', commits each change in a fixture checkout and asserts the selection; it fails on the parent commit."
    check:
      command: "grep -q 'selects every test that spawns ops/task_brief.mjs or mints from a kind template' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The rows exist: every templates/kinds/<kind>.md names tests/orbit-skills.test.mjs, and ops/task_brief.mjs names tests/yolo-briefs.test.mjs, tests/batch-briefs.test.mjs, tests/design-map-brief.test.mjs, tests/design-map-study.test.mjs, tests/design-map.test.mjs, tests/backlog-cli.test.mjs and tests/templates.test.mjs, in rows under tests/fixtures/review-coverage-extra/ or the extra map."
    check:
      command: "node -e \"const fs=require('fs'),d='tests/fixtures/review-coverage-extra/';const rows=[...fs.readdirSync(d).filter(f=>f.endsWith('.json')).map(f=>d+f),'tests/fixtures/review-coverage-extra.json'].flatMap(f=>Object.entries(JSON.parse(fs.readFileSync(f,'utf8'))));const sel=k=>new Set(rows.filter(([p])=>p===k).flatMap(([,t])=>[].concat(t)));const kinds=['bugfix','docs','feature','hook','ops-view','refactor'].every(k=>sel('templates/kinds/'+k+'.md').has('tests/orbit-skills.test.mjs'));const tb=sel('ops/task_brief.mjs');const spawners=['yolo-briefs','batch-briefs','design-map-brief','design-map-study','design-map','backlog-cli','templates'].every(t=>tb.has('tests/'+t+'.test.mjs'));process.exit(kinds&&spawners?0:1)\""
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** Two selection gaps left beside T-MVNSUQS6JGV7 ("Select dispatch regressions for task-kind template
and task-brief changes"):

- A templates/kinds/<kind>.md-only change does not select tests/orbit-skills.test.mjs. That test mints a task of every
  kind with the kind's required tags (`TEMPLATES[kind].required`, tests/orbit-skills.test.mjs:104) and runs
  `orbit backlog lint` on it. At this boundary each template selects only tests/templates.test.mjs and
  tests/yolo-briefs.test.mjs.
- An ops/task_brief.mjs-only change selects none of the seven other tests that spawn it:
  tests/yolo-briefs.test.mjs:21, tests/batch-briefs.test.mjs:111, tests/design-map-brief.test.mjs:97,
  tests/design-map-study.test.mjs:669, tests/design-map.test.mjs:2516, tests/backlog-cli.test.mjs:1430 and
  tests/templates.test.mjs:162. At this boundary it selects tests/ops-tooling, operator-docs, dispatch-headless and
  ui-design-flow.

Found by run 2026-10-27-1-affected-loop-0-1, unit 4 (T-MVNSUQS6JGV7), as two discoveries. Minted at the affected-loop
stage-end boundary of program 2026-10-27-1 (mint slots 12 and 13). One task because both are the theme T-MVNSUQS6JGV7
closed, in the same maps and the same test file. The line numbers are as unit 4 reported them; re-read them.

**Root-cause hypothesis.** The rows T-MVNSUQS6JGV7 added cover the dispatch tests it named, not every reader of the
templates or spawner of ops/task_brief.mjs. Confirm with AC1's test on the parent commit.

**Fix shape (the implementer confirms).** Add the rows to a small map under tests/fixtures/review-coverage-extra/.
Bugfix step 7: grep tests/ for other spawns of ops/*.mjs by path (`join(OPS, '<script>')`, `join(ROOT, 'ops', ...)`)
that no row routes, and list them as found work. A guard for that class is a candidate task, not this one.

## Tests that prove it

- The reported inputs as one named case in tests/test-affected.test.mjs, looping over the six templates and
  ops/task_brief.mjs (the shape of 'CLI selects batch-briefs for a ${file}-only program grant change'), red on the
  parent commit.
- A failure mode: an unrelated change selects none of them.

## Cause (confirmed)

The hypothesis held. Selection reads exact-path rows (ops/test_affected.mjs `selectAffected`), and on the parent
commit (c40e9542) the only rows for templates/kinds/<kind>.md were tests/fixtures/review-coverage-extra/task-dispatch.json's
(templates, yolo-briefs), and ops/task_brief.mjs had its primary row (ops-tooling), task-dispatch.json's
(dispatch-headless), ui-design.json's and operator-docs's. No row named tests/orbit-skills.test.mjs or the seven path
spawners. Evidence: `selectAffected(['ops/task_brief.mjs'], ...)` returned dispatch-headless, operator-docs, ops-tooling,
static-safety and ui-design-flow; `templates/kinds/bugfix.md` returned templates and yolo-briefs. The new named test
was red there: "templates/kinds/bugfix.md: tests/orbit-skills.test.mjs: [templates, yolo-briefs]", and with only the
ops/task_brief.mjs row withheld, "ops/task_brief.mjs: tests/backlog-cli.test.mjs: [dispatch-headless, operator-docs,
ops-tooling, static-safety, ui-design-flow]". The line numbers held except tests/design-map.test.mjs, now :2690.

The fix adds tests/fixtures/review-coverage-extra/task-dispatch-spawners.json, mapping each template to
tests/orbit-skills.test.mjs and ops/task_brief.mjs to the seven spawners, so the selector's existing union picks them
up. The regression test also derives the spawners from the test sources (a spawnSync or cli call naming
task_brief.mjs) and pins the list, so a tenth spawner fails it until it has a row.

Siblings (bugfix step 7), minted as found work: T-MVT4QUB1K34K (16 unrouted path spawns of other ops/*.mjs scripts,
and the guard for that class) and T-MVT4QUJM23C0 (ops/templates.mjs importers, and the template-content readers
tests/backlog-cli and tests/readiness).

Agent decision (2026-10-29, yolo): add the rows as a new map, tests/fixtures/review-coverage-extra/task-dispatch-spawners.json. Why: the extra directory exists so each change adds its own small file and concurrent pull requests never conflict (ops/test_affected.mjs EXTRA_DIR). Alternatives: extend task-dispatch.json (rejected: edits another unit's file, the conflict the directory avoids); add them to tests/fixtures/review-coverage-extra.json (rejected: kept only for readers older than the directory).
Agent decision (2026-10-29, yolo): the regression test derives the task_brief.mjs spawners from the test sources and pins them beside the selection. Why: AC1 asks for each test that spawns it, and a fixed list alone would let the next spawner go unrouted silently. Alternatives: a fixed list only (rejected: no signal when a tenth spawner lands); a guard over every ops/*.mjs spawn (rejected: the task names that a candidate task, minted as T-MVT4QUB1K34K).
