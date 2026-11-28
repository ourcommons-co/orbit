---
id: BF-MWLD87AZZP2J
title: Read the BACKLOG pane reuse stamps from Git files so opening Ops is back inside 25 git starts
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Opening Ops on a project with a custom backlog CLI stays within 25 node and 25 git starts in ten seconds with every pane ready: the test of that name in tests/ops-ui.test.mjs, which fails on main at d4c86e74 with 29 git starts, passes with its budget unchanged."
    check:
      command: "node --test --test-name-pattern='process starts: opening Ops' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "checkoutState reads a files-backed repository with no git on PATH, gives each worktree what it has checked out and nothing for a folder that is no worktree, changes its refs text on a commit and on a commit over packed refs, and asks Git for a reftable repository; the kept answers behave as before."
    check:
      command: "node --test --test-name-pattern='^reuse: ' tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: "lib/backlog-index.mjs", ac: [AC1, AC2] }
  effects:
    writes: [lib/backlog-index.mjs, ops/backlog_view.mjs, tests/ops-backlog.test.mjs, backlog/bf-mwld87azzp2j.md]
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 11.35128, session: 6f0335dd-82b5-4524-83c0-2669ca14a13e, usage: { input: 111, cache_creation: 145065, cache_read: 6663970, output: 35698 }, context_pct: 17.9 }
---

`main` is red since #1328 (420b751f, EN-MWKS7DUFWA71). `process starts: opening Ops stays within 25 node and 25 git
starts in ten seconds with every pane ready` (tests/ops-ui.test.mjs) fails with `git exceeds 25 starts`: push runs
44185726328 (420b751f) and 44186669151 (d4c86e74) count 29, where 44184186794 (2f8248ae) counted 25. The four new
starts are `backlog_view.mjs:--git-dir`: `_backlog_pane` runs `backlog_view.mjs` twice with `--reuse` (`rows`, then
`live`), and each calls `checkoutState` (lib/backlog-index.mjs), which starts `git for-each-ref` and
`git worktree list`. The test's fixture has a custom backlog CLI, so the stamps are wanted there; the menu rebuilds
that pane every ten seconds, so a project with a custom CLI pays those four starts each time.

Every pull request whose CI runs that test goes red on its merge ref, so nothing that selects it can land:
PR #1332 (EN-MWK1WJSTM602) is held by it, and the drain of EN-MWK1WQUCI4XH behind that.

The fix keeps the budget. `checkoutState` reads what it stamps from Git's own files, with no process start:
`packed-refs` whole and each loose ref under `refs/heads` and `refs/remotes/origin` for the branches, and each
worktree's `HEAD` file for what it has checked out (a branch name the refs text resolves, or a commit). The stamp is
hashed, so it need not be a commit id; it changes whenever the old one did, and also when refs are packed or a tag
is packed, which costs one query. A repository whose refs are not files (reftable) is asked through Git as before.

## Tests that prove it

- tests/ops-ui.test.mjs, the process-start test above: 29 git starts before, 25 after, the limit untouched.
- tests/ops-backlog.test.mjs, `reuse:`: the stamps read with no `git` on PATH; a commit and a commit over packed
  refs change them; a detached worktree gives its commit; a folder that is no worktree, or a worktree of another
  repository, gives nothing; a reftable repository is asked through Git.

## Agent decisions

Agent decision (2026-11-18, yolo): read the stamps from Git's files instead of starting Git. Why: it keeps #1328's saving and the 25-start budget, and the menu takes the stamps every ten seconds. Alternatives: raise the budget to 29 (rejected: BF-MWG795346J41 says to retain the 25 Node / 25 Git assertions, and the starts recur on every rebuild); revert #1328 (rejected: it gives back about 65 CLI starts a minute on custom-CLI projects); share one stamp between the pane's `rows` and `live` runs (rejected: still 27 starts).
