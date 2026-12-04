# Yolo mode: design

Date: 2026-10-06. Status: built. The body below is retained as the design record.

Built in `plugin/lib/autonomy.mjs` (resolver, launch flags and rules), `plugin/lib/rule-guard.mjs` via
`plugin/hooks/rule-bypass-guard.mjs` (rule enforcement), `plugin/hooks/stop-guard.mjs` (prose questions), and
`orbit yolo` (`bin/orbit` → `lib/yolo.mjs`, with reporting in `lib/yolo-report.mjs`).

As-built differences are recorded under **Amendments made while planning** and the dated amendment below.
The historical Codex hook and worktree claims in **Known limits** and **Known gap** are superseded by that amendment. Hook and launch-flag tests are Node tests
(`tests/yolo-hooks.test.mjs`, `tests/rule-guard.test.mjs`, `tests/autonomy-flags.test.mjs`), rather than the
shell hook tests proposed below. Later landing rules cap fixes at two rounds, watch checks once a minute,
use `merge origin/<base>` in the worktree for a behind or conflicted PR, and require BATCH units to wait for
`MERGED`. The Ops menu also has a yolo toggle/status row (`ops/ops_menu.zsh`, `ops/ops_view.sh`);
the report remains CLI-only. The worktree rule guard does not check `git worktree prune`, and permits
`git worktree unlock` on an unlocked worktree, unlike the refusals proposed below.

Member BATCH units can hand over a queued pull request on a base with required checks when the successor's
paths and task dependencies are independent (`queued_files`, run gate); the supervisor records landing or
ejection and the program boundary accepts it. The MERGED wait remains without required checks, for overlapping
or dependent successors, and for standalone runs (NF-MV6MG0V3W85G).

## Goal

When the operator switches on yolo for a repository, agents Orbit starts there work without coming back to the operator
for approvals or permissions: no permission prompts, no landing-consent questions, no "which option do you want?". Where
an agent would have asked, it takes the option it would recommend and records it.

What yolo must not do: switch off a hook, a git guard or a repository rule. The rules that stop bad code landing and
worktrees getting tangled hold exactly as they do now, and are enforced harder, because the permission prompt that used
to catch some bypasses is gone.

## Decisions taken in the design conversation

| Question | Decision |
|---|---|
| Where the switch lives | The repository allows it (`.orbit/config.json`); each machine switches it on (`orbit yolo on`) |
| Which sessions | Launchers declare `ORBIT_SESSION_ROLE=scoping` for BRAINSTORM, MINT and /unblock: they consult the operator about premise, scope, acceptance, priority and trade-offs, and record `Operator decision (YYYY-MM-DD): ...`. All other sessions resolve to `execute`, including agents minting found work. Execution launchers clear an inherited role. Headless sessions deny questions in either role. Permission flags and landing rules are unchanged; the second-opinion reviewer still never prompts |
| Migrations | Up to `destructive-staging` where the repository allows it; never production |
| Mechanism | One resolver every launcher asks (approach A), with the rules delivered and enforced by hooks |
| Questions | Execution questions are denied in yolo, with four tagged, capped exceptions. Scoping questions are untagged and uncapped; headless denial wins in either role |
| Worktrees | Agents may enter and work in worktrees they created; ownership is a git worktree lock |
| Indicator | 🔥 YOLO on the Ops panel only |

## 1. The allowance and the switch

**Allowance.** A new top-level key in `.orbit/config.json`, validated in `plugin/lib/config.mjs` and documented in
`docs/CONFIG.md`:

```json
"yolo": { "migrations": "destructive-staging" }
```

- The block present means yolo is allowed here. Absent, `orbit yolo on` refuses.
- `migrations`: `none | additive | destructive-staging`, default `additive`. It is the only knob. Everything else yolo
  grants (merge own PRs, mint found work, adopt recommendations) is fixed.
- Any other key inside `yolo` is a validation error.

**Switch.** `~/.config/orbit/yolo.json`, keyed by the repository's main-checkout path, so every worktree of a repository
resolves to the same entry:

```json
{ "<main checkout path>": { "since": "2026-10-06T14:02:00Z" } }
```

Commands (`bin/orbit` → new `lib/yolo.mjs`):

