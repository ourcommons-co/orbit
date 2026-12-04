# Working on Orbit

The rules for any agent (Claude Code, Codex) or person changing Orbit itself. They hold on every machine, including
one where Orbit is the only repository. How Orbit's flows connect, the request → command table and a
quick reference for building Orbit are in docs/AGENT-REFERENCE.md: open it when a question needs it.

## Two copies: the one you use, the one you change

A machine runs Orbit from one checkout, its **installed copy**, normally `~/orbit` (`install.sh` sets it up). The
shell layer and the `orbit` command read it live, and `orbit update` refreshes the Claude plugin from it. So an edit
there changes the tools under every running session at once, a half-made edit breaks them, and a local commit stops
`orbit update`.

Orbit is changed in a **dev copy**: a separate clone, normally `~/orbit-dev`.

```bash
git clone "$(git -C ~/orbit remote get-url origin)" ~/orbit-dev
cd ~/orbit-dev && npm ci        # npm ci also points git at .githooks/
```

`node plugin/lib/installed.mjs where .` says which one you are in: `installed`, `other` (a dev copy) or `none`
(nothing is installed on this machine).

## What stops a mistake

| Mistake | What stops it | In a Codex, Antigravity or Mirror session |
|---|---|---|
| An agent edits a file in the installed copy, from a session in any repository | the installed-copy guard blocks the edit; Claude's plugin also tells a session opened in the installed copy where it is | Codex and Antigravity: yes, through their PreToolUse hooks; Mirror: no Orbit hooks, only the commit guard below |
| A commit in the installed copy | `.githooks/pre-commit` | yes: a git hook |
| A commit on `main`, in any copy | `.githooks/pre-commit` | yes: a git hook |
| A push to `main` on `origin` | `.githooks/pre-push` | yes: a git hook |
| `install.sh`, `orbit adopt`, `orbit update`, `orbit deck` or `orbit einstein schedule` run from a dev copy, which would point the machine at unmerged code | each refuses; `--check` still runs, since it writes nothing | yes: the command refuses |
| `bootstrap.sh` targets an existing dev copy instead of the installed copy | checks installed-copy registration before fetching the destination; `--check` writes nothing | yes: the command refuses |
| A maintenance tick updates Orbit without machine consent or during a freeze | `orbit maintain auto-update on` opts this machine in. The tick uses eligible tags and the guarded update transaction, then notifies on activation, health-check rollback or a block over 24 hours. | Agents still never run `orbit update`. The opted-in machine runs it. |
| `orbit update` over local changes in the installed copy | it refuses and says what they are | yes: the command refuses |

Codex runs the installed-copy guard and the rule guard's `judge()` through `codex/hooks/pre-tool.mjs`,
installed by `lib/codex-hooks.mjs` for `PreToolUse` on `Bash|apply_patch|Edit|Write`. It also installs
`SessionStart`, `SessionEnd`, `PreCompact`, `PostToolUse` and `Stop`: `codex/hooks/session-start.mjs` claims
the session's worktree and delivers yolo rules and the pack; `codex/hooks/inbox.mjs` delivers inbox notices
on `PostToolUse`; `codex/hooks/stop-guard.mjs` combines Stop inbox delivery and the once-only YOLO question guard.
Antigravity runs the same two guards through
`plugin/antigravity/orbit/hooks/pre-tool.mjs`; its `plugin/antigravity/orbit/hooks.json` registers
`SessionStart`, `PreToolUse` and `PreInvocation` (inbox delivery), with no stop event.
The ask guard is Claude-only. Claude and Codex stop guards allow the active Stop through; new Codex inbox notices
stay unread until the next boundary.
Mirror runs no Orbit hooks and keeps its rules from its brief and this file
([docs/PROVIDERS.md](docs/PROVIDERS.md)); it gets no parity with the plugin by being dispatched.

GitHub enforces one line of this: a ruleset on `main` (since 2026-10-15) requires the `ci-ok` check, so nothing
lands on `main` red; it asks for no review and no up-to-date branch, and nobody bypasses it. The guards and these
rules are the rest of the protection. Each guard has an override for the operator (`ORBIT_ALLOW_MAIN_COMMIT=1`, `ORBIT_ALLOW_MAIN_PUSH=1`,
`ORBIT_ALLOW_DEV_COPY=1`). An agent never sets one unless the operator asks for that specific action. `orbit land`
sets the push override on its one fast-forward, and only where the operator has set `landing.authority: lander`
([docs/LAND.md](docs/LAND.md)); there the rule-bypass guard refuses `gh pr merge`, and pull requests land through it.
Where `landing.direct: when-idle` is also set the lander has two landing actions: that fast-forward, and, when idle,
`gh pr merge --match-head-commit` of one lone pull request; agents still never merge.

