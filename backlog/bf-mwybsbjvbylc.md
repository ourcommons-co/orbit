---
id: BF-MWYBSBJVBYLC
title: Stop an unmerged commit that only mentions a task from holding that task's dispatch
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [T-MX8KUIOXUM5A]
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A worktree on branch `feat/t-holdera00001-work` with one unmerged commit that changes only that task's file (`<backlog.dir>/t-holdera00001.md`) under the subject `backlog: T-HOLDERA00001 waits on RS-MENTIONED001's decision` holds T-HOLDERA00001 and not RS-MENTIONED001. The named case `a commit that only mentions a task does not hold it` in tests/backlog-detached-holds.test.mjs asserts it on both readers (the shared path through `BacklogIndex.freshAssociations`, the direct path through `_wt_tasks` with `ORBIT_BACKLOG_BUILTIN=0`): the WT record's ids are `T-HOLDERA00001` alone; with a live agent in that worktree, `inFlightTag('RS-MENTIONED001', live).kind` is `none`, `guard('RS-MENTIONED001', ledger, live).action` is `dispatch` (today `goto`), REFRESH's `piles` does not keep RS-MENTIONED001, and T-HOLDERA00001 is still agent-held. The same holds when the other id is only in the commit body, and for a commit changing two task files that names a third task (the two are held, the third is not). An index reloaded from a store written by the code before the fix does not answer with the old ids for an unchanged head. The case fails on the code before the fix."
    check:
      command: "grep -qF 'a commit that only mentions a task does not hold it' tests/backlog-detached-holds.test.mjs && node --test tests/backlog-detached-holds.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "The rule never drops a hold that work on a task earns. A named case `a commit that changes code, or no file, still claims the ids its message names` in tests/backlog-detached-holds.test.mjs asserts on both readers that a detached worktree holds every id named by a commit that changes a non-backlog file, by an empty commit (`--allow-empty`, as the existing detached fixture makes) and by a commit that changes a task file together with a non-backlog file. The existing cases keep their names and still pass unchanged in what they assert: `direct path: a real detached worktree is emitted with an empty branch, and its tasks are held`, `shared path: a detached worktree with several task ids holds each of them, with and without an agent` and `a worktree in the middle of a rebase keeps its task hold` (BF-MWAO0VMWZM6W: an id carried only by a commit of the branch being rebased)."
    check:
      command: "grep -qF 'a commit that changes code, or no file, still claims the ids its message names' tests/backlog-detached-holds.test.mjs && grep -qF 'direct path: a real detached worktree is emitted with an empty branch, and its tasks are held' tests/backlog-detached-holds.test.mjs && grep -qF 'shared path: a detached worktree with several task ids holds each of them, with and without an agent' tests/backlog-detached-holds.test.mjs && grep -qF 'a worktree in the middle of a rebase keeps its task hold' tests/backlog-detached-holds.test.mjs && node --test tests/backlog-detached-holds.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: regression-test
    text: "Holds stay fail-closed under the new rule. A named case `unreadable evidence for the mention rule refuses the scan` in tests/backlog-detached-holds.test.mjs asserts on both readers that when Git cannot give what the rule reads for a worktree with a mention-only commit (under rule 1 the changed-file list: Git exiting non-zero, and on the shared path the read running past `freshAssociations`' deadline), the whole request is refused naming that worktree, in the words those readers use today (`cannot read Git state of worktree <path>: ...` or `fresh association deadline exceeded`; `cannot read commits in <path>` on the direct path), with no WT record for it and never a record with fewer ids. A commit the rule cannot classify (no changed-file list: an empty commit, a merge commit) claims the ids in its message as before. tests/backlog-state.test.mjs still passes, including `fresh associations refuse Git state changing during collection and bound Git work` and `a fresh association request still refuses when a worktree cannot be read`."
    check:
      command: "grep -qF 'unreadable evidence for the mention rule refuses the scan' tests/backlog-detached-holds.test.mjs && node --test tests/backlog-detached-holds.test.mjs tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC4
    done: true
    text: "docs/OPS-MENU.md, in the REFRESH paragraph that today reads 'Task ids still come from branch names, worktree names and unmerged commit messages, including detached worktrees', states the rule that landed: which unmerged commits give a worktree their ids, that a commit that only mentions a task gives no hold on it, and that a detached or rebasing worktree still gets its ids from its commits. The comments that state the old rule say the new one (`_wt_tasks`' header in ops/agents.zsh, `inFlightTag`'s in ops/backlog_view.mjs, the commit-body note in ops/backlog_refresh.mjs)."
    check:
      command: "tr '\\n' ' ' < docs/OPS-MENU.md | grep -q 'a commit that only mentions a task'"
      expected_exit: 0
  - id: AC5
    done: true
    text: "The rule chosen is recorded in this task under a `## Rule chosen` heading: the rule in one sentence, the evidence it was chosen on (what real unmerged and landed commits look like, measured), and what it still gets wrong, with the yolo decision line beside it."
    check:
      command: "grep -q '^## Rule chosen' backlog/bf-mwybsbjvbylc.md"
      expected_exit: 0
  - id: AC6
    done: true
    text: "changelog.d/bf-mwybsbjvbylc.md has one bullet: after the next `orbit update` an unmerged commit that only mentions a task no longer keeps BACKLOG from dispatching that task or REFRESH from closing it; there is nothing to opt out of."
    check:
      command: "test -f changelog.d/bf-mwybsbjvbylc.md"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/backlog-index.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: path, ref: tests/backlog-detached-holds.test.mjs }
    - { kind: path, ref: tests/backlog-state.test.mjs }
    - { kind: path, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "BacklogIndex.associate and _wt_tasks: a worktree's task ids leave out a task that its unmerged commits only mention, by one rule both readers share", ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
    - { kind: doc, ref: backlog/bf-mwybsbjvbylc.md, ac: [AC5] }
    - { kind: doc, ref: changelog.d/bf-mwybsbjvbylc.md, ac: [AC6] }
  effects:
    writes: ["lib/backlog-index.mjs", "ops/agents.zsh", "ops/backlog_view.mjs", "ops/backlog_refresh.mjs", "tests/backlog-detached-holds.test.mjs", "tests/backlog-state.test.mjs", "docs/OPS-MENU.md", "docs/PROVIDERS.md", "changelog.d/bf-mwybsbjvbylc.md", "backlog/bf-mwybsbjvbylc.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.806399, session: f42e6ebe-53ad-4ee4-92d0-11f8e9776991, usage: { input: 150, cache_creation: 173884, cache_read: 10322237, output: 67514 }, context_pct: 18.8 }
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence; it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

Orbit decides which tasks a worktree holds by scanning for task ids in its branch name, its folder name and the
subject and body of every commit not yet on the base. Any id found counts, so a commit that only mentions another
task makes the worktree hold that task too. While a live agent is in that worktree, BACKLOG refuses to dispatch the
mentioned task ("already in flight") and REFRESH keeps it, although nobody is working on it. Separate "this
worktree's commits do work on task X" from "a commit mentions X", in both readers, without losing the holds a
detached or rebasing worktree gets from its commits.

## What happened (2026-11-27)

A live Agent View session working on T-MWXLVOODI5VD made a backlog-only edit in its own worktree: one line,
`depends_on: [RS-MWY9DWXSN0AA]`, added to backlog/bf-mwitonuogfg9.md, committed as
`backlog: BF-MWITONUOGFG9 waits on RS-MWY9DWXSN0AA's trust-guard decision` (a226d565, PR #1570). While that commit
was unmerged the worktree was associated with RS-MWY9DWXSN0AA only because the subject names it. The operator then
tried to dispatch RS-MWY9DWXSN0AA from BACKLOG and was refused: "RS-MWY9DWXSN0AA is already in flight: background
Claude session · Agent View (claude agents) · (T-MWXLVOODI5VD-harness-version-probes-outlast), live, in" the
session's own worktree. Once PR #1570 merged (454fc825) `orbit backlog-state associations --fresh` listed that
worktree with T-MWXLVOODI5VD alone and the dispatch went through.

The same happens for any unmerged backlog-only commit that names other tasks while its session lives: a dependency
edit, an /unblock session writing answers into several tasks, a found-work mint whose message lists sibling ids, a
backlog review commit.

## Where the code is (origin/main eb0f68fe)

Two readers take a worktree's ids, and they must agree (BF-MWAO0VMWZM6W changed both for that reason):

- `associate` in lib/backlog-index.mjs (lines 283-295): every match of
  `/\b(?:AR|DB|BF|NF|EN|CH|DO|RS|T)-[0-9A-Z]{12}\b/gi` in the branch, the folder name, the rebase's branch, and
  `git log --format=%s%n%b <base>..<head>` (plus the rebase's original tip). `freshAssociations` (line 297, a
  5 s deadline) and `reconcile` call it; `orbit backlog-state associations --repo <main> [--fresh]` prints the
  result as `WT<TAB>path<TAB>branch<TAB>ids`. The lists are cached under `associationKey` (line 90: head, base,
  branch, path, rebase branch and tip) and reloaded from stored snapshots at start (line 159).
- `_wt_tasks` in ops/agents.zsh (lines 974-1011), the direct path of `_backlog_live_records` (ops/backlog.zsh) for
  a backlog that is not the built-in one: the same sources, by `grep -oE` over the same `git log`. `wt clean`
  (ops/agents.zsh line 1451) and the take check (line 2623) call it too.

The hold is then judged by `inFlightTag` in ops/backlog_view.mjs (line 332: a worktree carries a task when
`w.tasks.includes(id)` or its branch carries the task's token) and `guard` (line 721), which answers `goto` when a
live agent holds such a worktree; ops/agents.zsh line 1987 prints "<id> is already in flight". REFRESH's `piles`
keeps such a row by the same tag.

ops/backlog_refresh.mjs (line 476) already works round this defect for its own commit: it writes only the first
line of a failed check's output into the commit body, "since a worktree's unmerged commit bodies are read for task
ids".

## Reproduction (2026-11-27, origin/main eb0f68fe)

In a scratch repository with a bare origin: a worktree on `feat/t-aaaaaaaaaaaa-work`, one commit changing only
backlog/t-aaaaaaaaaaaa.md with the subject `backlog: T-AAAAAAAAAAAA waits on RS-BBBBBBBBBBBB's decision`.
`new BacklogIndex(null).freshAssociations({ common, base: 'origin/main' })` answers that worktree's tasks as
`T-AAAAAAAAAAAA RS-BBBBBBBBBBBB`. With `parseLive` given that WT record and a working agent whose folder is the
worktree (the `agentIn` records of tests/backlog-detached-holds.test.mjs), `inFlightTag('RS-BBBBBBBBBBBB', live).kind`
is `agent` and `guard('RS-BBBBBBBBBBBB', ledger, live)` is `{ action: 'goto', ... }`. The same call with the WT
record's ids set to `T-AAAAAAAAAAAA` alone answers `{ action: 'dispatch' }`.

## Root-cause hypothesis

Both readers treat every id in an unmerged commit's message as a task the worktree works on; neither looks at what
the commit changes. Confirmed if, with no other change, leaving a mention-only id out of the WT record turns the
guard's answer for it from `goto` to `dispatch` (it does in the reproduction above); refuted if the hold still binds
through another source (the branch token, an Agent View job name, a batch or program claim).

## The constraint

Reading unmerged commit messages is deliberate and stays. A detached worktree has no branch name, so its tasks are
known only from its commits (T-MVZSK9Q8E0YG): tests/backlog-detached-holds.test.mjs commits
`fix: half of the change (T-DETACHED0001, T-DETACHED0002)` with `--allow-empty` and expects both ids held, and a
worktree stopped in a rebase gets its ids from the rebased branch's commits (BF-MWAO0VMWZM6W, `fix T-REBASECOMMIT`).
docs/OPS-MENU.md (lines 697-699) states the contract. So "only a subject that starts with the id" is not a fix.
Holds are fail-closed: a read that fails refuses the request and never means "no hold" (989bea63,
BF-MWAO0WEUXNE7), and fresh associations read Git only, never a worktree's task files.

## Candidate rules

The implementer chooses with evidence and records the choice (AC5). Rule 1 is recommended, not mandated.

1. **By what the commit changes.** A commit that changes at least one file, and changes only task files (a path
   under `backlog.dir`, archive included, whose name is `<type>-<id>.md`), claims only the tasks whose files it
   changes. Every other commit (one that changes any other file, an empty commit, a merge commit Git lists no files
   for) claims the ids in its message as today. `git log --name-only` (or `-z --raw`) in the one `git log` each
   reader already runs gives the files with no extra Git process; it must stay inside `freshAssociations`' 5 s
   deadline and the Git-work bound tests/backlog-state.test.mjs pins. `freshAssociations` takes no `config` today:
   it needs the backlog folder passed in, or the rule keyed on the file name alone. The direct path has
   `$ORBIT_BACKLOG_DIR`.
2. **By where the id sits in the subject.** Count an id only as the subject's leading token or inside a trailing
   parenthesised list, and never from a body. It depends on a convention the commits do not keep (numbers below).
3. **In the guard.** Keep the scan, and let the dispatch guard ignore an association that comes only from a commit
   message when the worktree's branch or folder already names another task and its diff does not touch the mentioned
   task's work. The most complex: the WT record must then say where each id came from, REFRESH and `wt clean` read
   the same records, and AC1's record half would be amended in the same pull request with the decision saying so.

Measured on the last 500 non-merge commits of origin/main (2026-11-27), as a starting point; measure unmerged
commits in live worktrees too before choosing:

- 112 change only task files; 13 of those name a task whose file they do not change (a226d565 is one; others are
  mints naming the drain or initiative they came from). Rule 1 drops exactly those mentions.
- 216 carry an id in the subject: 119 in a trailing parenthesised list, 10 as the leading token, 87 elsewhere
  (`backlog: mint <id>, ...`, `backlog: keep <id> project-neutral ...`). 41 more carry ids only in the body, and
  243 carry none. Rule 2 would lose the ids of those 87 and 41.
- 34 commits that change other files name two or more tasks. Rule 1 leaves those as they are: a code commit that
  mentions a second task still holds it. Record that as what the rule still gets wrong, or as found work if it bites.

## How

- Write the failing case first (AC1) and run it against the parent commit; record the failure.
- One rule in both readers. Changing `_wt_tasks` also changes `wt clean`'s task list and the take check: say in the
  task whether they should follow (they read the same mapping today) and cover the one that matters with the case.
- The association cache: a list computed by the old rule is stored with the snapshot and reloaded under the same
  key for an unchanged head, so the false hold would outlive the update until the worktree's head moves. Put the
  rule's version in the key, or do not load lists written before it (AC1's last sentence).
- BF-MWAO0VMWZM6W's rule stands: mid-rebase, the rebased branch's name and original commits are read too, by the
  same rule as HEAD's.
- docs/PROVIDERS.md cites line numbers in ops/agents.zsh; the operator-docs check fails when an edit above them
  shifts the lines. Update the citations if it does.
- AC2's check passes on the old behaviour by design once its case exists: it pins what must not change.

## Tests

In tests/backlog-detached-holds.test.mjs, beside the detached and rebase cases, with its `project` fixture, the
`gather` for the direct path and `BacklogIndex.freshAssociations` for the shared one (as `rebaseProject`'s `read`
does): the three named cases of AC1 to AC3. The failure mode uses the fixture's stand-in `git` on PATH (the
`a worktree whose commit log cannot be read fails the live gather` case) for the direct path and the `command` seam
and clock of tests/backlog-state.test.mjs for the shared one.

## Related, not in scope

- BF-MW2VZTLJ070M (TODO) ties a task's progress to a worktree by the same `w.tasks` rule; it inherits the narrower
  list and needs no change here. Either may land first.
- EN-MWEN51E12LR1 (TODO) is about which commits clean-up counts as landed, not which tasks they name.
- Leave out: `inFlightTag` and `guard` (unless rule 3 is chosen), how an Agent View job's name adds ids
  (`_backlog_live_records` in ops/backlog.zsh, `_wt_tasks`' job loop), and any CI change.

Agent decision (2026-11-27, yolo): one task covers both readers, `associate` and `_wt_tasks`. Why: they feed the same guard and BF-MWAO0VMWZM6W changed them together so they agree; a rule in one alone leaves the false hold on the other path. Alternatives: fix the shared index only and mint the direct path separately (rejected: a project on a custom backlog would keep the defect and the two readers would disagree in between); fix it in the dispatch guard only (rejected: REFRESH and wt clean read the same records and would keep the mention).

## Failing case first (2026-12-05)

`node --test --test-name-pattern='only mentions|still claims|unreadable evidence' tests/backlog-detached-holds.test.mjs`
with the new cases and the parent's `lib/backlog-index.mjs` and `ops/agents.zsh` (b96b7e2): 0 pass, 3 fail.
`a commit that only mentions a task does not hold it`: the direct path's WT record held
`[ 'RS-MENTIONED001', 'T-HOLDERA00001' ]`, expected `[ 'T-HOLDERA00001' ]`. `a commit that changes code, or no file,
still claims the ids its message names`: RS-SIDE00000002, named only by a task-file-only commit, was held.
`unreadable evidence for the mention rule refuses the scan`: the gather exited 0 with the WT record
`T-HOLDERA00001 RS-MENTIONED001`, since the parent never asked Git for the changed files. All three pass with the fix.

## Cause

Confirmed where the task's hypothesis put it: `associate` in lib/backlog-index.mjs matched every id in
`git log --format=%s%n%b <base>..<head>`, and `_wt_tasks` in ops/agents.zsh grepped the same output, so an id in
any unmerged message became one of the worktree's tasks with nothing about the commit's content consulted. With the
WT record narrowed to `T-HOLDERA00001` and nothing else changed, `inFlightTag('RS-MENTIONED001', live).kind` is
`none` and `guard(...)` answers `dispatch` (the first case asserts both on both readers): no other source (branch
token, job name, batch or program claim) binds the hold. The fix gives each reader the files each commit changes, in
the same `git log` (`-z --no-renames --name-only`), and applies the rule below. The association cache key carries
the rule's version and backlog folder, and a stored snapshot is reloaded into the cache only when it records the
same rule version, so a list computed by the old rule is read again rather than answered for an unchanged head.

## Rule chosen

A commit that changes at least one file, and only task files (`<backlog.dir>/<type>-<id>.md` or
`<backlog.dir>/archive/<type>-<id>.md`), claims only the ids its message names whose task files it changes; every
other commit (one that changes any other file, an empty commit, a merge commit, for which Git lists no files) claims
every id its message names, as before, and so does every commit when the backlog folder is unknown.

Evidence (2026-12-05, measured with `commitClaims` on this repository): of the last 340 non-merge commits on
origin/main (all there are), 103 name a task id and 66 change only task files; the rule drops a mention from 3 of
them, each a mint naming the task or initiative it came from (e52e048e drops BF-MX9SL95AZ4AG, efbf411e and 702f71b8
drop EN-MWEN53FDRT8P), and none of them was work on the dropped task. Of the 59 registered worktrees, 2 had
unmerged commits (2 commits, both naming ids, 1 task-file-only); the rule drops nothing there. The task's own
count on the older history (112 task-file-only commits of 500, 13 naming a task whose file they do not change)
points the same way. Rule 2 (where the id sits in the subject) was rejected because it would lose the ids of
commits that name their task elsewhere in the subject or only in the body; rule 3 (in the guard) because REFRESH
and `wt clean` read the same records and would keep the mention. Only ids already named are kept, never ids added
from file names, so the rule never holds a task it did not hold before.

What it still gets wrong: a commit that changes code, or a code file beside task files, still holds every task its
message names (12 landed commits that change other files name two or more tasks); a backlog-only commit that edits
another task's file and names it (an /unblock session writing answers into several tasks, a backlog review) still
holds that task while its session lives, since editing a task's file is read as work on it; and a task file of
another project folder layout (`backlog.dir` changed while a worktree's commits are unmerged) is judged by the
current folder. The two readers also still differ, as before this change, on lower-case ids in a message: the shared
path matches them, the direct path does not.

`wt clean` (its Agent View job match) and the take check call `_wt_tasks` too and follow the narrower list: a worktree
that only mentions a task a live job works on is no longer kept or refused for that job. The gather the guard and
REFRESH read is the path the cases cover.

Agent decision (2026-12-05, yolo): rule 1, by what the commit changes, keyed on the backlog folder (`backlog.dir`, as `taskTree` reads it) and keeping only ids the message names. Why: it drops exactly the mention-only ids measured above and never drops a code, empty or merge commit's claim, so the detached and rebase holds stay. Alternatives: key on the file name alone with no folder (rejected: a fixture or changelog file named like a task would count as a task file and could drop a real hold); claim the ids of every task file changed, named or not (rejected: a backlog review or /unblock commit would newly hold every task it edits); rule 2 or rule 3 (rejected above).
