---
id: BF-MWAO0YZMH4MC
title: "Finish REFRESH's same-day rerun: an interrupted apply, stale dependencies, a deleted day worktree and an fzf failure at the pick"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a REFRESH killed by SIGINT after its first row is applied and before its commit, the test 'an interrupted apply puts its task files back' in tests/backlog-refresh-apply-resume.test.mjs passes: the day worktree's backlog folder is as it was before the run, and the next REFRESH that day applies the rows. It fails on the code before the fix."
    check:
      command: "grep -q \"^test('an interrupted apply puts its task files back'\" tests/backlog-refresh-apply-resume.test.mjs && node --test tests/backlog-refresh-apply-resume.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "With a day worktree whose folder was deleted by hand, the test 'a day worktree whose folder is gone is named with its fix' in tests/backlog-refresh-apply-resume.test.mjs passes: REFRESH stops with a message that names the worktree and `git worktree prune`, and changes nothing. With a reused day worktree whose package-lock.json changed in the fast-forward, the test 'a reused day worktree reinstalls when the lockfile moved' in the same file passes. Both fail on the code before the fix."
    check:
      command: "grep -q 'a day worktree whose folder is gone is named with its fix' tests/backlog-refresh-apply-resume.test.mjs && grep -q 'a reused day worktree reinstalls when the lockfile moved' tests/backlog-refresh-apply-resume.test.mjs && node --test tests/backlog-refresh-apply-resume.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: regression-test
    text: "With an fzf that exits 2 at the pick, the test 'an fzf failure at the pick is reported, not read as nothing picked' in tests/backlog-refresh.test.mjs passes: the pick (`fzfPick`, exported so a test can call it with a stand-in fzf on PATH) throws naming fzf's exit status, and REFRESH exits non-zero with it, while esc (exit 130) and no match (exit 1) still read as nothing picked. `fzfProposals` gets the same rule. It fails on the code before the fix."
    check:
      command: "grep -q \"^test('an fzf failure at the pick is reported, not read as nothing picked'\" tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    covers: regression-test
    text: "After a landing that fails where `landing.authority` is `lander`, REFRESH's hint names the lander and does not tell the operator to run `gh pr merge`, which the guard refuses there. The test 'the hint after a failed landing names the lander where landing.authority is lander' in tests/backlog-refresh-apply-resume.test.mjs passes and fails on the code before the fix."
    check:
      command: "grep -q \"^test('the hint after a failed landing names the lander where landing.authority is lander'\" tests/backlog-refresh-apply-resume.test.mjs && node --test tests/backlog-refresh-apply-resume.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC6
    done: true
    text: "docs/OPS-MENU.md's REFRESH passage says that an interrupted apply (ctrl-c) is rolled back, and what the hint says under a lander. Review item: the check pins two phrases; the passage is reviewed in the pull request."
    check:
      command: "grep -q 'ctrl-c' docs/OPS-MENU.md && grep -q 'rolled back' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: path, ref: ops/unblock.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: ops/backlog_refresh.mjs, ac: [AC1, AC2, AC3, AC5] }
    - { kind: path, ref: tests/backlog-refresh-apply-resume.test.mjs, ac: [AC1, AC2, AC5] }
    - { kind: path, ref: tests/backlog-refresh.test.mjs, ac: [AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC6] }
  effects:
    writes: [ops/backlog_refresh.mjs, ops/unblock.mjs, tests/backlog-refresh-apply-resume.test.mjs, tests/backlog-refresh.test.mjs, docs/OPS-MENU.md, changelog.d/bf-mwao0yzmh4mc.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f48-8f35-7eb0-a300-2a65670264b4, usage: { input: 127225, cache_read: 3121536, output: 20227 }, context_pct: 26.8 }
---

## Review note (2026-11-27, checked at 086665a8)

All seven items below are still open. Where each is today:

- **Interrupt.** The rollback (ops/backlog_refresh.mjs, about lines 482-498) runs only on a throw, and
  `boundedCheck`'s own SIGINT, SIGTERM and SIGHUP handlers call `process.exit` directly (about 227-231).
