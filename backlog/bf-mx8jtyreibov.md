---
id: BF-MX8JTYREIBOV
title: Stop _task_existing passing a deleted crashed-lane worktree path as a Git branch name
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23fa3-5a96-7ca2-9f3c-5b6fe12efe98, usage: { input: 77745, cache_read: 3299200, output: 8834 }, context_pct: 18.9 }
---

Resolves GitHub Issue #115 (include `Closes #115` in the pull request body so merging auto-closes it).

In `ops/agents.zsh` (`_task_existing`, around lines 2900-2908), `[[ -z $ebr && -n $where && ! -d $where ]] && ebr=$where` treats `$where` as a branch name whenever `! -d $where`. When a previous headless dispatch crashed (`lane: crashed`) and its worktree folder was later cleaned up (`! -d $where`), `$where` is the deleted absolute worktree path (e.g. `/path/to/.claude/worktrees/feat-...`), so `_task_headless` passes that filesystem path to `_bg_wt "$ebr"` (`git worktree add -b /path/...`) and aborts with `not a valid branch name`.

Fix: guard `ebr=$where` in `_task_existing` so `$where` is only used as `ebr` when it is not an absolute filesystem path and `git -C "$ORBIT_MAIN" check-ref-format --branch "$where"` succeeds (falling through to `for-each-ref` or fresh branch derivation when both the crashed worktree directory and branch are gone). Add a named regression test in `tests/ops-backlog.test.mjs` covering re-dispatching a task after its crashed run worktree directory and branch were removed, run `zsh -n ops/agents.zsh`, and add a `changelog.d/` fragment.

## Root-cause hypothesis and reproduction

Before the runtime fix, `_task_existing` at ops/agents.zsh:2905 assigns a deleted absolute
worktree path to `ebr` because `! -d "$where"` cannot distinguish a branch from a removed
folder. Confirmation: a crashed-lane guard verdict with a deleted worktree makes the real
`_bg_wt` invoke Git with that absolute path as its branch; rejecting paths and invalid refs
should recover a retained task branch or derive a fresh branch. Refutation: if `ebr` remains
empty or a valid branch before `_bg_wt`, this assignment is not the cause.

On parent d7fd8f00257aff0ba6187dff651b4c6d296ecbec, before editing runtime code,
`node --test --test-name-pattern='deleted crashed' tests/ops-backlog.test.mjs` exits 1:
the deleted-branch and retained-branch cases report `not a valid branch name` for the
absolute deleted worktree path, and malformed `invalid..branch` fails likewise. The valid
branch-in-where control passes. This confirms the hypothesis at the assignment above.

## Cause and scope

The reproduced invalid Git branch confirms the hypothesis: directory nonexistence alone
was being used as branch validation. The fix requires a non-absolute value accepted by
`git check-ref-format --branch` before assigning `ebr`; otherwise the existing fallback runs.
The regression covers removed directory and branch, flat surviving branch fallback, a valid
slash-prefixed branch supplied directly in `where`, and malformed `where`. It stops after real
Git worktree creation and before agent launch.

Sibling search found no other unchecked `ebr=$where` assignment in callers or nearby code.
It did expose a separate fallback glob issue, minted as T-MX8KUIOXUM5A (Recover slash-prefixed
task branches after a crashed worktree is removed): `refs/heads/*<token>*` misses names
under `feat/`, whereas `refs/heads/feat/*<token>*` finds them.

Agent decision (2026-12-04, yolo): Keep the guard fix scoped and mint the separate slash-prefixed fallback lookup defect as T-MX8KUIOXUM5A. Why: the reported deleted-path error is independently fixed and the adjacent glob defect needs its own regression. Alternatives: expand the runtime fix to ref lookup (rejected: changes an independent behavior outside the assigned fix); omit the discovery (rejected: leaves a confirmed recovery defect untracked).

## Validation and proposed closure

AC1 check passes: `zsh -n ops/agents.zsh && grep -q "deleted crashed"
tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs` (132 passed,
zero failures or skips). The named regression's four cases pass after the guard fix.
`orbit test affected` selected nine test files; the backlog file is covered by AC1 and
the other eight run separately. AC2 remains locally unmarked: final-head CI is its
evidence, recorded in the PR body. DONE is a proposed closure conditional on green CI
and merge; no local full-suite run or evidence-only commit is needed.
