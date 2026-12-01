---
id: BF-MX4L09HFCRK0
title: Einstein Qualify and BRAINSTORM fail when the brainstorm space is orphaned by a re-cloned main checkout
type: BF
status: TODO
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With an orphaned folder at the brainstorm path (its `.git` file names `<main git dir>/worktrees/<name>` and that folder is missing, as after the main checkout is cloned again), `_bs_refresh` exits 0 and prints the space's path. The space is then a registered worktree locked `ops brainstorm space`, detached on `origin/<base>` with a clean tree. The old folder sits beside it under a timestamped name with every file it had, an untracked one included, and one stderr line names where it went. A test named with BF-MX4L09HFCRK0 in tests/ops-brainstorm.test.mjs builds that orphan and fails on the code before the fix with `is not the brainstorm space`."
    check:
      command: grep -q BF-MX4L09HFCRK0 tests/ops-brainstorm.test.mjs && node --test tests/ops-brainstorm.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "The move is limited to that orphan. A folder with no `.git`, a folder whose `.git` names another repository, and a registered worktree without the mark are still refused with exit 1 and left exactly as they were (the existing cases in tests/ops-brainstorm.test.mjs keep passing unchanged). After the rebuild, git run in the folder moved aside does not resolve to the rebuilt space's admin folder, so it cannot read or write the new space's HEAD or index; the same test asserts it."
    check:
      command: grep -q 'moved aside' tests/ops-brainstorm.test.mjs && node --test tests/ops-brainstorm.test.mjs
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: "EINSTEIN Qualify works through the real `_bs_refresh` with an orphaned space. A test named with BF-MX4L09HFCRK0 in tests/ops-einstein.test.mjs runs `_ops_einstein_qualify` without stubbing `_bs_refresh`, exits 0 and opens its tab in the rebuilt space. Where `_bs_refresh` still refuses (a foreign folder at the path), the refusal no longer tells a Qualify caller to open BRAINSTORM again; it says to move the folder aside and retry, and the test asserts the text."
    check:
      command: grep -q BF-MX4L09HFCRK0 tests/ops-einstein.test.mjs && node --test tests/ops-einstein.test.mjs
      expected_exit: 0
  - id: AC4
    covers: regression-test
    text: "Clean-up lists orphaned worktree folders. With two orphaned folders directly under the worktrees root, `wt clean -n` and the WORKTREES view (`_wt_clean --preview` through ops/clean_view.mjs) show each in an ORPHANED group with its path and the reason (its registration in the main checkout is gone, so git cannot say whether its work landed). `wt clean` and `wt clean --unattended` remove neither, and their eligible and kept counts are what they were without the orphans. A folder with a valid registration, a folder with no `.git`, and a nested folder two levels down are not listed. Tests named with BF-MX4L09HFCRK0 in tests/ops-worktrees.test.mjs."
    check:
      command: grep -q BF-MX4L09HFCRK0 tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs
      expected_exit: 0
  - id: AC5
    covers: regression-test
    text: "The operator can remove one orphan by naming it. `orbit wt drop <orphaned folder>` prints that git cannot check the folder, removes it through clean-up's rename-to-trash path under the clean-up lock, and exits 0; the WORKTREES view offers the same on a selected ORPHANED row. The command refuses, exit 1 and the folder intact, when a process has its working folder inside it or a live agent holds it by path. `wt drop` on a registered worktree, the main checkout or the brainstorm space behaves as before. Tests in tests/ops-worktrees.test.mjs assert the removal, both refusals and the unchanged cases."
    check:
      command: grep -q 'BF-MX4L09HFCRK0.*drop' tests/ops-worktrees.test.mjs && node --test tests/ops-worktrees.test.mjs
      expected_exit: 0
  - id: AC6
    text: "docs/OPS-MENU.md says, under the brainstorm space, that an orphaned space is moved aside and rebuilt and what is still refused, and under WORKTREES describes the ORPHANED group, that clean-up never removes it on its own and how to remove one. `changelog.d/bf-mx4l09hfcrk0.md` carries one bullet for adopters."
    check:
      command: grep -qF ORPHANED docs/OPS-MENU.md && grep -qiF 'moved aside' docs/OPS-MENU.md && test -s changelog.d/bf-mx4l09hfcrk0.md
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: The whole suite passes, `zsh -n ops/agents.zsh` and `zsh -n ops/einstein.zsh` included; the final head's `ci-ok` run is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: ops/einstein.zsh
    - kind: path
      ref: ops/clean_view.mjs
    - kind: path
      ref: tests/ops-brainstorm.test.mjs
    - kind: path
      ref: tests/ops-einstein.test.mjs
    - kind: path
      ref: tests/ops-worktrees.test.mjs
    - kind: doc
      ref: docs/OPS-MENU.md
  outputs:
    - kind: interface
      ref: _bs_refresh
      ac:
        - AC1
        - AC2
    - kind: interface
      ref: EINSTEIN Qualify
      ac:
        - AC3
    - kind: interface
      ref: wt clean
      ac:
        - AC4
    - kind: interface
      ref: orbit wt drop
      ac:
        - AC5
    - kind: doc
      ref: docs/OPS-MENU.md
      ac:
        - AC6
  effects:
    writes:
      - ops/agents.zsh
      - ops/einstein.zsh
      - ops/clean_view.mjs
      - tests/ops-brainstorm.test.mjs
      - tests/ops-einstein.test.mjs
      - tests/ops-worktrees.test.mjs
      - tests/ops-tooling.test.mjs
      - docs/OPS-MENU.md
      - changelog.d/*.md
    changes:
      - ops-view
      - cli-surface
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: high
  complexity: complex
---

EINSTEIN Qualify failed on 2026-12-01 two seconds after the operator chose Claude as the qualifier:

```
brainstorm: <worktrees>/brainstorm is not the brainstorm space (a worktree of <main> locked "ops brainstorm space"); move it aside and open BRAINSTORM again
✗ EINSTEIN Qualify FAILED  exit 1 · 2s
```

The choice of Claude plays no part. Qualify asks who qualifies first (`ops/einstein.zsh:33-36`) and only then calls
`_bs_refresh` (`ops/einstein.zsh:37`), so Codex fails the same way, and so does BRAINSTORM (`ops/agents.zsh:771`).
The message also sends a Qualify caller to the wrong menu entry.

## Cause

Root-cause hypothesis, confirmed on the operator's machine: the main checkout was cloned again while its worktrees
folder was kept.

- The main checkout's reflog starts with `clone: from …` on 2026-11-28, and its `.git` folder was created that minute.
- `<worktrees>/brainstorm` is older and still holds its files. Its `.git` file reads
  `gitdir: <main>/.git/worktrees/brainstorm`, and that admin folder does not exist in the new clone.
- `git worktree list` in the new clone shows no brainstorm worktree, so `_bs_refresh` reads no lock mark.

`_bs_refresh` (`ops/agents.zsh:648-670`) makes the space only when nothing is at the path (`[[ ! -e $dir ]]`). A
folder that exists but carries no mark is refused at `ops/agents.zsh:664-666`, which is right for a hand-made
worktree or a foreign folder and wrong for the space's own leftover. Evidence that would refute this: an orphan
fixture built as below that `_bs_refresh` already accepts on the parent commit.

The same re-clone left five other folders under the worktrees root in the same state (old mint and task
worktrees). `_wt_clean` reads only `git worktree list` (`ops/agents.zsh:1593`, `_wt_candidates`), so no Orbit view
or command lists them and nothing removes them.

## Decisions

- Operator decision (2026-12-01): when the brainstorm folder is an orphan, Orbit moves it aside to a timestamped
  sibling (nothing deleted), rebuilds the space, says so in one line and carries on. A foreign folder or a
  hand-made registered worktree at that path is still refused.
- Operator decision (2026-12-01): this task also covers the other orphaned folders: Ops clean-up lists orphaned
  worktree folders and offers to remove them.
- Operator decision (2026-12-01): the title names the real trigger, not Claude.

Agent decision (2026-12-01, yolo): clean-up never removes an orphan on its own, attended or unattended; removal is one explicit operator action per folder (`orbit wt drop <path>` or the view's key on that row). Why: the admin folder is gone, so git cannot prove an orphan's work landed, and the operator asked for an offer to remove, not automatic removal. Alternatives: let `wt clean` remove orphans with the eligible worktrees (rejected: it would delete uncommitted work nothing can check); list them only, with no removal (rejected: the operator decision asks for an offer to remove them).

Agent decision (2026-12-01, yolo): the refusal that remains in `_bs_refresh` is reworded to say "move it aside and retry", naming no menu entry. Why: Qualify and BRAINSTORM both reach it, and the reported message sent a Qualify caller to BRAINSTORM. Alternatives: pass the caller's name into `_bs_refresh` (rejected: a parameter for one word of a message); leave the text as it is (rejected: it misdirects the caller in the reported failure).

## What an orphan is

A folder is an orphaned worktree of this main checkout when all of these hold:

1. it sits directly under the worktrees root (`ORBIT_WT`), or is the brainstorm path itself;
2. its `.git` is a file whose `gitdir:` target lies under the main checkout's git common dir, in `worktrees/`;
3. that target is missing, or the target's own `gitdir` file does not point back at this folder's `.git`.

The second half of rule 3 matters. Git names an admin folder after the worktree folder's basename, so once the
space is rebuilt, `<main>/.git/worktrees/brainstorm` exists again and the folder moved aside still names it. Git
run in that folder would then read and write the rebuilt space's HEAD and index. The move must leave the old
folder unable to resolve to a live admin folder (AC2), and the clean-up listing must still recognise it as an
orphan afterwards, so a folder moved aside by `_bs_refresh` shows up under ORPHANED and can be dropped.

The admin folder held the worktree's HEAD and index, so git cannot report an orphan's branch, commits or
uncommitted changes. Nothing here may assume its content is on the base.

## What to change

- `_bs_refresh` (`ops/agents.zsh`): before the mark check, detect the orphan by the rules above, move it aside,
  then take the existing create path (unlock, prune, `worktree add --detach --lock`). Keep the refusals for the
  main checkout, an unmarked registered worktree and a foreign folder. Reword the remaining refusal.
- `ops/einstein.zsh`: no change is needed for the fix itself if `_bs_refresh` heals the orphan; change it only if
  the reworded refusal needs the caller's name.
- `_wt_clean` and `ops/clean_view.mjs`: scan the worktrees root for orphans, emit them as their own record kind
  beside `SPACE`, draw an ORPHANED group, and keep them out of the eligible, kept and NEEDS A DECISION counts and
  out of every automatic removal. `--summary` may count them; `--unattended` ignores them.
- `_wt_one` (`wt drop`): accept an orphan path and remove it through the same trash rename and sweep clean-up
  uses, under the clean-up lock, after the process and by-path hold checks. `wt archive` on an orphan keeps
  refusing (there is no HEAD to parent a snapshot).
- Check while implementing: the plugin's rule guard refuses an agent's `wt drop` on another session's worktree;
  confirm what it says for an orphan path and keep an agent from dropping a folder it does not own.

## Tests that prove it

- tests/ops-brainstorm.test.mjs, beside "never the main checkout…" (near line 980): build the orphan by making
  the space, adding a tracked edit and an untracked file, then deleting `<main>/.git/worktrees/<name>` (or
  replacing the main checkout with a fresh clone of the fixture origin). Run `_bs_refresh` and assert AC1 and
  AC2. Run the new test against the parent commit once and record the failure.
- tests/ops-einstein.test.mjs, beside "zsh Qualify opens the chosen proposal note…" (line 192): the same
  fixture with the real `_bs_refresh` sourced, not the stub at line 197.
- tests/ops-worktrees.test.mjs: the listing, the unchanged counts, unattended ignoring orphans, `wt drop` on an
  orphan, and the two refusals (a process inside, a by-path hold). A failure mode as well: an unreadable or
  malformed `.git` file is not listed and not removed.
- `orbit test affected` maps `ops/agents.zsh` and `ops/clean_view.mjs` to tests/ops-tooling.test.mjs; its source
  assertions may pin text this change moves.

## Related

EN-MWEN50VCZALS (unattended clean-up) and EN-MWEN51901J5P (clean-up of detached or dirty worktrees) are done and
define the rules orphans stay outside. No open task covers orphaned folders or the brainstorm space.

Until this lands, the operator's way through is to rename the orphaned brainstorm folder and run Qualify again;
`_bs_refresh` rebuilds the space when nothing is at the path.
