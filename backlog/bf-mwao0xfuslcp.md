---
id: BF-MWAO0XFUSLCP
title: Make /unblock's same-day reuse fetch and say when its branch is behind origin
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With the day's /unblock branch reused after origin/<base> has moved on, the test 'a reused unblock branch says when it is behind origin' in tests/unblock.test.mjs passes, for a reused worktree and for a branch whose worktree was removed: the reuse fetches origin/<base> and its stderr says the branch is behind and by how many commits, its stdout is the same JSON as today, and the branch, its commits and its worktree (an uncommitted answer included) are left as they were. A branch that is not behind prints no such line. When the fetch fails, the reuse still succeeds, stderr says the fetch failed, with its reason, so the branch may be behind, and nothing claims it is up to date. It fails on the code before the fix."
    check:
      command: "grep -q 'a reused unblock branch says when it is behind origin' tests/unblock.test.mjs && node --test tests/unblock.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/OPS-MENU.md's ctrl-u paragraph (the one beginning '**ctrl-u: `/unblock`') says that a reuse fetches and prints how far the day's branch is behind origin without moving it, and changelog.d/bf-mwao0xfuslcp.md has one bullet saying so (nothing to opt out of)."
    check:
      command: "grep -q 'behind' changelog.d/bf-mwao0xfuslcp.md && grep -A 7 'ctrl-u: ./unblock' docs/OPS-MENU.md | grep -q 'behind'"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/unblock.mjs }
    - { kind: path, ref: tests/unblock.test.mjs }
    - { kind: fixture, ref: tests/backlog-refresh-apply-resume.test.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "cutUnblockWorktree: a reuse fetches origin/<base> and reports how far the day's branch is behind, on stderr", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md, ctrl-u; changelog.d/bf-mwao0xfuslcp.md", ac: [AC3] }
  effects:
    writes: ["ops/unblock.mjs", "tests/unblock.test.mjs", "docs/OPS-MENU.md", "changelog.d/bf-mwao0xfuslcp.md", "backlog/bf-mwao0xfuslcp.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a209ea-cbc7-72c3-8b08-3f2e6d1f3342, usage: { input: 61575, cache_read: 594816, output: 4674 }, context_pct: 13.5 }
---

A second /unblock on the same day reuses `chore/refresh-unblock-<date>` and its worktree as they are, with no fetch
(`cutUnblockWorktree` in ops/unblock.mjs calls `cutDayWorktree` without `freshen`; project-map
PH564677042B5392A45E80). T-MVZSK9Q8E0YG changed REFRESH's reuse to fetch and fast-forward or refuse, and by the
operator's decision of 2026-11-03 left /unblock unchanged, because /unblock's reuse keeps the day's answers so far.
So /unblock can still answer against a base that is hours old, and nothing tells the operator.

This task does the part that changes no contract: on reuse, fetch `origin/<base>` and say when the day's branch is
behind it, without moving the branch. Whether /unblock should also bring the branch forward, as REFRESH now does, is
the operator's decision. Nobody is asked while this runs: the agent writes the question, with its options, under
"Open question" in the pull request and does not change the reuse itself here.

## The rule

- In `cutDayWorktree`, on the two reuse actions and only without `freshen` (REFRESH's path is unchanged): fetch
  `origin/<base>`, then count `git rev-list --count <branch>..origin/<base>`. Above 0, print one stderr line naming
  the branch, the count and `origin/<base>`, and that nothing was moved.
- The day's answers must stay reachable without a network, as today: a failed fetch prints its reason and that the
  branch may be behind, and the reuse goes on. The count is then skipped, since the local ref is not known to be fresh.
- Progress goes to stderr and the JSON to stdout, as now: `_backlog_unblock` (ops/backlog.zsh) captures stdout alone.
- The read-only plan (`planDayWorktree`, `dayWorktreePlan`) and the dry run still fetch nothing: the case 'UNBLOCK dry
  run fetches nothing and leaves files, branches and worktrees untouched, including reuse' still passes.

Tests: the named case in tests/unblock.test.mjs, next to its existing same-day reuse case, run once against the
parent commit to see it fail. tests/backlog-refresh-apply-resume.test.mjs has the fixture for an origin that moves
between two runs; a failed fetch can be a remote URL that does not exist.

Agent decision (2026-11-23, yolo): a failed fetch warns and the reuse goes on. Why: today's reuse works offline and holds answers already given. Alternatives: refuse as REFRESH does (rejected: it changes the contract this task leaves alone); stay silent (rejected: the operator could not tell "up to date" from "not checked").
Agent decision (2026-11-23, yolo): retitled from "Decide whether ..." and the open question goes in the pull request. Why: the decision is the operator's, and the task's work is the report. Alternatives: keep the title (rejected: it reads as a decision to make); ask before starting (rejected: a headless agent has nobody to ask).
Agent decision (2026-11-23, yolo): added AC3 for the doc line and a changelog.d fragment. Why: the key's printed output changes for adopters. Alternatives: leave docs out (rejected: docs/OPS-MENU.md describes the reuse as silent); one criterion for both (rejected: AC1's regression case must stand alone).

## Investigation

Parent bc4b60bfe7ab4d694f9271dc7af3bd7bf96bfc07: before any runtime edit,
`node --test --test-name-pattern='a reused unblock branch says when it is behind origin' tests/unblock.test.mjs`
failed in both existing-worktree and removed-worktree cases at the missing behind-warning assertion
(tests/unblock.test.mjs:419). Origin had advanced two commits in a separate clone.

Root-cause hypothesis: ops/unblock.mjs:98-102 returns or checks out the existing branch before reaching
its fetch at line 105; neither reuse path checks origin. Confirmed if fetching and counting only those
non-freshen paths produces the two-commit warning without changing HEAD or answers; refuted if the
remote ref is already fresh or reuse moves HEAD. REFRESH has a separate freshen path and must keep it.

Confirmed cause: both non-freshen reuse actions bypassed the only fetch. The fix calls
`reportDayBranchBehind` after REFRESH's separate freshen return and before either reuse action.
It catches only fetch failure, skips counting when freshness is unknown, and otherwise counts
`branch..origin/<base>` without merging or resetting. The named regression now passes for both paths,
including committed answers, an uncommitted answer, exact JSON stdout, no-lag silence and offline reuse.

Sibling search: `rg -n 'cutDayWorktree|cutUnblockWorktree' --glob '*.mjs' ops` found only REFRESH,
which already passes `freshen: true`; its existing tests cover fetching and fast-forward/refusal.
No additional sibling defect found. Lesson: none (the invariant is covered by the regression test).

Local AC1: `grep -q 'a reused unblock branch says when it is behind origin' tests/unblock.test.mjs && node --test tests/unblock.test.mjs`
passed (33 tests), including the dry-run no-fetch invariant. AC3's specified grep check passed.
Closure is proposed conditional on final-head ci-ok; AC2 is deliberately left unset locally and discharged
through CI, without a local full-suite run or an evidence-only commit. The PR records the branch-forwarding
open question and its options; this fix preserves the operator's existing reuse contract.

The first affected run passed 775/776 tests; static-safety's R2 caught the new peer clone missing
hermetic fixture setup. The clone now passes `--no-hardlinks` and immediately calls `hermeticGit(peer)`.
The R2 check and named regression pass with that correction; the affected tests are rerun for final validation.
