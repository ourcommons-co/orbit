---
id: T-MVT4QUJM23C0
title: Select the tests that read kind templates through ops/templates.mjs
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "An ops/templates.mjs-only change makes `orbit test affected` list each test that imports it (tests/backlog-cli, ops-brainstorm, orbit-skills, readiness, voyager-design and yolo-briefs .test.mjs, beside tests/templates.test.mjs), and a templates/kinds/<kind>.md-only change, for each of the six kinds, lists tests/backlog-cli.test.mjs and tests/readiness.test.mjs. A named test in tests/test-affected.test.mjs, 'CLI selects every test that reads kind templates through ops/templates.mjs', commits each change in a fixture checkout and asserts the selection; it fails on the parent commit."
    check:
      command: "grep -q 'selects every test that reads kind templates through ops/templates.mjs' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A failure mode beside it, 'CLI selects no ops/templates.mjs reader for an unrelated change': a notes.txt-only commit, with every reader present in the fixture, selects none of them."
    check:
      command: "grep -q 'CLI selects no ops/templates.mjs reader for an unrelated change' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.046785, session: ef5e08e7-2809-44a0-b447-bd5dc5b57cd9, usage: { input: 73, cache_creation: 98618, cache_read: 3865446, output: 24223 } }
---

**What is wrong.** ops/templates.mjs loads every templates/kinds/<kind>.md at import (`TEMPLATES = loadTemplates()`,
ops/templates.mjs:51), and seven tests import it, but an ops/templates.mjs-only change selects only
tests/templates.test.mjs (its primary row) and tests/static-safety.test.mjs. Two of those importers also read a
template's content, yet a template-only change does not select them:

- tests/backlog-cli.test.mjs:749 asserts a criterion carries `TEMPLATES.feature.required`'s text and check_hint, and
  :1470 that the dispatch brief holds `section('bugfix', 'Tests that prove it')` whole.
- tests/readiness.test.mjs:44 walks every template's `required` rows and their `check_hint` placeholders.

At this boundary a template selects tests/templates, yolo-briefs and orbit-skills (and operator-docs for feature.md).
The other importers (ops-brainstorm reads TEMPLATE_POINTER and TEMPLATE_DIR, voyager-design reads KINDS) depend on the
module, not a template's text, so they belong only on the ops/templates.mjs row.

Found by BF-MVR6JAFCZHOW (bugfix step 7), the sibling of its kind-template rows for tests/orbit-skills.test.mjs.
Re-read the line numbers.

**Root-cause hypothesis.** The rows for templates/kinds/ were added per reported dispatch reader (T-MVNSUQS6JGV7,
BF-MVR6JAFCZHOW), and ops/templates.mjs has only its primary row, so the module's importers and the templates' content
readers were never routed. Confirm with AC1's test on the parent commit.

**Fix shape (the implementer confirms).** One small map under tests/fixtures/review-coverage-extra/ routing
ops/templates.mjs to its importers beyond tests/templates.test.mjs, and each templates/kinds/<kind>.md to
tests/backlog-cli.test.mjs and tests/readiness.test.mjs, plus a row naming itself. A guard for ops-module imports in
general is a candidate follow-up of T-MVT4QUB1K34K, not this task.

**Cause (confirmed).** ops/test_affected.mjs selects exact-path rows only (`selectAffected`, the loop over
`[previous, coverage, ...extra]`), and the only row for ops/templates.mjs was its primary one
(tests/fixtures/review-coverage.json: `"ops/templates.mjs": "tests/templates.test.mjs"`); the templates/kinds/ rows
(task-dispatch.json, task-dispatch-spawners.json, docs.json) named neither tests/backlog-cli.test.mjs nor
tests/readiness.test.mjs. Evidence: on the parent commit (4ac10960) 'CLI selects every test that reads kind templates
through ops/templates.mjs' failed with `ops/templates.mjs: ... ["tests/static-safety.test.mjs","tests/templates.test.mjs"]`
(command: `node --test --test-name-pattern='ops/templates.mjs' tests/test-affected.test.mjs`), and `selectAffected`
gave templates/kinds/bugfix.md only orbit-skills, templates and yolo-briefs. The fix adds
tests/fixtures/review-coverage-extra/templates-module-readers.json, routing ops/templates.mjs to its six other
importers and each template to its two unrouted text readers; the test now passes, and a map that also routes
tests/ops-brainstorm.test.mjs from templates/kinds/hook.md fails it.

Agent decision (2026-10-29, yolo): the regression test asserts the exact set of ops/templates.mjs importers selected (all seven for the module, the five template-text readers for each template), not membership only. Why: the project-map decision exact-selection-test-pins-executors; a module-only reader wrongly put on a template row then fails. Alternatives: membership only, as the task_brief.mjs sibling does (rejected: a wrongly added module-only reader passes unnoticed); the whole selected list (rejected: couples the test to unrelated rows such as operator-docs on feature.md).
Agent decision (2026-10-29, yolo): the new map carries a self-row naming the four extra-map directory readers, as task-dispatch-spawners.json does. Why: the task's fix shape asks for it and it keeps an older selector without the directory rule selecting them. Alternatives: no self-row, as most maps have (rejected: departs from the fix shape and the nearest sibling); a self-row naming only tests/test-affected.test.mjs (rejected: an older selector would miss the other directory readers).
Agent decision (2026-10-29, yolo): tests that reach a template's content one module away (tests/ops-backlog.test.mjs through ops/readiness.mjs) are minted as T-MVTFEG4ITQBP, not routed here. Why: the task scopes the rows to direct importers and needs a measured set; the found-work rule keeps scope. Alternatives: add tests/ops-backlog.test.mjs to the ops-view.md row now (rejected: unmeasured for the other kinds and modules); leave it unrecorded (rejected: a confirmed miss).

## Tests that prove it

- The reported inputs as one named case in tests/test-affected.test.mjs, looping over ops/templates.mjs and the six
  templates (the shape of 'CLI selects every test that spawns ops/task_brief.mjs or mints from a kind template'), red
  on the parent commit; ground each reader with an `assert.match` on its import or read.
- A failure mode: AC2's unrelated change, with every reader present in the fixture so the assertion is not vacuous.