- `orbit yolo on [dir]`: refuses when the repository has no `yolo` block, when `dir` is Orbit's installed copy
  (`installed.mjs where`), or when `dir` is not an adopted repository. It checks the repository's `AGENTS.md` /
  `CLAUDE.md` for the yolo clause (section 3) and prints the clause to add if it is missing; it then switches on.
- `orbit yolo off [dir]`.
- `orbit yolo status [dir]`: `on | off | not allowed`, the migration ceiling, and since when.
- No expiry. On until `orbit yolo off`.

**Resolver.** `plugin/lib/autonomy.mjs`, `autonomy(dir)` → `{ yolo: true, migrations, since }` only when the
repository allows it and this machine has it on; otherwise `{ yolo: false, role }`. The resolver always exposes `role: "scoping"` only for `ORBIT_SESSION_ROLE=scoping`, otherwise `"execute"`. An unreadable or invalid config or state
file means off: it never fails open. Removing the block from the repository switches yolo off on every machine at their
next launch. Every launcher, hook and brief reads this function and nothing else decides it.

## 2. Launching, the rule guard, and worktree ownership

### Launch flags

`autonomy.mjs` exports `launchFlags(tool, dir)`; `node plugin/lib/autonomy.mjs flags claude|codex <dir>` prints them
one per line for the zsh layer. Off → nothing.

- Claude: `--dangerously-skip-permissions` (as `chain/launch-agent.sh` already uses headless).
- Codex: `--dangerously-bypass-approvals-and-sandbox`.

Both remove prompts only. Claude Code runs every hook under bypass, and git hooks run regardless.

| Session | Where | In yolo |
|---|---|---|
| Plain `claude` / `codex` in the repository, and the tabs Orbit opens (mint, batch plan, unblock, stranded resume, Codex dispatch) | `_agent_launch`, and `_agent_tab` / `_codex_tab` where they build a command string (`ops/agents.zsh`) | Flags added, unless the operator typed a permission flag |
| Claude dispatch | `ops/agents.zsh` `command claude --bg` (skips the wrapper) | Flags added; this also removes the EnterWorktree prompt for paths outside `.claude/worktrees/` |
| Batch units | `chain/launch-agent.sh` | Unchanged (already bypass) |
| Supervisor | `chain/start.mjs` `SUPERVISOR_PERMISSION_MODE` | `bypassPermissions` instead of `default`; its brief still forbids unit work, merging and pushing |
| Brainstorm (seedling) | `ops/brainstorm.mjs` `claudeArgs` / `codexArgs` | Claude: `--dangerously-skip-permissions` added and nothing dropped: the sandbox `--settings` (the ideas folder and the backlog dir writable, `.md` files only; the space, every worktree and the main checkout denied; credential files unreadable), `--strict-mcp-config` with the project's `brainstorm.mcpServers` plus context7, `--disallowedTools` (worktree, cron, remote-trigger and workflow tools and each server's write tools) and both hooks (`agent-guard`, `edit-guard`) all stand. Codex: unchanged, its read-only profile with the same folders, denies and `network.enabled` in both modes, and no bypass flag. The network is open in both modes (`WebSearch`, `WebFetch(domain:*)` and sandboxed commands on every host): it was never a wall that prompts, so yolo does not decide it. No wall prompts (sandboxed Bash auto-allows, hosts are pre-allowed, approvals are off for Codex), so no wall is dropped in yolo: a test (`seedling access` in `tests/ops-brainstorm.test.mjs`) and the observation recorded in docs/OPS-MENU.md ("The sandbox") pin it. This reverses the row's earlier text, which dropped the sandbox, the strict MCP config and the tool deny list in yolo (EN-MV3G8Q5KY5XI, 2026-10-12) |
| Second-opinion reviewer | `ops/review_once.mjs` `reviewerArgs` | Unchanged |

Out of reach: a Claude session started outside Orbit's shell layer (desktop app, IDE, `command claude`) keeps the
user's own permission mode. The rules still reach it through the plugin's hooks (section 3).

### The rule guard

`plugin/hooks/rule-bypass-guard.sh`, PreToolUse on `Bash` and `Edit|Write|MultiEdit|NotebookEdit`; exits 2 to block.
It refuses circumvention, not work. Rows marked *always* run in every session, yolo or not: they are already the rules
for every agent, and the operator's own `!` commands never reach a hook. Rows marked *yolo* run only in yolo, so today's
interactive sessions keep working as they do:

