---
id: BF-MV3B56KUB30J
title: Lock the brainstorm backlog worktree so a yolo brainstorm can mint tasks
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In a yolo repository, the rule-bypass guard (plugin/lib/rule-guard.mjs judge) lets a brainstorm session Write and Edit a task file inside the backlog worktree that brainstorm.mjs backlogWorktree cut, because that worktree now carries a foreign lock. The test builds the worktree through backlogWorktree (or `brainstorm.mjs backlog-wt`), asks the guard about a Write to <worktree>/<backlog dir>/t-x.md from a session that does not own it, and expects null; on the code before the fix the same test gets \"a worktree no session owns\". It is run against the parent commit once before the fix is committed."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs tests/rule-guard.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Right after backlogWorktree returns, `git worktree list --porcelain` shows the new worktree as `locked <reason>`, and plugin/lib/worktree-owner.mjs owner() reports that reason as kind foreign, so the guard neither refuses nor claims it and reserve() will not hand it out. The reason is a constant exported from ops/brainstorm.mjs, and docs/OPS-MENU.md's BRAINSTORM section, the comment at the top of plugin/lib/worktree-owner.mjs and the comment block in ops/brainstorm.mjs name it beside the space's `ops brainstorm space`."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs tests/worktree-owner.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Brainstorm's own edit guard still governs the locked worktree: with the lock in place, an Edit inside its backlog dir is allowed and an Edit beside it (its .git file, a source file in that worktree) is still refused by `brainstorm.mjs edit-guard`, with the sandbox and permission lists unchanged (tests/ops-brainstorm.test.mjs, the edit guard and sandbox cases)."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "NOT LANDED (ops/stranded_tasks.mjs) still lists every task file the locked brainstorm worktree adds or edits, committed or not, exactly as it lists an unlocked one: the existing chore/mint-brainstorm-* case in tests/ops-backlog.test.mjs locks its fixture worktree with the new reason and keeps passing, and `wt stranded` names the worktree path."
    check:
      command: "node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    text: "`wt clean` removes a locked brainstorm backlog worktree that is untouched (nothing uncommitted, nothing unmerged, no live agent) and keeps one that holds uncommitted task files, reporting it as dirty, not as locked: a zsh case next to the brainstorm clean-up cases in tests/ops-brainstorm.test.mjs proves both, and the CLEAN UP view's blocker line for the kept one does not read `locked`."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    text: "The three places that tell the operator the branch is landed \"from Ops → NOT LANDED (commit, push and a pull request, like any mint)\" (ops/brainstorm_brief.mjs lines 18 and 123, ops/agents.zsh line 504 at minting time) no longer say so: NOT LANDED only lists stranded task files and resumes one (docs/OPS-MENU.md, the NOT LANDED row); it does not commit, push or open a pull request. Each now says the operator lands the worktree by hand: commit backlog/, push the branch and open a pull request to <base>, which NOT LANDED lists until it lands. The brief's Ending section also tells the session that the worktree is its own to write in and that landing stays with the operator. tests/brainstorm-brief.test.mjs pins the new wording and fails on the old."
    check:
      command: "node --test tests/brainstorm-brief.test.mjs && ! grep -n 'NOT LANDED (commit' ops/brainstorm_brief.mjs ops/agents.zsh"
      expected_exit: 0
  - id: AC7
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

BRAINSTORM on Orbit's built-in backlog cuts a `chore/mint-brainstorm-<slug>` worktree for the session's tasks
(ops/brainstorm.mjs backlogWorktree, T-MUV5TS985YMO) but never locks it. The session itself runs in the brainstorm
space, which is locked `ops brainstorm space`: a foreign reason, so the yolo rule-bypass guard leaves it to
brainstorm's own guards (yolo spec 2026-10-06, amendment 3). The backlog worktree gets no such lock, so in yolo the
guard sees "a worktree no session owns" (plugin/lib/rule-guard.mjs, `place()`) and refuses every Write and Edit
there. Reproduced 2026-10-10 in session 552ad6eb: `backlog_cli.mjs new` through Bash was not refused (the guard only
lexes git and gh commands), so two empty task files appeared, then every Write to fill them was refused. The guard
is inconsistent between Bash and Write there, and no task can be minted from a yolo brainstorm.

Fix: BRAINSTORM locks the backlog worktree with a foreign reason when it cuts it, as the space is, so the guard
neither refuses nor claims it and brainstorm's edit guard (`brainstorm.mjs edit-guard`, allowing only the ideas
folder and the backlog dir) stays in charge. Two things must keep working: NOT LANDED still lists the worktree's
uncommitted task files (ops/stranded_tasks.mjs, section 3), and `wt clean` still removes an untouched one.

Watch for: `_wt_clean` (ops/agents.zsh) keeps any worktree whose lock reason is not `orbit:*` as a `locked`
blocker and releases only `orbit:*` locks (`_wt_unlock_orbit`), while worktree-owner.mjs treats every reason but
`orbit:session=` and `orbit:launch=` as foreign. So a reason of the form `orbit:brainstorm=<topic slug>` is foreign
to the guard and released by clean as it stands; a reason like the space's would need a new exemption in
`_wt_clean`. `wt clean` can already remove an untouched backlog worktree while its brainstorm runs in the space
(the session does not run in it); that is unchanged and out of scope.

Related: T-MUV5TS985YMO (archived, done) added the backlog worktree and the edit guard. No open task touches this.

Agent decision (2026-10-11, yolo), corrected by the operator 2026-10-11: MINT's description input cut the pasted
text after "Also: ops/brainstorm_brief.mjs:18,123 and ops/agents.zsh:504 tell th", and the first reading of the
fragment had AC6 keep the three messages that tell the operator the branch is landed from NOT LANDED. The operator
corrected that: the three messages are wrong today, since NOT LANDED only lists stranded task files and resumes one
and never commits, pushes or opens a pull request, so AC6 now requires them reworded to say the operator lands the
worktree by hand, not kept. Why: the operator's correction, from the full text of the cut-off description
(~/orbit-dev-ideas/2026-10-10-i-have-a-range-of-unrelated-questions-and-ideas.md, Phase 0 step 2). Alternatives:
none; the fragment read backwards was the only other reading.

Agent decision (2026-10-11, yolo): the lock reason is recommended as `orbit:brainstorm=<topic slug>`, not a copy of
the space's mark. Why: foreign to the guard with no change to worktree-owner.mjs, and `_wt_clean`'s existing
`orbit:*` rule releases it, so AC5 holds without a new clean-up exemption. Alternatives: a non-orbit mark plus an
exemption in `_wt_clean` and `_wt_unlock_orbit`.

Agent decision (2026-10-11, yolo): AC1's run against the parent commit (3a997f8) first fails on the import, since
the parent has no BACKLOG_LOCK_PREFIX; with only that constant added (no lock) the same test gets "a worktree no
session owns". Why: the AC asks for the bug's refusal, which only the second run shows. Alternatives: a test that
hard-codes the reason string, which would not pin the exported constant AC2 asks for.

Agent decision (2026-10-11, yolo): one full-suite run failed `live tab status: a Codex tab follows its rollout`
(tests/ops-ui.test.mjs), which this change does not touch; it passed three times alone and the rerun of the whole
suite passed 1375/1375. Why: a timing flake under load, not this change. Alternatives: mint a task for the flake
(not done: a single failure, no repro).
