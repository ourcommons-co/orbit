---
id: BF-MV66MYOAB4XK
title: "A live seedling loses its untouched backlog worktree to another process's wt clean before it mints anything"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-13-textbooks-are-all-you-need-methodology-used-by-m.md", session: "a383c5f2-fe28-4f72-9bfc-2ef94a319e1d" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a seedling session live for topic slug S (an AGENT record in the live-agent probe whose session sits in the brainstorm space, never in the worktree) and its untouched backlog worktree on chore/mint-brainstorm-S locked orbit:brainstorm=S, `_wt_clean -n` lists the worktree as kept with the live session as its blocker and `_wt_clean` leaves it in place, lock intact; with no live session for S it is removed as today, and one holding uncommitted task files is still kept as dirty. The test sits beside the existing brainstorm clean-up tests in tests/ops-brainstorm.test.mjs and fails on the code before the fix (run it against the parent commit once and record the failure in the pull request)."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, with `zsh -n ops/agents.zsh` on the changed zsh file, and tests/ops-worktrees.test.mjs still proves the WORKTREES view and `wt clean -n` read the same for every other blocker."
    check:
      command: "zsh -n ops/agents.zsh && npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-0-1, unit: 1, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 612, cycle_minutes: 29, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

**What happened.** The seedling behind this mint (origin) opened on 2026-10-13 at 13:07 with its backlog worktree
`~/orbit-dev-wt/chore-mint-brainstorm-textbooks-are-all-you-need-methodology-u` cut and locked
`orbit:brainstorm=<slug>` for it. At 13:13 the chain supervisor of run 2026-10-11-3-socrates-einstein-2-1, following
chain/briefs/SUPERVISOR.md step 2 (`orbit wt clean -n`, then `orbit wt clean`), removed it: its log,
`.orbit/chain/2026-10-11-3-socrates-einstein-2-1/supervisor-d9deb7d4-….log`, says "Worktrees: 2 removed
(`chore/mint-brainstorm-textbooks-...` …)". Verified at mint: that log line is there and `git worktree list` no
longer has the worktree. The seedling's brief still named it as the one writable backlog path, nothing re-cut it,
and the session fell back to drafting its tasks inside the idea note for a later MINT (this one).

**Documented behaviour, not a `wt clean` defect.** ops/brainstorm.mjs:54-58 says the backlog worktree's lock reason
`orbit:brainstorm=<slug>` (BACKLOG_LOCK_PREFIX) is not kept as `locked` by `_wt_clean` (ops/agents.zsh: `if ((
wlocked )) && [[ $wlockwhy != orbit:* ]]; then why+=("locked"…`), so "an untouched one is released and removed, one
holding task files is kept as dirty". tests/ops-brainstorm.test.mjs pins exactly that ("brainstorm clean-up: wt
clean removes a locked, untouched backlog worktree and keeps one with uncommitted task files as dirty, not
locked"). The defect is the gap between that rule and a live session.

**Root-cause hypothesis.** `_wt_clean` judges a brainstorm backlog worktree only by what is in it: files, commits,
a process running there (`agent`), a hold by path (`held`). The seedling that owns it runs in the shared brainstorm
space (`ORBIT_BRAINSTORM`, never judged), not in the worktree, so while the session is live and has not yet
minted, no blocker fires and the worktree is eligible. Confirming evidence: the test above and the supervisor log;
refuting evidence would be an `agent` or `held` blocker recorded for the worktree in a dry run while a seedling is
open, which the probe cannot produce, since the session's cwd is the space.

**Fix.** Keep an untouched brainstorm worktree while a session for its slug is live, as the criterion says. The
facts to tie them together already exist: the live-agent probe's AGENT records (ops/agent_holds.mjs:359: key, tool,
pid, parent, kind, status, started, cwd, name) carry the session's name, which the seedling launch sets to
`brainstorm: <topic>` (claudeArgs in ops/brainstorm.mjs), and the idea note's header carries the worktree's path
and the session id, which ops/seedling.mjs readSeedling (lines 36-37) already resolves to the tree by that lock.
Pick one tie and treat the live session as the worktree's blocker (`agent`, or a reason of its own the WORKTREES
view and `clean_view.mjs` render); with no live session the worktree is removed as today. The other side, re-cutting
the worktree on the first mint (the backlog CLI's `new` from the session, or NOT LANDED's resume), is a possible
addition, not required here. Follow templates/kinds/bugfix.md's How: reproduce first against the parent commit,
then fix, then search for siblings.

**Sibling, out of scope.** The same supervisor run removed `worktree-chore+program-findings-2026-10-13`, a program
worktree, by its own rules; not a brainstorm worktree, not covered here.

Agent decision (2026-10-13, yolo): fix on the clean-up side (keep while live), as drafted in the note. Why: a session that has been told it may write there must find the folder there; re-cutting after the fact also needs the brief's path to stay valid, which keeping it guarantees. Alternatives: re-cut on first mint only (rejected: as the sole fix, the brief and the note header name the old path until then); keep every `orbit:brainstorm=` lock as `locked` (rejected: an abandoned seedling's worktree would never be cleaned, the reason the rule exists).

**Implementation hypothesis (2026-10-23).** The named AGENT record exists only for the shared space, so the
folder and by-path blockers never reach its untouched backlog tree. The new `a live seedling in the shared
space` regression on parent `05f18c3` confirms this: `_wt_clean -n` printed `would remove 2`, including the tree
for the working seedling. Matching the AGENT name's topic slug to `orbit:brainstorm=<slug>` should retain that
tree through working, waiting and idle turns, while an absent or unrelated seedling should leave it eligible.

Agent decision (2026-10-23, yolo): match named live AGENT records in the configured brainstorm space to the backlog lock's topic slug, and retain every matching tree until the process exits. Why: those are the existing launch and lock identities, including numbered collision branches, and an idle seedling can still mint next turn. Alternatives: retain only working or waiting turns (rejected: cleanup could delete the writable tree between turns); treat all brainstorm locks as permanent (rejected: abandoned trees would never be cleaned).
