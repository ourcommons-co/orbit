---
id: NF-MV8UWCMR8ZO6
title: "Land a seedling's minted tasks on the host when the seedling exits: lint, commit the backlog folder, push, open the pull request, and merge under yolo"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-aristotle-teach-the-operator-the-repo.md", session: 7d3c8eb6-4e08-400b-88f5-bc1bd0b92645 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A new host step, ops/seedling_land.mjs (`--main <main> --worktree <backlog worktree> --base <base> --note <idea note>`), runs after a seedling with a backlog worktree exits. It never runs inside the sandbox. It does nothing and exits 0 when the worktree's backlog folder has no change against origin/<base>. Otherwise it refuses, with its reason and the worktree left as it was, when: any change lies outside the backlog folder, the branch is not `chore/mint-brainstorm-*`, or `backlog_cli.mjs lint` fails in the worktree. Otherwise it commits the backlog folder (a message listing each task id and title and the note's home-relative path, with no hook skipped), pushes the branch and opens a pull request to <base> whose body lists the same. With yolo on (autonomy(main).yolo), it then lands it under the yolo landing rule: `gh pr merge --auto` with the repository's merge method when the base branch has required checks; otherwise it waits with `gh pr checks <n> --watch --interval 60 --fail-fast` and merges with `--merge --delete-branch` once every check has passed, leaving the pull request open when a check fails. With yolo off, it asks once in the tab (default no); yes commits, pushes and opens the pull request, and merges nothing. When the branch already has an open pull request, a later session's new commit is pushed to it, and when the branch's pull request has merged, it refuses and leaves the files for NOT LANDED. tests/seedling-land.test.mjs drives each case as a child process on a scratch repository with a bare origin, a temporary HOME and a fake `gh` on PATH that records its calls."
    check:
      command: node --test tests/seedling-land.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`brainstorm.mjs command` appends the host step to the tab's command line after the agent, as it appends Einstein's qualification import (`result.command += '; …'`, ops/brainstorm.mjs:518-521), whenever a backlog worktree is given, and never otherwise. A failed land does not hide the agent's own exit status from the tab. tests/ops-brainstorm.test.mjs asserts both."
    check:
      command: node --test tests/ops-brainstorm.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's SEEDLING section says that the host lands the backlog worktree when the seedling exits (yolo: merge; not yolo: one question, then a pull request), and that NOT LANDED is the warning for a land that failed, was declined or was refused. The message `_wt_brainstorm` prints on opening a seedling (ops/agents.zsh:563) says the same, in place of 'land it by hand'."
    check:
      command: "grep -q 'seedling_land' docs/OPS-MENU.md && ! grep -q 'land it by hand' ops/agents.zsh && zsh -n ops/agents.zsh"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The change leaves the files the operator froze on 2026-10-15 untouched (plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs, .github/workflows/test.yml). The brief's wording follows in BF-MV8UWCMR0QBK, once that freeze lifts."
    check:
      command: "git diff --quiet $(git merge-base HEAD origin/main) HEAD -- plugin/lib/config.mjs ops/einstein_qualify.mjs ops/brainstorm_brief.mjs .github/workflows/test.yml"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Today a seedling's minted tasks land only by hand. The sandbox denies `.git` and refuses committing or pushing from
inside (T-MUV5TS985YMO). Ops → NOT LANDED lists the worktree and resumes task work, but does not commit, push or open a
pull request (BF-MV3B56KUB30J). Reopening the seedling cannot land it either: it reopens in the same sandbox. The operator
expected NOT LANDED to be only a warning, with the seedling's own flow landing what it minted. Neither earlier decision rules
out a host step after the seedling exits, and Einstein's qualification already does exactly that
(docs/OPS-MENU.md:1125, ops/brainstorm.mjs:518-521). No sandbox permission is widened: the step runs in the tab's
shell after the agent exits.

The step runs only when the brainstorm has a backlog worktree, which today means only on Orbit's built-in backlog. Out of scope: the brief's
wording (BF-MV8UWCMR0QBK, blocked on the operator's freeze of ops/brainstorm_brief.mjs); the backlog CLI's EPERM inside
the sandbox (BF-MV8RZEJAD9HU); the home path in origin (BF-MV66QPSC224T).

Operator decision (2026-10-15): a seedling's minted tasks land on the host when the seedling exits. The Ops host, outside
the sandbox like Einstein's import, lints them, commits backlog/, pushes the branch and opens the PR. With yolo on it
lands under the yolo landing rule; with yolo off it asks once in the tab. NOT LANDED becomes purely a warning, for a land
that failed or was declined, and the sandbox gains no permission. Considered: a 'land' key in NOT LANDED (rejected: an action
the operator has to remember, where the operator expected a warning); keep landing by hand (rejected: the reason for this task).

Agent decision (2026-10-15, yolo): with yolo off, a "yes" stops at the pull request and merges nothing. Why: AGENTS.md merges only when CI has passed and the operator says so, and outside yolo one question at exit is consent to propose, not to merge. Alternatives: merge on "yes" too (rejected: one keystroke at the end of a long session is thin consent to land on main); no question, always open the pull request (rejected: without yolo, pushing is the operator's call).

Agent decision (2026-10-23, yolo): scope host merges to the GitHub repository and choose an allowed merge method in merge/squash/rebase order for required-check auto-merge. Why: this preserves the seedling's linked worktree and follows repository capabilities without changing frozen config. Alternatives: let gh clean up the local branch (rejected: installed gh can fail checking out a base held by another worktree after remotely merging); always request merge commits (rejected: repositories may allow only squash or rebase).