## Orbit's own backlog

Work on Orbit is tracked in `backlog/` (backlog/README.md), on Orbit's built-in backlog: `.orbit/config.json` in
this repository adopts it, so an Ops tab on the dev copy can MINT, BACKLOG and dispatch Orbit tasks like any
project's. A dispatched task's pull request also closes its task (`ops/backlog_cli.mjs done <id>`). A new worktree
has no `node_modules`: run `npm ci` there before `npm test`.

BATCH runs on Orbit's own backlog use Orbit's default chain briefs (`chain/briefs/`) and plans under `batches/`. A
plan inside `batches/STANDING-GRANT.md` lets each unit's agent merge its own pull request once its checks pass: that
grant is the operator's merge approval for those units, and nothing else changes the rules above.
The program grant in `batches/PROGRAM-GRANT.md` is the operator's approval for the runs a program starts,
as the standing grant is for a run's units; the program must stay inside its recorded grant and caps.

In a yolo session (`orbit yolo rules` prints rules), those rules are the operator's approval to push, open pull requests and merge as they say; nothing else in these rules changes.

## Making a change

1. In the dev copy, start from the latest `main`: `git switch main && git pull --ff-only && git switch -c <branch>`.
2. Make the change with its tests. Run `orbit test affected` as you work and once after the last change, then
   run the listed files with `node --test <files>` from the repository root (an empty list means no run).
   Run non-suite criterion checks locally. The final PR head's required `ci-ok` run supplies the pull request's
   suite-green evidence; name its run id, head SHA and result in the PR body. Keep suite-green pending until it
   passes. On a pull request `ci-ok` passes on the pre-screen (below), so the whole suite's verdict is the push run on
   the merge commit.
   Unit agents do not run `npm test` locally; side/operator full runs use `orbit load run --priority side -- npm test`.
   Stage branch closure conditional on CI, leaving local suite-green marks unset until evidence exists;
   record CI evidence in the PR body without an evidence-only commit. For a sh or
   bash file, run `shellcheck -S warning <file>` (a zsh file: `zsh -n <file>`; ShellCheck does not read zsh). CI gates
   a pull request on a pre-screen: one Ubuntu runner, bounded at 25 minutes, runs the files `orbit test affected`
   selects, every changed test file and the floor (`PRESCREEN_FLOOR` in `ops/test_affected.mjs`). An unmapped runtime
   file, a change to `.github/workflows/test.yml`, a failed selection or one predicted over `PRESCREEN_BUDGET_MS` falls open to the six Ubuntu shards with zsh
   and ShellCheck installed, which also run the full suite on main pushes without verified tested-tree reuse, on land/**
   pushes and on merge groups. macOS runs no pull request (`MACOS_ON_PR` `'false'`) and, with `MACOS_ON_LANDING` `'true'` in `test.yml`, runs the Darwin
   subset (`tests/fixtures/darwin-tests.json`) on `main`/`land/**` pushes and merge groups; the full macOS suite runs on the schedule and on request and gates every version tag (docs/REVIEW.md);
   backlog-only PRs and pushes run lint and scan unless reuse is disabled, inheriting platform evidence only from a proven base.
   Keep cohesive work together in one pull request rather than splitting mechanical cleanups or related fixes across
   separate pull requests (every extra pull request costs another CI cycle). Isolate a single brief or pack edit into
   its own pull request only when intentionally running a controlled comparison in `orbit chain briefs-report`.
   An adopter-visible change (a new `orbit update` step, command, default or project-command contract) adds a
   fragment, `changelog.d/<task-id>.md` with one bullet, saying what the next `orbit update` changes and how to opt
   out. CI refuses a direct edit to `[Unreleased]` in CHANGELOG.md; `orbit changelog compile` folds the fragments in.
3. Try it without installing it: run the dev copy's own commands (`~/orbit-dev/bin/orbit config ...`,
   `~/orbit-dev/bin/orbit chain plan-check ...`), or rely on the tests, which run against a temporary HOME and fixture
   projects. Of `install.sh` and the lifecycle commands, only the `--check` forms.
4. Push the branch and open a pull request when the operator asks. A push to a branch whose CI run is still going
   cancels that run, so a fix pushed on top need not wait for the superseded one.
5. Merge when the operator says so. `main` requires the `ci-ok` check, so `gh pr merge <n> --auto --merge --delete-branch`
   queues the merge and GitHub lands it when the check passes. To wait on it yourself:
   `gh pr checks <n> --watch --interval 60 --fail-fast` (once a minute: every session on the account draws on one
   GitHub API pool), then `gh pr merge <n> --merge --delete-branch`. A merge queue, once the operator enables one in
   the repository settings, runs the same checks before a change reaches `main`.
6. On each machine, `orbit update`. It moves the installed copy to the newest eligible version tag, not to `main`'s
   head, so a merge reaches a machine once CI has tagged it green (docs/OPS-MENU.md, "Orbit's versions");
   `orbit update --to <version>` rolls a machine back to an older eligible version. The shell layer changes at once; new Claude sessions load the refreshed plugin.

Keep Orbit general. It names no project, person, home folder or secret, and `tests/scan.test.mjs` fails on them.
What a project needs goes in that project's `.orbit/config.json` or adapter (docs/CONFIG.md, docs/ADAPTER.md). When a
change here needs a project to follow, land it here first, in a form that still works with the project's current
config, then change the project.

## Rules for agents

- Work in a dev copy, on a branch. Never edit, commit in, reset or run `install.sh` in the installed copy, unless the
  operator asks for one of the recovery steps below.
- A guard's refusal means stop: report it to the operator. Do not work around it with another tool, a copy of the
  file, or an override.
- Push, open a pull request, merge and run `orbit update` only when the operator asks.
  An operator-requested mint through `orbit mint --from <draft>` includes its push and pull request; merge still waits for yolo or the operator.
- Never cd into, or run git -C against, another session's worktree, even to read: Orbit's hold scan
  (`ops/agent_holds.mjs`) reads that as working there and blocks that task's dispatch while your session lives. Read
  its files by absolute path, or run `git log`/`git show <branch>:<path>` from your own worktree.
- Dispatch is the operator's. `task` and BACKLOG's dispatch key pick interactively and sync the main checkout, with no
  scripted path, so a session that manages other agents hands the operator a ranked dispatch list instead.
  The one exception is an interactive PM session (`orbit pm`) in a project whose main checkout's `.orbit/config.json`
  opts in through `pm.allowDispatch`, `pm.allowDrain` and `pm.allowMerge` (each `false` unless set; a worktree's
  config cannot raise them): it may run `orbit dispatch <id> --headless`, `orbit drain` and `gh pr merge` as they allow,
  never `gh pr merge --admin`, and still never edits, commits, pushes or opens pull requests ([docs/PM.md](docs/PM.md)).
  Orbit's own config opts in. No worker or subagent gains anything from it, and no agent claims it: a command never
  sets `ORBIT_SESSION_ROLE=pm` (only `orbit pm` starts a PM session) or `ORBIT_ADMISSION_BY` (only Orbit's own
  launchers set it, in code). The rule-bypass guard refuses both (docs/PM.md).

## When something goes wrong

**A merged change broke the tools.** The operator can run `orbit update --rollback` in the installed copy
to restore its recorded last-good checkout and dependencies. It cannot undo a plugin refresh or adopter files
already written; see docs/OPS-MENU.md for the journal, health check and abandoned-lock recovery. Revert it through a pull request (`git revert -m 1 <merge commit>` on a branch
in the dev copy), merge it, then `orbit update`. To use a machine before the revert lands, the operator can put its
installed copy back on the last good commit; the next `orbit update` moves it forward to the newest eligible version:

```bash
git -C ~/orbit reset --hard <last good commit>
claude plugin marketplace update orbit && claude plugin update orbit@orbit
```

**The installed copy has changes** (`orbit update` refuses). Look first: `git -C ~/orbit status` and
`git -C ~/orbit log @{u}..`. Move anything worth keeping to the dev copy (for example
`git -C ~/orbit diff > /tmp/orbit.patch`, then `git apply /tmp/orbit.patch` on a branch there). Then put the
installed copy back to its remote:

```bash
git -C ~/orbit stash                  # uncommitted changes, kept in the stash
git -C ~/orbit reset --keep @{u}      # local commits, kept in the reflog
```
