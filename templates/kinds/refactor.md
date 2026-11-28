---
kind: refactor
required:
  - tag: behaviour-unchanged
    text: The tests that covered the code before the change pass unchanged after it, and nothing they assert was edited to make them pass.
    check_hint: node --test tests/<the suites that cover the code>.test.mjs
  - tag: suite-green
    text: The whole suite passes.
    check_hint: npm test
---

A change in how the code is built that changes nothing it does: a module split or merged, a duplicate removed, a
name made clearer.

## Acceptance criteria

Good: what the code now looks like, checkable, plus behaviour unchanged.

- "Every place that matched a task id imports TASK_ID from ops/backlog_cli.mjs." Check:
  `! git grep -nE 'T-\[0-9A-Z\]\{12\}' -- ':!tests'`.
- `covers: behaviour-unchanged`: "tests/ops-backlog.test.mjs and tests/ready.test.mjs pass without edits to their
  assertions." Check: `node --test tests/ops-backlog.test.mjs tests/ready.test.mjs`.
- `covers: suite-green`: "The whole suite passes." Check: `npm test`.

Bad: "The code is cleaner" (no check can prove it), a refactor that also changes behaviour (split it: that part is a
feature or a bugfix with its own criteria).

## Tests that prove it

- The existing suites over the code, unchanged: say in the pull request which ones cover it, and that their
  assertions were not edited.
- Where the old shape could creep back, a source-level pin: tests/ops-backlog.test.mjs ("one hand-out rule") asserts
  the rule lives in one module and the callers import it.
