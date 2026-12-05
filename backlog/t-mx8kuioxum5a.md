---
id: T-MX8KUIOXUM5A
title: Recover slash-prefixed task branches after a crashed worktree is removed
type: BF
status: DONE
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
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 0.772326, session: 0c1f61d6-2b1c-4912-b877-0dd2e43b99e3, usage: { input: 38, cache_creation: 48736, cache_read: 1020628, output: 8908 }, context_pct: 6.3 }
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

## Cause

Hypothesis (stated before the fix): `_task_existing`'s last fallback (ops/agents.zsh, the `for-each-ref
"refs/heads/*$(_task_token "$id")*"` line) asks git to glob the token, and git's ref-pattern star does not cross a
slash, so `feat/<token>-…` never matches. Confirmed if a retained `feat/t-rdy0impl0001-crashed` with a deleted
worktree path from the guard leads headless dispatch to derive a fresh branch; refuted if that branch is reused.

Evidence: with git 2.55, a repository holding `feat/t-abc-x`, `t-abc-flat` and `a/b/t-abc-deep` answers
`for-each-ref 'refs/heads/*t-abc*'` with only `t-abc-flat`. The new regression
(`node --test --test-name-pattern='slash-prefixed branch recovery' tests/ops-backlog.test.mjs`) failed on the parent
commit 1256cc5 with `actual: 'feat/t-rdy0impl0001-task-t-rdy0impl0001', expected: 'feat/t-rdy0impl0001-crashed'`,
the reported symptom; its no-matching-branch case passed there.

Fix: list `refs/heads/` once and match `*<token>*` against each short name in zsh, so the slash no longer hides the
branch; the first match in refname order is kept as before. Guard verdicts and dispatch policy are untouched. The
regression now passes in both cases, a decoy `feat/t-rdy0impl0002-other` is never taken, and no second branch is
derived.

Siblings: none. No other `for-each-ref` pattern or `git branch --list` glob in ops/, bin/, lib/, plugin/ or chain/
matches a task token across the branch prefix.
