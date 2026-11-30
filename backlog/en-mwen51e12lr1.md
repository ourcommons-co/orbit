---
id: EN-MWEN51E12LR1
title: "Count a worktree's commits as landed by content or by a merged pull request's head"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: 
  - EN-MWEN51901J5P
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A clean worktree whose HEAD is not an ancestor of origin/<base> is eligible when the branch changed at least one path since its single merge-base with origin/<base> and every such path has the same blob at HEAD and on origin/<base>. It stays unmerged when the changed-path set is empty (an empty or net-empty branch), when any path differs, or when there is no merge-base or more than one. tests/ops-worktrees.test.mjs proves a cherry-picked branch, a re-done branch, an empty branch, a net-empty branch and a branch one of whose files the base later changed, in the test 'commits whose every change is on the base count as landed'."
    check:
      command: "grep -q \"^test('commits whose every change is on the base count as landed'\" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "In a manual run, a clean worktree whose HEAD equals the head commit of a merged pull request of its branch (from the merged list the run already holds) is eligible whatever the merge method, a squash included; the unattended run, which makes no GitHub call, does not use this rule. Before the local branch of a worktree landed by either rule is deleted, `refs/orbit/landed/<branch>` is written at its HEAD, so commits that were never pushed stay reachable; the test asserts the ref exists and points at the old HEAD after the removal. The test 'a merged pull request whose head is HEAD lands a squash-merged branch' passes."
    check:
      command: "grep -q \"^test('a merged pull request whose head is HEAD lands a squash-merged branch'\" tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's WORKTREES section states both rules, that the unattended run uses only the first, and where the kept commits are (`refs/orbit/landed/`), with the command that lists them (`git for-each-ref refs/orbit/landed`). Review item: the check pins the command; that both rules are stated is reviewed in the pull request."
    check:
      command: "grep -q 'git for-each-ref refs/orbit/landed' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: ops/agents.zsh, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-worktrees.test.mjs, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: [ops/agents.zsh, tests/ops-worktrees.test.mjs, docs/OPS-MENU.md, changelog.d/en-mwen51e12lr1.md]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: consequential
actuals: { model: gpt-6-astra, harness: codex, session: 01a22cf7-1f97-7183-a429-fe7b5f758082, usage: { input: 84744, cache_read: 2298112, output: 15970 }, context_pct: 41.3 }
---

`_wt_clean` calls a worktree unmerged unless HEAD is an ancestor of the base
(`git merge-base --is-ancestor HEAD origin/$ORBIT_BASE`, ops/agents.zsh lines 1475-1476 at 43cd7f01). Work that reached the base
another way never passes: a cherry-pick, a branch re-done under another name, a squash or rebase merge. On one
machine's copy of an adopting project, 14 of 43 leftover worktrees were clean with one or two commits not on the
base, and `git cherry` found two of them patch-equal to it.

## Rules

1. **By content (both modes, no network).** Paths the branch changed since its merge-base, each identical at HEAD
   and on the base. Requires a non-empty path set and exactly one merge-base.
2. **By pull request head (manual mode).** The merged list `_ops_merged_refresh` already fetched has a pull request
   of this branch whose `headRefOid` equals HEAD.

Either way, write `refs/orbit/landed/<branch>` at HEAD before `git branch -D`. Today's `-D` runs only on merged
branches, where it loses nothing; under these rules the branch can hold commits that exist nowhere else.

## Where the code is (checked at 43cd7f01, 2026-11-27)

Rule 2 needs no new GitHub call. `_wt_clean` already holds a `merged` map from branch to
`<number>:<head commit>` of its merged pull requests (ops/agents.zsh lines 1408-1410, read from the file
`_ops_merged_refresh` writes). Line 1488 tests HEAD against that head with `merge-base --is-ancestor`; rule 2 is
the equality case of the same data, used for eligibility. The local branch is deleted with `git branch -D` at
line 1543: the `refs/orbit/landed/<branch>` write goes before it. Nothing in the repository names
`refs/orbit/landed` today, so all three checks fail. Files this task creates: changelog.d/en-mwen51e12lr1.md.

**Why consequential.** These rules let clean-up delete a local branch whose commits exist nowhere else, so a wrong
comparison loses work; the kept ref is the safeguard and AC2 tests it. No write is on a severity list.

**The edge to EN-MWEN51901J5P** is an ordering edge, not a test prerequisite: both tasks rewrite the same judging
loop in `_wt_clean` and the same test file, and this one fits its rules after that task's.

## Edge cases

- A branch that only reverted its own change, or holds only empty commits: not landed by rule 1 (nothing changed);
  it goes to the needs-a-decision list (EN-MWEN51J3RT79).
- A change that landed and was then deliberately reverted on the base: content differs, kept.
- A branch touching only files since deleted on the base: differs, kept.
- Merge commits on the branch: the path set is taken against the merge-base, so they are covered.
- The remote still has the branch: untouched; only the local branch goes.
- A ref name collision under `refs/orbit/landed/`: overwrite only when the old value is an ancestor of the new HEAD,
  otherwise add a short commit suffix.
- A shallow clone or a missing `origin/<base>`: no merge-base, kept.

Operator decision (2026-11-13): keep the wider rule: commits that never merged count as landed when every file they changed is identical on the base, or a merged pull request's head equals HEAD, with the commits kept reachable under a local ref before the branch is deleted. Options considered: only merged commits count, the rest go to the needs-a-decision list.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Agent decisions

Agent decision (2026-12-01, yolo): Write the preservation ref before retiring the worktree and keep both folder and branch when that write fails. Why: failed preservation leaves the original work directly recoverable. Alternatives: write after moving the folder (rejected: a failure would leave recovery split between trash and branch); overwrite an unrelated saved ref (rejected: it could orphan previously preserved commits).