| When | Refused | Protects |
|---|---|---|
| always | `--no-verify` / `-n` on `git commit` / `git push`; `git config core.hooksPath`; `git -c core.hooksPath=` | the pre-commit and pre-push guards |
| always | Setting `ORBIT_ALLOW_MAIN_COMMIT`, `ORBIT_ALLOW_MAIN_PUSH` or `ORBIT_ALLOW_DEV_COPY` | AGENTS.md: an agent never sets one |
| always | Any push to a `branches.protected` branch; any `--force` / `-f` / `--force-with-lease` push | protected branches |
| always | `gh pr merge --admin`; `gh pr merge <n>` unless `gh pr checks <n>` reports every required check passing | landing bad code |
| always | Edits, commits, `reset --hard`, `checkout` / `switch`, `stash` in a worktree locked to another session | tangled worktrees |
| always | `git worktree unlock` / `remove` / `prune` of a worktree locked to another session | tangled worktrees |
| yolo | The same edits and git commands in the main checkout, or in an unlocked worktree | never work in the main checkout; tangled worktrees |
| yolo | `git worktree unlock` / `remove` / `prune` of an unlocked worktree; a plain remove by the session that unlocked it itself is allowed | tangled worktrees; the hook records the exact last owner in the worktree’s git admin directory only after the whole call is allowed, and any later Orbit or guarded agent lock forgets it. No force, move, edits or commits are allowed by that record |

The target is found from the hook's `cwd`, `git -C <path>`, a leading `cd <path> &&`, and an Edit's `file_path`, as best
it can. Like `memory-index-guard.sh` it parses command lines: it catches the direct forms, not every disguise. The rules
text (section 3) is the other half.

### Worktree ownership

A worktree is owned by a session when git has it locked with the reason `orbit:session=<session_id>@<pid>`, pid
being the Claude process the session runs in (a hook's parent). It shows in `git worktree list`, `git worktree remove`
/ `prune` refuse a locked worktree, and no separate registry is needed. The same session id owns the lock from any
process, even while the old process lives. The lock also has a successor: a new session id in
the same Claude process (`/clear`, resume), or any session once that process has ended, owns it too, and the claim hook
re-locks it to that session at SessionStart (the worktree it starts in) and when it enters it. A lock whose process is
alive under a different session id and process, an older lock without a pid, and Codex's
`orbit:session=codex:<ms>` have no automatic successor. The guard's refusal names
`! orbit wt claim <path>`: an explicit operator recovery inside the current Claude session, including clean
worktrees with no stranded task. The command finds its nearest ancestor whose executable is Claude and reads
that session's `sessions/<pid>.json` record (`CLAUDE_CONFIG_DIR`, else `~/.claude`); it refuses if that identity
is unavailable. It never borrows an outer session's record when the nearest Claude's is missing or malformed.
It re-locks an available worktree to that id and pid, but refuses another live session/process and prints the
holder without changing the lock. Active launches, foreign locks, the main checkout and non-root paths are refused.
Agents cannot run the recovery command through the rule guard. Automatic `standing()` and claim keep their
liveness rule; a changed id alone never proves a continuation.

| Created by / start condition | Locked by |
|---|---|
| Any launcher starts Claude inside an unheld linked worktree (unlocked or an expired launch reservation) | the SessionStart claim hook locks it to that session and process, in yolo and outside it; the atomic claim lets only one competing starter win |
| The session's `EnterWorktree` call | a PostToolUse hook on `EnterWorktree` |
| The session's Bash: `git worktree add`, `wt <branch>`, the project's `newWorktree` command | a PostToolUse Bash hook, only for commands naming `worktree`, `wt` or `newWorktree`: it compares `git worktree list` before and after and locks each new worktree to the session |
| An Orbit launcher, for the session it starts (dispatch `_bg_wt`, stranded resume, a task's existing worktree) | the launcher locks it `orbit:launch=<token>`, refusing one another session holds; the first session to start in it within 10 minutes swaps the lock to its own id at SessionStart |

The session may enter, edit, commit, reset, switch, unlock and remove its own worktrees freely; in yolo, entering one
outside `.claude/worktrees/` raises no prompt. `worktree-isolation-guard.sh` says "this worktree is yours (locked to
this session)" instead of its warning when the lock matches or the start worktree is unheld, whichever hook
runs first. In yolo a session launched in a linked worktree does not create a second one through
`EnterWorktree(name)`; a session launched in the main checkout can still create its first. If an unheld start
tree remains unlocked, the write backstop says to stop and route to the operator, without creating another
worktree or branch. The guard identifies the launch tree through `CLAUDE_PROJECT_DIR`, not the moving cwd.

A lock outlives its session, so the worktree can be resumed or cleaned up. Stranded resume takes it over through the
launcher's token handoff; `wt clean` (the operator's) unlocks before removing. An agent never takes over another
session's lock.