- **Dependencies.** `npm ci` runs only when `node_modules` is missing (about line 407).
- **Deleted worktree.** ops/unblock.mjs runs git in the missing folder, so the failure is git's own message.
- **fzf.** `fzfPick` (lines 293-296) ignores fzf's exit status, and `fzfProposals` does the same.
- **Hint.** The hint names `gh pr merge` (about lines 514 and 518); under `landing.authority: lander` the
  rule-bypass guard refuses that command.
- **Docs.** docs/OPS-MENU.md's REFRESH passage says nothing about the rollback or the hint.

Two entries in the project's own history apply. PHFEBACE6E87F476AB619E-S1-SIGNAL_LISTENERS_DEFER_LOCKED_EXIT:
install the termination listeners once per process and exit with 128 plus the signal number after one turn of the
event loop, so the rollback runs before the exit. PH0511E39733006AE446A8-S1-SHARED_DAY_WORKTREE_CUTTER: day
worktrees are cut through the shared helper in ops/unblock.mjs, so the missing-folder message belongs there.

What this review changed:

- AC3 could not be tested as written: the pick needs a terminal and the repository has no pty harness for it. It
  now tests an exported `fzfPick` with a stand-in `fzf` on PATH.
- AC5 and AC6 are new, for the hint and the docs: two of the seven items had no criterion.
- AC1's fixture: give the second row's check a `timeout_s` and a gate file, and send SIGINT once the first row's
  task file has changed. With no `timeout_s` the check runs synchronously and holds the signal until it ends.
- AC2's fixture needs a stand-in `npm` in the fake-bin folder the file already uses.
- Where the body says to ask before changing a refusal, do not change it: a worker here cannot ask. The two
  refusals (an unlanded commit, an untracked file) stay as they are.

Every check greps for its named test at the start of a line, or for phrases absent today, so all fail today.
Points: 5, for seven items. Complex, for the signal handling. Files this task creates:
changelog.d/bf-mwao0yzmh4mc.md. ops/backlog_refresh.mjs is also written by BF-MWAO0YH8QP8H, T-MW1RBM0N7OXX and
BF-MWYBSBJVBYLC: no prerequisite among them; whichever lands later merges `origin/main` first.

T-MVZSK9Q8E0YG made a failed REFRESH apply roll its task files back, and made a same-day rerun fetch and
fast-forward the day's branch or refuse. These were found while it was built and left out of it
(ops/backlog_refresh.mjs `apply`, `fzfPick`; ops/unblock.mjs `freshenDayWorktree`):

- **An interrupted apply.** ctrl-c or a kill between the first applied row and the commit is not a throw, so nothing
  is rolled back. The next run that day refuses, naming the changed files, which is safe but leaves the operator to
  restore them by hand. Roll back on SIGINT and SIGTERM before the commit, the same way a throw does.
- **Stale dependencies.** `apply` runs `npm ci` only when the day worktree has no `node_modules`. A reused worktree
  that the fast-forward moved to a new `package-lock.json` runs its criterion checks on the old dependencies.
- **A day worktree deleted by hand** (registered, folder gone) fails with git's own message. Name the worktree and
  `git worktree prune`.
- **fzf's exit status.** `fzfPick` reads fzf's stdout and never its status, so an fzf that crashes reads as "nothing
  picked". Found by reading; nothing is applied in that case, so it is low risk.
- **The hint after a failed landing** says `gh pr merge <pr> --merge`, which is what REFRESH runs. Where
  `landing.authority` is `lander` an agent's guard refuses that command: say there that the lander lands it.
- **Two refusals that may surprise**, to state in the docs or soften, your choice with the reason in the pull
  request: a day commit that was landed by a squash or a rebase is not an ancestor of `origin/<base>`, so it reads
  as unlanded and the rerun is refused; and a criterion check that leaves an untracked, non-ignored file in the day
  worktree makes the next run that day refuse, naming the file.
- **docs/OPS-MENU.md**'s REFRESH paragraph does not yet describe the rollback or the message after a failed landing.
  Add them with this change.

Not for this task, recorded for the operator: REFRESH waits in the foreground on `gh pr checks --watch` and then
merges, which ties up the Ops pane for a whole CI run. Whether it should hand the pull request off instead is a
design decision; ask before changing it.

