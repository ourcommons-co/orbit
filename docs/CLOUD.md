# Orbit in cloud Claude Code sessions

[Documentation index](README.md)

A cloud session (claude.ai/code, the Claude apps' cloud sessions, a project's cloud threads) runs Claude Code in an
ephemeral Linux container on a fresh clone of each repository. Claude Code sets `CLAUDE_CODE_REMOTE=true` there, and
Orbit's cloud mode (`plugin/lib/cloud.mjs`) keys off it. `ORBIT_CLOUD=1` or `0` overrides the detection.

Cloud mode keeps what can work in a container and refuses, with the reason, what cannot. It is not a remote copy of
the operator's machine. What it changes:

- **Guards that keep working.** Orbit's plugin hooks run wherever the plugin is installed. In a project's cloud thread
  Claude Code runs none of a repository's own `.claude/settings.json` hooks, so the plugin's **cloud bridge**
  (`plugin/hooks/cloud-project-hooks.mjs`) runs each adopted repository's PreToolUse hooks itself, in that
  repository's root with `CLAUDE_PROJECT_DIR` set to it, and passes on the first block. A repository's production
  guard therefore still refuses production writes in a cloud thread. A session started inside one repository is left
  to Claude Code, which runs that repository's hooks itself. `ORBIT_CLOUD_PROJECT_HOOKS=0` turns the bridge off.
- **Context.** The cloud-session hook tells each session it is in cloud mode, names the adopted repositories it can
  see, and gives the session-branch, REST and setup rules below. The operations list reaches a project thread that
  starts above its clones.
- **Per-session setup.** At a cloud session's start the cloud-session hook fetches each adopted repository's base
  branch (a clone may start on another branch) and runs its `cloud.setup` command ([CONFIG.md](CONFIG.md#keys)) in the
  background, once per container. It also links the `orbit` command onto `PATH` when Orbit's own repository is one
  of the clones. `orbit cloud doctor` shows how far setup got and what else works; `orbit cloud setup` runs it in the
  foreground.
- **GitHub.** An Anthropic-hosted cloud session's GitHub proxy refuses the GraphQL API, which `gh pr …` uses, and
  serves the REST API. `orbit status` reads your pull requests through REST when GraphQL is refused
  (`lib/gh-rest.mjs`). Agents use `gh api` for the rest.
- **Branches.** A cloud session can push only its own `claude/…` branch. Work there instead of cutting per-task
  worktrees, and declare the task in the pull request where the project's rules accept that (for example an
  `Implements: <id>` line).

## What does not work in the cloud

`orbit` refuses these in a cloud session (exit 3) and says why; run them on the operator's machine:

| Command | Why not |
|---|---|
| `orbit dispatch`, `orbit drain`, `orbit chain run/start/launch`, `orbit review`, `orbit socrates`, `orbit bugbash`, `orbit einstein run` | They launch headless agents (`claude -p`, `codex exec`). A cloud container has no signed-in Claude Code to launch, and its children would die with the session and could not push their branches. For parallel work, use a project's cloud threads. |
| `orbit pm` (the interactive session), `orbit pm mint`, `orbit pm critique`, `orbit aristotle` | They start new model sessions. `orbit pm status`, `health` and `orbit-info` still run. |
| `orbit land`, `orbit maintain`, `orbit einstein schedule`, `orbit load` | Long-running loops and launchd jobs on the operator's machine. |
| `orbit update`, `orbit adopt`, `orbit deck` | A cloud session is a fresh clone with no installed copy; Agent Deck is a macOS app. |
| `orbit wt` | Per-task worktrees and branches; a cloud session pushes only its own branch. |

The zsh layer (the Ops menu, `wt`, `task`), Ghostty, Keychain secrets and the Router's Codex and Antigravity seats
have no cloud form.

## Setting it up

1. **Add Orbit's plugin to your claude.ai account** at claude.ai/customize/plugins, by adding Orbit's repository
   as a marketplace or uploading its `plugin/` folder. Cloud sessions load account plugins; they do not add the
   marketplaces a repository declares. Without it, none of the guards or context above reach a cloud session.
2. **Paste the environment setup script** that `orbit cloud setup-script` prints into the cloud environment's
   Setup script (the project's environment, for project threads). It installs machine tools only (zsh, ShellCheck,
   jq, corepack); the environment caches it.
3. **Set `cloud.setup`** in each adopted repository's `.orbit/config.json` to the command that installs its
   dependencies, such as `npm ci` or `pnpm install --frozen-lockfile`.
4. **Attach Orbit's own repository** to the project or session when you want the `orbit` command; the plugin's
   guards work without it.

Then `orbit cloud doctor` in a new session reports each part.
