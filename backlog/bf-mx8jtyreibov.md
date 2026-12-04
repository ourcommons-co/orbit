---
id: BF-MX8JTYREIBOV
title: Stop _task_existing passing a deleted crashed-lane worktree path as a Git branch name
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on:
  - BF-MX8JTYFOVSQV
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: When _backlog_guard returns a non-existent worktree path in where (e.g. after a crashed headless run whose worktree folder and branch were removed), _task_existing in ops/agents.zsh does not set ebr to that filesystem path, _task_headless cuts a valid branch and worktree instead of failing with not a valid branch name, and a real branch name in where still reuses that branch; zsh -n ops/agents.zsh and a named regression in tests/ops-backlog.test.mjs pass (failing before the fix).
    check:
      command: zsh -n ops/agents.zsh && grep -q "deleted crashed" tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, and the PR body includes Closes #115."
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: tests/ops-backlog.test.mjs
  outputs:
    - kind: path
      ref: ops/agents.zsh
      ac:
        - AC1
    - kind: path
      ref: tests/ops-backlog.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/agents.zsh
      - tests/ops-backlog.test.mjs
      - changelog.d/*.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Resolves GitHub Issue #115 (include `Closes #115` in the pull request body so merging auto-closes it).

In `ops/agents.zsh` (`_task_existing`, around lines 2900-2908), `[[ -z $ebr && -n $where && ! -d $where ]] && ebr=$where` treats `$where` as a branch name whenever `! -d $where`. When a previous headless dispatch crashed (`lane: crashed`) and its worktree folder was later cleaned up (`! -d $where`), `$where` is the deleted absolute worktree path (e.g. `/path/to/.claude/worktrees/feat-...`), so `_task_headless` passes that filesystem path to `_bg_wt "$ebr"` (`git worktree add -b /path/...`) and aborts with `not a valid branch name`.

Fix: guard `ebr=$where` in `_task_existing` so `$where` is only used as `ebr` when it is not an absolute filesystem path and `git -C "$ORBIT_MAIN" check-ref-format --branch "$where"` succeeds (falling through to `for-each-ref` or fresh branch derivation when both the crashed worktree directory and branch are gone). Add a named regression test in `tests/ops-backlog.test.mjs` covering re-dispatching a task after its crashed run worktree directory and branch were removed, run `zsh -n ops/agents.zsh`, and add a `changelog.d/` fragment.
