---
id: EN-MWEN51J3RT79
title: "List worktrees that need a decision, archive and remove one, and judge one with orbit wt drop"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 8
depends_on: 
  - EN-MWEN51E12LR1
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "A pure function in ops/clean_view.mjs groups, under NEEDS A DECISION, every kept worktree that no live agent holds, that has been idle for more than 7 days (last commit and last working-tree change), and whose only blockers are unlanded commits or dirt that does not match the base; each row says what is unique in it (commits not on the base, whether the branch is on the remote, changed and untracked file counts) and its age. A worktree with a live holder, a foreign lock or a younger change is not in the group. tests/ops-worktrees.test.mjs proves it over fixture records in the test 'WORKTREES lists what needs a decision', and `wt clean -n` prints the same group."
    check:
      command: "grep -q 'WORKTREES lists what needs a decision' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='WORKTREES lists what needs a decision' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: view-test
    text: "The `a` key on such a row, and `orbit wt archive <path>`, archive and remove it: the worktree's commits and one more commit holding its uncommitted and untracked files (built with a temporary index, never touching the worktree's own index or files) are stored under `refs/orbit/archive/<branch>/<date>-<short sha>`, then the worktree is removed by the same path as clean-up. It refuses, changing nothing, for a worktree a live agent or a foreign lock holds, and when the snapshot commit cannot be written. `orbit wt archive list` prints each archive with its date, branch and commit; nothing expires them. The test 'archive keeps a worktree\\u2019s commits and uncommitted files, then removes it' restores the files from the ref and compares them byte for byte."
    check:
      command: "grep -q 'archive keeps a worktree' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='archive keeps a worktree' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: view-test
    text: "`orbit wt drop <path>` judges one worktree by clean-up's rules and either removes it or prints every blocker with the command that would resolve it (resume, archive, claim), exit 0 when removed and 1 when kept; an agent's call on another session's worktree is still refused by the rule guard. The test 'wt drop removes one eligible worktree and explains a kept one' passes."
    check:
      command: "grep -q 'wt drop removes one eligible worktree and explains a kept one' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='wt drop removes one eligible worktree and explains a kept one' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's WORKTREES section documents the group, the `a` key, `orbit wt archive`, `orbit wt archive list`, `orbit wt drop` and how to restore an archive (`git worktree add <path> <ref>`), names the three tests in 'Behaviour the tests pin', and FOR YOU's NEEDS YOU list gains a row counting the group (tests/for-you.test.mjs); lib/operator-help.mjs lists the new verbs."
    check:
      command: "grep -q 'wt drop' docs/OPS-MENU.md && grep -q 'refs/orbit/archive' docs/OPS-MENU.md && grep -q 'wt drop' lib/operator-help.mjs && grep -q 'needs a decision' tests/for-you.test.mjs && test -f changelog.d/en-mwen51j3rt79.md && node --test tests/for-you.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "the worktree records _wt_clean --preview prints (ops/agents.zsh)" }
    - { kind: path, ref: ops/clean_view.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: ops/clean_view.mjs, ac: [AC1] }
    - { kind: interface, ref: "orbit wt archive; refs/orbit/archive/", ac: [AC2] }
    - { kind: interface, ref: "orbit wt drop <path>", ac: [AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
  effects:
    writes: [ops/agents.zsh, ops/clean_view.mjs, ops/wt_snapshot.mjs, plugin/lib/rule-guard.mjs, bin/orbit, ops/for_you.mjs, ops/ops_menu.zsh, lib/operator-help.mjs, tests/ops-worktrees.test.mjs, tests/helpers/trash-recovery.mjs, tests/ops-tooling.test.mjs, tests/ops-ui.test.mjs, tests/for-you.test.mjs, docs/OPS-MENU.md, changelog.d/en-mwen51j3rt79.md]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { model: gpt-6-astra, harness: codex, session: 01a22d12-3b3c-7043-90b3-89cc539fd25d, usage: { input: 116229, cache_read: 3796480, output: 25778 }, context_pct: 56.7 }
---

## Review note (2026-11-27, checked at the head after #1584)

Still wanted; nothing is done. A spec block was added, the checks tightened, and the points raised to 8: a
group in the view, an archive, a drop command and a FOR YOU row.

Nothing of it exists: no archive ref namespace, no `wt archive` or `wt drop`, no needs-a-decision group; `orbit
wt` accepts only clean, claim and footprint. The key `a` is free in the view.

**Two facts the work must face.**

- The worktree record's `edited` and `commit` fields are age strings ("3d"), not timestamps. The "idle more than
  7 days" rule needs a new field or a parse of those strings.
- AC3 says the rule guard still refuses an agent's call on another session's worktree. The guard refuses by lock;
  whether `orbit wt drop <path>` reaches that check was not verified, and the named test does not obviously cover
  it. Add a case for it.

AC1 to AC3 ran the whole of tests/ops-worktrees.test.mjs after their grep, about half the check's time bound on
this machine; each now runs its named test. AC4 ran tests/for-you.test.mjs with no named test, so the FOR YOU row
was unpinned; it now requires a test there that says "needs a decision", and the fragment
changelog.d/en-mwen51j3rt79.md, since two new commands are visible to adopters. All four fail today. No check
covers AC1's "`wt clean -n` prints the same group": it is reviewed in the pull request.

It adds verbs to `bin/orbit`, which is on the Router's medium severity list: `consequence: high`, as its sibling
EN-MWEN50VCZALS is for the same file. Consequential: a wrong snapshot loses uncommitted work.

The edge to EN-MWEN51E12LR1 is an ordering edge, kept: both rewrite `_wt_clean` and the same test file, though
this task's fixture tests could pass without it. Names agree with that sibling: it sends net-empty branches to
this list, and its `refs/orbit/landed/` is a separate namespace from `refs/orbit/archive/` here. ops/agents.zsh
is written by seventeen open tasks; whichever lands later merges `origin/main` first.

Some worktrees can never be removed by clean-up and should not be: they hold commits or edits that are on no
base. Today nothing lists them as needing a decision. In an adopting project, 14 clean worktrees with one or two
unlanded commits sat for two to four weeks, most of them a single backlog or docs commit whose pull request never
merged; an agent session then spent a day working out, one at a time, which could go, and the docs gave no single
command for removing one worktree.

## What to build

- **The group.** Derived from the records `_wt_clean --preview` already prints (one judge), laid out by
  ops/clean_view.mjs. No new judgement in the view.
- **Archive and remove.** Deciding that unlanded work can go is the operator's, and this makes the decision one
  key and reversible. Snapshot: `GIT_INDEX_FILE=<temp> git read-tree HEAD`, `git add -A`, `git write-tree`,
  `git commit-tree -p HEAD` (`git stash create` omits untracked files). Prior art: the Codex desktop app saves a
  snapshot before deleting a managed worktree and offers to restore it (its Worktrees documentation, held in the
  design map as source SRC-d163fcbf82ca40859a5d).
- **`orbit wt drop <path>`.** The one-worktree form of clean-up, so "how do I remove this one" has an answer that
  applies the same rules and explains itself.
- **FOR YOU.** A NEEDS YOU row through the cache-row pattern `drain.row` uses (ops/for_you.mjs `needsYou`,
  `previewData`).

## Keys

T-MVZTP6F5SCN1 (open) plans `x` and `d` in the WORKTREES view; this task uses `a`. If that task lands first, keep
its keys.

## Edge cases

- The archive's snapshot includes ignored files? No: `git add -A` honours ignore rules; say so in the docs.
- A worktree nested inside another, or holding a submodule: refuse to archive.
- The branch is checked out nowhere else after removal: it stays as a local branch as well as under the archive
  ref; the archive never deletes a branch.
- Idle is measured from files and commits, not from the lock: a lock left by an ended session does not make a
  worktree young.
- The unattended clean-up (EN-MWEN50VCZALS) never archives.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Operator decision (2026-11-13): keep the wider rule: commits that never merged count as landed when every file they changed is identical on the base, or a merged pull request's head equals HEAD, with the commits kept reachable under a local ref before the branch is deleted. Options considered: only merged commits count, the rest go to the needs-a-decision list.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.


## Agent decisions

Agent decision (2026-12-01, yolo): add precise file/index and commit timestamps to cleanup records, and share explicit archive/drop actions with cleanup's retirement path. Why: rounded ages cannot enforce the seven-day boundary and sharing removal preserves locking safeguards. Alternatives: parse displayed ages (rejected: loses boundary precision); build a separate removal implementation (rejected: duplicates safety checks).

Agent decision (2026-12-01, yolo): extend the rule guard to inspect both new commands and refuse archives of detached HEADs. Why: the guard did not inspect these verbs and the archive namespace requires a branch. Alternatives: rely only on live-agent probes (rejected: does not protect another session's lock); invent a detached branch name (rejected: adds unspecified restoration semantics).

Agent decision (2026-12-01, yolo): reuse the existing priority-boundary fixture shim in the killed-holder gate-lifetime regression. Why: two local failures identified the asynchronous taskpolicy trash deleter, rather than the orphaned gate, as the process keeping that assertion red; the shim preserves real deletion and ownership checks. Alternatives: enlarge the process-wait deadline (rejected: depends on host scheduling); stub out trash removal (rejected: hides real deletion and exit-status failures).

Agent decision (2026-12-01, yolo): run remaining validation with the repository's hermeticEnv helper and reuse existing T-MX37KFS29K3J and T-MX3DOGZNR7F6 for the PM-state and PTY-snapshot failures. Why: full diagnostics identify inherited ORBIT_STATE_DIR and the already-tracked process-snapshot timeout, not new feature defects. Alternatives: keep testing with live dispatch state (rejected: fixtures can read or write the launcher's PM state); retain a duplicate MINT task (rejected: the failure is teardown, not selection).

## Validation discoveries

The broad inherited-environment selection exposed known T-MX37KFS29K3J (PM fixtures use the launcher's
ORBIT_STATE_DIR) and T-MX3DOGZNR7F6 (PTY ownership snapshots/cleanup under load). MINT's failed after-hook
reported open_view_processes.py's /bin/ps query timing out after two seconds. The persistent-view stalled-EOF
case failed in pty-run.mjs's cleanup after-hook: the Python cleanup exceeded its ten-second caller timeout,
with no stderr. Both unchanged named controls passed independently. These are teardown findings, not
failures of MINT selection or EOF delivery. Unpublished duplicate found-work drafts were removed after the
full diagnostics identified existing coverage. No new task is needed; the exact caller evidence belongs
with those existing tasks. Subsequent validation uses hermeticEnv to keep live dispatch state out of tests.
