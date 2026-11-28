# A lean mint path for a session that already holds the context

[Documentation index](../README.md)

Research note for EN-MWYA6U6MHA3B, **2026-11-27**. It changes no code, config or installed file. Names and line
references are as of commit `43cd7f01`. Every command, flag, key and file marked **proposed** does not exist yet.

A session that has just diagnosed a problem knows what the task should say. Minting it through Ops MINT starts a
second session that learns the same thing again from a title and an interview. On 2026-11-27 a session wrote
T-MWY9KF0B9GJ4 itself and it landed as pull request #1568. This note measures both paths, answers the open questions
from the code, and names the build tasks minted from it.

## Summary

- **The cost of Ops MINT is the session, not the landing.** Across 17 Ops MINT sessions the median time from the
  session's start to its pull request was 14.2 minutes (4.0 to 35.4), with a median of 33 tool calls. The landing
  after that is the same for every path: a backlog-only pull request, about four minutes from open to merge.
- **The lean landing of #1568 took 15 minutes, 11 of them a failed CI round** that a 13 millisecond local scan
  would have caught. The same scan takes 138 of the backlog job's 162 seconds in CI, because CI scans the whole
  repository for a pull request that adds one file.
- **No guard needs to change.** The session writes a finished task file in its own space and runs one command. The
  command, not the session, cuts the worktree, writes the file, checks it, commits and pushes. The rule-bypass
  guard sees one `orbit` command line and judges nothing in it; it keeps refusing a hand edit of that worktree.
  Because the guard cannot see inside the command, the command must hold itself to the guard's rules, with tests.
- **Recommended, smallest first:** a generality scan inside `orbit backlog lint`; a changed-files scan in the
  backlog-only CI job; then a new command, `orbit mint --from <file>` (proposed), for one draft in the session's own
  repository, sharing its landing step with ops/seedling_land.mjs; then another repository as target. Five tasks
  are minted (Recommendation).
- **What is not shown:** how long a lean mint takes to write. One lean landing exists and its authoring time was
  not measured, so the saving is the second session's time and tokens in principle, not a measured before and after.

## Evidence

### Today's Ops MINT path

Ops → MINT runs the project's `commands.mint`, for Orbit `node ops/backlog_mint.mjs`. `cutMintWorktree` in
ops/backlog_mint.mjs fetches `origin/<base>` and runs a bare `git worktree add --no-track -b chore/mint-<slug>` with
no dependency install, then `create` writes a placeholder task file. Ops opens a new agent session in that worktree
on the brief from ops/backlog_mint_brief.mjs. The session reads the project's rules, interviews the operator, reads
the code the task touches, fills the file with the orbit-mint skill, runs `orbit backlog lint`, `ready` and
`lint --run-checks`, asks one blocking question that also collects landing consent, then commits, pushes, opens the
pull request, waits for its checks and merges.

**Method.** Every Ops MINT session on Orbit's own backlog whose transcript is still on this machine: the 17
transcript folders, under the agent's per-project session records, whose name is the mint worktree's path
(`…-wt-chore-mint-<slug>`), 2026-10-29 to 2026-11-27. Each is joined to its pull request by branch name
(`gh pr list --search head:chore/mint-`). The start is the transcript's first timestamp; tool calls, blocking
questions (`AskUserQuestion`) and output tokens are counted from the assistant rows; `createdAt` and `mergedAt` are
GitHub's.

| Pull request | Session start | Start to pull request (min) | Tool calls | Blocking questions | Output tokens (thousand) | Open to merge (min) |
|---|---|---|---|---|---|---|
| #861 | 2026-10-29 | 21.7 | 68 | 0 | 126 | 14.3 |
| #870 | 2026-10-29 | 14.9 | 28 | 1 | 58 | 3.6 |
| #1006 | 2026-10-31 | 30.1 | 39 | 1 | 74 | 321.8 |
| #1007 | 2026-10-31 | 30.4 | 43 | 1 | 79 | 294.8 |
| #1009 | 2026-11-01 | 6.1 | 23 | 1 | 33 | 112.1 |
| #1096 | 2026-11-04 | 14.2 | 26 | 1 | 65 | 3.5 |
| #1111 | 2026-11-05 | 14.2 | 49 | 3 | 86 | 4.3 |
| #1349 | 2026-11-18 | 5.8 | 29 | 1 | 41 | 3.4 |
| #1351 | 2026-11-18 | 25.9 | 46 | 3 | 105 | 4.3 |
| #1352 | 2026-11-18 | 10.3 | 22 | 2 | 40 | 4.5 |
| #1513 | 2026-11-24 | 9.3 | 25 | 1 | 48 | 3.9 |
| #1519 | 2026-11-25 | 35.4 | 41 | 2 | 59 | 3.1 |
| #1521 | 2026-11-26 | 19.9 | 61 | 3 | 164 | 3.4 |
| #1533 | 2026-11-26 | 4.0 | 33 | 1 | 38 | 12.1 |
| #1536 | 2026-11-26 | 9.3 | 29 | 1 | 40 | 2.7 |
| #1550 | 2026-11-26 | 15.8 | 40 | 1 | 100 | 3.9 |
| #1571 | 2026-11-27 | 5.6 | 25 | 1 | 40 | 3.4 |

