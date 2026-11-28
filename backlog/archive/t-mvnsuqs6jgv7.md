---
id: T-MVNSUQS6JGV7
title: Select dispatch regressions for task-kind template and task-brief changes
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change confined to any shipped templates/kinds/<kind>.md selects tests/templates.test.mjs and tests/yolo-briefs.test.mjs; an ops/task_brief.mjs-only change selects tests/dispatch-headless.test.mjs. A named scratch-repository CLI regression fails before the coverage fix and passes after it; unrelated paths do not acquire these tests. Existing malformed-extra-map refusal remains covered."
    check:
      command: >-
        node --input-type=module -e "import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; import {selectAffected,extraMaps} from './ops/test_affected.mjs'; const map=JSON.parse(readFileSync('tests/fixtures/review-coverage.json')); for(const kind of ['bugfix','feature','refactor','docs','hook','ops-view']) { const selected=selectAffected(['templates/kinds/'+kind+'.md'],map,null,extraMaps(process.cwd())).tests; for(const test of ['tests/templates.test.mjs','tests/yolo-briefs.test.mjs']) assert.ok(selected.includes(test),kind+': '+test); } assert.ok(selectAffected(['ops/task_brief.mjs'],map,null,extraMaps(process.cwd())).tests.includes('tests/dispatch-headless.test.mjs'));"
      expected_exit: 0
  - id: AC2
    done: false
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
actuals: { run: 2026-10-27-1-affected-loop-0-1, unit: 4, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 821, cost_usd: 3.42, cycle_minutes: 25, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Changing the bugfix How procedure for EN-MVNHYCNSJOKR added a step and shifted the final cause record from 7 to 8.
The local affected list for the bugfix PR selected only templates and review-inventory tests, omitting
`tests/yolo-briefs.test.mjs`, whose real task-dispatch child-process test still asserted step 7. The broader BATCH
check caught that stale assertion. It was corrected in PR #721, but the selector gap remains.

Reproduction at the discovery: `selectAffected(['templates/kinds/bugfix.md'], currentCoverage, null,
extraMaps(process.cwd()))` returned `{ tests: [], unmapped: [] }`. The kind templates are outside the runtime
roots and have no explicit reader rows. The task renderer also lacks its headless-dispatch reader: a later
BATCH change in PR #722 broke headless dispatch on inherited CHAIN_RUN_ID, but its affected list omitted
tests/dispatch-headless.test.mjs; macOS CI caught it. The renderer fix is in that PR, and its missing reader
row belongs here. Add their real readers to a small map under
`tests/fixtures/review-coverage-extra/`, preserving the base-map format for older installed Orbit copies.
Do not change the kind templates or broaden the selector to every test for every Markdown file.

Tests that prove it:
- In tests/test-affected.test.mjs or tests/ops-test-affected.test.mjs, use the existing scratch-git fixture and
  temporary HOME to make a template-only diff and a task-renderer-only diff, invoke the real affected-test CLI,
  and assert exit 0 and the appropriate selected filenames. Run that named test against the parent first and record its failure.
- Cover each shipped kind path with a named case or a table with meaningful labels, plus an unrelated-path
  negative case. Keep the malformed extra-map refusal and inventory checks passing.
- Use tests/helpers/ops-fixture.mjs and withoutOrbitEnv for child processes; no operator checkout or HOME.

Related: BF-MVK4JI81658D fixed the analogous program-grant reader gap; BF-MVHPZWXCYKXP expanded brief reader rows.
Neither is a prerequisite. Found while executing EN-MVNHYCNSJOKR; this task carries only the remaining coverage fix.

## Cause

Confirmed in run 2026-10-27-1-affected-loop-0-1, unit 4. Hypothesis: no map names the kind templates' or the task
renderer's dispatch readers, so the selector has nothing to add. `templates/` is outside the runtime roots
(ops/test_affected.mjs:16), so a template edit gets no rule and only the rows the maps hold. Before the fix, the only
template row was `templates/kinds/feature.md` (tests/fixtures/review-coverage-extra/docs.json, for operator-docs and
templates); `ops/task_brief.mjs` had rows for ops-tooling, operator-docs and ui-design-flow but not dispatch-headless.
At 8536240c, `selectAffected` returned `[]` for templates/kinds/bugfix.md and no tests/dispatch-headless.test.mjs for
ops/task_brief.mjs. The readers are real: tests/templates.test.mjs loads every template (ops/templates.mjs), and
tests/yolo-briefs.test.mjs spawns ops/task_brief.mjs for every kind, which renders each kind's sections. Also,
tests/dispatch-headless.test.mjs runs `orbit dispatch --headless`, whose `_task_brief` (ops/agents.zsh:1774) runs
ops/task_brief.mjs. The fix adds tests/fixtures/review-coverage-extra/task-dispatch.json with those rows and a row naming
itself. ops/test_affected.mjs is unchanged. The named CLI cases in tests/test-affected.test.mjs fail at fd517ca5,
without the map (7 of 15: the six kinds and task_brief.mjs), and pass with it. Siblings, recorded as found work:
tests/orbit-skills.test.mjs also builds tasks from every kind's required tags. Seven more tests spawn
ops/task_brief.mjs but are not selected for it.
