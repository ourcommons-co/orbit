---
id: BF-MWAO0VMWZM6W
title: Bind a worktree's task hold while the worktree is in the middle of a rebase
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - BF-MWAO0WXAS31V
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a worktree whose folder name carries no task id, stopped by a conflict in the middle of a rebase of a branch whose name or commits carry one, the test 'a worktree in the middle of a rebase keeps its task hold' in tests/backlog-detached-holds.test.mjs passes on the shared path and on the direct path: the WT record lists the id and BACKLOG and REFRESH hold the task, for an id in the branch name and for an id only in a commit. After `git rebase --abort` the record is what it was before the rebase. It fails on the code before the fix."
    check:
      command: "grep -q 'a worktree in the middle of a rebase keeps its task hold' tests/backlog-detached-holds.test.mjs && node --test tests/backlog-detached-holds.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "changelog.d/bf-mwao0vmwzm6w.md has one bullet: after the next `orbit update` a worktree in the middle of a rebase keeps its task's hold in BACKLOG and REFRESH; there is nothing to opt out of."
    check:
      command: test -f changelog.d/bf-mwao0vmwzm6w.md
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: lib/backlog-index.mjs }
    - { kind: path, ref: ops/backlog_state.mjs }
    - { kind: path, ref: tests/backlog-detached-holds.test.mjs }
  outputs:
    - { kind: interface, ref: "_wt_tasks and BacklogIndex.associate: a worktree mid-rebase also carries the ids of the branch being rebased and of its original commits", ac: [AC1] }
    - { kind: doc, ref: changelog.d/bf-mwao0vmwzm6w.md, ac: [AC3] }
  effects:
    writes: ["ops/agents.zsh", "lib/backlog-index.mjs", "docs/PROVIDERS.md", "tests/backlog-detached-holds.test.mjs", "tests/fixtures/review-coverage-extra/backlog-rebase-holds.json", "changelog.d/bf-mwao0vmwzm6w.md", "backlog/bf-mwao0vmwzm6w.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a208b4-85cd-7043-a7fc-19569dd19300, usage: { input: 75944, cache_read: 1182976, output: 9530 }, context_pct: 36.1 }
---

T-MVZSK9Q8E0YG made a detached worktree keep its task holds. One detached state is still unbound: a worktree in the
middle of a rebase. Git then reports it as detached with HEAD on the commit being rebased onto, so until the commits
are replayed `origin/<base>..HEAD` holds none of the branch's commits, and the branch name is gone from the record.
Both readers take a worktree's task ids only from its branch name, its folder name and that commit range:

- `_wt_tasks` in ops/agents.zsh (the direct path of `_backlog_live_records`);
- `associate` in lib/backlog-index.mjs (the shared observer's associations; `freshAssociations` and `reconcile` call it).

So a worktree whose folder name carries no id loses its ids for the length of the rebase, and with them the hold that
keeps BACKLOG from offering the task and REFRESH from closing it. This was found by reading, not reproduced: write the
failing test first.

Git records the branch being rebased in the worktree's git directory (`rebase-merge/head-name`, or
`rebase-apply/head-name`), and the original tip in `orig-head`. Read the ids from that branch name and from
`origin/<base>..<orig-head>` when the worktree is mid-rebase, in both readers, so they agree. Holds stay fail-closed:
this change may only add ids to a record, never remove one.

Tests: the named case in tests/backlog-detached-holds.test.mjs, on both paths, with a rebase stopped by a conflict in
a fixture repository, run once against the parent commit to see it fail.

How:

- Read the two files from the worktree's own git directory (`git rev-parse --absolute-git-dir` in zsh; `gitDirs` in
  lib/backlog-index.mjs already finds it). `head-name` holds `refs/heads/<branch>`, or `detached HEAD` for a rebase
  begun detached: then only `orig-head` adds ids. A `rebase-apply` with no `head-name` (git am) adds nothing. An
  `orig-head` whose log git cannot read fails as the HEAD log does.
- The association cache in lib/backlog-index.mjs is keyed by head, base, branch and path, and neither head nor branch
  need change when a rebase starts or ends. Keep the rebase's branch and original tip on the worktree record and in
  the key, through one helper the constructor, `associate` and `prune` share. `freshAssociations` compares the topology
  before and after: strip the added field there as it strips `tasks`, or read it both times. The published branch
  field stays empty for a worktree mid-rebase.
- The shared path in the test: the gather's `associations` step is replaced by rows the case gives. Build those rows
  from the real reader, `new BacklogIndex(null).freshAssociations({ common, base })` on the fixture repository, so the
  fixture needs no observer. That import needs its row in
  tests/fixtures/review-coverage-extra/backlog-rebase-holds.json (lib/backlog-index.mjs to this test).

Agent decision (2026-11-23, yolo): the rebase's branch and tip join the association cache key. Why: without them a reader that cached the worktree before the rebase answers with the old ids. Alternatives: never cache a worktree mid-rebase (rejected: the stored snapshot reloads its ids under the old key); clear the cache on every read (rejected: one git log per worktree each time).
Agent decision (2026-11-23, yolo): the case drives freshAssociations directly for the shared path. Why: it is the reader REFRESH uses and needs no observer process. Alternatives: start the observer in the fixture (rejected: the fixture's backlog is a custom one, so associations answers 3); hand-written rows (rejected: would not exercise the fix).

## Reproduction and root cause

Before changing either reader, on parent `9718c8ef`, ran
`node --test --test-name-pattern='a worktree in the middle of a rebase keeps its task hold' tests/backlog-detached-holds.test.mjs`.
All eight subcases failed: direct/shared, merge/apply backends, and branch/detached starts.
Each real conflict left the WT task field empty, instead of `T-REBASEBRANCH T-REBASECOMMIT`
(or only `T-REBASECOMMIT` when started detached). The fixture verifies an empty current branch
and an empty origin-base-to-HEAD log before testing the hold.

Hypothesis before the fix: `_wt_tasks` (`ops/agents.zsh:977-988`) and `associate`
(`lib/backlog-index.mjs:235-241`) omit the rebase's original branch and history, so the
conflict's detached HEAD loses both sources of IDs. Adding those sources, without replacing
current sources, should make the same eight cases pass and restore the prior record on abort.
If those cases still lose IDs with readable rebase metadata, this hypothesis is refuted.

Confirmed: reading the worktree's own rebase head-name and orig-head restores both sources
without changing the public branch field or dropping existing IDs. Both backends and both
readers pass the regression; abort restores the original record. The association key now
includes the rebase branch and original tip through one helper used for reads, reloads and
pruning. Tests also cover metadata-only cache changes, SQLite reload and prune, detached
starts, git am without head-name, and invalid, empty or missing original tips (refused).

Sibling search: checked `_wt_tasks` callers (gather, clean and take), `freshAssociations`,
`reconcile`, constructor reload and prune, observer watches, and backlog query reuse.
The callers inherit the fix; the remaining HEAD ranges report ahead counts rather than
bind task IDs. Query reuse caches task records, not associations. No additional defect
was established and no found-work task was minted.

Local verification: all 18 tests in `tests/backlog-detached-holds.test.mjs` pass;
`zsh -n ops/agents.zsh` passes. Full affected selection and final-head CI are recorded
in the pull request. AC2 stays locally unset; closure is proposed conditional on green CI.
Lesson: none (the violated invariant is covered by regression tests).

The first affected run caught shifted launch-site line citations in `docs/PROVIDERS.md`
after adding the rebase reader to `agents.zsh`. Updated those three citations as required
by the existing operator-docs check; no launch behavior changes.