Medians: 14.2 minutes from start to pull request (5 of 17 over 20 minutes), 33 tool calls, 59 thousand output
tokens, one blocking question, 3.9 minutes from open to merge. Three early pull requests waited 112 to 322 minutes
for a merge that later sessions made themselves.

The session time includes the operator's answer latency: it is wall-clock, not agent work alone. The three shortest
sessions (#1533, #1571 and #1349: 4.0, 5.6 and 5.8 minutes) each started from a description of more than 4,000
characters that the operator pasted in, the mint of this task among them: the lean path's case, made by hand.

Every one of those pull requests took the backlog-only CI path. Pull request #1536 is typical: `scope` 17 s,
`backlog` 2 min 2 s, `ci-ok` 3 s, merged 7 s later. A second, wider sample gives the same landing time: across the
26 most recent merged `chore/mint-*` pull requests that are not a brainstorm's (the sub-agent mints below and #1568
included), the median from open to merge is 4.2 minutes and 21 are under 6.

### The lean landing of T-MWY9KF0B9GJ4 (pull request #1568)

The finding session had already read the code and reproduced the blocker. It cut the worktree with a bare
`git worktree add -b chore/mint-<slug> <path> origin/main`, ran `orbit backlog new`, `lint`, `ready` and
`lint --run-checks`, and wrote one file. Its Write into the worktree was refused by plugin/lib/rule-guard.mjs
("a worktree no session owns"), so the operator copied the file in and ran the commit, the push and
`gh pr create --fill`.

| Time (UTC) | Step | CI |
|---|---|---|
| 00:52:59 | first commit | |
| 00:53:05 | pull request opened | |
| 00:53:09 to 00:56:00 | run 45919348598, **failed** | `scope` 15 s; `backlog` 2 min 27 s, failed at "generality and secret scan"; `ci-ok` failed; the matrix, pre-screen and macOS jobs skipped |
| 01:03:58 | fix commit: three lines reworded | |
| 01:04:07 to 01:07:13 | run 45920407615, green | `scope` 15 s; `backlog` 2 min 42 s; `ci-ok` 3 s |
| 01:08:11 | merged, about a second after `gh pr merge --merge --delete-branch` | |
| 01:08:13 to 01:11:18 | push run 45920818903 on the merge commit, green | |

From first commit to merge: 15 min 12 s. The failed round cost 11 min 2 s of that (pull request opened to the
second run's start). Without it the landing is about four minutes, the same as any backlog-only pull request.

Inside the green `backlog` job the steps took: checkout 5 s, `npm ci` 1 s, `backlog lint` 2 s, "generality and
secret scan" (`node --test tests/scan.test.mjs`) **138 s**, "doc-to-task integrity" (`BACKLOG_INTEGRITY_TESTS` in
chain/base-verdict.mjs) 10 s. The workflow's comment on the scan step says "about 20 s"; it is now seven times
that, 85% of the job. The test reads every file in the repository and calls `scanText` from
plugin/lib/generality.mjs on each: 3,806 text files, 179.5 MB, the five largest research data of 8 to 22 MB each.
Run locally in this task's worktree the test took 158 s. One shared scanner over the same files took 212 s on the
same loaded machine, so the time is the volume of text and not a set-up cost per file.

### What a local check would have caught

Replayed here on the first pushed version of the task file (`git show 36c24ae7:backlog/t-mwy9kf0b9gj4.md`),
`scanText` reports three hits on three lines, kind "a denylisted name", in 13 ms. That is the whole failure of run
45919348598. Nothing local ran it: `.githooks/pre-commit` refuses only a commit in the installed copy or on `main`,
and `orbit backlog lint` does not scan generality. `scanText` over all 523 live task files with one scanner takes
5.2 s; over one task file, 15 ms.

