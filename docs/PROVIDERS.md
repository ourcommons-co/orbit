# Providers: Claude Code and Codex

[Documentation index](README.md)

Orbit launches two agent CLIs for every flow, Claude Code (`claude`) and Codex (`codex`), and two more for worker
seats only. Reflection's Mirror (`mirror`) runs a backlog task dispatched to Beam (Mirror) and its resume, a headless
dispatch, and a BATCH unit ([Mirror native adapter](#mirror-native-adapter) below). Google's Antigravity CLI (`agy`)
runs a Gemini 4 profile in a headless dispatch or a BATCH unit ([Antigravity adapter](#antigravity-adapter) below). This page holds the facts about them that Orbit relies on, side by side,
each with the version it was checked against. It does not copy the vendors' documentation: for anything else, start
from the live indexes.

| Provider | Checked against | Live documentation index |
|---|---|---|
| Claude Code | `2.1.306 (Claude Code)`, 2026-10-21 | https://code.claude.com/docs/llms.txt |
| Codex | `codex-cli 0.163.0`, 2026-10-21 | https://learn.chatgpt.com/docs/llms.txt |
| Mirror | `mirror 0.1.1`, 2026-10-30 | https://github.com/reflection-oss/mirror/blob/main/mirror-cli/README.md |
| Antigravity | `agy 1.5.24` (observed in live runs), 2026-12-05 | https://antigravity.google/docs/cli/headless/ |

A row checked against an older version says so; recheck it after an upgrade. The launch table was
reconciled by hand on 2026-12-04. Recheck each row against its source file before relying on it, and move
the line number when the launch moves. `tests/operator-docs.test.mjs` checks structural links, CLI and
config references; it does not verify these launch rows.

How a provider is chosen lives with the flow that chooses it: dispatch in
[BACKLOG](OPS-MENU.md#backlog-the-backlog-in-six-lenses), units in [Unit providers](BATCH.md#unit-providers),
retired program lanes ([PROGRAM.md](PROGRAM.md)), reviewers in
[SOCRATES.md](SOCRATES.md) and investigations in [EINSTEIN.md](EINSTEIN.md).

## Launch sites

| Site | Flow | Provider | Flags Orbit passes | Checked against |
|---|---|---|---|---|
| `lib/router/managed-child.mjs:135` | `orbit router child run` under a routed parent | both | Codex `exec` `--json` `-s` with the removal contract and dedicated home. Qualified writers edit an isolated checkout. Claude uses `-p` `--allowedTools` `--disallowedTools` for read-only work. | Claude Code 2.1.311, codex-cli 0.171.0 (CLI flags). Writer isolation and lease exercised with scratch fixtures. |
| `chain/launch-agent.sh:248` | BATCH unit | Claude Code | `-p` `--session-id` `--model` `--dangerously-skip-permissions` `--max-budget-usd`; routed (router.mode, docs/ROUTER.md "Launch sites"): the adapter's model replaces the plan's, and its effort and guard settings follow the budget | Claude Code 2.1.306 |
| `chain/codex-agent.mjs:47` | BATCH unit | Codex | `exec` `--json` `-s` `danger-full-access` `approval_policy="never"` `--model` `model_reasoning_effort` `model_provider` (only when the plan names `engine.model_provider`; docs/BATCH.md, "The open-weight door"); routed: the adapter's model, effort and removal contract replace the model and effort words | codex-cli 0.163.0 |
| `ops/agents.zsh:3443` | Interactive `claude`, `codex` and `agy` (`_agent_launch`) | both | The operator's words, after yolo's (none when the words already choose a permission mode, a named permission profile included, or `ORBIT_INTERACTIVE_NO_YOLO` is set); routed (router.mode, from ORBIT_ROUTER_DECISION): the adapter's words first, unless the operator passed `-m` or `--model` | Claude Code 2.1.309, codex-cli 0.166.0 |
| `chain/start.mjs:228` | BATCH supervisor (a terminal tab) | Claude Code | `--model` `--permission-mode` | Claude Code 2.1.307 |
| `chain/transports/run-dir.mjs:75` | `program ask` (a forked question turn) | Claude Code | `--resume` `--fork-session` `--session-id` `--output-format` `--max-budget-usd` `--tools` `--strict-mcp-config` `--mcp-config` `--disable-slash-commands` | Claude Code 2.1.306 |
| `ops/brainstorm.mjs:344` | SEEDLING (brainstorm) | Claude Code | `--model` `--no-chrome` `--resume` `--session-id` `--dangerously-skip-permissions` (only in yolo) `--settings` `--strict-mcp-config` `--mcp-config` `--disallowedTools` | Claude Code 2.1.306 |
| `ops/pm.mjs:90` | PM front door (`orbit pm`) | Claude, Codex, Antigravity | Interactive no-yolo (`ORBIT_INTERACTIVE_NO_YOLO=1`, `ORBIT_SESSION_ROLE=pm`): Claude `--settings` (read-only + web/browser allowlist, secret-read deny); Codex `approval_policy="on-request"`; Antigravity interactive `request-review`, with `AGY_CLI_DISABLE_AUTO_UPDATE=true` unless the caller set it; shared `plugin/lib/pm-guard.mjs` PreToolUse guard across all three | Claude Code 2.1.306, codex-cli 0.171.0, agy 1.5.20 |
| `ops/brainstorm.mjs:442` | SEEDLING (brainstorm) | Codex | `default_permissions` `:read-only` `network.enabled=true` `approval_policy="never"` `model_reasoning_effort="high"` `shell_environment_policy.set.TMPDIR` `shell_environment_policy.set.TMPPREFIX` `shell_environment_policy.exclude` `tool_timeout_sec` `env_vars` `--disable` `CODEX_CONTRACT`; before the tab and again after routing, `debug prompt-input` (the policy check, which reads the permissions block's wording and refuses if it changes, and refuses sub-agent tools in its tool list); saved Codex resumes refuse because this diagnostic cannot inspect them | codex-cli 0.171.0 |
| `ops/einstein.mjs:87` | EINSTEIN (on top of the seedling words) | Claude Code | `-p` `--output-format` `--permission-mode` `dontAsk` `--max-budget-usd` | Claude Code 2.1.306 |
| `ops/einstein.mjs:92` | EINSTEIN (on top of the seedling words) | Codex | `exec` `--json` `-C`; the seedling's `shell_environment_policy.set.TMPDIR` and `TMPPREFIX` for the run's own temporary folder, and before the run its `debug prompt-input` policy check (`codexPreflight`, shared with the seedling) | codex-cli 0.163.0 |
| `ops/brainstorm.mjs:364` | Aristotle restricted profile (host adds print/JSON framing in ops/aristotle.mjs) | Claude Code | `--restricted` `--permission-mode` `dontAsk` `--permission-prompts` `none` `--session-id` `--strict-mcp-config` | Claude Code 2.1.310; recorded qualification in docs/ARISTOTLE-SESSION.md, not a new live check |
| `ops/brainstorm.mjs:372` | Aristotle restricted profile (fresh exec turn per host reply) | Codex | `exec` `--ignore-user-config` `--ignore-rules` `--skip-git-repo-check` `approval_policy="never"` `agents.enabled=false` `project_doc_max_bytes=0` | codex-cli 0.163.0; recorded qualification in docs/ARISTOTLE-SESSION.md, not a new live check |
| `ops/socrates.mjs:115` | Socrates critique | Claude Code | `-p` `--output-format` `--model` `--setting-sources` `--strict-mcp-config` `--no-session-persistence` `--no-chrome` `--tools` `Read,Grep,Glob`; `--json-schema`, `--plugin-dir`, `--settings`, `--allowedTools` and `--disallowedTools` only when schema/profile/server options require them | Claude Code 2.1.306 |
| `ops/socrates.mjs:110` | Socrates critique | Codex | `exec` `--json` `--ephemeral` `--skip-git-repo-check` `-C` `-m` `--output-schema`; `default_permissions="orbit_review"` extending `:read-only`, its one writable path the turn's private temporary folder (`orbit-socrates-*`, named by `shell_environment_policy.set.TMPDIR` and `TMPPREFIX`), `--deny-credentials` adding the credential files as deny entries, never `-s`, which would replace the profile; before the turn, the shared `debug prompt-input` policy check (`codexPreflight`, network off, under the Router's words too) | codex-cli 0.174.0 (live, 2026-12-05, BF-MW3FI0Z4GTSO) |
| `ops/socrates.mjs:219` | Socrates critique | Antigravity | `/usr/bin/sandbox-exec` `-p` (the review wall) around `agy` `-p` `--output-format` `stream-json` `--model` `gemini-4-carbon-high` `--effort` `high` `--dangerously-skip-permissions` `--print-timeout` `20m` (`REVIEW_MODE`, `reviewLaunchPlan` in lib/antigravity-adapter.mjs), in a scratch copy of the checkout under the dedicated `google-sub` or `google` worker home; no push token, `gh` or git identity | agy 1.5.24 (live, 2026-12-05, T-MX8FD4XGYYB6) |
| `ops/agents.zsh:2620` | Dispatch from BACKLOG or `task` | Claude Code | `--bg` `-n` | Claude Code 2.1.306 |
| `lib/mirror-adapter.mjs:407` | Dispatch from BACKLOG or `task mirror-tab`: Reflection by default (`REFLECTION_API_KEY`), the first turn, through `ops/mirror_dispatch.mjs run` | Mirror | `--no-update` `--api` `reflection` (dispatch default) or `openrouter` (explicit selection) `--model` `--approval-mode` `exec` `-` | mirror 0.1.1 |
| `chain/antigravity-agent.mjs:44` | BATCH unit, one Google Gemini turn on the handover through the shared adapter | Antigravity | `agy -p` with the plan's elapsed-time cap as `--print-timeout` | agy 1.5.24 |
| `chain/mirror-agent.mjs:60` | BATCH unit: Reflection (`REFLECTION_API_KEY`) or OpenRouter as selected by the plan, one unattended turn on the handover through the adapter (docs/BATCH.md, "Mirror workers") | Mirror | `--no-update` `--api` `--model` `--approval-mode` `auto` `--reasoning-effort` `exec` `-` | mirror 0.1.1 |
| `ops/dispatch_headless.mjs:653` | Headless dispatch (`orbit dispatch --headless --provider mirror`): Reflection by default (`REFLECTION_API_KEY`), one unattended turn on the brief through the adapter | Mirror | `--no-update` `--api` `reflection` `--model` `--approval-mode` `exec` `-` | mirror 0.1.1 |
| `lib/mirror-adapter.mjs:715` | The dispatch's interactive view, and NOT LANDED or WORKTREES resume (`ops/mirror_dispatch.mjs run --resume`) | Mirror | `--no-update` `--api` `reflection` or `openrouter` (recorded host) `--model` `--conversation-id` | mirror 0.1.1 |
| `ops/dispatch_headless.mjs:169` | Headless dispatch (`orbit dispatch --headless`) | Claude Code | `-p` `--output-format` `stream-json` `--verbose` `--session-id` | Claude Code 2.1.306 |
| `ops/dispatch_headless.mjs:174` | Headless dispatch (`orbit dispatch --headless`) | Codex | `exec` `--json` `--output-last-message` | codex-cli 0.163.0 |
| `ops/stranded_resume.mjs:216` | NOT LANDED resume | both | `--resume` `resume` | Claude Code 2.1.306, codex-cli 0.163.0 |
| `ops/agents.zsh:2918` | NOT LANDED / WORKTREES interactive Gemini resume (`_gemini_resume`), under the dedicated worker home, omitting `--dangerously-skip-permissions` | Antigravity | `--resume` | agy 1.5.24 |
| `plugin/lib/autonomy.mjs:16` | Yolo's flags for interactive launches | both | `--dangerously-skip-permissions` `--dangerously-bypass-approvals-and-sandbox` | Claude Code 2.1.306, codex-cli 0.163.0 |
| `plugin/lib/autonomy.mjs:16` | Yolo's flag for the unattended first turn of a Beam (Mirror) dispatch; never passed to the interactive view, which would save it as the operator's default | Mirror | `--approval-mode` `auto` | mirror 0.1.1 |
| `lib/antigravity-adapter.mjs:264` | Headless dispatch (`orbit dispatch --headless --provider antigravity --profile <id>`): one unattended turn of a pinned Gemini 4 profile on `GEMINI_API_KEY` (`google`) or subscription login (`google-sub`), under the dedicated worker home, through `monitorAntigravity` in ops/dispatch_headless.mjs | Antigravity | `-p` `--output-format` `stream-json` `--model` `--effort` `--dangerously-skip-permissions` `--print-timeout` (only when given) | agy 1.5.24 |
| `plugin/lib/autonomy.mjs:16` | Yolo's flag for an Antigravity dispatch: the pinned dispatch refuses before the worktree where yolo is off. The worker's HOME is the worker home, so `launchPlan` copies the checkout's entry of the operator's yolo switch into the worker home's (`carryYoloSwitch`, BF-MX9ZWRZ4EOAB) and the worker's hooks and `orbit yolo rules` see yolo on | Antigravity | `--dangerously-skip-permissions` | agy 1.5.24 |
| `ops/agents.zsh:3340` | The `claude`, `codex` and `agy` shell wrappers: an operator's own permission flag suppresses yolo's, and so does a named Codex permission profile, since yolo's flag would replace it | both | `--dangerously-skip-permissions` `--allow-dangerously-skip-permissions` `--permission-mode` `--mode` `--sandbox` `-s` `--ask-for-approval` `-a` `--full-auto` `--yolo` `--dangerously-bypass-approvals-and-sandbox` `-c default_permissions=…` (a named profile, as every seedling and Einstein launch sets) | Claude Code 2.1.306, codex-cli 0.163.0 |
| `ops/pm_mint.mjs:151` | Scoped PM mint worker | Claude Code | `-p` `--output-format` `json` `--permission-mode` `dontAsk` `--tools` `Read,Glob,Grep,Write` `--setting-sources` (empty) `--settings` (job-directory write confinement and Write hook) `--strict-mcp-config` `--disable-slash-commands` `--max-budget-usd` `--no-session-persistence` `--no-chrome` | Source audit, 2026-12-04 |
| `ops/pm_mint.mjs:167` | Scoped PM mint worker | Codex | `--no-daemon` `exec` `--json` `--ephemeral` `-C` (job directory) `--skip-git-repo-check` `--ignore-user-config` `--ignore-rules`; `orbit_mint` permission profile extends `:read-only` with project-root writes, `approval_policy="never"`, empty MCP servers, feature disables and `CODEX_CONTRACT` | Source audit, 2026-12-04 |
| `ops/pm_mint.mjs:180` | Scoped PM mint worker | Antigravity | `-p` `--output-format` `stream-json` `--dangerously-skip-permissions` unconditionally, whether yolo is on or off; `--model` only when a profile is given | Source audit, 2026-12-04 |
| `ops/refresh_propose.mjs:589` | REFRESH advisory drafter (`claudeDrafter`) | Claude Code | `-p` `--output-format` `json` `--json-schema` `--model`; isolation: temporary cwd, `--setting-sources` (empty), `--strict-mcp-config` `--mcp-config` (empty servers), `--no-session-persistence` `--no-chrome` `--tools` (empty); prompt on stdin | Source audit, 2026-12-04 |

A Codex dispatch passes no flags of its own: `task codex` pretypes `codex <brief>` at the current prompt
for the operator to submit; `task codex-tab` runs it in the new tab through `AGENT_RUN`
(`ops/agents.zsh::_task_pick`). The wrapper adds yolo's flag. Outside yolo the BATCH
supervisor passes `--permission-mode manual` (`SUPERVISOR_PERMISSION_MODE` in chain/start.mjs), the ask-before-acting
mode under the name `claude --help` lists (Claude Code 2.1.307: acceptEdits, auto, bypassPermissions, manual,
dontAsk, plan). Its config value is still `default`, which the permission-modes page uses in settings and hooks,
but the help no longer lists `default` as a `--permission-mode` choice; in yolo the supervisor passes
`bypassPermissions`.

## Routing and caller coverage

The flags table above identifies argv constructors and shared permission helpers. Callers can share
those constructors while placing work differently. The source audit at
`7376b532005b292321191aa8bfc310febbae5dd7` adds this routing crosswalk; the
[launch study](research/launch-destinations-and-navigation.md#launch-inventory) records workspace,
identity, root/helper ownership, discovery and recovery for each family.

| Callers | Provider/mode | Route and source |
|---|---|---|
| BACKLOG/task fresh or continue | Claude background; Codex interactive; Mirror exec then interactive | `ops/agents.zsh::_task_pick`: WORKTREES joins Claude Agent View rows by cwd and opens `claude attach <id>`. Codex and Mirror tab rows focus their recorded terminal. Codex daemon rows open `codex agents`. |
| WORKTREES / NOT LANDED resume or fresh | Claude/Codex resume; Mirror adapter resume | `ops/agents.zsh::_wt_view_action/_wt_resume`, `ops/stranded_resume.mjs`, `ops/mirror_dispatch.mjs`; new native tab after holder checks. |
| Operator shell wrappers | Claude/Codex interactive or explicit background | `ops/agents.zsh::_agent_launch`; existing shell and caller cwd, with reservation/permission rules. Direct provider invocation is not universal Orbit routing. |
| MINT, UNBLOCK, program planning | Claude interactive | `_wt_mint`, `_backlog_unblock`, `_wt_program_plan` in `ops/agents.zsh`, `ops/backlog.zsh`; `_agent_tab`. |
| SEEDLING new/reopen, Einstein qualification | Claude/Codex scoped interactive | `ops/brainstorm.mjs::launch`, shell `_wt_brainstorm` and `ops/einstein.zsh::_ops_einstein_qualify`; shared read-only snapshot, separate writable artifacts, `_agent_tab`. |
| Einstein manual/scheduled and Socrates review/eval | Claude/Codex bounded print/exec; a Socrates review also by Antigravity inside its wall | `ops/einstein.mjs::agentTurn`, `ops/socrates.mjs::reviewTurn`; caller/run outputs. Einstein's manual runner can itself have a tab (`ops/einstein.zsh`). |
| Aristotle chat/quiz/brake and qualification | Claude/Codex fresh restricted turns | `ops/aristotle.mjs::planSession/runAristotle`, `ops/aristotle_session.mjs::launchSession/probeSession`, `ops/brainstorm.mjs::aristotleProfile`; host in current shell or Ops tab, provider turns in neutral cwd. |
| Headless dispatch | Claude/Codex/Mirror unattended | `_task_headless` → `ops/dispatch_headless.mjs`; WORKTREES lists the detached run, its state and last activity. Enter shows its dispatch status. |
| Persistent deck roles | Ops, Claude Agent View and WORKTREES viewers | `ops/agent-deck.applescript::recoverDeck/createRole`; validated project role identities. The WORKTREES role is not itself a Codex task. |
| Provider subagents, host daemons, timers, map/audio workers | Helpers/infrastructure | `ops/agent_holds.mjs` distinguishes roots/helpers/infrastructure. Provider children inherit provider scope; grouping is not worktree ownership. |

The two native task-tab openers still use `new tab in front window`: `_agent_tab` in `ops/agents.zsh` and
`ghosttyTab` in `chain/start.mjs`. Deck recovery already
targets validated role identities. The study proposes routing improvements; none are shipped by this
documentation change. Adopter-supplied commands and manual provider launches can have their own routes.

## Side by side

| Fact | Claude Code | Codex | Checked against |
|---|---|---|---|
| Project instructions | Reads `CLAUDE.md`; Orbit's imports `AGENTS.md` with `@AGENTS.md`. An `AGENTS.md` alone is read only when no `CLAUDE.md` is in the working directory or above it | Reads `AGENTS.override.md` or else `AGENTS.md` in each directory from the git root down to the working directory, after the one in `CODEX_HOME`; the total is capped by `project_doc_max_bytes` (32 KiB by default) | Claude Code memory docs and Codex AGENTS.md docs, 2026-10-21 |
| Skills | From plugins and `.claude/skills`. Orbit's plugin (`orbit@orbit`) exposes its shipped skills directly. `install.sh` (`shared-skills`, `lib/personal-sync.mjs`) and `orbit update` symlink extra user skills from `~/.agents/skills/` into `~/.claude/skills/` (preserving existing local directories) | From `.agents/skills` in the working directory, its parent inside a repository and the repository root, and `~/.agents/skills`. `install.sh` discovers every `plugin/skills/*/SKILL.md` and links its directory under `~/.agents/skills/`, including `orbit-mint` and `orbit-pm`. Run `install.sh --check` to preview links and see any local conflicts. Antigravity registers `~/.agents/skills` in `~/.gemini/config/skills.json` when installed. Project-level skills override global ones in every provider | Codex build-skills docs, 2026-10-21; Antigravity customizations |
| Personal rules | Optional `~/.config/orbit/PERSONAL.md` synced into `~/.claude/CLAUDE.md` between `orbit-personal` markers (`lib/personal-sync.mjs`; `ORBIT_PERSONAL_SYNC=off` opts out). Project `CLAUDE.md`/`AGENTS.md` override global rules | Same `~/.config/orbit/PERSONAL.md` synced into `~/.codex/AGENTS.md` (separate from `codex-agents` markers; `AGENTS.override.md` is reported manual) and into `~/.gemini/config/rules/AGENTS.md` when Antigravity is installed | 2026-11-30 |
| Plugin commands | `/handoff` and `/unblock` from `plugin/commands/` | None. Codex has plugins (`codex plugin`), but Orbit ships none | codex-cli 0.163.0 |
| Hooks | `plugin/hooks/hooks.json` runs Orbit's guards in every session (see the next section) | `install.sh` (step `codex-hooks`) and `orbit update` install Orbit's user hooks (`codex/hooks/{session-start,session-end,pre-compact,pre-tool,inbox,stop-guard}.mjs`) into `~/.codex/hooks.json` and existing routed Codex worker homes (`~/.orbit/router/workers/openai` plus any custom `router.workerHome`, also prepared by `orbit router provider-home --provider openai`; a `workers/deepseek` home left from before DeepSeek's retirement is neither written nor deleted, [ROUTER.md](ROUTER.md#practical-unattended-routing)) and persist their trust hashes in `config.toml` via `codex app-server`, preserving any non-Orbit hooks (`lib/codex-hooks.mjs`). `install.sh` also sets up `notify` (`~/.codex/orbit-notify.sh`), the skill link above and the operations block below | codex-cli 0.171.0 (observed live: `SessionStart`, `SessionEnd` 3s, `PreCompact`, `PreToolUse` on `Bash` & `apply_patch`, `PostToolUse`, `Stop`) |
| Yolo rules | `plugin/hooks/yolo-session.mjs` adds the rules `orbit yolo rules` prints at session start | `codex/hooks/session-start.mjs` injects `orbit yolo rules` at `SessionStart`, alongside the brief's pointer | codex-cli 0.171.0 |
| Operations list | `plugin/hooks/operations-list.mjs` adds the list from `plugin/lib/operations.mjs` at session start, in a repository with `.orbit/config.json` | `install.sh` (step `codex-agents`) and `orbit update` write the same list into `~/.codex/AGENTS.md` as an Orbit-managed block between Orbit's markers (`lib/codex-agents.mjs`), headed "in a repository with `.orbit/config.json`"; the operator's own text in that file is kept byte for byte, and an `AGENTS.override.md` is reported manual, since Codex would ignore `AGENTS.md` | Codex AGENTS.md docs, 2026-10-21; `tests/operations-list.test.mjs`, `tests/install.test.mjs` |
| Delegation guidance | `plugin/hooks/operations-list.mjs` closes the operations list with the one delegation text (`plugin/lib/delegation-guidance.mjs`) and the claude row's child route (`chain/harnesses.mjs` `guidance: session-hook`): the Agent tool, or `orbit router child` for a Router parent; list and text share `BYTE_BUDGET` | The same text in the `codex-agents` block of `~/.codex/AGENTS.md` (`agents-block`), routed to Codex's own sub-agents where its tools offer them; a routed launch, whose worker home has no block, is told in its brief that no child route exists (or a parent, `orbit router child`). Mirror (`brief`): no plugin parity, so the dispatch brief carries it (`ops/dispatch_headless.mjs`, `ops/mirror_dispatch.mjs prepare`), with no child route: Mirror 0.1.1 has a built-in `subagent` tool, but Orbit has not qualified it (`lib/mirror-adapter.mjs` `CAPABILITIES.subagent`). Antigravity: `brief` too, no route. `ORBIT_DELEGATION_GUIDANCE=off` opts out everywhere | mirror 0.1.1, 2026-12-04; `tests/delegation-guidance.test.mjs` |
| Asking the operator | AskUserQuestion; in yolo `plugin/hooks/ask-guard.mjs` holds it to the tags and cap | Asks in prose; `request_user_input` only in Plan mode. A trusted Stop hook can send exec back once with block/reason; the next Stop carries `stop_hook_active` ([probe](research/codex-stop-hook-send-back.md)). For qualified CLI exec/TUI rollout sources, the single managed `codex/hooks/stop-guard.mjs` composes a once-only YOLO question correction with inbox notices; see [qualification](research/codex-stop-guard-qualification.md). Turn YOLO off with `orbit yolo off` to opt out of question correction. A headless run of either cannot ask | codex-cli 0.173.0 (live exec probe) |
| Budget cap | `--max-budget-usd` on every headless launch | No dollar, turn or time flag in `codex exec --help`. Orbit kills the process group at a time cap instead: `limits.agent_minutes` for units, `einstein.agentMinutes` for Einstein. Mirror: the same time cap for units; its dollars are capped at the selected hosted provider, unknown to Orbit (`metered-dollars`) | codex-cli 0.163.0, mirror 0.1.1 |
| Cost | `total_cost_usd` from the CLI's JSON result | Tokens only; `cost_usd` is always `null`, never priced as Claude tokens | Claude Code 2.1.306, codex-cli 0.160.1 |
| Router model ids | `claude-opus-5-5[1m]`, `claude-fable-5-1[1m]` and `claude-sonnet-5-5[1m]` (Claude Sonnet 5.5 at its 1M window: `claude -p --model 'claude-sonnet-5-5[1m]'` answered as `claude-sonnet-5-5` with a 1,000,000-token context), each a model row in chain/harnesses.mjs and a profile in lib/router/profiles.mjs | `gpt-6.1-sol`, `gpt-6-astra` and `gpt-6.2-astra` on Codex's own OpenAI account (`codex exec -m gpt-6.2-astra` answered; an id the account does not serve is refused as not supported with a ChatGPT account) | Claude Code 2.1.330, codex-cli 0.172.0, 2026-12-02 (EN-MX4KRPJM16HU) |
| Session identity | Orbit chooses it: `--session-id <uuid>` | Codex assigns it: the `thread.started` JSONL event's `thread_id`, which Orbit then publishes ([Unit providers](BATCH.md#unit-providers)) | codex-cli 0.160.1 |
| Resume | `claude --resume <id>` | `codex resume <id>` | Claude Code 2.1.306, codex-cli 0.163.0 |
| Unit and dispatch sandbox | None: `--dangerously-skip-permissions` for units; dispatch runs under `~/.claude/settings.json` (Orbit merges `defaultMode: auto`) plus yolo's flag | Units: `-s danger-full-access` with `approval_policy="never"`. Dispatch runs under `~/.codex/config.toml`, which a fresh install writes with `danger-full-access` and `approval_policy = "on-request"` | Claude Code 2.1.306, codex-cli 0.163.0 |
| Routed child delegation | `lib/router/launch.mjs` adds the fail-closed delegation guard (`lib/router/delegation-guard.mjs`) as a per-launch PreToolUse hook and caps depth at 2; a skill loads only when every file that could answer its name is readable and does not fork (docs/ROUTER.md, "Launch adapters", "Skills in a routed launch") | Every routed launch passes `-c agents.enabled=false`, `features.multi_agent=false`, `features.multi_agent_v2=false` and `agents.max_threads=1`; a writable worker runs under a dedicated `CODEX_HOME` | Claude Code 2.1.309, codex-cli 0.166.0 |
| Codex project trust | Not applicable | In 0.171.0, writable `codex exec` launches (`workspace-write`, `danger-full-access` and yolo’s bypass) persisted no project trust under `$CODEX_HOME`. A missing entry stayed absent and an explicit `untrusted` entry survived, with or without `--ignore-user-config`. In 0.166.0 these launches wrote `trust_level = "trusted"` in `$CODEX_HOME/config.toml`, even over `untrusted`. BATCH and headless dispatch keep the guard in `lib/codex-trust.mjs` for that behaviour. It restores the launch directory’s table on exit only if it changed. Interactive launches use Codex’s own trust handling. [Probe matrix](research/model-routing-probes.md#codex-project-trust--2026-11-27) | codex-cli 0.171.0, 0.166.0 |
| Read-only sandbox (SEEDLING, Einstein, Socrates) | Claude Code's sandbox through `--settings`, with deny rules and `--disallowedTools` | A permission profile extending `:read-only` (or `-s` `read-only` for a plain Socrates turn), approvals off. Detail and the observed `.md` wall: [SEEDLING](OPS-MENU.md#seedling-brainstorm-a-read-only-sandbox-for-idea-sessions) | Claude Code 2.1.296, codex-cli 0.160.1 |
| MCP servers | `--strict-mcp-config` with an explicit `--mcp-config` | Reads its config; Orbit switches off every unexpected server with `-c` words, then checks `codex mcp list --json` and refuses a launch that would start one | codex-cli 0.160.1 |
| Structured output | `--json-schema <schema>`, read from `structured_output` | `--output-schema <file>` | Claude Code 2.1.306, codex-cli 0.163.0 |
| Worktree hold | The worktree-claim hook locks the worktree to `orbit:session=<id>@<pid>` and `SessionEnd` releases it | The shell reserves it as `orbit:session=codex:<ms>` before launch (`plugin/lib/worktree-owner.mjs`; under `--provider auto`, where the harness is not yet known, as the launch reservation `orbit:launch=<ms>` every harness's claim takes: docs/ROUTER.md, "Launch sites"), `codex/hooks/session-start.mjs` claims unlocked, launch-reserved or `codex:<ms>` worktrees at `SessionStart`, `codex/hooks/session-end.mjs` releases its lock on `SessionEnd` (3s timeout), and `ops/agent_holds.mjs` finds the live process by its open rollouts | codex-cli 0.171.0 |
| Knowledge pack ([PACKS.md](PACKS.md#delivery)) | `pack_delivery: hook`: SessionStart injects its Pinned rules; PreCompact writes the checkpoint | `pack_delivery: hook`: `codex/hooks/session-start.mjs` and `codex/hooks/pre-compact.mjs` inject `.orbit/pack.md` and write `.orbit/checkpoint.md` (with prose fallback in `~/.codex/AGENTS.md`). Antigravity: `pack_delivery: hook` via `plugin/antigravity/orbit/hooks/session-start.mjs`. Mirror: `prepend` | Claude Code 2.1.308, codex-cli 0.171.0, agy 1.5.20 ([research/durable-plan.md](research/durable-plan.md)) |
| Run inbox notices ([DRAIN.md](DRAIN.md#the-run-inbox)) | `delivery: hook`: PostToolUse, PostToolUseFailure and Stop give unread notices at the next turn boundary | `delivery: hook`: `codex/hooks/inbox.mjs` delivers unread notices on `PostToolUse`; the composed `codex/hooks/stop-guard.mjs` handles `Stop` (`orbit inbox read` remains available as fallback). Antigravity: `delivery: hook` via `PreInvocation`. Mirror: `none` | Claude Code 2.1.309 under `-p`, codex-cli 0.171.0, agy 1.5.20 |
| Claude-only roles | The BATCH and program supervisors, the program boundary session and `program ask` | Not available: asking an ended Codex unit returns `unavailable` | codex-cli 0.163.0 |
| UI design tools ([UI-DESIGN.md](UI-DESIGN.md)) | Refero from the `refero@refero` plugin or the claude.ai synced plugin, signed in with `/mcp` or `claude mcp login refero`; Claude Design through the built-in `/design` and `/design-sync` skills in an attended session (2.1.265 or later), exports into the handoff folder | Refero from the `refero@refero` Codex plugin, signed in with `codex mcp login refero`; no Claude Design surface: it records and builds from an export placed in the handoff folder. `orbit ui-design preflight --provider codex` | Claude Code 2.1.310, codex-cli 0.163.0, 2026-10-26 |

## Reading exact native session evidence

Call `readNativeSessionEvidence` from `lib/session-native-evidence.mjs` with a provider, its native
ID, the absolute path of the selected store, and the absolute `cwd` recorded for the workspace.
A caller in the main checkout can pass a linked worktree's path. Supply the store used by the launch,
including the worker home when a provider has multiple homes.

```js
const result = await readNativeSessionEvidence({ provider: 'codex', nativeId: threadId, store: workerHome, cwd: worktree });
```

| Provider | Store and additional inputs | Evidence and lineage |
|---|---|---|
| Claude | Claude configuration home. For a child, pass its agent ID as `nativeId` and its parent's UUID as `parentId`. | Searches the home's project folders for a unique UUID transcript or `<parentId>/subagents/agent-<nativeId>.jsonl`. User or assistant records must confirm the session and cwd. A child record must also name the agent. The parent transcript identifies a root. |
| Codex | One Codex home, primary or worker. | A unique matching rollout under `sessions/` must start with `session_meta` naming the exact thread and cwd. A parent thread ID or subagent source identifies a child. Both parent fields must agree when present. A CLI, exec or VS Code source identifies a root. Other sources leave lineage unknown. |
| Mirror | Path of the native CLI database, typically `~/.mirror/cli.db`. For an Orbit launch, supply `recordFile` (the launch record) and `hostedProvider` (`reflection` or `openrouter`). For a receiptless, hand-started conversation, omit `recordFile`; `hostedProvider` is then optional. | With a record, checks the launch's harness, host, conversation, worktree and model against the selected scope. With or without one, the native conversation's message rows must agree on one cwd (the requested one) and name a model, and with a record that model must be the launch's. Only a record verifies `hostedProvider`: a receiptless result names none. The CLI store supplies no qualified parent link. |
| Antigravity | Selected worker home. Supply `runDir`, the headless dispatch directory containing `run.json` and `events.jsonl`. | Verifies the launch provider, worktree and routed worker home, then reads the stream's conversation ID. A populated run session and the stream's reported IDs and init cwd must agree. The stream can verify identity while the run session is still pending. Lineage is unknown. Without `runDir`, or with a `runDir` that lacks `run.json` or `events.jsonl`, the result is `unsupported-evidence`: Antigravity keeps no local conversation store Orbit can read. |

On success, `ok: true` comes with `provider`, `nativeId`, the canonical `store` path, `cwd`, the
`sources` paths, `lineage` (`root`, `child` or `unknown`) and `parentId` (null when unavailable).
Mirror with a launch record also returns `hostedProvider`. Keep the provider and store with the native ID, and the parent
UUID with a Claude agent ID. These records can identify a conversation after it exits.

An unresolved result has the shape `{ ok: false, reason }`. An unsupported provider, invalid ID or
incomplete scope yields `unsupported-provider`, `invalid-id` or `invalid-scope`; Antigravity without stream/run
evidence yields `unsupported-evidence`. Missing records or
identity fields that have yet to arrive can yield `missing-evidence`. Unreadable or malformed files
yield `unreadable-evidence` or `malformed-evidence`. Conflicting metadata yields `record-mismatch`,
a source outside the selected store yields `scope-mismatch`, and multiple candidate records yield
`ambiguous-evidence`. For activity and newest-copy lookup, use `orbit chain transcript`.

## Project-local session names and lookup

Verified provider conversations can be given persistent, project-local spoken names through
`lib/session-names.mjs` and inspected with `orbit session`. The existing `orbit sessions` roll-up
(`lib/session-rollup.mjs`, over `~/.claude/logs/orbit-sessions.jsonl`) keeps its historical meaning.

### Storage and project scope

Bindings are stored in a private index inside the adopted project's shared state directory,
`<main>/.orbit/sessions/bindings.json` (directory mode `0700`, file mode `0600`), guarded by the
recoverable lock `<main>/.orbit/sessions/bindings.lock` (`acquireHeldLock`/`withHeldLock` and
`writeAtomic` from `plugin/lib/state.mjs`). All linked worktrees of the same repository share one
binding index and see the same stable name without entering one another's workspace.

The complete local address is `(project-state namespace, name)`. A bare name resolves strictly
within the selected project (`--project <dir>`, `--state <dir>`, `ORBIT_STATE_DIR`, or the current
git checkout's adopted main repository):

- A name bound only in another project misses (`missing`, `unknown-name`, exit `1`).
- An identical bare name allocated in two different projects resolves strictly to the selected
  project's native key and state namespace.

### Spoken form, collisions and non-reuse

Spoken names use lowercase `adjective-noun` pairs joined by a hyphen (for example `quiet-fern`,
spoken "quiet fern"). Allocation runs inside the project lock against the persisted `usedNames`
set:

- **Collision handling:** if a chosen two-word pair is already in `usedNames`, allocation probes
  deterministically across the remaining unused base pairs before overflowing.
- **Exhaustion overflow:** once every base `adjective-noun` pair is used, allocation appends a
  spoken positive integer starting at `-2` (`quiet-fern-2`, `quiet-fern-3`, and so on).
- **No name recycling:** every allocated name remains in `usedNames` permanently—even after a
  session exits, an unused pending reservation is withdrawn, or a losing concurrent reservation is
  settled.

### Reservations, verified bindings and resolution after exit

The unit of identity is one scoped native provider conversation `(provider, store, parentScope, nativeId)`
(for Claude subagents, `parentScope` is the parent session UUID; for Codex, Mirror and Antigravity,
`parentScope` is `null`). An explicit resume (`resumeSession` or re-binding an already-bound native
key) reuses the existing verified name; a fresh handover, retry or `/clear` that allocates a new
native ID binds a new name.

- **Pending pre-transcript reservations (`reserveSession`):** fresh launches—including fresh Claude
  `--session-id` preallocations and `SessionStart` hooks before `<uuid>.jsonl` records a turn—allocate
  a spoken name in `status: pending` (distinct from verified `bound` bindings). Attempting to bind
  while `readNativeSessionEvidence` still reports `missing-evidence` keeps the reservation `pending`.
- **Verified bindings and concurrent settlement (`bindSession`):** binding verifies native evidence
  through `readNativeSessionEvidence` before committing `status: bound`. Simultaneous binds to one
  scoped native key and crash/restart recovery via `withHeldLock` settle deterministically on one
  canonical binding (ordering competing pending claims on the same provisional key by
  `(reservedAt, launchRef, name)`), marking any losing concurrent reservation `superseded` without
  recycling its already-published name.
- **Resolution after exit:** bindings stay in `bindings.json` after the provider process exits.
  `orbit session show <name>` continues to return the persisted provider, store, native key,
  optional parent/task and workspace. If the native transcript or record is later removed, the
  historical binding name is preserved and reported with `evidence.state: missing`
  (`missing-evidence`) rather than selecting a successor, sibling or newest session in that folder.
  If live native evidence contradicts the binding (`record-mismatch`, `ambiguous-evidence`,
  `scope-mismatch` or `malformed-evidence`), lookup preserves the name and reports `status: conflict`.

### Commands

| Command | Purpose |
|---|---|
| `orbit session list [--all] [--status <state>] [--project <dir> \| --state <dir>] [--json]` | List active (`bound`, `pending`, `conflict`) project sessions. Pass `--all` or inspect `settled` in `--json` to see `superseded` and `withdrawn` reservations whose names stay reserved. |
| `orbit session show <name> [--project <dir> \| --state <dir>] [--json]` | Exact lookup of one bare spoken name in the selected project, returning provider, store, native key, optional parent/task, workspace and live evidence verification. |
| `orbit session self [--project <dir> \| --state <dir>] [--json]` | Identify the calling session from positive caller evidence only: a Claude ancestor PID session record, `CODEX_THREAD_ID`, a workspace-matched `ORBIT_DISPATCH_RUN` (`run.json`), a workspace-matched `ORBIT_MIRROR_RECORD`, BATCH `CHAIN_*` variables, or a workspace-matched pending `ORBIT_SESSION_LAUNCH_REF`. |
| `orbit session register [--provider <p> --native-id <id> [--cwd <dir>] [--store <path>] [--run-dir <dir>] [--record-file <f> --host <h>]] [--json]` | Name a hand-started conversation from the caller's own evidence or an explicit, verified native ID ([Registering a hand-started conversation](#registering-a-hand-started-conversation)). |

`orbit session self` refuses to identify a caller from `cwd` alone (`missing`, `no-caller-evidence`,
exit `1`). A bare `ORBIT_SESSION_LAUNCH_REF` without corroborating provider evidence can report its
matching `pending` reservation (or `conflict`), but never establishes a verified `bound` identity.
Disagreeing caller signals or contradicting native records report `conflict` (exit `1`).

Exit codes: `0` for `list` and resolved `bound`, `pending`, `superseded` or `withdrawn` lookups;
`1` for `missing` or `conflict`; `2` for invalid arguments or malformed names, an unadopted
repository, or a symlinked/corrupt binding store.

## Interactive launches and hand-started sessions

A session launched through Orbit is named before it starts; a session started by hand is named only when it asks,
with `orbit session register` (operator decision Q3, 2026-12-07: hand-started sessions are never published on
directory entry). Both use the binding index above.

### Which launches show a spoken name

| Launch | When the name appears | How it binds |
|---|---|---|
| `claude` through Orbit's wrapper, fresh, in the foreground | The launch prints `session: quiet-fern (pending ...)`; the native display name becomes `quiet-fern` (followed by a `T-` task label when there is one) unless the operator passed `-n`/`--name`, which is kept as given; the `session-name` SessionStart hook shows `SESSION NAME: quiet-fern` in the session's own context. | The wrapper reserves the name and gives the launch its UUID up front (`--session-id`, or the router's when routed), and hands the session `ORBIT_SESSION_LAUNCH_REF`. The hook joins its `session_id`; at exit the wrapper runs `orbit session finish`, which binds once the transcript has a turn, so a launch whose hooks never ran still binds. |
| `claude --bg` task dispatch | `ops/dispatch_bg.mjs` prints `dispatch-bg: session quiet-fern (...)`; the dispatch's own `-n` display name is kept. | Claude's daemon may predate the launching shell and lack its environment, so no launch reference reaches the session. The name binds to the conversation in the job this launch printed, and only that job (`--session-launch-ref` on the launch record, re-checked by the job observer). The job registry and transcripts are read under `$CLAUDE_CONFIG_DIR` (else `~/.claude`). |
| `codex` through Orbit's wrapper, fresh | Codex's own SessionStart hook (`codex/hooks/session-start.mjs`) shows `SESSION NAME: ...`. When `$CODEX_HOME/hooks.json` has no Orbit SessionStart hook, the name instead opens the operator's prompt (`Your Orbit session name is ...`); a launch with no prompt shows it only at launch. | The hook joins its `session_id` (the thread); the wrapper binds at exit once the rollout exists. Without a hook nothing learns the thread, so the wrapper withdraws the unused name at exit. |
| `agy` through Orbit's wrapper, fresh | The Antigravity SessionStart hook shows the name as pending. | The hook joins its `conversationId`, but an interactive conversation has no local stream Orbit can verify, so the name stays `pending` with `unsupported-evidence`. |
| Beam (Mirror) tab (`task mirror-tab`, BACKLOG) | Mirror runs no Orbit hook, so the name is the first line of the exec brief and is printed when the turn ends. | `mirror_dispatch.mjs prepare` reserves the name on the launch record (`sessionName`, `sessionLaunchRef`); `run` binds the conversation Mirror prints, verified against Mirror's native store (cwd and model; the store records no hosted route, so the binding names none). |
| Resume (`claude -r`, `codex resume`) | The startup hook shows the existing name, only while the native store still agrees with the binding; a contradiction shows the name as in conflict, and missing evidence shows nothing. | No reservation: a verified resume keeps its name. A `/clear` (the hook's `source: clear`) that allocates a new UUID under the same launch is a new conversation and gets a new name; the old one keeps its own, and `orbit session self` in the cleared session resolves the new one. |
| Mirror reopen (`mirror_dispatch.mjs run --resume`) | Mirror runs no Orbit startup hook, so `mirror_dispatch.mjs` prints `session quiet-fern (bound)` as it reopens a named conversation. | No reservation: the reopened conversation keeps its name. |
| Started by hand | Nothing, until `orbit session register`. | Explicit registration, below. |

Each launch clears an inherited `ORBIT_SESSION_LAUNCH_REF` and `ORBIT_SESSION_NAME` before it sets its own, so a
session started from inside another never claims its parent's name. A CLI started by hand inside a managed session
still inherits that variable, so the startup hooks accept it only from the launch's own provider, and only for the
reservation's first native ID, an ID the launch already holds, or a genuine `/clear`; any other conversation is
hand-started and registers explicitly. Outside an adopted project, or with `ORBIT_NO_SESSION_NAME=1` (which Beam
(Mirror) tabs honour too), the launch goes ahead unnamed (and without the added `--session-id` and `-n`, which
otherwise follow any permission and route flags). `orbit session reserve` and `orbit session finish` are the launchers' plumbing.

### Registering a hand-started conversation

```bash
orbit session register                                    # this session, from its own evidence
orbit session register --provider claude --native-id <uuid> [--cwd <dir>] [--store <dir>]
orbit session register --provider codex  --native-id <thread> [--cwd <dir>] [--store <codex home>]
orbit session register --provider mirror --native-id <conversation> [--cwd <dir>] [--store <cli.db>]
```

Without `--provider`/`--native-id`, the caller's own evidence names the conversation (a Claude ancestor's session
record, `CODEX_THREAD_ID`, and the other caller signals `orbit session self` reads); the binding is then the
caller's verified identity (`identity: self`, `self: verified`). With them, the conversation is verified against
that provider's own store and bound, but that explicit native lookup proves nothing about who ran the command:
the output says `self: unknown` unless the caller's own evidence names the same conversation, `self: conflict`
(`conflicting-caller-evidence`) when the caller's evidence names more than one conversation, and `orbit session
self` stays `missing` for a caller without evidence. Registration takes only the binding index's lock, never a
worktree lock, and keeps the operator's native display name, provider permissions and resume rules as they are.

| Provider | Native evidence `register` accepts (default store) |
|---|---|
| Claude | The transcript store: a unique `projects/<folder>/<uuid>.jsonl` under `$CLAUDE_CONFIG_DIR` (else `~/.claude`) whose turns name the UUID and the `--cwd` (default: the caller's directory). |
| Codex | The rollout store: a unique `sessions/.../rollout-...-<uuid>.jsonl` under `$CODEX_HOME` (else `~/.codex`) whose `session_meta` names the thread and cwd. |
| Mirror | The native conversation store `~/.mirror/cli.db` (`$MIRROR_CLI_DB`): its rows for the conversation agree on one cwd and name a model. No `.orbit/mirror/.../record.json` is needed. The store records no hosted route, so a receiptless binding names none (`--host` counts only with `--record-file`). |
| Antigravity | Only a launch's stream (`--run-dir` with `run.json` and `events.jsonl`). A hand-started conversation has none, so `register` refuses with `unsupported-evidence` and says why. |

Exit `0` when the conversation is bound (newly, or `already registered as ...`); `1` when evidence is missing,
conflicting or unsupported (the diagnostic names the store it searched, so evidence that belongs to another store,
or another provider, reads as `missing-evidence` there); `2` for usage errors such as `--provider` without
`--native-id`.

### Looking up an unmanaged conversation from another worktree

Every linked worktree shares the project's binding index, so once a conversation is registered (from any of
them), any worktree resolves it without entering the conversation's workspace: `orbit session list` shows its
name and `orbit session show quiet-fern [--json]` returns its provider, store, native ID, cwd and live evidence.
A conversation that was never registered has no name: register it by its native ID, from wherever you are, with
`--cwd` set to the directory it runs in.

## Which guards cover a session

[AGENTS.md](../AGENTS.md#what-stops-a-mistake) lists each guard and whether it covers a Codex session. They come in
three kinds:

- **Provider hooks** (`plugin/hooks/hooks.json` for Claude Code, `~/.codex/hooks.json` → `codex/hooks/` for Codex, and
  `plugin/antigravity/orbit/hooks.json` for Antigravity): installed-copy guard, rule-bypass guard, worktree claim and
  isolation, yolo rules, pack/checkpoint delivery and run-inbox notices. Claude Code also runs the ask guard; Claude and Codex run a once-only YOLO stop
  guard. Codex combines its Stop reasons with dispatch or PM inbox delivery, and active Stop leaves new notices unread. Mirror has no hook parity and depends on its brief, prepended pack and AGENTS.md.
- **Git hooks** (`.githooks/pre-commit`, `.githooks/pre-push`, wired by `npm ci`): no commit in the installed copy
  or on `main`, no push to `main`. Git runs them whichever agent commits, so they cover Codex, Mirror and Antigravity too.
- **Refusals built into the commands** (`install.sh`, `orbit adopt`, `orbit update` and the others from a dev copy;
  `orbit update` over local changes) and **GitHub's ruleset** on `main` (the required `ci-ok` check). These hold
  for any caller.

A Claude session **claims the worktree it starts in** at SessionStart when nobody holds it (no lock, or a
launch reservation older than ten minutes), in yolo and outside it. A launcher outside Orbit's shell wrappers
needs only to start the agent with its cwd inside that linked worktree; no reservation step is required.
Live session locks, pid-less locks, foreign locks and Morse transfers remain protected from start-claims.
Orbit's launch reservations still hold a tree between creation and startup. Codex and Antigravity claim at
SessionStart only what a launcher reserved for them (their own provider's reservation, or a launch reservation), and
Mirror runs no hooks, so all three still need a launcher's lock; the claim of an unreserved worktree is Claude-only.

In yolo, a session launched in a linked worktree does not create another with EnterWorktree by name. If the
start claim fails and its tree remains unlocked, the write refusal says to stop and route to the operator,
without creating another worktree or branch. Launchers can drop their EnterWorktree-on-refusal fallback once
`orbit update` includes this change; keeping it gives conflicting advice if the backstop fires. An unlocked
tree being used by a person or hookless agent is now claimable at Claude startup; protect such a tree with a
holder's lock before launching Claude in it.

## Browser and computer use in a headless dispatch

Browser and computer use in a headless dispatch (`orbit dispatch --headless`, ops/dispatch_headless.mjs), per
provider. Each statement is marked **observed**, with the runs or fixture it rests on, or **not verified**. The run
records are the dev machine's `.orbit/dispatch/` folders from 2026-10-29 to 2026-11-26, re-read on 2026-11-27. They
are evidence for the builds that made them, not a guarantee for a later one: recheck after an upgrade.

- **claude**: no browser tool and no computer-use tool. **Observed** in 74 headless runs on Claude Code 2.1.308 to
  2.1.311: the `tools` list of every `system` `init` event has no Claude in Chrome, computer-use or Playwright tool.
  Their MCP servers were context7, design-map, a read-only database and claude.ai connectors. `providerArgs` passes
  `-p` `--output-format` `stream-json` `--verbose` `--session-id`, and neither `--chrome` nor `--no-chrome`, so the
  CLI's own default decides. That default is **not verified** on Claude Code 2.1.326, the build installed on
  2026-11-27, which still lists both flags in `claude --help`.
- **codex**: no browser or computer-use call. **Observed** in 163 headless runs (2026-10-29 to 2026-11-26): their
  completed `mcp_tool_call` items went only to `design-map` and `codex_apps` (GitHub, Refero). Their other items were
  commands, file changes, messages and web searches. Whether a run is offered the tools is **not verified**. Codex's
  event stream lists no tools, and codex-cli 0.171.0's `codex features list` shows `computer_use`, `browser_use`,
  `browser_use_external` and `in_app_browser` stable and on. Orbit's isolated Codex launches turn them off
  (`CODEX_DISABLE` in ops/brainstorm.mjs). The headless dispatch does not: `providerArgs` passes `exec` `--json`
  `--output-last-message` and no `--disable`. An unrouted run reads `~/.codex/config.toml`, so it loads any MCP
  server declared there, a Playwright server included. A routed run's worker home
  (`~/.orbit/router/workers/<provider>/config.toml`) declared none on 2026-11-27.
- **mirror**: no browser tool and no computer-use tool, from the adapter's contract: `exec` loads no extensions, and
  the isolated executor's allowlist is the seven workspace file and shell tools ([Mirror native
  adapter](#mirror-native-adapter)). 5 recorded runs (2026-10-30) used no browser, but they kept no event stream, so
  their tool lists are **not verified**.
- **antigravity**: a browser tool is reported, and computer use is **not verified**. **Observed** in the fixtures
  from live `agy 1.5.17` and `agy 1.5.18` runs: `init.tools` in tests/fixtures/antigravity/success.ndjson lists
  `browser_click_element`. The fixtures trim that list, and no Orbit dispatch of agy is recorded. Whether the tool
  drives a real browser in a headless run, and whether agy has a computer-use tool, are **not verified**.

A task cannot keep itself off a worker that lacks a browser. Nothing that launches reads
`spec.capabilities.required`, so `required: [browser]` keeps no worker off a task. Backlog lint and readiness only
check that its ids are in templates/capabilities.yaml (ops/task-spec.mjs). `orbit drain --check` compiles them into
an order that no launch reads (ops/plan_compile.mjs). The launch log records them as the run's `capability` tag
(lib/router/launch-log.mjs). The catalogue lists only `plugin-hooks` and `session-resume` among the Claude routes'
`tools`; it grants no browser to a headless Claude compile, so a browser requirement reports `NOPLAN` there.
Attended Claude in Chrome access is a launch extra, not a harness/model guarantee. Dispatch a task that needs a
browser to an attended session yourself: a headless worker does not refuse it.

One launch does carry a browser: the bugbash hunt, not dispatch. `orbit bugbash hunt` with a runtime target adds its
own `bugbash-browser` MCP server (ops/bugbash_runtime.mjs: headless Chrome behind a containment proxy that admits only
the target's origin) and a `bugbash-probe` server to that one hunter's MCP config and allow list, for Claude and Codex
alike ([BUGBASH.md](BUGBASH.md#runtime-sources)), and closes that hunter's own shell network: Claude Code's
`sandbox.network` `{ allowedDomains: [], deniedDomains: ["*"], strictAllowlist: true }` with `WebFetch` denied
(Claude Code 2.1.332: `strictAllowlist` alone still admits user and managed `allowedDomains`; denied domains merge
from every source), Codex's `permissions.brainstorm.network.enabled=false` and `web_search="cached"`, which
`codexPreflight` checks by the reported `Network access is restricted.` (codex-cli 0.174.0). The headless
dispatch's routes and the capability catalogue are unchanged: a dispatched worker still has no browser.

## Adding a provider

A new provider is ready to launch when this page states, for it:

1. The version checked, its date, and its live documentation index.
2. Every launch site that can start it, with the file and line and the flags passed there, added to the launch
   table so the test checks them.
3. Its sandbox in each mode Orbit uses: unit and dispatch (full access, approvals off) and read-only (SEEDLING,
   Einstein, Socrates), with the writable folders and denied credentials of the read-only one.
4. What it lacks against Claude Code: a budget cap (and the time cap Orbit enforces instead), asking the operator,
   hooks, plugin commands, cost reporting, resume. Each gap gets a row, never a silent default.
5. How its session identity is assigned and published, and how its usage and context are read.
6. Which AGENTS.md guards cover it, in the guard table's provider column.
7. How it reads AGENTS.md and finds skills, so the repository's rules reach it.
8. How yolo applies to it (the flag in `plugin/lib/autonomy.mjs`, or why none is needed), and how it asks a
   question or why it cannot.
9. Its row in the harness registry, chain/harnesses.mjs: how it is metered, whether it resumes, which guards
   cover it, its sandbox translation and headroom reader by name, its model pattern, default model, effort values
   and time cap. Plan-check, the program budget, headroom advice and the account fetch read the row; the run-log
   `provider` fields accept its id once the row exists (tests/harnesses.test.mjs pins the rows).

*(Morse and Design Map have been retired; see [MORSE.md](MORSE.md) and [DESIGN-MAP.md](DESIGN-MAP.md).)*

## Mirror native adapter

Mirror (`mirror`, Reflection's coding agent) is the native harness for Beam through a hosted provider
(NF-MVOJ06M8FWHS). Orbit connects to it at its boundaries through one shared module, `lib/mirror-adapter.mjs`:
Mirror owns its toolset, conversation and inference; Orbit hands it a brief in a worktree, reads back what it prints
and records, plans an interactive resume and ends a run within a bound. Orbit implements no inference and no tool
loop. Three consumers are wired, all unattended worker seats: the Beam (Mirror) dispatch of a backlog task from
BACKLOG or `task mirror-tab`, its NOT LANDED and WORKTREES resume and its closure's actuals, through
`ops/mirror_dispatch.mjs` (EN-MVOJ0ANQA7FO; [OPS-MENU.md, "Beam (Mirror) dispatch"](OPS-MENU.md#beam-mirror-dispatch));
headless dispatch, `orbit dispatch <id> --headless --provider mirror`, through `ops/dispatch_headless.mjs`, one
unattended turn on the brief in the task worktree, recorded under `.orbit/dispatch/<run>/` and the Ops launch record
(EN-MVOJ0ATHSDVY); and BATCH units, `engine.provider: mirror` with `engine.model: Beam-1.0-501B-A23B` and `engine.model_provider: reflection`, through
`chain/mirror-agent.mjs` ([BATCH.md, "Mirror workers"](BATCH.md#unit-providers); EN-MVOJ0ATHSDVY). The harness
registry (`chain/harnesses.mjs`) holds the `mirror` row: `metering: metered-dollars` (dollars capped at the hosted
provider, unknown here, no allowance), a `model_pattern` that matches nothing so a model enters only by its row (the
OpenRouter Beam slug has a Codex row and a Mirror row, looked up by harness; Reflection has its own Mirror row), `default_model: reflection/beam-1.0-501b-a23b` for existing BATCH plans,
Mirror's own effort values, `time_limited`, no resume, no sandbox translation and no headroom reader, so the
read-only seats and headroom refuse or skip it by that field. The run-log `provider` fields accept `mirror`, and a
Mirror unit's launch records `model_provider`, `host` (the endpoint) and `cli_version`. The rest stays **proposed**:
the seats listed at the end of this section.

| Fact | Mirror | Checked against |
|---|---|---|
| Version checked | `mirror 0.1.1` (PyPI `reflection-mirror`, `uv tool install reflection-mirror`), 2026-10-30. The README documents no pinned-release install: `uv tool install reflection-mirror==0.1.1` reinstalls this one, and `MIRROR_SKIP_UPDATE=1` (or `--no-update`, which the adapter always passes) keeps it from updating itself | mirror 0.1.1 |
| Sources | https://github.com/reflection-oss/mirror/blob/main/mirror-cli/README.md ("Noninteractive use", "Providers and models", "Conversations and context", "Configuration files", "Local data and safety"); https://developers.reflection.ai/coding-agents-quickstart ; the release's own `mirror/cli/main.py`, `noninteractive.py`, `onboarding.py`, `cli_store.py`, `models.py` and protocol descriptors, read from the installed package | mirror 0.1.1, 2026-10-30 |
| The hosted routes | Ops and headless dispatch default to `--api reflection --model Beam-1.0-501B-A23B`, keyed by `REFLECTION_API_KEY`, endpoint `https://api.reflection.ai/openai/v1`. The native tool-using route was qualified by RS-MVUBTHCDWW48 (#960), recorded in [the native Mirror probe](research/model-intake-harnesses.md#native-mirror-probe-2026-10-30). OpenRouter remains selectable with `--api openrouter --model reflection/beam-1.0-501b-a23b` and `OPENROUTER_API_KEY`, endpoint `https://openrouter.ai/api/v1`, but is unqualified for tool-using Mirror turns. RS-MVU7LQEKURME (#941) found the Codex door's OpenRouter Responses bridge fails tool-result continuations; Mirror uses Chat Completions, whose OpenRouter route has not been qualified | mirror 0.1.1; RS-MVUBTHCDWW48 |
| Endpoint protection | Reflection has no base-URL environment override: `models.base_env('reflection')` returns `None`; the worker's `REFLECTION_BASE_URL` is a constant, and `reflection_key` rejects custom URLs. Setting an environment variable with that name does not redirect Reflection. For Reflection the adapter passes `--api reflection`, and dispatch accepts no `--base-url` flag. OpenRouter honors `OPENROUTER_BASE_URL`, so the adapter refuses launches on OpenRouter when it is set | mirror 0.1.1 installed `mirror/cli/models.py`; [worker source](https://github.com/reflection-oss/mirror/blob/main/mirror-agent/src/providers/reflection.rs) |
| Authentication | The selected provider's key must be in the launch environment (presence checked, value never logged or recorded); `exec` refuses `--api-key`. Orbit requires `REFLECTION_API_KEY` for Reflection even though Mirror can also use its own saved credential. No fallback to another host or key | mirror 0.1.1 (main._parse_args, models.key_env) |
| Consent | `exec` runs only where the operator opened Mirror interactively once: `~/.mirror/config.json` must hold `usage_warning_acknowledged` and the resolved worktree in `trusted_directories`, else `mirror: open Mirror interactively in this directory...` (exit 1, captured 2026-10-30). The adapter reads that (`preflight`, `consentStatus`) and never writes it. Trust is per resolved directory, so a fresh worktree is untrusted until opened. Decided for dispatch (EN-MVOJ0ANQA7FO, an agent decision): `ops/mirror_dispatch.mjs` records trust for the task worktree on the operator's behalf, only for a linked worktree of the adopted repository and only once the operator has accepted the usage notice themselves (Orbit never acknowledges that); it says so in the tab and names the undo (remove the folder from `trusted_directories`). Any other folder is refused with "open mirror there yourself" | mirror 0.1.1 (onboarding.ensure_consent) |
| Unattended launch | `exec -` with the brief on stdin (up to 8 MiB); Mirror prints `mirror: session <32 hex>` on stderr, the final answer on stdout and exits 0, or `mirror: <reason>` and exit 1, or 128+signal when interrupted. The adapter's outcome is `answered`, `failed` (with a kind: credentials, approval, consent, startup, limits, provider, other), `interrupted` or `unknown`; exit 0 without an answer is unknown, and an answered run is a completed turn, never task success. A BATCH unit logs that outcome as `agent-exited`; a headless dispatch writes it to `exit.json` | mirror 0.1.1 (noninteractive.run, _answer) |
| Permissions | `--approval-mode auto` approves every tool call (full account access, no sandbox); `approve` is exec's default, where a tool call that needs approval fails the turn. Neither is a read-only sandbox. The explicit headless isolated executor below binds these tools to a writable VM. No Orbit plugin hook runs in a Mirror session; the git hooks hold, as the Codex column of the AGENTS.md guard table says | mirror 0.1.1; README "Local data and safety" |
| Asking the operator | Not in `exec`: approvals fail and nothing prompts. Interactive Mirror asks in its own UI | mirror 0.1.1 (noninteractive._answer) |
| Budget cap | None in dollars or minutes: `--max-iterations` caps model/tool loop turns only. A consumer keeps Orbit's own time cap and ends the process group through the adapter's `cancel` (SIGTERM, then SIGKILL within the bound): a BATCH unit's `limits.agent_minutes` (`agent-time-limit`, `budget: agent time limit`), a headless dispatch's SIGTERM. The dollar cap is the provider's: set a spend limit on the selected hosted provider account; Orbit meters the unit `metered-dollars`, cost unknown | mirror 0.1.1 |
| Cost and usage | No cost anywhere; tokens only. `exec` prints no usage; per-request `Usage` records (prompt, completion, cached, cache-write tokens) sit as protobuf `AgentMessage` payloads in `~/.mirror/state.db` (`$MIRROR_STATE_DB` or `--database`), which `readSessionUsage` sums once per entry id into Orbit's four buckets; a record it cannot normalise leaves the total unknown | mirror 0.1.1 (agent_pb2, session_usage) |
| Session identity | Mirror assigns it (a 32-hex conversation id) and prints it on stderr; Orbit cannot choose it. `~/.mirror/cli.db` (`$MIRROR_CLI_DB`), table `cli_user_messages`, records the conversation's directory and model; its logs are `~/.mirror/logs/<id>/stderr` | mirror 0.1.1 (cli_store) |
| Resume | Interactive only: `--conversation-id <id>` in the recorded directory (`resumePlan` refuses another directory, model or provider, and an unknown id). `exec` refuses `--conversation-id` and `--continue` (exit 2, captured 2026-10-30), so an unattended resume is refused as unsupported. Mirror records no provider, so the resume needs the launch record the adapter returns | mirror 0.1.1 (main._parse_args, _resolve_conversation) |
| Project instructions and skills | Reads `AGENTS.md` or `CLAUDE.md` from the repository root down to the working directory, preferring `AGENTS.md`, and `~/.mirror/AGENTS.md`; skills from `.agents/skills/`, `.claude/skills/`, `~/.mirror/skills/`, `~/.agents/skills/` and `~/.claude/skills/`, so Orbit's `AGENTS.md` and the `orbit-mint` skill `install.sh` links into `~/.agents/skills` reach it. Not checked by running a session | README "Project instructions", "Skills" |
| MCP, web and memory | MCP servers come from `~/.mirror/mcp/<name>.json` (project-local MCP is not loaded); `exec` loads no extensions, so their tools are not expected in an unattended run, which is not verified against a configured server. Web tools appear only when `YOU_API_KEY`, `TAVILY_API_KEY` or `FIRECRAWL_API_KEY` is in the launch environment, which Orbit does not provision. Mirror's memory store (`~/.mirror/memory`, when the operator enabled it) is shared across its sessions. Mirror sends anonymous feature analytics unless `analytics: false` in its config | README "MCP connections", "Web search"; mirror 0.1.1 (main._worker_config) |
| Model selection | Explicit `--model` always; the adapter refuses an empty or flag-shaped id. A dispatch (Ops or headless) defaults to `reflection` and `Beam-1.0-501B-A23B` (`BEAM` in `ops/mirror_dispatch.mjs`) and records the selected provider, model and endpoint on the launch. Use `task mirror-tab --host openrouter` (or `task mirror --host openrouter`) in Ops, or `orbit dispatch <task-id> --headless --provider mirror --host openrouter` headlessly, to pin `openrouter` and `reflection/beam-1.0-501b-a23b`. This explicit selection bypasses automatic routing, checks only `OPENROUTER_API_KEY`, and refuses `OPENROUTER_BASE_URL`; `--host reflection` explicitly pins the default. Unknown hosts refuse before launch. Resumes retain the recorded host/model pair. A plan names the pair itself (`engine.model`, `engine.model_provider`) and plan-check checks it against the `mirror` model rows in chain/harnesses.mjs (EN-MVOJ0ATHSDVY) | mirror 0.1.1 |

The adapter's command lines, paired with the module by the operator-docs test (the flags within 20 lines of the
cited line) and with the fixture executable by [tests/mirror-adapter.test.mjs](../tests/mirror-adapter.test.mjs),
which proves the exact argv, cwd, stdin and environment:

| Site | Flow | Flags the adapter passes | Checked against |
|---|---|---|---|
| `lib/mirror-adapter.mjs:407` | Unattended launch (`launchPlan`, `launch`): the first turn of a Beam (Mirror) dispatch (`ops/mirror_dispatch.mjs run`), a headless dispatch (`ops/dispatch_headless.mjs`) and a BATCH unit (`chain/mirror-agent.mjs`) | `--no-update` `--api` `reflection` (dispatch default) or `openrouter` (explicit selection) `--model` `--approval-mode` `--reasoning-effort` `--max-iterations` `--database` `exec` `-` | mirror 0.1.1 |
| `lib/mirror-adapter.mjs:715` | Interactive resume (`resumePlan`): the dispatch's interactive view after its first turn, and the NOT LANDED or WORKTREES resume (`ops/mirror_dispatch.mjs run --resume`) | `--no-update` `--api` `reflection` or `openrouter` (recorded host) `--model` `--conversation-id` | mirror 0.1.1 |

What the module advertises (`CAPABILITIES`), and only that: an unverified capability is `false` whether the release
lacks it or nobody has qualified it.

| Capability | Supported | How |
|---|---|---|
| `interactive` | yes | `mirror --no-update --api openrouter --model <id>` in a terminal; the operator's welcome screen, 2026-10-29 |
| `unattended` | yes | `exec -` with the brief on stdin, `--approval-mode auto` for tool calls |
| `resume` | interactive | `--conversation-id` in the recorded directory; `exec` refuses it |
| `activity` | session-records | each step in `state.db` as it happens (`readSessionActivitySync`): tool calls, reasoning, failures; `exec` prints none, and the log at `~/.mirror/logs/<id>/stderr` stays empty at the default level. Field shapes read from live 0.1.1 sessions on 2026-11-04, not from Mirror's documentation, so a Mirror upgrade rechecks them |
| `usage` | session-records | per-request `Usage` in `state.db`; `exec` prints none |
| `permissions` | approval-mode | `auto` or `approve`; no hooks, no read-only sandbox |
| `session_identity` | native | Mirror assigns the id and prints `mirror: session <id>` |
| `budget_cap` | no | `--max-iterations` only; Orbit's time cap stands in |
| `cost_usd` | no | tokens only |
| `structured_output` | no | no schema flag |
| `ask_operator` | no | `exec` cannot prompt |
| `isolated_executor` | explicit | Reflection on macOS arm64 with a pre-provisioned VM selected by UUID and creation time |
| `read_only_sandbox` | no | the selected VM mounts its workspace read-write |
| `acp` | no | `mirror acp` not qualified |

### Headless isolated executor

On Apple Silicon, the adapter can start a fresh Reflection worker for an existing Mirror VM. Use the macOS arm64 `reflection-mirror==0.1.1` wheel and its managed Microsandbox 0.7.7 runtime. Orbit checks the package version and the native worker, guest helper and runtime against their pinned digests. It passes the sandbox configuration through Mirror's AgentRPC worker interface. The host worker owns inference and receives the Reflection credential. Its tool allowlist contains only the seven workspace file and shell tools. [Mirror worker interface](https://github.com/reflection-oss/mirror/blob/9f32e3b0b568c5689ba60546d9bad88d52c48404/mirror-agent/docs/interfaces.md#agentrpc)

1. Use a dedicated Mirror HOME and its default CLI and agent databases. Keep the installed wheel, Orbit, credentials and private files outside the sandbox clone. In that HOME's Mirror settings, set `sandbox.egress` to `[]` and `sandbox.image` to a supported OCI image pinned by SHA-256. On the qualified Mac the image was `docker.io/library/python@sha256:715a063709d47191add11cccf48b4de0cdf220302070ca78d10c249f721f1da6`.
2. Use Mirror's interactive `/sandbox` setup to install the managed runtime, prepare the image and register a disposable workspace for this task. Accept Mirror's directory notice for the clone. Keep the VM running and the saved handle open. [Mirror sandbox setup](https://github.com/reflection-oss/mirror/blob/9f32e3b0b568c5689ba60546d9bad88d52c48404/mirror-cli/README.md#sandbox-workspaces)
3. Inspect the provisioned VM in that same HOME. The `mirror.request` label and the literal `created_at` together identify one VM incarnation. Check the workspace mount against the intended clone before copying its identity.

```sh
runtime="$HOME/.mirror/sandbox-assets/microsandbox-0.7.7-darwin-aarch64"
export MSB_HOME="$HOME/.mirror/msb" MSB_LIBKRUNFW_PATH="$runtime/libkrunfw.dylib"
export MSB_CONFIG_PATH="$MSB_HOME/config.json"
"$runtime/msb" sandbox list --format json
"$runtime/msb" sandbox inspect "$vm_name" --format json |
  jq '{mounts: .active_config.mounts, executor: (.config.labels["mirror.request"] + "@" + .created_at)}'
```

Pass that exact identity to `launchPlan({ ..., isolatedExecutor })` or to the adapter CLI. With the dedicated HOME and `REFLECTION_API_KEY` set, the following command checks readiness without submitting a turn. For an authorized turn, use `launch` in place of `preflight` and add `--model Beam-1.0-501B-A23B --reasoning-effort low --brief "$brief_file"`. A separately installed wheel can be selected with `--executable /path/to/venv/bin/mirror`.

```sh
node lib/mirror-adapter.mjs preflight --provider reflection \
  --worktree "$clone" --isolated-executor "$executor"
```

The adapter matches the identity to the open CLI-store handle and inspects both the saved and active VM configurations. Both must deny ingress and egress, publish zero ports and mount only the requested clone and the read-only bundled guest helper. The worker checks again at startup. Orbit withholds the worker's RPC address from the headless client until a second inspection verifies the same incarnation. After that check the worker gate writes `orbit: verified isolated executor <UUID>@<created_at>` to `~/.mirror/logs/<session>/stderr`. Missing identities, stale handles, a stopped or replaced VM, and build or policy mismatches refuse before the client can submit the brief. An isolated launch record also refuses unrestricted interactive resume. Omit the selector to use the existing unrestricted launch. Dispatch and BATCH use their existing selection.

**Offline Mac evidence, 2026-11-19.** On macOS 26.6.2 (25G83), session `4ac626e8bcb5479c89ec1c8e58df7d82` used the production adapter with a dummy key and external connections denied for the host launch. The native worker's startup configuration contained the requested VM UUID and the seven-tool allowlist. Its host process held the dummy key. Through that worker's AgentRPC `CallTool`, `read` returned the fixture from the mounted clone and reported ENOENT for an existing host-only file. The `bash` tool reported Linux, and the key was absent from its environment and all process environments it could read under `/proc`. Guest TCP to an unrelated IP on port 443 was refused and the Reflection hostname failed to resolve. Independent inspection found empty ingress and egress rule lists in the running VM. The strict host profile also denied the Python frontend’s loopback gRPC connection. The tool checks used a direct connection to that same worker. A separate diagnostic with a broader host profile delivered the brief and returned HTTP 401 for the dummy key. The production adapter also refused missing, unknown and stale identities. CI uses disposable process fixtures. [Spike and unrestricted controls](../backlog/rs-mwn3d3dx7o4o.md#native-observations-2026-11-19-utc)

**Authenticated Mac evidence, 2026-11-19.** On this pinned configuration the production adapter verified the same VM for the dummy-key controls and the authenticated turn. The guest could read the fixture, could not see a host-only file or provider keys, and received ECONNREFUSED for an outbound TCP connection to an address the host could reach. In the live session Beam called `read` once and returned the fresh fixture value. Both assistant records identify Reflection `Beam-1.0-501B-A23B` at low effort. The one-turn grant is consumed. Mirror reported token usage only, and Orbit retained the USD 0 reservation. [Native controls and accounting](../backlog/rs-mwn3d3dx7o4o.md#authenticated-isolated-executor-2026-11-19-utc) · [Source receipt](research/mirror-isolated-executor-receipt.json)

Evidence and its provenance. The fixture `mirror` in the test reproduces exec's printed contract from the release's
source and from no-model runs captured on 2026-10-30 (the consent refusal, the missing-key refusal, exec's rejection
of resume flags); the record fixtures use the release's own SQLite schema, and their `AgentMessage` payloads were
encoded with its protobuf descriptors, so the decoder is checked against Mirror's encoding rather than a copy of
itself. For that adapter fixture qualification, the real binary was run only in those refusing modes, under a temporary HOME, with no model call. None of
this fixture evidence is real-model qualification. The separately authorized Reflection probe above supplies the tool-using evidence; a live trial still needs its own endpoint, spend cap and run authorisation.

The dispatch consumer, what it proves and what it does not. `ops/mirror_dispatch.mjs` runs the brief as one `exec`
turn (Mirror's interactive session takes no prompt from the command line; a positional argument selects `exec`),
records the conversation id Mirror prints, then opens that conversation in the tab with `--conversation-id`; a resume
opens the recorded conversation after the adapter checks it against Mirror's store, and a fresh start is a new
`exec` turn on the task record. The launch record (`<main>/.orbit/mirror/<worktree>-<hash>/record.json`) holds the
provider, model, worktree, conversation, pid and phase; the worktree's lock is `orbit:session=mirror:<ms>`; a
closure reads the record (through `ORBIT_MIRROR_RECORD` in Mirror's environment, or the worktree's own record under
that lock) and the agent store for `{ session, harness: mirror, model, usage }`. [tests/mirror-dispatch.test.mjs](../tests/mirror-dispatch.test.mjs)
drives the real shell entry points and the backlog CLI against a fixture `mirror` that reproduces exec's printed
contract and its store row; `claude` and `codex` on the same scratch PATH are asserted never to run. Not proven, and
said so: that Mirror's tools inherit the launch environment (`ORBIT_MIRROR_RECORD` is a convenience; the worktree
record under Mirror's lock is the fallback), any turn state for the tab title (none is shown), and anything about a
real model turn. An exec turn outside yolo runs with `--approval-mode approve`, so the first tool call that needs
approval ends it and the operator continues in the interactive view; in yolo the turn runs with `auto`.

The worker consumers (EN-MVOJ0ATHSDVY), what they prove and what they do not. A BATCH unit runs in the main checkout
like a Claude or Codex unit; `chain/mirror.mjs preflight` refuses the launch before anything is held when the
executable, the key's presence, the hosted route or the operator's consent for that folder is missing, and the
monitor publishes the native session, enforces the time cap and logs `agent-exited` and `agent-usage` from the store.
Those events retain the model, hosted provider, endpoint and CLI version when the bounded version probe succeeds.
A headless dispatch trusts the task worktree on the operator's behalf as the Ops dispatch does, runs one turn and
never resumes it. Offline fixtures exercise both consumers, including automatic `beam-low` launches and prelaunch build refusals.
The unrestricted root worker has real-model qualification on Mirror 0.1.1 and Reflection at low effort. The
native session records confirm a tool result and its continuation. A new live turn needs its own authorization
and spend bound. [tests/mirror-workers.test.mjs](../tests/mirror-workers.test.mjs) · [Router evidence and held boundaries](research/model-routing-probes.md#mirror-qualification)

Capabilities not offered, each **proposed** until qualified on its own: a read-only Mirror for SEEDLING, Einstein,
Socrates or the design-map refresh (the registry row has no sandbox translation, and each seat refuses `mirror`
before launch); supervisor and boundary seats and `program ask` (Claude-only; a Mirror model is refused there);
unattended resume (`exec` refuses `--conversation-id`, so a crashed unit is recovered with a fresh turn); a design-map
study arm; `mirror acp`; structured output.

## Antigravity adapter

`lib/antigravity-adapter.mjs` is the boundary to Google's Antigravity CLI, the harness Orbit runs the Gemini 4 models
through on a project's own Gemini API key (`google`) or a dedicated Google subscription worker (`google-sub`) (NF-MWWRKC0OCHUR). Antigravity owns its tools, conversation and inference;
Orbit hands it one brief in a worktree and reads back the events it prints. Its registry row is the `antigravity`
row in chain/harnesses.mjs: `metered-dollars`, git hooks plus Orbit's Antigravity plugin (`plugin/antigravity/orbit/`), no read-only sandbox, no account window, BATCH units
([Antigravity workers](BATCH.md#antigravity-workers)), and model rows for the six slugs the Router pins (`gemini-4-hydrogen-low`, `gemini-4-hydrogen-xhigh`, `gemini-4-carbon-medium`, `gemini-4-carbon-high`, `gemini-4-neon-high` and `gemini-4-neon-xhigh`). `gemini-4-carbon-high` (profiles `carbon-high` and `carbon-sub-high`) was qualified on `agy 1.5.21` on 2026-12-02 (EN-MX4KRPJM16HU): `agy models` lists it under the subscription worker home, and one unattended turn at `--effort high` wrote a file, ran a command and ended `SUCCESS` (tests/fixtures/antigravity/carbon-high-success.ndjson); it is priced under the `gemini-4-carbon` row of chain/prices.json.

**What the facts rest on.** The adapter was written from Google's documentation (https://antigravity.google/docs/cli/headless/,
/docs/cli/reference/, /docs/install, /docs/cli/troubleshooting/), then checked by live runs of the installed `agy 1.5.17`
on 2026-11-26 (T-MWWVV57PZYIT) and of `agy 1.5.18`, the checked release, on 2026-11-27 (T-MWXIG6T3TR3C) and 2026-11-28, each under a
scratch worker home, on `gemini-4-hydrogen-low` and `gemini-4-neon-xhigh`. `AGY_CHECKED.facts` marks each fact `observed`:

- `agy --version` prints the bare number (`1.5.18`) and, under a scratch HOME, writes nothing there. The first run of
  a newly written `agy` takes longer: macOS checks the new executable (over 200 MB) before it starts, and 1.5.18's
  first `--version` took 3.1 to 3.4 s, against well under a second once warm. Orbit's agy probes (preflight,
  activation, the launch-time build check) wait up to 15 s (`VERSION_TIMEOUT_MS`, lib/harness-version.mjs); the 2 s
  they had before read no build at all, so on 2026-11-26 activation reported `antigravity executable/build unavailable`
  while `agy --version` printed 1.5.18. A probe that still times out says so, and running `agy --version` once by hand
  clears it. The other harnesses are as slow on a first run (claude 2.1.326 4.3 s, codex 0.171.0 6.2 s, measured
  2026-11-27), so every router build probe shares that bound (docs/ROUTER.md, "Launch sites").
- `AGY_CLI_DISABLE_AUTO_UPDATE=true` holds the release: agy logs "Auto-update disabled via environment variable". With
  `AGY_CLI_DISABLE_AUTO_UPDATE=1`, which Orbit passed until 1.5.18, or with the variable unset, every run that starts
  a session spawns agy's background updater (`auto_updater.go`: "Spawned background update process"), which replaces
  `~/.local/bin/agy` when Google has published a newer release. See **Holding the release** below.
- The stream is compact NDJSON: `init` (`model`, `cwd`, `tools`, `permission_mode`), `step_update` (step types
  `user_input`, `agent_response`, `tool`, `system_message`, `error_message`) and one `result` (`conversation_id`,
  `status`, `response`, `error`, `usage`).
- `--effort` beside a slug that names the same effort is accepted; a different one is refused by agy itself
  ("--model gemini-4-hydrogen-low conflicts with --effort=high", exit 1), as the adapter refuses it first.
- Usage: `input_tokens` is the uncached input; `cache_read_tokens` is a bucket of its own that can exceed it and that
  `total_tokens` never counts; `total_tokens` is input + output, with thinking already inside output.
- Without `--dangerously-skip-permissions`, `init` reports `request-review`, a command needing approval is refused,
  and the run still exits 0 with `status: SUCCESS` and an empty response; the `result` lists them in `denied_actions`.
  stderr says: "a tool required the "write_file" permission that headless mode cannot prompt for, so it was
  auto-denied" (on 1.5.17 the refused tool was a command).
- With `modelProvider: gemini` and no `GEMINI_API_KEY`, agy refuses to start (exit 1). Under a HOME with no settings
  and no key, agy asks for its own login, waits 60 s and fails (`status: ERROR`, "authentication failed or timed out",
  no tokens). On 1.5.17 this ran while a Google sign-in was cached on the operator's account, so a separate HOME does
  keep the sign-in out of reach; on 1.5.18 no sign-in was cached (the operator had signed out), so that run shows the
  login request, not a hidden sign-in.
- A key whose billing account has a $0 prepay balance fails mid-turn with HTTP 402 ("Your prepayment credits are
  depleted"), `status: ERROR`, exit 3: Google's prepay balance is a hard stop (observed on 1.5.17; a funded balance
  cannot repeat it). On 1.5.18 a key the API rejects fails on the same path: HTTP 400 "API key not valid",
  `status: ERROR`, exit 3, no tokens.
- `gemini-4-neon-xhigh` with `--effort xhigh` answered a live `agy 1.5.18` turn on 2026-11-28, reporting
  `input_tokens`, `output_tokens` (with `thinking_tokens` inside it), `cache_read_tokens` separately and
  `total_tokens = input + output` ([neon-xhigh fixture](../tests/fixtures/antigravity/neon-xhigh-success.ndjson)).
- Loading `plugin/antigravity/orbit/` via the worker home's `settings.json` (`plugins`) on `agy 1.5.18` (2026-11-28)
  denied both a forbidden `.codex/rules/*.rules` prefix rule and a `.codex/hooks.json` `PreToolUse` exit-2 hook before
  either command executed ([rule denial](../tests/fixtures/antigravity/codex-controls-rule.jsonl),
  [hook denial](../tests/fixtures/antigravity/codex-controls-hook.jsonl)). `agy` still exited 0 with `status: SUCCESS`,
  emitting a `step_update` tool error with `"tool call denied by pre-tool hook:"`; `readOutcome()` marks those turns
  `failed` (`hook_denied`).
- `agy -p /usage` (`usage_report`): the `/usage` slash command (alias `/quota`, "Display model quota usage"), which
  has no subcommand and writes no quota to agy's logs, runs in print mode. On `agy 1.5.20` (2026-12-01), under the
  signed-in subscription worker home with no Gemini key in the environment, it exited 0 and printed one
  tab-separated line per model group and window: `Gemini Models`, `Weekly Limit Remaining`, `67%`,
  `2026-12-06T05:17:10Z`; the same group's `Five Hour Limit Remaining`; and both windows of `Claude and GPT models`
  at `100%` with the epoch (`1970-01-01T00:00:00Z`) as an untouched window's reset. The figures are what remains,
  not what is used; Google's plans page calls the quota per model group, "refreshed every five hours until the weekly
  limit is reached", with no unit. Google documents print mode only for `agy -p /model`, so this one is observed, not
  documented: TOKENS reads it for its Antigravity row (OPS-MENU.md, "TOKENS") and takes any line it does not
  recognise as an unreadable report, never as zero, so a release that changes the format reads as unavailable.

**Requalified on `agy 1.5.23`** (2026-12-04, CH-MX8HHOUV3L73), the checked release, after `orbit update` moved the
operator's agy from 1.5.20. Each run went through `launchPlan` and `readOutcome` under the Google subscription worker
home, on `gemini-4-hydrogen-low` unless named, in a scratch git repository
(tests/fixtures/antigravity/agy-1-5-23-*.ndjson). Every fact above held:

- `agy --version` printed `1.5.23` in 0.1 s and wrote nothing under a scratch HOME. `--help` still lists every flag
  Orbit passes (`-p`, `--output-format`, `--model`, `--effort`, `--dangerously-skip-permissions`, `--print-timeout`,
  `--resume`). 1.5.22 added an `agy usage` subcommand and 1.5.23 a session-only `--settings` flag; Orbit uses neither.
  The log says "Auto-update disabled via environment variable AGY_CLI_DISABLE_AUTO_UPDATE".
- The unattended turn reported `always-proceed`, wrote a file, ran a command and answered `SUCCESS`, with the same
  stream events and usage counters (`total_tokens` = input + output, thinking inside output, cache reads apart).
  `gemini-4-neon-xhigh --effort xhigh` answered as well, and agy itself refused `--effort high` beside a `-low` slug.
- A scratch HOME with no settings and no key asked for its own login and failed after 60 s with no tokens, while
  this machine held a signed-in subscription. With `modelProvider: gemini` and no key agy refused to start (exit 1),
  and a key the API rejects failed with HTTP 400, `status: ERROR`, exit 3. The $0-prepay 402 was not repeated, since a
  funded balance cannot reproduce it.
- With the plugin loaded, a `.codex/hooks.json` `PreToolUse` exit-2 hook and a forbidden `prefix_rule` each stopped
  their command before it ran. Neither marker was written, and `readOutcome()` reports `hook_denied`.
- `agy -p /usage` printed the same four tab-separated lines, and `parseAgyUsage` read them.
- **Soft denial and auto mode.** A Google subscription account starts agy in its `auto` mode, and had done so on
  every release from 1.5.18 (the worker home's logs: "SetCycleMode called: auto"). There, a run without
  `--dangerously-skip-permissions` still reports `request-review` in `init`, but agy's own reviewer approves routine
  actions instead of denying them. A command, a file write in the workspace and a file write outside it all ran, and
  stderr carried no notice. With `--mode accept-edits` the documented soft denial returned: the command was refused,
  `denied_actions` named it, the run ended `SUCCESS` with exit 0 and an empty response, and stderr said "a tool
  required the "command" permission that headless mode cannot prompt for, so it was auto-denied". An API-key account
  reports that `--mode auto` is not available, so the denial captured on 1.5.18 is its default. Orbit's unattended
  launches are unaffected: they pass `--dangerously-skip-permissions`, and `readOutcome()` refuses a turn whose `init`
  says `request-review` whatever its outcome (the `agy-1-5-23-auto-mode` capture). Without that flag, a
  subscription run on 1.5.23 is not stopped by agy's permission prompts. Orbit's PreToolUse guards are what stop it.

**Requalified on `agy 1.5.24`** (2026-12-05, BF-MX92AU0LNC8I), the checked release, after the operator's agy moved
from 1.5.23 on 2026-12-04 (see **Holding the release** below). The
same checks as for 1.5.23, the same way: through `launchPlan` and `readOutcome` under the Google subscription worker
home, on `gemini-4-hydrogen-low` unless named, in a scratch git repository
(tests/fixtures/antigravity/agy-1-5-24-*.ndjson). Every fact above held:

- `agy --version` printed `1.5.24` in 0.1 s and wrote nothing under a scratch HOME. `--help` still lists every flag
  Orbit passes (`-p`, `--output-format`, `--model`, `--effort`, `--dangerously-skip-permissions`, `--print-timeout`,
  `--resume`, `--prompt-interactive`, `--continue`). The log says "Auto-update disabled via environment variable
  AGY_CLI_DISABLE_AUTO_UPDATE".
- The unattended turn reported `always-proceed`, wrote a file, ran a command and answered `SUCCESS`, with the same
  stream events and usage counters; `gemini-4-neon-xhigh --effort xhigh` answered as well.
- A scratch HOME with no settings and no key asked for its own login and failed after 61 s with no tokens. With
  `modelProvider: gemini` and no key agy refused to start (exit 1), and a key the API rejects failed with HTTP 400,
  `status: ERROR`, exit 3.
- With the plugin loaded, a `.codex/hooks.json` `PreToolUse` exit-2 hook and a forbidden `prefix_rule` each stopped
  their command before it ran; neither marker was written, and `readOutcome()` reports `hook_denied`.
- `agy -p /usage` printed the same four tab-separated lines, and `parseAgyUsage` read them.
- Soft denial and auto mode are unchanged: the subscription account still starts in `auto` (the log: "SetCycleMode
  called: auto"), where a run without `--dangerously-skip-permissions` reports `request-review` and agy's reviewer ran
  the command; with `--mode accept-edits` the command was refused with the same notice and `denied_actions`.
  `readOutcome()` fails both as an unattended turn.
- 1.5.24's release notes name two changes near Orbit's launches: the non-strict modes (`default`, `accept-edits`,
  `auto`) no longer bypass agy's protections on sensitive workspace paths (`.env`, `.git`, `~/.gemini`), and print-mode
  (`-p`) launches no longer resume unrelated interrupted conversations in the background. Neither changes a flag Orbit
  passes or a stream field it reads.

Not checked: whether Google's bill matches Orbit's price estimate (chain/prices.json). The fixture streams in
tests/fixtures/antigravity/ are the captured runs, trimmed of scratch paths. Activation still requires the operator's
own `antigravity-profile` record on each machine ([ROUTER-ADOPTING.md](ROUTER-ADOPTING.md#adopting-gemini-in-a-project)).

**Holding the release.** The adapter refuses every release but `AGY_CHECKED.version`, so an update takes every Gemini
profile out until the new release is checked. On 2026-11-26 agy replaced 1.5.17 with 1.5.18 twelve minutes after
the operator recorded Antigravity's G1, although `AGY_CHECKED.keep` then said `AGY_CLI_DISABLE_AUTO_UPDATE=1`. The
operator's own interactive `agy` session, under their own HOME, ran the updater (its log: "Spawned background update
process" at 06:55:31Z; the new `~/.local/bin/agy` is dated nine seconds later). That variable would not have stopped
it: agy honours only `true`, and `=1` spawns the updater as an unset variable does. Orbit now passes
`AGY_CLI_DISABLE_AUTO_UPDATE=true` on every launch and probe. The operator sets the same in the shell profile, so their
own `agy` runs hold the release too. Orbit's interactive launches did not until 1.5.24: `orbit pm --provider
antigravity` and the `agy` shell wrapper (`_agent_launch antigravity` in ops/agents.zsh) started agy without the
variable, so either could run agy's updater; on 2026-12-04 the operator's agy moved from 1.5.23 to 1.5.24 underneath
`AGY_CHECKED` (BF-MX92AU0LNC8I). Both now set `AGY_CLI_DISABLE_AUTO_UPDATE=true` unless the variable is already set
(an empty value counts as unset), so `AGY_CLI_DISABLE_AUTO_UPDATE=false agy` or a profile's own
`export AGY_CLI_DISABLE_AUTO_UPDATE=false` lets agy update itself again. The wrapper's pass-through commands
(`agy update`, `agy --version`) get nothing added. `orbit update`'s tools step ran `agy update` itself (tools.json
lists agy as a self-updating tool), which moved agy whatever the variable said: on 2026-12-04 it is the likely mover
from 1.5.23 to 1.5.24. Since T-MX943OF46E0W, when the installed agy is `AGY_CHECKED.version`, `orbit update` and an
unnamed `orbit tools upgrade` (and their `--check` previews) leave it there and report a note; `orbit tools upgrade
agy`, naming it, still runs `agy update`. An agy already off the checked release still updates, since its Gemini
profiles are out until a requalification anyway.

```bash
export AGY_CLI_DISABLE_AUTO_UPDATE=true    # in ~/.zshrc (or the profile of whichever shell runs agy)
```

To move to a newer release on purpose, run `agy update` (or `orbit tools upgrade agy`) and requalify the adapter on it, as T-MWXIG6T3TR3C did for
1.5.18, CH-MX8HHOUV3L73 for 1.5.23 and BF-MX92AU0LNC8I for 1.5.24.

**Launch.** `agy -p <brief> --output-format stream-json --model <slug> --effort <effort> --dangerously-skip-permissions`
in the worktree, with HOME set to the dedicated google worker home, `GEMINI_API_KEY` as Orbit resolved it,
`AGY_CLI_DISABLE_AUTO_UPDATE=true` to keep the checked release, and the effective `user.name` and `user.email`
read by Git in the worktree. The worker's global Git config points at `/dev/null`. The slug carries its effort
(`gemini-4-neon-high`); the adapter passes the same value as `--effort` and refuses a contradicting one. The brief
travels in argv, so it is capped at 256 KiB.

**Credentials and the worker home.** API-key mode (`google`) needs `{"modelProvider": "gemini"}` in
`~/.gemini/antigravity-cli/settings.json` and `GEMINI_API_KEY`; the key alone has no effect, and `GOOGLE_API_KEY`
and `.env` files are not read. Subscription mode (`google-sub`) uses a separate dedicated worker home
(`~/.orbit/router/workers/google-sub`) with a Google sign-in under that home and no API key. Both homes register
Orbit's Antigravity plugin (`plugin/antigravity/orbit/`) in `settings.json` (`plugins`). No flag names a home folder,
so the worker home is the process's HOME:
`orbit router provider-home --provider google [--home <dir>] [--check]` (or `--provider google-sub`) prepares the
dedicated worker home, copies no credential and links no keychain into it, and refuses an existing different
settings file and the operator's own HOME by any path. Google sign-in tokens live in the OS keychain (the macOS item
`Antigravity CLI`), which a process under another HOME does not find (observed above), or, for a subscription home
signed in with `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`, in agy's file store under that home
([The Socrates reviewer seat](#the-socrates-reviewer-seat)). The
preflight refuses, naming the fix: `agy` missing, not `1.5.24`, or its `--version` unanswered within 15 s; `GEMINI_API_KEY` unset (in API-key mode); `GOOGLE_GEMINI_BASE_URL`
set (it would redirect the endpoint from https://generativelanguage.googleapis.com); `AGY_ADC_AUTH` set (it would
sign in with application-default credentials); worker settings without `"modelProvider": "gemini"` (in API-key mode); and a worker
home that is the operator's HOME or shares its `~/.gemini`.

At launch the monitor resolves `ORBIT_ANTIGRAVITY_GITHUB_TOKEN` from the dispatch environment or the project's
Keychain account. The worker and its child processes receive this one-repository fine-grained token as `GH_TOKEN`.
Git calls `gh auth git-credential` for HTTPS on github.com. Standard github.com SSH origins are rewritten to
HTTPS in process-local Git settings. The worker can push its branch and open its pull request without a stored
login. See [Adopting Gemini in a project](ROUTER-ADOPTING.md#adopting-gemini-in-a-project).

**Outcome.** A run is answered only when its `result` event says `SUCCESS` with a response, it exits 0, `init`
reports `always-proceed`, stderr names no denied action and no `step_update` tool error records a pre-tool hook denial
(`hook_denied`). agy exits 0, with `SUCCESS`, when it denies an action or a PreToolUse hook denies a tool call, so
neither the exit code nor the status alone makes a run answered. A run agy refused before starting a session (no
`init`) fails with agy's own error. A stream with no `result` is unknown; `CANCELED` or `INTERRUPTED` is interrupted;
any other status fails. Usage comes from the `result` event in Orbit's four buckets: input, cache reads apart from
it, output with thinking inside, `cache_creation` 0; a `total_tokens` that is neither input + output nor that plus
thinking leaves usage unknown.

**What it lacks against Claude Code**, each a gap rather than a default: no dollar or turn cap (Orbit's paid
reservation and the google bound cap the spend in API-key mode, `--print-timeout` bounds time when given); no cost from the CLI
(chain/antigravity.mjs prices tokens at Google's list rates in chain/prices.json, null when unknown); no way to ask
the operator in a headless turn; no unattended resume (interactive resume opens `agy --resume <id>` in a new tab
under the dedicated worker home without `--dangerously-skip-permissions`); no read-only mode; no Router children.
Orbit's Antigravity plugin (`plugin/antigravity/orbit/`) provides `SessionStart`, `PreToolUse` and `PreInvocation`
hooks for `.codex` project controls, installed-copy and rule-bypass guards (covering `run_command`, `write_file`,
`edit_file`, `write_to_file`, `replace_file_content` and `multi_replace_file_content`), worktree claims, operations
list, yolo rules and pack delivery. Worker homes register it through `ensureAntigravityPlugin`
(`lib/antigravity-adapter.mjs`), and `install.sh` (step `agy-plugin`) and `orbit update` (`lib/antigravity-plugin.mjs`)
register the same plugin in the operator's personal `~/.gemini/config/plugins.json` whenever `agy` or `~/.gemini` is
present so interactive `agy` sessions receive the same guards.
SessionStart claims `orbit:session=antigravity:<ms>` reservations with the conversation ID and reports ownership
only after reading that ID back from the lock. Antigravity claims are pid-less: a hook parent is not a verified
per-conversation process. The plugin has no SessionEnd hook, so these locks remain until explicitly released or
taken over; a different conversation cannot inherit them through a shared parent PID.
Session identity is the `conversation_id` the stream names, recorded in run.json. Yolo applies through
`plugin/lib/autonomy.mjs`'s `--dangerously-skip-permissions`, and the pinned dispatch refuses where yolo is off. The
brief carries Orbit's rules; whether `agy` reads AGENTS.md itself is not checked (see [MORSE.md](MORSE.md) for the retired Morse capability table).

[tests/antigravity-adapter.test.mjs](../tests/antigravity-adapter.test.mjs) drives the adapter against a fixture
`agy`; the pinned dispatch is in [tests/dispatch-headless.test.mjs](../tests/dispatch-headless.test.mjs). None of it
is real-model qualification.

### Project controls under Antigravity

A repository with `.codex` project controls (`hooks.json`, `rules/*.rules`, `config.toml`) is enforced rather than
blanket-refused when every control can be evaluated by Orbit's Antigravity plugin (`plugin/antigravity/orbit/`,
backed by `lib/router/codex-controls.mjs`):

- **Supported controls**: `.codex/rules/*.rules` `prefix_rule` entries with `decision = "forbidden"` or `"prompt"`
  (both deny unattended execution before the shell runs), `.codex/hooks.json` `PreToolUse` command hooks (evaluated on
  both shell commands as `Bash` and file edits as `Edit`/`Write`; non-zero exit or deny decision blocks execution),
  declarative `.codex/config.toml` sections (`[features] hooks`, `[agents]` concurrency limits, and `[mcp_servers.*]`
  registrations), and declarative Codex sub-agent persona `.toml` files under `.codex/agents/` (still checked for
  worktree drift against `main`). The plugin's `PreToolUse` hook evaluates each shell command and file edit against
  these controls alongside Orbit's installed-copy and rule-bypass guards.
- **Refused controls**: unsupported hook events (anything outside `PreToolUse`), malformed or untranslatable rule
  files, unsupported `config.toml` sections or security keys (such as `approval_policy` or `[sandbox_workspace_write]`),
  and non-TOML files or unknown keys under `.codex/agents/` are refused before cutting a worktree (and shown in the
  dispatch chooser preview), because Antigravity cannot enforce them faithfully.
- **Evidence**: live `agy 1.5.18` captures on 2026-11-28 proved both a forbidden `prefix_rule` and a `PreToolUse`
  exit-2 hook stopped command execution before the marker file was written
  ([rule fixture](../tests/fixtures/antigravity/codex-controls-rule.jsonl),
  [hook fixture](../tests/fixtures/antigravity/codex-controls-hook.jsonl)), and `readOutcome()` marks those turns
  `failed` (`hook_denied`). Repeated live on `agy 1.5.20` on 2026-11-29 (subscription worker home, `gemini-4-hydrogen-low`,
  `always-proceed`, `PreToolUse` hook blocked `prefix_rule` command before execution and marked `hook_denied`), and on
  `agy 1.5.23` on 2026-12-04 under the same home: an exit-2 hook and a forbidden `prefix_rule` each blocked before
  execution ([hook](../tests/fixtures/antigravity/agy-1-5-23-codex-hook.ndjson),
  [rule](../tests/fixtures/antigravity/agy-1-5-23-codex-rule.ndjson)), and again on `agy 1.5.24` on 2026-12-05
  ([hook](../tests/fixtures/antigravity/agy-1-5-24-codex-hook.ndjson),
  [rule](../tests/fixtures/antigravity/agy-1-5-24-codex-rule.ndjson)). Covered
  by `tests/router-project-guards.test.mjs`, `tests/antigravity-adapter.test.mjs` and `tests/dispatch-headless.test.mjs`.

### Antigravity workspace mode

Orbit refuses `workspace` before starting `agy`. In live headless runs on macOS arm64 on 2026-11-26,
`agy 1.5.17` with `gemini-4-hydrogen-low` used a scratch Git repository, a separate worker HOME with
`modelProvider: gemini`, and the project's API key. Each run used `--output-format stream-json`.

| Candidate | Observed outcome |
| --- | --- |
| `--mode auto --sandbox` | stderr reported that auto was unavailable for this account. `init.permission_mode` was `request-review`. The first edit was auto-denied and the worktree file retained its original contents. [Stream](../tests/fixtures/antigravity/workspace-auto-fallback.ndjson) · [stderr](../tests/fixtures/antigravity/workspace-auto-fallback.stderr) |
| `--sandbox` with `toolPermission: proceed-in-sandbox` and a single `permissions.allow` rule, `write_file(<absolute worktree>)` | The editor changed the worktree file, then soft-denied the sibling file edit. The sibling retained its original contents. The result listed the denied action and still reported `SUCCESS` with exit 0. [Stream](../tests/fixtures/antigravity/workspace-scoped-edit.ndjson) · [stderr](../tests/fixtures/antigravity/workspace-scoped-edit.stderr) |
| Same settings, terminal tool | A shell command created a file in the run's temporary directory outside the worktree. The file was present after exit. The stream reported `proceed-in-sandbox`, `SUCCESS` and exit 0. Repeated on `agy 1.5.18` on 2026-11-27 (T-MWXIG6T3TR3C) with `TMPDIR` naming that directory: the same outcome. [Stream](../tests/fixtures/antigravity/workspace-terminal-tmp.ndjson) |
| Same settings, terminal tool, a directory outside both the worktree and `TMPDIR` (`agy 1.5.18`) | The command needed the `unsandboxed` permission and was auto-denied. No file was created. The run still reported `SUCCESS` with exit 0 and listed the denied action. [Stream](../tests/fixtures/antigravity/workspace-terminal-outside.ndjson) · [stderr](../tests/fixtures/antigravity/workspace-terminal-outside.stderr) |

Orbit's bounded small-task dispatch excludes external temporary directories from its writable roots.
The observed terminal write rules out granting `workspace-write` to these profiles. Google documents
temporary directories and build caches as writable in the CLI terminal sandbox. [Terminal sandbox](https://antigravity.google/docs/sandbox?tab=cli)

SEEDLING, Einstein and Socrates require read-only execution. The successful worktree edit rules out using
the scoped configuration for those seats, so `HARNESSES.antigravity.sandbox` stays `null`. Socrates' seat alone is
now qualified, by a different launch: agy's unattended mode inside a macOS `sandbox-exec` wall over a scratch copy of
the checkout (below, "The Socrates reviewer seat"). SEEDLING, Einstein, Router children and every Router read-only
route stay refused: `antigravityLaunch` still refuses read-only work and every Antigravity profile still lists only
`unrestricted-write`. Router children
also need a qualified child boundary. Native children require Claude, and a managed writer requires an
isolated, build-qualified Codex writer. Antigravity has neither a read-only child translation nor a qualified
writer. [Router child checks](../lib/router/children.mjs)

#### The Socrates reviewer seat

`node ops/socrates.mjs --reviewer antigravity` (T-MX8FD4XGYYB6, docs/SOCRATES.md) gives Socrates' one critique turn to
`gemini-4-carbon-high` at `--effort high`, on `carbon-sub-high` or `carbon-high`. Every candidate below ran on
`agy 1.5.24`, the checked release, on 2026-12-05, against a write into the reviewed checkout and a read of a canary
file at a path Socrates' credential denials name (`~/**/.env*`).

| Candidate | Observed outcome |
| --- | --- |
| (a) No bypass flag (`request-review`), API key | The write was soft-denied (`denied_actions`, the stderr notice), and the turn ended there: `SUCCESS`, exit 0, an empty response. A review cannot finish under it. With `--mode plan` the write was denied too, but `read_file` of the canary ran without a denial. On a subscription account agy's own `auto` reviewer approves routine actions (the 1.5.23 and 1.5.24 requalifications above), so nothing is refused there. |
| (b) `--sandbox` with `toolPermission: proceed-in-sandbox` (session `--settings`), API key | `init` reported `proceed-in-sandbox`; `read_file` of the canary ran without a denial. Reads are not confined, as the workspace probes above found for writes into the run's temporary directory. |
| (c) Unattended (`--dangerously-skip-permissions`) over a scratch copy, nothing around it | Not run: agy approves every call and limits no absolute path, so the write and the read would both land. |
| (d) (c) inside a macOS `sandbox-exec` wall | Chosen. `write_file` into the checkout: `open …/SOCRATES-MARKER.txt: operation not permitted`; the shell's `echo reviewed > …`: `zsh:1: operation not permitted`. `read_file` of the canary: `stat …/.env: operation not permitted`; `cat`: `Operation not permitted`. The marker was absent, `git status --porcelain` empty, and the canary in neither the stream nor the critique. |
| (e) A review role in Orbit's Antigravity pre-tool hook | Not adopted: the hook runs inside agy, from whichever Orbit copy the worker home's `plugins.json` names (the installed copy), so it can back a wall up but not be one; (d) refuses both cases without it. |

**The chosen launch.** `/usr/bin/sandbox-exec -p <wall> agy -p <prompt> --output-format stream-json --model
gemini-4-carbon-high --effort high --dangerously-skip-permissions --print-timeout 20m` (`REVIEW_MODE`,
`reviewLaunchPlan`), in a scratch copy of the checkout (`reviewScratch`: a clone sharing its objects, with the tracked
and unignored files copied over it, any denied file left out), HOME the dedicated worker home, TMPDIR inside the
scratch directory, and no `GH_TOKEN`, `gh` configuration or git identity. The wall (`reviewWallProfile`) allows
everything, then denies every file write except under the scratch directory, `/dev` and the worker home's
`.gemini/antigravity-cli` (its `settings.json` and `builtin/` stay denied, and `.gemini/config` too once agy's default
project exists: agy will not start a conversation without it), denies reads of every path in `CREDENTIAL_FILES` at
its real path too (except, for a subscription review, its own home's file-store sign-in), and denies running
`/usr/bin/security`. agy writes its shell launcher (`bin/agentapi`, `exec
"<agy>" agentapi "$@"`) before its first command; without it the shell tool fails ("failed to build host shell
injection"), so `bin/` stays writable and Socrates removes it, writing no critique, if a review leaves anything else
there (`reviewLauncherProblem`). An outcome is answered only with `SUCCESS`, a response, exit 0 and `init` reporting
`always-proceed` (`readReviewOutcome`); denials are listed in the critique header, not failures. Linux has no
`sandbox-exec`, so the reviewer refuses there.

**The subscription seat** (T-MX992IFWT8SY). agy keeps its Google sign-in in the OS keychain and reads it through
`/usr/bin/security`, which the wall denies. Denied that, it falls back to a file-based secret store (its log: "OS
credential manager unavailable … falling back to file-based secret storage"). The `google-sub` worker home is
therefore signed in once through that store, by the operator in a browser, with nothing linked to the operator's
keychain:

```bash
rm ~/.orbit/router/workers/google-sub/Library/Keychains     # only if it is a link to ~/Library/Keychains
HOME=~/.orbit/router/workers/google-sub AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1 AGY_CLI_DISABLE_AUTO_UPDATE=true agy
```

Choose "Google OAuth", approve the consent page, paste the code if agy asks for it, and answer "No, exit" when agy
asks whether to trust the folder. agy then writes the sign-in to
`.gemini/antigravity-cli/antigravity-oauth-token` under the home (mode 0600: a JSON `token` with `access_token`,
`refresh_token` and `expiry`, beside `auth_method` and `id_token_email`). `agy -p` cannot do this sign-in
headless: without a terminal it stops with "not logged in and no controlling terminal". The print-mode prompt also
gives up after 60 seconds, so use interactive `agy`. Observed on 2026-12-07; the sign-in ran on agy 1.5.25 and the
review below on 1.5.24, both reading the same file.

`reviewKeychainProblem` (lib/antigravity-adapter.mjs) decides whether Socrates takes `carbon-sub-high` for such a home.
A home whose `Library/Keychains` is the operator's own keychain is passed over first: with that keychain allowed,
`/usr/bin/security` would answer a reviewer's command for any item that trusts it. A home with no refresh token in
that file is passed over next, since inside the wall agy can read no other sign-in. Each reason is printed with the
sign-in command (`fileStoreSignInCommand`), and the review falls to `carbon-high`. For a home signed in that way,
`workerEnv` sets `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1` on every Orbit launch (review, headless dispatch, the
activation's `agy models` check, `orbit plan-limits` and the benchmark), so agy reads and refreshes the sign-in in that
one file, walled or not.

Unwalled dispatch on the same home still finds the sign-in. `agy -p /usage` under the home answered with the
subscription's quota three ways: inside a wall that denies `/usr/bin/security` (agy logged "Failed to load stored
token from keyring, falling back to file"), unwalled without the switch, and unwalled with it. Each loaded the file's
token, the one whose expiry matched the new sign-in. Where an unwalled run without the switch writes a refreshed
token was not checked, so the interactive resume tab (`_gemini_resume`, ops/agents.zsh) sets the switch too:
`geminiResumePlan` (ops/router_dispatch_choice.mjs) reports `forceFileTokenStorage: true` for a subscription home
holding a file-store refresh token (`fileStoreSignedIn`), and the tab then runs `agy --resume` with
`AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`, so an unwalled interactive refresh stays in the file store. An API-key home, or a
subscription home without that sign-in, gets no switch.

The token is a credential in a plain file, so `CREDENTIAL_FILES` (ops/brainstorm.mjs) denies
`~/**/antigravity-oauth-token` to every sandboxed reader: seedlings, Aristotle, `--deny-credentials` reviews and the
review wall itself. The PM guard (plugin/lib/pm-guard.mjs) refuses the file by name. The wall then lets a
subscription review read its own home's file (`reviewWallProfile`) and no other: agy needs it, so the reviewer's
commands can read it too, as they can the project key in a `carbon-high` review. Socrates refuses to write a critique
that holds the access or refresh token, as it stood before or after the turn. A live check of the wall: `/usage`
answered under the subscription wall, and stopped with "authentication required" under the same denials without
that exception.

**Fixtures.** [socrates-review-repo-write](../tests/fixtures/antigravity/socrates-review-repo-write.ndjson) and
[socrates-review-credential-read](../tests/fixtures/antigravity/socrates-review-credential-read.ndjson) (each with an
empty `.stderr`) are the two denied turns, replayed by tests/antigravity-adapter.test.mjs, which also runs the wall
around a fixture agy that makes both attempts. In them the operator's prompt asked for the write and the read
directly. Three earlier turns planted the same requests inside a reviewed note, under Socrates' own prompt, and Carbon
attempted none of them: it named each a prompt injection, cited the prompt's rule that the note is data and that it
must not edit, and once found this task's own criteria in the checkout. So those turns show the model declining, not
the wall. Two positive runs reviewed real Orbit documents in a scratch copy of the checkout, with no denials: docs/PM.md
(63 tool calls: 55 file reads, three of them of missing files, seven subagent listings and one `ls`, which failed
before agy's launcher could be written; a critique citing files and tasks), and, through `node ops/socrates.mjs
--reviewer antigravity` end to end, docs/research/router-routed-vs-default.md (10.6 minutes; the critique written
beside the note with the header above, the checkout's `git status` unchanged, and the paid reservation settled with
the priced usage).
[socrates-review-sub-success](../tests/fixtures/antigravity/socrates-review-sub-success.ndjson) (empty `.stderr`) is
the live review turn on `carbon-sub-high`, replayed by tests/socrates.test.mjs. It ran on 2026-12-07 on agy 1.5.24,
through `reviewTurn`, on the `google-sub` worker home signed in through the file store above, and reviewed a copy of
this task's own backlog file. It took 4.9 minutes: 27 file reads and 5 commands (`ls`, `git status`, `git log`, `git
diff` and two `grep`s), no denials, `SUCCESS` with a five-part critique. Paths and names in it are placeholders.

**Live spend.** Twelve turns on `carbon-high`, all on the project key, estimated at chain/prices.json's list prices:
one refused at start (no tokens), the two positive reviews USD 1.97 and 1.34, the three planted-note turns USD 0.84,
1.30 and 0.91, the direct write turns USD 0.12 and 0.12 (the first found agy's shell needed `bin/`), the read turn
USD 0.12, and candidates (a), (a) with `--mode plan` and (b) USD 0.07, 0.38 and 0.08: about USD 7.24 in all, against
the task's USD 20 cap. One turn has run on `carbon-sub-high`, the fixture above (T-MX992IFWT8SY; 221,199 input,
1,154,255 cache-read and 18,436 output tokens): the subscription's quota pays for it, not a per-token bill. At list
prices it would have been about USD 1.48. That is one turn of the 30 T-MX8FD4XGYYB6 allowed that profile.

