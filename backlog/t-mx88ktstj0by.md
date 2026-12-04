---
id: T-MX88KTSTJ0BY
title: Name the unlock when a locked day worktree's folder is gone
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a day worktree that was locked with `git worktree lock` and whose folder was then deleted by hand, the test 'a locked day worktree whose folder is gone names the unlock' in tests/backlog-refresh-apply-resume.test.mjs passes: `cutDayWorktree` and a REFRESH run both stop with a message that names `git worktree unlock <path>` before `git worktree prune`, nothing is created or moved, and after `git worktree unlock` the same worktree gets today's prune-only message. It fails on the code before the fix."
    check:
      command: grep -q "^test('a locked day worktree whose folder is gone names the unlock'" tests/backlog-refresh-apply-resume.test.mjs && node --test tests/backlog-refresh-apply-resume.test.mjs
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/unblock.mjs
    - kind: path
      ref: lib/backlog-index.mjs
    - kind: fixture
      ref: tests/backlog-refresh-apply-resume.test.mjs
  outputs:
    - kind: path
      ref: ops/unblock.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/backlog-refresh-apply-resume.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/unblock.mjs
      - tests/backlog-refresh-apply-resume.test.mjs
      - docs/OPS-MENU.md
      - changelog.d/t-mx88ktstj0by.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23f6d-2b6c-70d3-bb41-35ee53565728, usage: { input: 50048, cache_read: 1281920, output: 4527 }, context_pct: 12.9 }
---

Found while finishing BF-MWAOFV7Z8OAT (2026-12-04, read at the merge of that branch with `origin/main` 7bf4b64),
by searching for siblings of its second half. Read, not run.

`cutDayWorktree` in ops/unblock.mjs (line 113) refuses a day worktree that Git still lists but whose folder is gone:

```
<worktree> (<branch>) is registered but its folder is missing: run git worktree prune from <main>, then retry
```

Git does not prune a locked worktree, so for a locked one that next step does nothing and the retry is refused
with the same message. /unblock and REFRESH both cut their day worktree through this function
(ops/backlog_refresh.mjs passes `freshen: true`), so both give the step that does not work. BF-MWAOFV7Z8OAT fixed the
same message for the backlog index's fresh read (`verifyWorktreeFolder` in lib/backlog-index.mjs): it reads the
`locked` field of `git worktree list --porcelain` and says `git worktree unlock <path>` first.

What to change: `worktreeOf` in ops/unblock.mjs (line 30) parses `git worktree list --porcelain` for the path of
the worktree that holds the branch and ignores the rest of its record. A locked worktree's record carries a line
`locked` or `locked <reason>`. Carry that through `dayWorktreePlan` to the refusal, and when it is set name
`git worktree unlock <path>` before the prune. Quote the path as lib/backlog-index.mjs does (plain when it has no
shell-special character, `shq` from plugin/lib/config.mjs otherwise). An unlocked worktree keeps today's message.
docs/OPS-MENU.md (line 757) describes the refusal: add the locked case there. The message is adopter-visible, so the
change carries a fragment, changelog.d/t-mx88ktstj0by.md.

Leave out: unlocking or pruning on the operator's behalf (BF-MWAO0YZMH4MC asked only that the refusal name the
worktree and the fix), and the backlog index's messages, which are done.

Tests: one named case next to 'a day worktree whose folder is gone is named with its fix' in
tests/backlog-refresh-apply-resume.test.mjs (line 335), built the same way: cut the day worktree, lock it with
`git worktree lock`, delete its folder, then call `cutDayWorktree` in a child process and run REFRESH. Assert both
name the unlock before the prune, the day branch has not moved and the main checkout is clean; then unlock and
assert the prune-only message. Run it once against the parent commit to see it fail.

Related: BF-MWAOFV7Z8OAT (the index's messages), BF-MWAO0YZMH4MC (added this refusal). Neither is a prerequisite.

## Investigation

Reproduction before the fix: node --test --test-name-pattern='a locked day worktree whose folder is gone names the unlock' tests/backlog-refresh-apply-resume.test.mjs failed at the unlock-before-prune assertion. ops/unblock.mjs:113 emitted only prune.

Root-cause hypothesis: worktreeOf (ops/unblock.mjs:30) returns at the branch line before reading the lock field later in the porcelain record. Reading complete records and carrying lock presence to the refusal should make the regression pass; continued missing unlock would refute this.

Agent decision (2026-12-04, yolo): Preserve the pure planner's existing shape and attach the observed lock flag in dayWorktreePlan. Why: lock state is a gathered Git fact and this keeps existing pure-planner callers compatible. Alternatives: change heldWorktree to an object everywhere (rejected: unnecessary caller changes); query Git again at refusal (rejected: duplicates the observation).

Confirmed cause: Git emits locked after branch in the same porcelain record; worktreeOf discarded it by returning early. Complete-record parsing now recognises both locked and locked-with-reason, carries the flag through dayWorktreePlan, and prepends the shell-quoted unlock command only for locked missing folders. The named regression passes after the fix.

Sibling search: reviewed ops/unblock*.mjs, the REFRESH cutter call, and lib/backlog-index.mjs missing-folder diagnostics. The index already preserves locks and quotes the unlock argument; no additional sibling defect found. Existing tests preserve the pure planner's shape. No new found work.

Validation: whole-suite AC2 remains pending CI; no local full-suite run, per AGENTS.md. Closure is proposed conditional on final-head ci-ok and merge.