The scan judges each file on its own text (`for (const f of files()) … scanText(text)`, no state across files and
no allowlist by path). A backlog-only change cannot touch the scanner or its denylist, which live outside the
backlog folder, and every other pull request runs the whole scan (tests/scan.test.mjs is in `PRESCREEN_FLOOR` in
ops/test_affected.mjs). So for a backlog-only pull request, scanning the changed files gives the same verdict as
scanning the repository, on one assumption: the base already passed. If a hit ever reached `main` another way, a
changed-files scan would not report it; the next pull request that is not backlog-only would.

### What the backlog-only checks need

Checked by following each file's imports, and by running each in this worktree:

| Check (the `backlog` job in .github/workflows/test.yml) | Third-party imports | Time here |
|---|---|---|
| `node ops/backlog_cli.mjs lint` | `yaml` | 2.4 s |
| `node --test tests/scan.test.mjs` | none (`node:` and plugin/lib/generality.mjs only) | 158 s |
| tests/program-pm-practice.test.mjs | none | under 1 s |
| tests/static-safety.test.mjs | none | 5 s |
| tests/program-spec.test.mjs | `yaml`, `@iarna/toml` | 1 s |
| tests/operator-docs.test.mjs | `yaml`, `@iarna/toml` | 6 s |
| tests/design-map-retrieval.test.mjs | `yaml`, `@iarna/toml` | 1 s |

So lint and three of the five integrity tests need `node_modules`. This worktree has none of its own and every
check above passed: it sits under the main checkout (`<main>/.claude/worktrees/…`), and Node resolves a package by
walking up the folders, so it finds the main checkout's `node_modules`. An Ops MINT worktree sits in a sibling
folder and finds nothing, which is why lint run there fails with "Cannot find package 'yaml'".

`orbit backlog <verb>` runs the project's configured `backlog.cli`, resolved against the checkout it is run in
(bin/orbit). A project on the built-in backlog that names no `backlog.cli` gets the installed Orbit's
ops/backlog_cli.mjs, with the installed copy's dependencies. Orbit's own repository names `ops/backlog_cli.mjs`, so
there the verb runs the worktree's own copy and needs that worktree's dependencies. The dependency question is
therefore Orbit's own, not every adopter's.

A custom `backlog.cli` is a different case. Its documented contract (docs/CONFIG.md, "The backlog CLI contract")
is `list`, `blockers`, `unblockers` and `show`: reads. Nothing obliges it to offer `new` or `lint`, to store tasks
as Markdown files, or to say what id it allocated.

`lint --run-checks` is advisory, and it executes. It runs each open criterion's check command through a shell in
the worktree and warns when a check already passes before the work; only `--strict` turns a warning into a failure
(docs/CONFIG.md, "The built-in backlog"). So it runs text the mint's author wrote.

A new key under `backlog` is refused today: `validate` in plugin/lib/config.mjs lists the keys it knows (`dir`,
`cli`, `operator`, `liveIndex`, `specBlock`, `requireSpec`) and reports any other as unknown.

### The practice in between