Tests: the named cases, each run once against the parent commit to see it fail. Gate the interrupt on an observed
event (the first row's file changed), not on a sleep.

## Investigation (2026-12-01)

Parent: ca7a8142870ffc09803c138c6d51134242d092cf. Before behavioral changes,
`node --test --test-name-pattern='an interrupted apply|a day worktree whose folder|a reused day worktree reinstalls|the hint after a failed landing|an fzf failure' tests/backlog-refresh-apply-resume.test.mjs tests/backlog-refresh.test.mjs`
reproduced missing rollback for SIGINT/SIGTERM/SIGHUP and an old installed-lock mismatch after fast-forward.
The initial missing-folder case passed because the live gather already diagnoses it; strengthening it to call the
shared cutter exposed `ops/unblock.mjs:66` running git status in the deleted directory, without `git worktree prune`.
The initial fzf case stopped at the missing export; exposing both pickers without changing behavior and rerunning
`node --test --test-name-pattern='a day worktree whose folder|the hint after a failed landing|an fzf failure' tests/backlog-refresh-apply-resume.test.mjs tests/backlog-refresh.test.mjs`
failed all three: the raw git error, a hint without lander, and status 0 despite fzf exit 2.

Root-cause hypothesis: pre-commit cleanup only runs through apply's catch, but boundedCheck's signal callbacks
exit immediately (ops/backlog_refresh.mjs:227-231); dependency reuse tests directory existence rather than its
contents (line 413); the shared cutter trusts registered worktree paths (ops/unblock.mjs:60-66); pickers parse
stdout regardless of status (ops/backlog_refresh.mjs:300,318); and recovery hints are unconditional (lines 529,534).
Confirmed if rejecting the interrupted check before a deferred signal exit reaches rollback, reinstalling from the
current lock passes the dependency check, and explicit existence/status/authority checks make the regressions pass.
Refuted if those changes still leave task files dirty or allow the stale check or picker failure to be swallowed.

## Agent decisions

Agent decision (2026-12-01, yolo): reinstall dependencies before each REFRESH close check when a lockfile exists. Why: npm ci then matches the actual checkout even after an interrupted install or reused worktree. Alternatives: persist a lock hash (rejected: adds cache state and invalidation cases); compare only the pre/post fast-forward lockfile (rejected: misses dependencies already stale before this run).

Agent decision (2026-12-01, yolo): preserve and document the unlanded-commit and untracked-file refusals. Why: the task explicitly keeps both protections and they prevent overwriting unrelated work. Alternatives: recognize squash/rebase equivalents automatically (rejected: broadens ancestry policy beyond this fix); remove untracked check output automatically (rejected: cannot establish ownership of those files).

Cause confirmed: rejecting a bounded check on termination lets apply's catch restore the first mutated row,
and the process exits with 130/143/129 only after that rollback. The signal listeners are installed once per
process; apply keeps a synchronous exit fallback until its commit. Reinstalling from the current lock makes the
previously mismatched installed-lock check pass. The shared cutter now refuses a missing registered folder before
fetching or running git there, and both pickers validate status before parsing output (including empty proposal
output, which otherwise indexed item zero). Recovery hints consult the configured landing authority.

Sibling search: inspected both pickers, bounded-check cleanup and its output-drain window, shared cutter callers,
backlog_mint.mjs and refresh_propose.mjs. The proposal picker and /unblock cutter share the fixes in scope; no
additional initiative work needs minting. Foreground landing orchestration remains the separate design item
already recorded above. Durable invariants are captured in the regressions and the REFRESH operations passage.

## Verification and proposed closure

All exact local checks AC1, AC2, AC3, AC5 and AC6 passed (exit 0), and their marks are recorded above.
The final `bin/orbit test affected` selection (23 files) passed all 411 tests. The initial affected run found
only the fixture gate's missing independent bound; adding that bound made all 27 static-safety tests pass and
the complete final affected run green. No local full-suite run was made. AC4 stays unmarked locally; this
proposed DONE closure is accepted only after the final PR head's required ci-ok succeeds and the PR merges.
