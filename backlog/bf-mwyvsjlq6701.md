---
id: BF-MWYVSJLQ6701
title: Keep backlog refresh staging and rollback correct through an internal symlink
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Refresh through a committed internal backlog symlink detects pre-existing dirty target tasks, stages only the intended canonical task paths on success, and restores target task bytes and index on a forced pre-publication failure. Escaping links are refused without publication.
    check:
      command: "grep -q 'refresh through a backlog symlink' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  effects:
    writes: [ops/backlog_refresh.mjs, tests/backlog-refresh.test.mjs]
  inputs:
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: path, ref: plugin/lib/paths.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_refresh.mjs, ac: [AC1] }
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.217044, session: 85f08c18-7f16-4815-819a-045e7880562f, usage: { input: 62, cache_creation: 131462, cache_read: 3489601, output: 23359 }, context_pct: 14.8 }
route: { class: product, detail: "rule-clash: personal security review is explicitly required before merge; this headless session publishes the tested PR without auto-merge but cannot supply the operator review. Proposed closure remains conditional on CI and that review." }
---

## Summary

The sibling search for BF-MWXCPRALNLO3 found that changedUnder and rollBack pass the configured lexical backlog.dir to Git (ops/backlog_refresh.mjs:344-366,390), while apply stages task file paths returned through the alias (lines 462-466). Git reports paths under the internal symlink target, so the initial cleanliness check and rollback can miss changes and staging can reject alias paths. Reproduce both successful apply and failure rollback before choosing the fix.

Found by the BF-MWXCPRALNLO3 execution session under the repository's yolo found-work grant.
This is static source evidence; the successor must reproduce the reported behavior before fixing it.
Personal security review required before merge.

## Tests that prove it

Add a named `refresh through a backlog symlink` regression in the existing scratch repository fixture with a
committed relative symlink to a tracked internal task folder, bare origin and fake gh.
Run it on the parent and record the failing command and output before changing runtime code.
Assert canonical target bytes and publication calls on success, and unchanged remote refs,
no publication calls and preserved/restored task state on failure. Cover the retry/rollback
boundary described above, not just initial writes. Keep containment and unrelated-change checks.

## How

Follow the bugfix template: reproduce, record a root-cause hypothesis and its confirming/refuting
evidence, consult routed design domains, fix minimally, rerun targeted checks, search for siblings,
and record the cause. Leave whole-suite evidence to CI.

## Reproduction and root-cause hypothesis (2026-12-05)

Parent runtime: `3341eee65bbdc6815f6baf98eca9b6d700181467`, unchanged while adding the regression.
Command: `node --test --test-name-pattern='refresh through a backlog symlink' tests/backlog-refresh.test.mjs`.
Observed exit 1, 1 pass and 3 failures. The success and forced-failure cases both stop at
`git add -A -- backlog/t-closeme00001.md backlog/t-unblockme001.md: fatal: pathspec 'backlog/t-closeme00001.md' is beyond a symbolic link`.
The rollback then reports `no task file had changed` and leaves `tasks/t-closeme00001.md, tasks/t-unblockme001.md`
"outside this rollback", uncommitted. In the dirty-target case the clean check passes over a pre-existing change to
`tasks/t-plaintodo001.md` and applies anyway. The escaping-link case already passes: the backlog CLI's own
`containedPath` refuses the first scan.

Hypothesis before the fix: `apply` hands Git the configured lexical `backlog.dir` (`ops/backlog_refresh.mjs:416`
clean check, `:424` rollBack) and the CLI's alias file paths (`:485`, `:488`, `:503`, `:515`, staged at `:526`). For
a committed symlink, Git treats `backlog` as one symlink entry rather than descending into its target. Status
therefore names nothing under it, and an add refuses paths through it. If each Git-facing path is resolved to its
canonical worktree-relative target (`resolvePath(containedPath(...))`, as `ops/seedling_land.mjs:59` does), the three
failing cases should pass and the escape should still be refused. If any of them still fails after that substitution,
the hypothesis is refuted.

## Fix and verification

Confirmed. After the fix, `apply` resolves each Git-facing path once, right after the day worktree is cut:
`inGit = relative(resolvePath(worktree), resolvePath(containedPath(worktree, path)))`, as `ops/seedling_land.mjs`
does. It covers the backlog folder (clean check, rollback, task-file containment check) and every task file a
mutation or accepted proposal touched (the staged paths, plus the rollback's per-row report). `containedPath` still
refuses a link that escapes the worktree, before anything is applied. A backlog folder that resolves to the worktree
itself is refused as well, so the "every changed file is a task file" check cannot widen to the whole checkout. File
I/O through the alias is unchanged; only Git sees target paths.

With the fix, the same command passes all four cases. Success stages and pushes only `tasks/t-closeme00001.md` and
`tasks/t-unblockme001.md` and makes three gh calls. When a pre-commit hook refuses after staging, the target bytes
and the index are restored. An unrelated `stray.txt` is named and left in place, and nothing is published. The retry
then lands. A pre-existing dirty `tasks/t-plaintodo001.md` is refused with `has uncommitted changes under backlog
(tasks/t-plaintodo001.md): nothing applied`, and the change is kept. An escaping link is refused without
publication. `orbit test affected` (20 files, 394 tests) passes, and so does AC1's check command (37 tests).

Agent decision (2026-12-05, yolo): canonicalise every Git-facing backlog path inside apply with resolvePath(containedPath(...)) relative to the resolved worktree. Why: Git names and stages the target, and this is the resolver BF-MWXCPRALNLO3 already chose. Alternatives: make the backlog CLI answer canonical file paths (rejected: changes a shared contract that other callers read through the alias); resolve with realpathSync (rejected: fails with ENOENT for a file a mutation removed or will create).

Agent decision (2026-12-05, yolo): open the pull request without queuing auto-merge, and route the task for the personal security review the task requires. Why: the task requires a personal security review before merge, and this headless session cannot supply it; BF-MWXCPRALNLO3 took the same course. Alternatives: queue auto-merge under yolo (rejected: would merge before the required review); leave the branch unpushed (rejected: the reviewer needs the PR and its CI evidence).

Sibling search: `ops/lane_status.mjs` `baseTasks` and the backlog CLI's history and landing readers
(`taskHistoryPaths`, `reportHistories`, `archiveLandings`, `statusLandings`) still name the alias in Git
pathspecs. They are found work T-MX93ZOKNTZKK. Mint confinement is BF-MWYVSJEY95ZA. No sibling runtime changes are
included here.

Closure is proposed conditional on final-head CI and the operator's personal security review. AC2 stays locally
unset, and the PR records the CI evidence. Lesson: none new; the invariant is held by the regression tests.