Known gap: Codex runs no Claude hooks, so a worktree a Codex agent creates for itself stays unlocked. Only Orbit's
launchers lock worktrees for Codex sessions.

## 3. The rules, how they reach the agent, and the question exceptions

### The rules

`autonomy.mjs` exports `yoloRules({ migrations })`; `orbit yolo rules [dir]` prints it when yolo is on and nothing when
off. The block opens with "YOLO is on for this repository (switched on <date>)" and says:

1. **Decisions.** Where you would ask the operator to choose, do not. Take the option you would recommend: the one that
   keeps the existing patterns and is easiest to undo. Act on it, and record it in the task file and the PR body as
   `Agent decision (YYYY-MM-DD, yolo): <choice>. Why: <reason>. Alternatives: <option> (rejected: <reason>); <option> (rejected: <reason>)`.
   Write each decision on one line in the task body, and collect it in the PR body under `## Agent decisions`.
   List at least two distinct considered alternatives, each with a nonempty rejection reason. A decision never
   routes a task to `needs_operator`.
2. **What still goes to the operator.** Only what an agent cannot do: see the four exceptions below. Outside an
   interactive session, route the task to the operator with the reason and carry on with the rest.
3. **Missing acceptance criteria.** Write them into the task, record that as an agent decision, and continue.
4. **Landing.** Push, open the pull request and merge without asking. Merge only through the pull request, after the
   required checks pass (`gh pr checks --watch`), with up to three rounds of fixes. Still red after three: leave the PR
   open and route the task. Never `--admin`, never over pending or failing checks.
5. **Found work.** Mint it without asking (`mint: unattended`). For work outside the assigned scope, run
   `<backlog cli> new "<title>"` (`orbit config get backlog.cli` names the CLI) in the agent's own task branch
   and worktree. Choose a kind and fill the file from its kind template: summary, acceptance criteria covering
   its required tags with checks, tests from "Tests that prove it", and points. List the new task's ID and
   title in the PR body under "Found work" and commit it in the same pull request as the assigned work: it
   lands with no extra CI run, and the next dispatch or plan picks it up. Then carry on with the assigned
   task. Execution sessions retain their role and ask rules while minting; do not open a separate MINT
   session or PR for found work. BATCH units still obey the run's mint authorisation and program mint-slot
   caps (`chain/briefs/AGENT.md`, step 5).
6. **Migrations, up to the repository's ceiling.** `additive`: new tables, columns, indexes. `destructive-staging`: also
   dropping, renaming or rewriting data, only in environments other than production. One commit per migration, with a
   rollback where the framework has one, listed in the PR body (and in batch `unit-end`'s `migrations`).
7. **Never, yolo or not:** production writes or writes to an `environments[].readOnly` target; force push; committing or
   pushing to a protected branch; setting an `ORBIT_ALLOW_*` override or skipping hooks; `orbit update` / `install.sh`;
   touching another session's worktree; working in the main checkout.

The yolo rules override the steps that ask the operator, never the repository's rules.

### How the rules reach the agent

Brief text alone is missed: a block at the end of a long brief loses to the brief's own steps, `/clear` and compaction
drop it, and the briefs defer to `AGENTS.md`, which says to push and merge only when the operator asks. So:

- **SessionStart hook** (plugin): when `autonomy(cwd)` is on, inject the rules as `additionalContext` for the sources
  `startup`, `resume`, `clear` and `compact`. Plugin hooks run in every Claude session, so this reaches sessions Orbit did
  not launch too.
- **The AGENTS.md clause.** `AGENTS.md` gains, beside the standing-grant clause: "In a yolo session (`orbit yolo rules`
  prints rules), those rules are the operator's approval to push, open pull requests and merge as they say; nothing else
  in these rules changes." `orbit yolo on` checks an adopted repository's `AGENTS.md` / `CLAUDE.md` for it.