Since 2026-11-18 a session asked to mint mid-task has handed the mint to a background sub-agent with a written
brief (pull requests #1348, #1353, #1406, #1537 and #1556). The sessions that did it reported 16 to 25 minutes from
launch to merge with no intervention; those times were not measured again here. It keeps the finding session's
context small and needs no operator hands, but it is still a second session reading a brief, and it works only
inside one repository. Against this practice the lean command saves that second session's minutes and tokens; it
does not save operator effort, which is already none.

### What the guards and the hold scan do

- **plugin/lib/rule-guard.mjs** judges tool calls. For Edit and Write it resolves the file's repository
  (`context().at`), reads that repository's worktree list and yolo state, and asks `place`. A worktree with no lock
  has standing `unlocked`; where that repository is in yolo, `place` refuses ("a worktree no session owns"). For
  Bash it lexes the command line and judges only `git` (`judgeGit`), `gh pr merge` (`judgeMerge`),
  `gh pr create|edit` bodies, `orbit land unhold`, `wt claim` and Morse's operator verbs. Any other command line
  returns null. The repository judged is the file's, not the session's, so the refusal on #1568 was not about
  crossing repositories: a session in the same repository gets it too.
- **The claim hook** (plugin/hooks/worktree-claim.mjs) locks a new worktree to the session that created it, but it
  reads the worktree list of the repository the session's working directory is in. A worktree cut in another
  repository is never claimed, so no session can come to own it.
- **Foreign locks open a worktree.** A brainstorm's backlog worktree is cut locked with `orbit:brainstorm=<slug>`
  (`BACKLOG_LOCK_PREFIX` in ops/brainstorm.mjs) so that its standing is `foreign`, which `place` does not refuse:
  the brainstorm session writes task files there by hand. The lock was added after an unlocked backlog worktree made
  the guard refuse every such write.
- **ops/agent_holds.mjs** reads a session's own tool calls (`claudeTouches`): each call's working directory, the
  target of a `cd` or of a `git -C` that is not proven read-only (`commandPaths`), and the path of each edit. A call
  a guard refused never ran and does not count. It also reads live processes: a folder a process the agent started
  runs in is held (`child`) while that process lives. A by-path hold lasts for the agent's current turn or 30
  minutes (`touchIsCurrent`).
- **ops/stranded_tasks.mjs** (Ops → NOT LANDED) lists every task file that exists on a local branch, in a worktree
  or on an origin branch but not on `origin/<base>`. It needs no worktree to find a branch.
- **ops/seedling_land.mjs** already does the landing half for a brainstorm: `prepare` confines the diff to the
  backlog folder, insists on a `chore/mint-brainstorm-*` branch in a worktree of the same repository and refuses a
  project that is not on the built-in backlog; `perform` lints, finds or opens the pull request, commits, pushes
  and, in yolo, queues `--auto` where the base has required checks or waits and merges where it has none; `land`
  asks `[y/N]` before the push outside yolo and runs the work in a detached worker with a status file
  (`landingPaths`). It reads no `landing.authority`.

### The adopter the idea came from

It mints through its own script: a worktree with a full package install, a new interviewing session, then several
required checks and a merge queue, 6 to 25 minutes from pull request to merge, with no backlog-only CI path. Those
figures are the task's and were not measured again here. `commands.mint` already receives
`ORBIT_WORKTREE_INSTALL=lean` and `ORBIT_WORKTREE_PURPOSE=mint` (docs/CONFIG.md, "Commands"), so a project's mint
command can already tell a mint worktree from a working one.

## Options

| | A. `orbit backlog land <file>` (proposed) | B. `orbit mint --from <file>` (proposed) | C. Extend ops/seedling_land.mjs | D. No command: a written procedure |
|---|---|---|---|---|
| Where it runs | The project's `backlog.cli`, from the checkout the session is in | The installed Orbit, against the target project's config | The installed Orbit, after a session has written into a worktree | The session's own tool calls |
| Another repository as target | No: the verb resolves the CLI of the current checkout | Yes, as a second step: `--repo <main checkout>` (proposed) loads that project | No: `prepare` requires a worktree of `--main` that already holds the change | No: the guard refuses the writes, as on #1568 |
| A project with a custom `backlog.cli` | The verb does not exist there | Refused: the CLI contract has no write verbs | Refused: "landing needs Orbit's built-in backlog" | By hand |
| Orbit's own repository | Runs the worktree's unmerged copy of the landing code | Runs the installed copy | Runs the installed copy | n/a |
| Who writes the mint worktree | The command | The command | The session, by hand: needs a lock that opens the worktree | The session, by hand |
| Checks before the push | Would be new | New: lint with the scan, ready, and the project's declared checks | Only `backlog lint` today | Whatever the session remembers |
| Consent | New | The operator's decision: no prompt for push and pull request | `[y/N]` on stdin before the push | The session's rules |
| New code | A verb, plus the landing | A command, plus a landing step shared with C | A second mode in a file built around a seedling's note, title and prompt | None |
| Cost per mint | One command | One command | A session edit plus a command | About 10 tool calls, and it failed on #1568 |

A fails on three counts that come from how `orbit backlog` works. It hands every argument to the project's own CLI,
so the verb is missing wherever a project has a custom one; it resolves that CLI from the current checkout, so it
cannot target another repository; and in Orbit's dev copy it would run a branch's unmerged code to push and merge.

C keeps the wrong half. What ops/seedling_land.mjs does well is the landing: the diff confined to the backlog
folder, the pull request found or opened once, the merge method read from the repository, `--auto` only where the
base has required checks. What stopped #1568 came before that: the session could not write the worktree. Extending
`prepare` to any `chore/mint-*` branch would still need the session to write there, which means a foreign lock that
opens the worktree to every session's hand edits. Its consent prompt, its `--note` and its "Mint seedling tasks"
title also belong to the seedling.

D is what happened. It costs nothing to build and one CI round or an operator's hands each time it meets a guard.

B is recommended, with C's landing step moved into a module both call (`lib/backlog-land.mjs`, proposed), so there
is one copy of the merge rules. It is built in two steps: one draft in the session's own repository first, another
repository after, because the second reads another project's config, hooks and yolo state and needs its own tests.

## Decisions

Each answers one of the task's open questions, from the code above.

### (a) How a session lands a task in another project, and what the guard sees

The session never writes in the target. It writes the finished task file where it may already write: its own
worktree, or a scratch folder outside every repository. Then it runs one command, `orbit mint --from <file>`
(proposed), with `--repo <target's main checkout>` (proposed) when the target is another project. The command is a
process the installed Orbit runs. It loads the target project's config, cuts the worktree with `cutMintWorktree`,
allocates the id with the built-in backlog's `create`, writes the file, runs the checks, commits, pushes and opens
the pull request. It refuses a project that is not on the built-in backlog, as a seedling's landing does: a custom
CLI's contract has no write verbs to call.

What plugin/lib/rule-guard.mjs sees is one Bash call whose first word is `orbit`. `judge` routes only `git`,
`gh pr merge`, `gh pr create|edit`, `orbit land unhold`, `wt claim` and Morse's operator verbs; this line is none of
them, and `--repo <path>` is neither a `cd` nor a `git -C`, so `place` is never asked about the mint worktree. The
installed-copy guard sees nothing either: it judges Edit and Write, and does not parse Bash.

**No check in plugin/lib/rule-guard.mjs changes.** The guard does not need to trust the command, because the
command does not pass through it, exactly as ops/backlog_mint.mjs, ops/seedling_land.mjs and
ops/backlog_refresh.mjs do not today. That is a bypass by construction, so each thing the guard exists to stop
becomes a rule the command keeps and a test that fails if it stops keeping it:

- *A session working in a tree that is not its own.* The mint worktree stays unlocked, so in yolo `place` still
  refuses a session's Edit, Write, `git commit` and `git worktree remove` there. The command writes only in a
  worktree it cut in the same process, on a new branch from fresh `origin/<base>`, so there is no other session's
  work to overwrite. It writes one new file under the target's backlog folder and refuses any other change, as
  `prepare` refuses "changes outside the backlog folder".
- *Getting around a repository rule.* The command never passes `--no-verify`, never sets `core.hooksPath` or an
  `ORBIT_ALLOW_*` override, and never force-pushes, so the target's own git hooks run on its commit and push. It
  pushes only its own `chore/mint-*` branch. It refuses a target that is the installed copy
  (`node plugin/lib/installed.mjs where` answers `installed`), as the lifecycle commands refuse a dev copy.
- *An unsafe merge.* A merge made inside a process is one the guard cannot see, so the command applies the guard's
  own tests rather than its own: `ghRequired`, `ghRulesRequired`, `ghChecks`, `ghMergeState` and `ghStrict` are
  exported from plugin/lib/rule-guard.mjs for this. Where `landing.authority` is `lander` it never merges; where
  it may land at all (decision d) it labels the pull request `ready-to-land` and pins the head (docs/LAND.md), which
  is that project's way of asking for the merge. ops/seedling_land.mjs does not do that today; the shared landing
  step fixes it for both.

The command adds no power to run code. `lint --run-checks` executes the draft's check commands in the worktree,
but a session can already run any shell command there; what the guard withholds is the commit, and what the grant
withholds is the push and the merge (decision d).

Rejected: letting the session own the worktree (teach the claim hook to claim across repositories, or cut it with a
foreign lock as a brainstorm's is). Either makes the session a worker in a project whose rules, pack and hooks it
was not started with, and leaves by-path holds on that worktree for as long as the session's turn runs.

### (b) Who owns the worktree, the hold scan, and how a CI repair finds the branch

Nobody owns it. The command cuts it unlocked, uses it and removes it in the same run: after the push succeeds the
worktree goes and the branch stays, on origin and locally. If a check fails before the commit, the worktree and the
branch are both removed, since the draft is still with the session and nothing is half-landed.

Three locks were considered. A session lock is impossible across repositories (the claim hook) and, inside one,
outlives its use until the session ends. A foreign lock opens the worktree to hand edits (the brainstorm
precedent). No lock keeps the guard's refusal, which is the wanted behaviour, since the command is the only writer.

ops/agent_holds.mjs then has nothing to hold. The session's transcript carries one `orbit mint` call: no `cd`, no
`git -C`, no edit path in the target, so `claudeTouches` records no by-path hold. While the command runs, its git
children run in the mint worktree, a `child` hold that ends with the process. Two rules keep it that way: the
command removes the worktree before it waits on CI and passes `--repo owner/name` to `gh` from then on, and the
docs tell a session never to `cd` into or `git -C` the mint worktree, as AGENTS.md already says of any worktree
that is not its own. A hold on a mint worktree would block only `wt clean` and a launch into that worktree, never
the new task's dispatch, which cuts a worktree of its own.

A CI repair does not need the worktree, and neither does a retry. The command keeps a small record of each
attempt in the target's state folder, keyed by the draft, as `landingPaths` keys a seedling's: the allocated id,
the branch and the pull request. Run again with the same draft, it finds that record instead of cutting a second
branch (`cutMintWorktree` would otherwise pick `chore/mint-<slug>-2`): it fetches the branch, cuts a new worktree at
its tip, replaces the one task file under the id it already has, runs the checks, commits, pushes without force
and removes the worktree. That one path covers a push that succeeded before the pull request failed to open, a
killed run, and a CI failure after a corrected draft. A session that did not start the attempt names the pull
request instead, `--pr <n>` (proposed): the branch is its `headRefName`, and the id is in the file name. If nobody
does either, Ops → NOT LANDED lists the task from the origin branch (ops/stranded_tasks.mjs).

### (c) How a project declares its backlog-only checks, and whether lint runs the scan

A project declares them in its config, as a list the command runs in the mint worktree before the push:
`backlog.preflight` (proposed), entries `{ "name", "run", "deps" }`. `run` is a shell command that must exit 0.
`deps: true` says it needs the project's installed dependencies. The key needs its own validation in
plugin/lib/config.mjs, which refuses unknown `backlog` keys today.

The command's checks have three outcomes that must not be confused:

- **Must pass, or nothing is pushed:** `lint`, `ready <id>`, and each `backlog.preflight` entry.
- **Shown, never blocking:** `lint --run-checks <id>`. Its warnings ("check already passes", a timeout) are printed
  for the session to weigh, as the orbit-mint skill asks of every mint.
- **Left to CI, and said so:** a `deps: true` entry whose dependencies cannot be resolved. It is never reported as
  passed.

A test pins the list to what CI runs, so the two cannot drift (for Orbit: the steps of the `backlog` job in
.github/workflows/test.yml).

For Orbit the list holds one entry, the doc-to-task integrity tests: the same `BACKLOG_INTEGRITY_TESTS` from
chain/base-verdict.mjs the workflow runs, with `deps: true`, because tests/program-spec.test.mjs,
tests/operator-docs.test.mjs and tests/design-map-retrieval.test.mjs import `yaml` and `@iarna/toml`.
tests/program-pm-practice.test.mjs and tests/static-safety.test.mjs need no `node_modules`. Lint needs `yaml` too,
in Orbit's own repository only, and there a lint that cannot start is a failure, not a skip.

Dependencies without an install: the command cuts its worktree under the target's main checkout (a state folder
git ignores), so Node finds `<main>/node_modules` by walking up, as this task's worktree did for every check in
Evidence. Orbit never symlinks `node_modules` into a worktree and this does not either. CI remains the gate: the
main checkout's dependencies can be older than the base's lock file, so a local pass is a strong hint, not the
verdict.

**Should `orbit backlog lint` run `scanText` itself? Yes, when the project asks**, through
`backlog.generalityScan` (proposed), default off, on in Orbit's own config. Every mint path runs lint: Ops MINT, a
seedling, found work in an execution pull request and the lean command. A scan that lived only in the lean command
would have missed the same failure when a seedling hit it on 2026-11-13 (BF-MWEN652B2DJD). Lint scans the task
files that differ from `origin/<base>`, which costs milliseconds, not all 523 (5.2 s), and reports the file, the
line and the kind, never the word. It is opt-in because the denylist is Orbit's: an adopter's tasks name the
adopter's own project on purpose.

The whole-repository `node --test tests/scan.test.mjs` is not part of the command's checks. For a one-file diff on
a base that passed, the changed-file scan gives the same verdict in 15 ms instead of 158 s.

### (d) How the consent decision fits AGENTS.md

AGENTS.md says "Push, open a pull request, merge and run `orbit update` only when the operator asks." The
operator's decision of 2026-11-27 is that the session's push grant is enough: outside yolo the lean command pushes
and opens the pull request with no prompt of its own, and merges only under yolo or a standing grant.

The two agree once the rule says what a mint is. A task is on the backlog only when it is on `origin/<base>`:
dispatch reads it from there, and ops/stranded_tasks.mjs exists because a task that is only committed is invisible.
So "mint a task for this" asks for the push and the pull request; without them nothing was minted. Ops MINT learned
this on 2026-10-01, when two sessions committed and then asked "Should I push?" to nobody, and has collected
landing consent inside the interview since (docs/OPS-MENU.md, "Landing consent in the mint interview"). The lean
path has no interview, so the request itself carries it.

- **Push and pull request, in the session's own repository**: allowed when the operator asked this session for the
  mint, or the session already holds a push grant for its work (yolo's rules, a run's authorisation). The command
  adds no prompt. It cannot know who asked; that stays the session's rule, and the docs task writes it into
  AGENTS.md as one sentence so it is a rule and not an inference.
- **Merge**: a separate act that changes `main`, and AGENTS.md's "merge when the operator says so" holds. The
  command lands only where the *target* repository is in yolo (`autonomy` on the target's main checkout, since yolo
  is per repository), by the same steps as yolo's landing rule: a merge, or under a lander the `ready-to-land`
  label. Outside yolo it stops at the open pull request, applies no label, and says so in its last line, as a
  seedling's landing does ("no merge was requested").
- **Another repository**: the session's push grant carries across. With `--repo` the command pushes and opens the
  pull request in the target as it does at home, with no prompt. What stays the target's is everything after:
  its git hooks run on the commit and the push, its checks gate the pull request, and the landing follows the
  *target's* yolo, so in a target that is not in yolo the pull request stays open for that project's operator.
- **Unchanged**: found work inside an execution task still lands in that task's pull request (the orbit-mint skill),
  a BATCH unit still obeys `authorisation.mint`, and a session with no request and no grant still proposes the
  mint (`orbit morse propose-mint`) instead of making it.

Agent decision (2026-11-27, yolo): the first version merges only under the target repository's yolo, and treats "a standing grant" as not yet available to a plain session. Why: Orbit's grants each name what they approve (batches/STANDING-GRANT.md a plan's units, batches/PROGRAM-GRANT.md a program's runs, the drain grant a drain's workers) and none names a session's own mint, so binding one to it would widen a grant its text does not give. Alternatives: read batches/STANDING-GRANT.md as covering mints (rejected: its terms set `authorisation.mint` to `none`); add a mint grant file and key now (rejected: no project has asked to merge mints outside yolo, and it is easy to add later without changing the command's contract).

Operator decision (2026-11-27): Let the session's push grant carry across repositories: with `--repo` the lean command pushes and opens the pull request in the target on the session's own grant, with no prompt, as it does in the session's own repository. An earlier draft of this note gated that push on the target repository's yolo; the operator widened it after reading the note. The landing rule is unchanged: a merge or a lander label only under the target's yolo.

### (e) When a session mints in place, and when it hands the idea to Ops MINT

Mint in place when all of these hold:

1. The session has read the code the task touches and can cite its evidence: the files, the command that shows the
   problem, what it observed. It can write the summary, criteria with real checks and the spec with no interview.
2. No decision in the task is the operator's and still open. A decision the operator has given in this session is
   copied in as an `Operator decision` line; one the session would have to guess is a reason to stop.
3. The work is not found work inside an execution task. That stays in the task's own pull request.
4. The operator asked for the mint, or the session's rules let it mint (d).

Hand the idea to Ops MINT, with its interview, when the idea has no research behind it, when what done looks like
is not settled, when a decision is the operator's, or when the session has not read the target's code (an idea
about another repository it has only heard described). A headless session cannot ask and routes instead.

This fits the operator's decisions of 2026-11-04 carried by EN-MW1GTTDN5FST: Seedling becomes the single entry
point for the *operator*, the MINT menu choice goes once EN-MW1GTT08VOEV lands, and the authoring commands agents
use are kept. The lean command is one of those authoring commands, not a menu row. Until that task lands the
interviewing path is Ops MINT; after it, the same rule points at Seedling. It is also no second contract for what
an agent may capture: a draft is an ordinary task file, its origin is stamped by `originOf`, and the quality gate
RS-MW1GTSV1HZL1 defines and EN-MW1GTUWDR4DW builds attaches to the same checks when it lands.

## Recommendation

Fix the failure first, where every mint path gains, then build the command in the smallest form that is useful.

1. **`orbit backlog lint` scans changed task files for generality when the project asks**
   (`backlog.generalityScan`, proposed). Small, independent, and it would have caught #1568's failure in
   milliseconds on any mint path. Minted as EN-MWYB7VFH1BHX.
2. **Scan only the changed files in the backlog-only CI job.** Found on the way: the scan is 138 s of a 162 s job
   on every backlog-only pull request. Independent of the rest. Minted as CH-MWYB95RERCKA.
3. **`orbit mint --from <file>` (proposed) for one draft in the session's own repository**, on the built-in
   backlog: the checks of decision (c) with `backlog.preflight` (proposed), `--check` (proposed), a retry that
   resumes its own attempt, and the landing step shared with ops/seedling_land.mjs in `lib/backlog-land.mjs`
   (proposed), which also makes a seedling's landing respect `landing.authority: lander`. Minted as
   NF-MWYB9589QOU9; it waits on task 1 so its lint includes the scan.
4. **Another repository, another session's branch, several drafts**: `--repo`, `--pr` and a repeated `--from`
   (all proposed), pushing on the session's grant and landing under the target's (decision d). Minted as EN-MWYBQFJRRI8X; it waits on task 3.
5. **Say when to use which path**: the orbit-mint skill, the operations list, docs/AGENT-REFERENCE.md,
   docs/OPS-MENU.md and one sentence in AGENTS.md. Minted as DO-MWYB95HONJKK; it waits on task 3.

What the evidence supports: task 1 removes the failure that cost #1568 eleven minutes, and task 2 takes about 138 s
off the backlog job's 162 s. What it does not yet support is a figure for the command itself. The second session
it replaces has a median of 14 minutes and 59 thousand output tokens, operator latency included; the lean mint's
own authoring time is unmeasured. The first mints through the command should be timed the same way as the table
above before the path is called the default.

### Proposals for an adopter's own backlog

These change another repository, so they are written here for the operator to mint there. Orbit holds nothing
project-specific, so no adopter is named.

- **A mint worktree with no dependency install.** A project whose mint command cuts its worktree through a script
  that installs packages should skip the install for a mint. Orbit already tells the command:
  `ORBIT_WORKTREE_PURPOSE=mint` and `ORBIT_WORKTREE_INSTALL=lean` are set on every `commands.mint` run. Keep
  whatever links the project's git hooks into the worktree; a mint still commits and pushes through them.
- **A backlog-only CI path that still reports every required check.** Model it on Orbit's `scope` job in
  .github/workflows/test.yml: one step classifies the diff (every changed path under the backlog folder, and no
  suite test names a changed task file: `isBacklogOnly` in chain/base-verdict.mjs), every heavy job carries an `if`
  on that answer, and one always-running job (`ci-ok`) is the required check and asserts which jobs ran and which
  were skipped. A required check that is skipped by a path filter never reports and blocks the merge, so the check
  names must stay and their jobs must finish at once instead.
- **A short merge-queue rerun for backlog-only changes.** A merge queue repeats the required checks on the queued
  commit in a `merge_group` run. The same classifier, run on `merge_group` against the queue's base, lets that run
  take the backlog-only path too, so a task file does not wait behind the full suite. Code still lands through the
  full queue. Orbit's own `ci-ok` refuses the backlog-only path on `merge_group` today (`[ "$EVENT" != merge_group ]`),
  so an adopter copying the job must decide this line on purpose.
- **Declare the backlog-only checks to Orbit**, once `backlog.preflight` (proposed) exists, so the lean command runs
  them before the push. A project with a custom `backlog.cli` cannot use the command until the CLI contract gains
  write verbs; that would be its own proposal.

## Limits

- **The finding session's own time is not measured.** Its transcript was not among the session records searched on
  this machine, so the lean path's cost before the first commit is the task's account (about six greps and one
  written file), not a measurement. The comparison in Evidence is of the 17 Ops MINT sessions against one lean
  landing.
- **One lean landing.** The four-minute figure for a clean lean landing is the backlog-only CI time every mint
  already shows, not a second lean mint.
- **Session times are wall-clock.** They include the operator's answer latency, and three early sessions waited
  hours for a merge that later sessions made themselves. The transcripts are on one machine and are not in the
  repository; the table is the record.
- **The local check times are from one loaded machine.** The whole-repository scan took 158 s here and 138 s in CI;
  the per-file figures (13 to 15 ms) are single runs.
- **The adopter's figures and the sub-agent practice's times are reported, not measured here.** The need to mint
  into another repository rests on one event, #1568.
- **Resolving dependencies by walking up is Node's rule.** A project whose checks need another ecosystem's
  environment marks them `deps: true` and they are left to CI unless its own command finds what it needs.
- **`landing.authority: lander` in ops/seedling_land.mjs and ops/backlog_refresh.mjs was read, not reproduced.**
  Neither file reads the key. Orbit's own config is `agents`, so the gap shows only in a project that runs a lander.
- **The quality gate for agent mints is not designed here.** RS-MW1GTSV1HZL1 defines it and EN-MW1GTUWDR4DW builds
  it. The lean command does not wait on them.
- **"A standing grant" has nothing to bind to yet** (decision d). The first version merges under yolo only.
- **Reviewed by two independent critiques** (`ops/socrates.mjs`, one Claude turn and one Codex turn, on the first
  draft). They confirmed the guard and CI claims against the code and changed the note in six places: the custom
  CLI is refused, not supported; the new keys need config validation; `--run-checks` is advisory; a retry needs an
  attempt record; a lander hand-off needs the same grant as a merge; and the command is built for one repository
  first. They also asked for the push into another repository to be gated on that repository's yolo; the operator
  decided against that gate (decision d).
