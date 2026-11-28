# implement-refactor

A change in how the code is built that changes nothing it does: a module split or merged, a duplicate removed, a name made clearer.

## Pinned

- R-90vj (source: templates/kinds/refactor.md) The tests that covered the code before the change pass unchanged after it, and nothing they assert was edited to make them pass.
- R-skvm (source: templates/kinds/refactor.md) The whole suite passes.
- R-98mq (source: templates/kinds/refactor.md) The existing suites over the code, unchanged: say in the pull request which ones cover it, and that their assertions were not edited.

## Guidance

- R-rmdu Good: what the code now looks like, checkable, plus behaviour unchanged.
- R-l5ll "Every place that matched a task id imports TASK_ID from ops/backlog_cli.mjs." Check: `! git grep -nE 'T-\[0-9A-Z\]\{12\}' -- ':!tests'`.
- R-5470 `covers: behaviour-unchanged`: "tests/ops-backlog.test.mjs and tests/ready.test.mjs pass without edits to their assertions." Check: `node --test tests/ops-backlog.test.mjs tests/ready.test.mjs`.
- R-d6gc `covers: suite-green`: "The whole suite passes." Check: `npm test`.
- R-5e0q Bad: "The code is cleaner" (no check can prove it), a refactor that also changes behaviour (split it: that part is a feature or a bugfix with its own criteria).
- R-d3c6 Where the old shape could creep back, a source-level pin: tests/ops-backlog.test.mjs ("one hand-out rule") asserts the rule lives in one module and the callers import it.