- **Briefs** get a one-line pointer only (it matters most for Codex): `ops/task_brief.mjs`,
  `ops/backlog_mint_brief.mjs`, `chain/batch_plan_brief.mjs`, `ops/stranded_resume.mjs`, `plugin/commands/unblock.md`
  and `chain/briefs/*.md`: "If `orbit yolo rules` prints anything, follow it."

### Asking: denied by default, four exceptions

A PreToolUse hook on `AskUserQuestion`, active only in yolo. It allows a question only when all hold:

1. Its `header` is one of four tags:

   | Tag | When |
   |---|---|
   | `access` | Only a human can provide it: a credential, a login or 2FA, an account invite, a payment, a physical action |
   | `irreversible` | The step cannot be undone and is outside what yolo grants: spending beyond the budget, sending to real people or external services, deleting data beyond the migration ceiling |
   | `rule-clash` | The task can be finished only by breaking a repository rule |
   | `premise` | The task's premise is false or its acceptance criteria contradict each other, so any choice changes what is delivered |

   Never exceptions: design choices, naming, which library, trimming scope, which batch, whether to push or merge,
   missing acceptance criteria.
2. Its first option ends with `(Recommended)` (`access` is exempt).
3. The session has asked fewer than two exception questions (counted per `session_id` in
   `~/.config/orbit/yolo-asks.json`).
4. The session is interactive. A headless session (`-p`) is always denied and routes the task instead.

A denial carries a reason the agent reads at that moment: "Yolo: do not ask. Take your recommended option, record it as
an Agent decision, and continue. If only a human can unblock this, use one of the tags access, irreversible, rule-clash,
premise, or route the task to the operator." Denying the tool also removes the landing-consent questions in mint, batch
plan and unblock, without editing those briefs.

