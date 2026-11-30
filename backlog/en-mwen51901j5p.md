---
id: EN-MWEN51901J5P
title: "Let clean-up remove a detached or dirty worktree when everything in it is on the base"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: 
  - EN-MWEN50VCZALS
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A worktree on a detached HEAD is eligible when all hold: its path is under Orbit's worktree roots; its git dir has no rebase-merge, rebase-apply, sequencer, MERGE_HEAD, BISECT_LOG or modules entry; HEAD is an ancestor of origin/<base>; its tree is clean; and every commit in its HEAD reflog, and ORIG_HEAD, is reachable from a remote ref or a tag. It is kept, with the blocker naming the reason, when it is mid-rebase, when its reflog holds a commit reachable from no remote or tag (a commit made detached and then moved away from), when its reflog is missing or empty, or when it sits outside Orbit's roots. tests/ops-worktrees.test.mjs proves each case in the test 'a detached worktree is removed only when nothing in it is unique'."
    check:
      command: "grep -q \"^test('a detached worktree is removed only when nothing in it is unique'\" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A dirty worktree is eligible when every changed path matches origin/<base> both in the working tree and in the index, and every untracked, non-ignored file has an identical blob at the same path on origin/<base>. It is kept as dirty, with the blocker reading how many of the changed files already match the base, when any path differs; when a file is staged with content the working tree no longer has; when a mode differs; when any path carries the assume-unchanged or skip-worktree flag; when an untracked path is a symlink; or when the changed paths exceed the count or size cap. The test 'a dirty worktree is removed only when every change is on the base' covers each case, with paths containing spaces and a nested untracked directory."
    check:
      command: "grep -q \"^test('a dirty worktree is removed only when every change is on the base'\" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's WORKTREES section states both rules and every condition that still keeps a detached or dirty worktree, and names the two tests in 'Behaviour the tests pin'; ops/clean_view.mjs renders the new blocker text: the test 'the view renders a dirty blocker with how many changes already match the base' in tests/ops-worktrees.test.mjs passes."
    check:
      command: "grep -q 'already on the base' docs/OPS-MENU.md && grep -q 'a detached worktree is removed only when nothing in it is unique' docs/OPS-MENU.md && grep -q \"^test('the view renders a dirty blocker with how many changes already match the base'\" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/clean_view.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: ops/agents.zsh, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-worktrees.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: ops/clean_view.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: [ops/agents.zsh, ops/clean_view.mjs, tests/ops-worktrees.test.mjs, tests/ops-tooling.test.mjs, tests/ops-brainstorm.test.mjs, docs/OPS-MENU.md, changelog.d/en-mwen51901j5p.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: consequential
actuals: { model: gpt-6-astra, harness: codex, session: 01a22cd6-37c1-7f41-9277-af9973a947ea, usage: { input: 133936, cache_read: 8382720, output: 37308 }, context_pct: 66 }
---

`_wt_clean` (ops/agents.zsh) keeps every worktree on a detached HEAD (`[[ -z $wbranch ]] && why+=(detached)`,
line 1459 at 43cd7f01, unconditional) and every worktree with uncommitted changes (`_wt_dirty`, lines 932-936, and
the `why+=("dirty"` blocker at 1482), with no look at whether what they hold is already on the base. Both rules arrived with the toolkit's import
(commit 607c1cd4) and no task records a reason beyond safety. Seen in an adopting project: two clean, merged,
detached worktrees kept for weeks, and two worktrees whose uncommitted edits had since reached the base through
another branch kept for three days.

Both relaxations apply to the manual and the unattended run, and both keep the standing rule that clean-up never
removes work that is not on the base (design map: PHD36C6A99DF7E02166B2D-S1-CLEAN_UP_KEEPS_UNMERGED_WORKTREES,
PH7D158585DA3BC5D88CF5-S1-WT_CLEAN_PROTECTED_WORKTREES): they only recognise more ways of proving it is.

## Detached

Not a blocker only when every condition in AC1 holds. Notes:

- Reachability is `git rev-list <reflog commits and ORIG_HEAD> --not --remotes --tags` printing nothing. Not
  `--not --all`: that counts every worktree's HEAD and this worktree's own per-worktree refs, which die with it, and
  lets two detached worktrees vouch for each other.
- A worktree in the middle of a rebase is detached with HEAD on the commit being rebased onto
  (BF-MWAO0VMWZM6W): the in-progress markers keep it. `rebase-apply` also covers `git am`.
- Limit the rule to paths under `paths.worktrees` and `<main>/.claude/worktrees`, so a detached worktree another
  tool or the operator made by hand stays.
- The brainstorm space is skipped by path before judging; keep the new rule after that skip.
- Stashes are refs shared by the repository, so a stash made in the worktree survives its removal.

## Dirty

Not a blocker only when every condition in AC2 holds. Notes:

- Enumerate with `git status --porcelain=v2 -z --untracked-files=all --no-renames`: version 1 quotes paths,
  collapses untracked directories to `dir/` and prints renames as `a -> b`.
- Compare tracked paths with `git diff --quiet origin/<base> -- <paths>` and
  `git diff --cached --quiet origin/<base> -- <paths>`, run in the worktree so filters and attributes apply. The
  index check is what protects staged-only content.
- Compare untracked files with `git hash-object --path <path> <file>` against `origin/<base>:<path>`.
- `git ls-files -v` showing any lower-case or `S` flag keeps the worktree: status hides those paths.
- A cap on the number of changed paths and on total bytes keeps the run fast; above it the worktree is kept.
- Ignored files (an install, a local `.env`) are deleted with the worktree, as today. Say so in the docs.
- The base moving on later can make a matching file differ again: then it is kept. That is the safe direction.

## Tests this deliberately changes

tests/ops-worktrees.test.mjs has a detached `loose` fixture (line 862 at 43cd7f01) asserted kept (879) that becomes
eligible: change it on purpose. tests/ops-tooling.test.mjs's source pin of the blocker list (`why+=(detached)`,
`why+=("dirty"`, line 834) changes with the code. The view test of AC3 feeds ops/clean_view.mjs a dirty row whose
blocker carries the matching count and asserts the rendered reason. Each check greps for its named test at the
start of a line, then runs the file, so all three fail until the tests exist. Files this task creates:
changelog.d/en-mwen51901j5p.md.

## Why consequential, and the edge to EN-MWEN50VCZALS

The new rules are the first that let clean-up delete a worktree holding uncommitted or detached work, so a wrong
comparison loses the operator's changes: `complexity: consequential`, although no write is on a severity list.

This task can be tested without EN-MWEN50VCZALS, since both rules apply to the manual run. The edge is kept as an
ordering edge: both tasks rewrite the judging loop of `_wt_clean` and the same test file, and the unattended mode's
blocker list must exist before these rules are fitted into it.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Agent decisions

Agent decision (2026-12-01, yolo): cap dirty comparisons at 256 changed paths and 16 MiB of working files plus compared index/base blobs, and repeat content/history proofs at the last look. Why: cleanup must stay bounded and never rely on a proof made before a session ended. Alternatives: unlimited comparisons (rejected: large worktrees can stall cleanup); configurable caps (rejected: they add a contract without an adopter need).
