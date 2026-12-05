---
id: T-MX8KUIOXUM5A
title: Recover slash-prefixed task branches after a crashed worktree is removed
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [BF-MX8ED2ZBSU7R]
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A named slash-prefixed branch recovery regression in tests/ops-backlog.test.mjs removes a crashed worktree but retains feat/t-rdy0impl0001-crashed, returns the deleted absolute path from the guard, and proves headless re-dispatch reuses that exact branch. It fails before the fix. Include a no-matching-branch case proving fresh derivation still works.
    check:
      command: "grep -q 'slash-prefixed branch recovery' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: tests/ops-backlog.test.mjs }
  outputs:
    - { kind: path, ref: ops/agents.zsh, ac: [AC1] }
    - { kind: path, ref: tests/ops-backlog.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/agents.zsh, tests/ops-backlog.test.mjs, changelog.d/t-mx8kuioxum5a.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Found while executing BF-MX8JTYREIBOV. The fallback in `_task_existing` uses
`git for-each-ref --format=... "refs/heads/*$(_task_token "$id")*"`.
Git ref globbing does not let that star span the slash after `feat`, so it misses
normal prefixed branches and derives a new branch instead of continuing existing work.

Evidence: querying `refs/heads/*bf-mx8jtyreibov*` returns nothing while querying
`refs/heads/feat/*bf-mx8jtyreibov*` returns the task branch. In the crashed-worktree
fixture, retaining `feat/t-rdy0impl0001-crashed` and returning the deleted worktree
path makes headless dispatch create `feat/t-rdy0impl0001-task-t-rdy0impl0001`.
A flat branch is found successfully. Fix only the fallback lookup, with tests for
prefixed branch reuse and no-match behavior. Do not alter guard verdicts or dispatch policy.
The separate deleted-path validation fix is tracked by BF-MX8JTYREIBOV; this task
can reproduce the fallback directly without depending on that task's implementation.