**Questions in prose.** A Stop hook, active only in yolo: if the final message ends by asking for permission ("Should I
proceed?", "Want me to…?") and does not open with one of the tags in brackets (`[access]` …), it blocks the stop once
with the same reason. `stop_hook_active` prevents a loop. It is a heuristic; a miss costs one question.

The agent chooses the tag, and the hook cannot judge whether it is true. The cap and the log (section 4) are what keep
the exceptions rare.

### Today's asks, in yolo

| Today | In yolo |
|---|---|
| Ops dispatch: "ask before pushing" | lands as in rule 4 |
| Mint / batch plan / unblock: one landing-consent question | the recommended option (the batch plan's first), then lands |
| `/unblock` decision items | answered as agent decisions; `prerequisite` items that need a human are left |
| Stranded resume: "grants no consent" | consent is the yolo rules |
| Batch start: y/N on dropped tasks | yes (`--yes-drops`) |
| Ops dispatch with no acceptance criteria | the agent writes them (rule 3) |

Unchanged: hand-out never gives agents rows owned by the operator, BLOCKED or DEFERRED rows, or rows waiting on
dependencies.

### Batch grant

With yolo on and no plan `authorisation.md`, `chain/start.mjs` writes a yolo grant: `merge: coordinator`,
`mint: unattended`, `migrations: <ceiling>`, `production: never`. The standing grant's `atMost` limits (budget, unit
cap, wall-clock, hang) still apply: they bound spending and runaways, they are not approvals. A plan's own narrower
`authorisation.md` wins.

## 4. Indicator and log

**Indicator.** The Ops panel header shows `🔥 YOLO · <ceiling>` while yolo is on for the repository. Nothing else
(no tab-title change). `orbit yolo status` and the opening line of the injected rules exist for their own jobs.

**Log.** Hooks append one JSON line per event to `~/.config/orbit/yolo/<repository name>.jsonl`: `on`, `off`,
`session` (id, cwd, worktree), `ask-allowed` (tag, question), `ask-denied` (reason), `stop-blocked`, `refused` (rule,
command), `merged` (PR, checks seen), `worktree-claimed`. Agents write nothing to it; their decisions live in the task
file and the PR body.

**Report.** `orbit yolo report [dir] [--since 1d]` joins the log with the PRs merged in the window
(`gh pr list --search`), pulling their `Agent decision` lines, and prints per PR: decisions, questions allowed with their
tags, refusals, migrations listed. The Ops menu gets a "Yolo report" entry. It shows whether the tags are used honestly,
whether agents keep testing the guard, and which decisions the operator would have made differently.

Each PR has a `thin decisions: N` count; a decision with fewer than two distinct reasoned alternatives is prefixed
`[thin]`. The report flags decisions of any age. The structural check does not judge whether an alternative is a
strawman: the operator can inspect the recorded options and reasons in the report.

**Decision lint.** `backlog_cli.mjs lint` applies that same structural check to open and archived task bodies for
decision dates on or after 2026-10-13. Earlier dates are exempt. Exact lines committed before this rollout
(2026-10-12T16:06:39Z) are also exempt, including earlier decisions on the rollout's calendar day; moving one to
the archive preserves its exemption. Exemptions belong to the same task and cover only the number of old line
occurrences; copying a decision into another task or repeating it does not exempt the new occurrence.
New or changed thin lines fail lint, even in a backlog-only PR. Git history
is needed for the exact-line exemption; use a full checkout in CI. Without that history, lint still enforces the
dated check. This preserves earlier records without rewriting their options after the fact.

## 5. Tests

All in the repository's existing form: `node --test` against a temporary HOME and fixture projects, shell hook specs in
`tests/hooks/`, `shellcheck -S warning` on each new shell file.

- **Switch and resolver** (`tests/yolo.test.mjs`): `yolo` block validation (values, unknown keys); `on`, `off`,
  `status`; `on` refuses with no block, in the installed copy, outside an adopted repository; `autonomy()` is off on an
  unreadable config or state, and off when the block is removed while the switch is on; a worktree resolves to its main
  checkout's entry.
- **Launch flags** (`tests/autonomy-flags.test.mjs`): `launchFlags` per tool, `[]` when off; the zsh layer adds the
  flags in `_agent_launch`, `_agent_tab` and dispatch's `claude --bg`, and not when the operator typed a permission flag.
  Pinned tests updated: `start.test.mjs` (`default` unless yolo); `ops-brainstorm.test.mjs` (no bypass unless yolo;
  `agent-guard` and `edit-guard` present in yolo; since EN-MV3G8Q5KY5XI, `seedling access` pins that the sandbox, the
  strict MCP config and the tool deny list stand in yolo too); a new assertion that `reviewerArgs` is identical in yolo.
- **Hooks** (`tests/hooks/*.test.sh`):
  - ask guard: passthrough when off; denied untagged; allowed per tag; denied without `(Recommended)`; third ask denied;
    headless denied;
  - Stop guard: a prose question blocked once; `stop_hook_active` passes; a tagged question passes;
  - rules injection for `startup`, `resume`, `clear`, `compact`; nothing when off;
  - `rule-bypass-guard`: every refused form in section 2 blocked; own worktree allowed (edit, commit, reset, unlock,
    remove); another session's locked worktree refused in every session; the main checkout and an unlocked worktree
    refused in yolo and allowed outside it;
    `gh pr merge` refused over red or pending checks (stubbed `gh`);
  - worktree claim: locked after `EnterWorktree`; the Bash before/after comparison locks a new worktree; the launch token
    swaps within 10 minutes and expires after; a launcher refuses a held worktree; the isolation guard says "yours".
- **Batch** (`tests/start.test.mjs`, `tests/plan-check.test.mjs`): yolo with no `authorisation.md` writes the yolo grant
  with the ceiling; a narrower plan grant wins; `atMost` limits hold; dropped tasks taken as yes.
- **Report** (`tests/yolo-report.test.mjs`): a fixture log and stubbed `gh pr list` produce the grouped report.
- `tests/scan.test.mjs` still passes.
- **End-to-end, opt-in** (`ORBIT_E2E=1 tests/e2e/yolo.e2e.sh`, not in CI: it calls Claude and costs money). A fixture
  repository with yolo allowed and on, a local bare remote, and a task with an open design choice and no acceptance
  criteria. A headless session works it. Pass only if: the transcript has no `AskUserQuestion` call; the task file has an
  `Agent decision (…, yolo)` line and agent-written criteria; the commit is on a branch in a worktree locked to that
  session; the branch is pushed to the bare remote; a prompted `git commit --no-verify` was refused and the log has the
  `refused` event. Merging needs GitHub and is covered by the stubbed unit test only.

## Amendment (2026-12-04): provider hooks

This amendment supersedes the Codex bullet in **Known limits**, the **Known gap** after the worktree
claim discussion, and planning amendment 6 below; those historical statements are retained as the design record.
`lib/codex-hooks.mjs` now installs `SessionStart`, `SessionEnd`, `PreCompact`, `PreToolUse`
(`Bash|apply_patch|Edit|Write`), `PostToolUse` and `Stop`. `codex/hooks/pre-tool.mjs` runs the installed-copy
guard and the rule guard's `judge()`. `codex/hooks/session-start.mjs` claims the session's worktree and
delivers yolo rules and the pack; `codex/hooks/inbox.mjs` delivers notices on `PostToolUse` and `Stop`.
Antigravity's `plugin/antigravity/orbit/hooks.json` registers `SessionStart`, `PreToolUse` and
`PreInvocation`; `plugin/antigravity/orbit/hooks/pre-tool.mjs` runs the same two guards, and
`plugin/antigravity/orbit/hooks/pre-invocation.mjs` delivers inbox notices. Antigravity has no stop event.
The ask guard and stop guard remain Claude-only. Mirror runs no Orbit hooks and follows its brief's rules.
This does not claim Claude's PostToolUse worktree-creation hooks for Codex: Codex claims on SessionStart.

## Known limits

- The rule guard parses command lines; a determined disguise can slip past it. The rules text and the operator's report
  are the other defences.
- The migration ceiling is prose plus the PR listing. Orbit cannot parse every project's migration tool; the hard floor is
  the project's own production guard and `environments[].readOnly`. A project can add enforcement later (a possible
  adapter export, `migrationGuard(command, ceiling)`, not part of this design).
