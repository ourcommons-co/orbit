---
id: BF-MX8ED2ZBSU7R
title: Resume refuses with a bare git error when an orphaned folder occupies the worktree path
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A test named with BF-MX8ED2ZBSU7R in tests/ops-worktrees.test.mjs puts an orphaned folder (a worktree made at <worktrees>/<branch dir>, its admin folder then deleted) at the path `wt` resume would create for a branch, runs the resume, and asserts it refuses with exit 1, names the folder as orphaned and points to `orbit wt drop <path>` or the WORKTREES ORPHANED group, and leaves the folder intact. On the code before the fix it fails: git's bare `already exists` is all the caller sees."
    check:
      command: grep -q BF-MX8ED2ZBSU7R tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/agents.zsh
  outputs:
    - kind: interface
      ref: wt resume
      ac:
        - AC1
  effects:
    writes:
      - ops/agents.zsh
      - tests/ops-worktrees.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: claude-sonnet-5-5, harness: claude, cost_usd: 0.679053, session: 81f7f367-7aab-4886-aa8f-cdf91bf98d65, usage: { input: 50, cache_creation: 66287, cache_read: 1610425, output: 9172 }, context_pct: 7.9 }
---

Found while fixing BF-MX4L09HFCRK0 (orphaned worktree folders after the main checkout is cloned again).

`wt` resume (`ops/agents.zsh`, the `stranded_resume.mjs resolve` branch) builds `dir="$ORBIT_WT/${branch//\//-}"` and
runs `_orbit_new_worktree resume "$dir" ...`, which is `git worktree add` (or the project's newWorktree command). After a
re-clone the task's old worktree folder is still at that path as an orphan: its `.git` names a
`<main>/.git/worktrees/<name>` the new clone lacks. `git worktree add` then fails with `fatal: '<dir>' already exists`,
and nothing tells the operator that the folder is an orphan (BF-MX4L09HFCRK0's `_wt_orphan`) that WORKTREES lists under
ORPHANED and `orbit wt drop <path>` removes. `_bg_wt` (dispatch, `<main>/.claude/worktrees/<branch>`) has the same
shape for that root.

Fix: before creating the worktree, when the path exists and `_wt_orphan` says it is an orphan, refuse with one line
naming it and the removal command; never move or delete it on its own (the operator decision in BF-MX4L09HFCRK0 keeps
removal an explicit operator action). A path held by something else keeps git's own error.

## Cause (recorded by the fixing agent)
Root cause: `_wt_resume` (ops/agents.zsh) and `_bg_wt` built a worktree path and went straight to `git worktree add`, which refuses any existing path with `already exists`; nothing checked whether the occupant was an orphan (`_wt_orphan`). Confirmed: the new BF-MX8ED2ZBSU7R test fails on the parent code (no orphan message) and passes with the fix. Fix: `_wt_orphan_refuse` runs before the cut in both, refuses with one line naming the folder and `orbit wt drop <path>`, and never moves or deletes it. Any other occupant keeps the cut's own error.
Agent decision (2026-12-05, yolo): guard both `_wt_resume` and `_bg_wt` through one helper. Why: the task names both roots. Alternatives: guard inside `_orbit_new_worktree` (rejected: project commands take their own arguments and `wt` itself is out of scope); resume only (rejected: leaves `_bg_wt` with the same bare error).