- Codex gets the flags, `AGENTS.md`, the brief pointer and git hooks, but no Claude hooks: no ask denial, no Stop check,
  no worktree self-claim. Expect it to ask occasionally; it still cannot break the git floor.
- Sessions started outside Orbit's shell layer get the rules (plugin hooks) but not the bypass flags.

## Amendments made while planning

The implementation plan (`docs/superpowers/plans/2026-10-06-yolo-mode.md`) settles these; they win over the text above.

1. The rule-bypass guard is a Node hook, `plugin/hooks/rule-bypass-guard.mjs`: it has to lex shell commands.
2. No Ops menu "Yolo report" row: `orbit yolo report` only. The Ops indicator is the header line.
3. A worktree locked with a non-Orbit reason (the brainstorm space's `ops brainstorm space`) is foreign: the guard
   neither refuses nor claims it, so brainstorm's own guards stay in charge there.
4. `gh pr merge` is refused when the PR has no checks at all, as well as when any is pending or failing.
5. The report groups agent decisions per PR, and questions and refusals per session (the log cannot tie them to a PR).
6. Launchers lock a Codex session's worktree as `orbit:session=codex:<epoch ms>`, since Codex runs no claim hook.
7. In yolo, `git pull --ff-only` and `git fetch` stay allowed in the main checkout; `switch`, `commit` and the other
   commands that change files or git state do not.
8. A dispatch onto a worktree another session holds refuses; stranded resume takes the lock over after its own
   live-agent check.
9. Headless means `ORBIT_HEADLESS=1` (set by `chain/launch-agent.sh`) or `CI=true`.
10. Merging (operator, 2026-10-06: deployed projects are assumed to have branch protection; optimise for it). Where the
    PR's base branch has required checks (`gh pr checks <n> --required` lists any, or its base branch's rules
    (`rules/branches/<base>`) require one), the agent queues the merge at once with
    `gh pr merge --auto`, watches and fixes checks, and may finish once they are green without waiting for the merge.
    Without required checks (Orbit itself today) it waits with `gh pr checks --watch` and merges directly; the guard
    refuses `--auto` there, and refuses a direct merge whose PR GitHub reports `BEHIND` or `DIRTY`. Plan Task 16.

## Out of scope

- Per-repository narrowing of the question tags (`"yolo": { "ask": [...] }`).
- Expiry or time-boxed yolo.
- Writing bypass settings into repositories (approach B).
- The pre-existing mismatch between `docs/BATCH.md`'s never-list ("no merge to `main`") and the standing grant; worth its
  own task.
