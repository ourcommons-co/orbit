# Codex packaging for Voyager

Research for RS-MUXMYWHKJUSG, written by Codex on **2026-10-07**. Installed CLI read: **codex-cli 0.160.1**
(the dispatch cited 0.160.0). **Verified** means observed in the named primary source on that date, not that
Voyager has been installed or tested. Web documentation is current, not a version-pinned specification for
0.160.1. **Inferred** marks a conclusion or proposed layout requiring F1 verification. Commands below that
install anything are proposals only. No plugin was installed and no global configuration was changed.

## Questions

1. what a Codex plugin bundles (skills, MCP connectors, assets; whether a command can ride on PATH as a Claude plugin's bin/ does)
2. its manifest and marketplace formats, and how a local checkout serves one, the pattern Orbit's .claude-plugin/marketplace.json uses for Claude
3. whether one directory can be both a Claude plugin and a Codex plugin, and the smallest split when it cannot
4. how a Codex skill reaches a bundled command or helper (PATH, an MCP connector, or neither)
5. the Codex equivalents of ${CLAUDE_PLUGIN_DATA} for state and of implicit versus explicit skill invocation for voyager:author
6. what has no equivalent (AskUserQuestion, hooks, bin/) and the fallback

## Findings

Each subsection uses the date and CLI version above. Vendor paths describe vendor formats; proposed Voyager
paths are those in the amended [design's Architecture tree](../DESIGN.md#architecture) and Delivery table.

### 1. Bundle contents and PATH

**Verified — documentation, 2026-10-07; local CLI 0.160.1.** Plugins package skills, optional MCP configuration,
connector mappings and assets. [OpenAI's plugin architecture](https://developers.openai.com/plugins/concepts/plugins)
describes the bundle; [skill concepts](https://developers.openai.com/plugins/concepts/skills) include scripts,
references and templates as resources. A bundled executable is therefore a resource, not automatically a shell
command. Claude explicitly adds plugin `bin/` to its Bash tool's PATH in its
[manifest reference](https://code.claude.com/docs/en/plugins-reference#standard-layout).

**Inferred — bounded negative.** No corresponding automatic Codex `bin/` PATH contract was found in the
[packaging reference](https://developers.openai.com/plugins/build/plugins), the skill documentation or CLI help.
This is not proof that no implementation ever does it. Voyager should keep an explicit command link and an
absolute-path fallback; it need not introduce MCP to launch its existing command.

### 2. Manifests, marketplaces and a local checkout

**Verified — documentation, 2026-10-07; local CLI 0.160.1.** OpenAI now recommends a portable root manifest;
the Codex compatibility manifest remains supported. The
[manifest field table](https://developers.openai.com/plugins/deploy/submission#automatically-provide-submission-and-review-information)
distinguishes root identity, OpenAI extensions and compatibility fields. For the compatibility format,
`name`, `version`, `description`, `author.name` and `skills` cover this skill-only package. The
[Agents API packaging example](https://developers.openai.com/api/docs/guides/agents-api/tools/plugins)
independently shows `.codex-plugin/plugin.json` with `skills: "./skills/"`; referenced paths are rooted inside
the plugin and start with `./`.

**Inferred — proposed Voyager compatibility manifest**, deliberately explicit for this CLI baseline rather
than depending on Claude manifest fallback. Public-directory submission is outside this task.

```json
{
  "name": "voyager",
  "version": "0.1.0",
  "description": "Document authoring and review",
  "author": { "name": "Voyager" },
  "skills": "./skills/"
}
```

**Verified — documentation, 2026-10-07; local CLI 0.160.1.** The
[marketplace reference](https://developers.openai.com/plugins/build/plugins#marketplace-metadata) uses
`.agents/plugins/marketplace.json`, a catalog name and `plugins` entries with source and policy metadata.
Relative sources resolve against the marketplace root. Local installation uses a cached copy; editing the
checkout alone is not a refresh guarantee.

**Inferred — proposed Voyager catalog** at that location, pointing at the same repository root as Claude:

```json
{
  "name": "voyager",
  "interface": { "displayName": "Voyager" },
  "plugins": [{
    "name": "voyager",
    "source": { "source": "local", "path": "./" },
    "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
    "category": "Productivity"
  }]
}
```

**Verified — installed commands, 2026-10-07, 0.160.1.** Selected verbatim help output (no install commands run):

```text
$ codex --version
codex-cli 0.160.1
$ codex plugin --help
Manage Codex plugins
Usage: codex plugin [OPTIONS] <COMMAND>
Commands:
  add          Install a plugin from a configured or remote marketplace
  list         List plugins available from configured and remote marketplaces
  marketplace  Add, list, upgrade, or remove configured plugin marketplaces
  remove       Uninstall a plugin and remove its local cache
$ codex plugin add --help
Usage: codex plugin add [OPTIONS] <PLUGIN[@MARKETPLACE]>
$ codex plugin marketplace add --help
Usage: codex plugin marketplace add [OPTIONS] <SOURCE>
  <SOURCE>
          Marketplace source: a local path, owner/repo[@ref], HTTPS Git URL, or SSH Git URL
```

**Verified — Orbit source, 2026-10-07; CLI baseline 0.160.1.**
[Orbit's catalog](../../../.claude-plugin/marketplace.json) names `orbit` and uses `source: "./plugin"`;
[its plugin manifest](../../../plugin/.claude-plugin/plugin.json) names `orbit`.
[install.sh](../../../install.sh) registers the checkout with `claude plugin marketplace add` and installs
plugins with `claude plugin install`. Voyager's root source differs because its skill and command are at its
repository root, not Orbit's `plugin/` subdirectory.

**Inferred — F1 installer shape.** `voyager install codex` should register the checkout with
`codex plugin marketplace add <checkout>`, then run `codex plugin add voyager@voyager`, and separately link
`bin/voyager` into an existing PATH directory. Refresh must cover both the checkout command and Codex's copied
skill/resources. Test refresh and repeated install in an isolated HOME/CODEX_HOME before documenting update
semantics. This note establishes syntax and layout, not successful installation of that proposed catalog.

### 3. One directory or separate packages

**Verified — documentation, 2026-10-07; local CLI 0.160.1.**
[Claude's reference](https://code.claude.com/docs/en/plugins-reference#manifest-file) places its manifest under
`.claude-plugin/` and components at the root. [OpenAI packaging](https://developers.openai.com/plugins/build/plugins#plugin-structure)
accepts compatibility manifests and root skill directories, including Claude-compatible manifests; its local
marketplace discovery also includes the Claude catalog location.

**Inferred.** One directory can serve both hosts. A Claude-only metadata directory might even suffice through
compatibility loading, but that is not a tested equivalence of the complete catalogs or lifecycle behavior.
The smallest independently specified split proposed here is two small manifests and two catalogs, with **no
split of the runtime or skill**. Native Codex metadata avoids depending on undocumented handling of Claude-only
fields. A portable root manifest is another documented option, not an additional Voyager requirement. No
second source repository, generated skill copy, or host-specific templates are needed.

### 4. Reaching the command

**Verified — documentation, 2026-10-07; local CLI 0.160.1.** Codex exposes each skill's file path with its initial
metadata in [Build skills](https://learn.chatgpt.com/docs/build-skills). The
[MCP reference](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) supports local STDIO commands and remote
Streamable HTTP servers. MCP is a supported tool transport, not automatic conversion of an arbitrary CLI or
HTTP review server into MCP tools.

**Inferred.** Keep the shell command surface. From the loaded `skills/author/SKILL.md`, resolve the plugin root
two directories above the skill directory and invoke its `bin/voyager` by a quoted absolute path (or `node`
plus that path). Do not resolve it against the adopting project's working directory. Keep the separate PATH
link for terminal use and Orbit's optional command detection. The command must resolve its templates and
contracts relative to its own real location, so either the checkout or the cached package is self-contained.
F1 must test this with spaces in paths and from an unrelated working directory. Adding an MCP wrapper is
unnecessary scope and would change the command-only boundary of the design.

### 5. State and invocation

**Verified — documentation, 2026-10-07; local CLI 0.160.1.**
[Codex plugin hook variables](https://learn.chatgpt.com/docs/hooks#plugin-bundled-hooks) include `PLUGIN_ROOT`
and writable `PLUGIN_DATA`, plus `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PLUGIN_DATA` aliases. That promise is for hook
commands. [Claude's environment table](https://code.claude.com/docs/en/plugins-reference#where-each-variable-resolves)
also distinguishes skill-text substitution from process environment: ordinary Bash commands do not receive
these variables automatically.

**Inferred.** There is a Codex data equivalent in hook execution, but no established skill-shell equivalent
here. Keep Voyager's shared resolver: `${CLAUDE_PLUGIN_DATA}` if actually supplied, else
`$XDG_STATE_HOME/voyager` or `~/.local/state/voyager`. No hooks are added merely to export a variable. Shared
state code and record formats do **not** mean host-owned directories are physically shared. Cross-host reuse
requires commands to resolve the same directory; this note neither migrates state nor guesses cache paths.

**Verified — documentation, 2026-10-07; local CLI 0.160.1.**
[Build skills](https://learn.chatgpt.com/docs/build-skills#how-codex-uses-skills) documents `/skills` and `$` for
explicit invocation, description matching for implicit invocation, and default-true `allow_implicit_invocation`.
[Submission validation](https://developers.openai.com/plugins/deploy/submission-errors) identifies a plugin
skill with `plugin-name:skill-name`.

**Inferred.** Keep shared front matter `name: author`, plugin identity `voyager:author`, and implicit invocation
enabled. Use the installed selector through `/skills` or `$`; F1 verifies its exact display/spelling rather
than promising `$voyager-author`. A standalone symlink named `voyager-author` does not establish that alias:
its unchanged front matter still says `author`. The legacy fallback must report the discovered skill name
and avoid loading it alongside the plugin. No Codex-only skill metadata file is needed for default invocation.

### 6. Missing equivalents and fallback

**Verified — documentation, 2026-10-07; local CLI 0.160.1.** The
[app-server protocol](https://developers.openai.com/codex/app-server#toolrequestuserinput) documents
`tool/requestUserInput`; Codex is not universally incapable of asking structured questions.
[Hooks](https://learn.chatgpt.com/docs/hooks) documents lifecycle events and explicit trust review for plugin
hooks. Hooks therefore have an equivalent, although support and policy differ by execution surface. The
installed `codex --help` also describes an enabled-hook trust option; this research did not use it.

**Inferred.** There is no established drop-in `AskUserQuestion` contract across Codex hosts/modes. Use an
available host question tool; otherwise end the turn with a plain question. Retain the written question and
route for headless work. No automatic `bin/` PATH equivalent was established (finding 1), so retain the command
link or absolute invocation. Hook parity is irrelevant to Voyager's deliberately hook-free skill.

**Verified — Orbit source, 2026-10-07; CLI baseline 0.160.1.**
[ops/tab_status.mjs](../../../ops/tab_status.mjs) exports `endsOnQuestion` and `codexStatus`: a completed turn
whose last message ends in a question becomes `waiting`; an outstanding `request_user_input` also becomes
`waiting`. This is the actual code supporting the fallback, not a claim that every current Codex mode forbids
the question tool.

## Shared layout

**Inferred — proposed**, mirrored in the amended design. `S` means shared by both hosts, `C` Claude-only,
`X` Codex-only. Every file below has an owner; directory annotations apply to all unnamed implementation
files within them. Angle brackets retain the design's category and session placeholders.

```text
voyager/                                 S: one repository root
├── .claude-plugin/
│   ├── plugin.json                      C: Claude manifest
│   └── marketplace.json                 C: Claude catalog, root source
├── .codex-plugin/plugin.json             X: explicit compatibility manifest
├── .agents/plugins/marketplace.json      X: Codex catalog, root source
├── skills/author/SKILL.md                 S: name author; one workflow
├── templates/<category>/
│   ├── TEMPLATE.md                      S: all eight categories
│   └── EXAMPLE.md                       S: each category's example
├── contracts/
│   ├── contracts.schema.json            S: validator contract
│   └── examples.json                    S: fixtures
├── bin/voyager                           S: same command, different host PATH setup
├── lib/                                 S: all runtime implementation files
│   ├── state.mjs                        S: resolver
│   ├── contracts.mjs                    S: validation
│   ├── markdown.mjs                     S: serialization
│   ├── sessions.mjs                     S: records and locking
│   ├── server.mjs                       S: review server
│   ├── pairing.mjs                      S: window pairing
│   └── debate.mjs                       S: provider adapter
├── reader/
│   ├── page/                            S: all page assets
│   └── VoyagerReader.swift              S: optional native presenter
├── install.sh                           S: installer, small per-host branches
└── tests/                               S: common tests plus both host fixtures
```

The smallest split is metadata, not separate component trees. The installer and state resolver have host
branches within shared files. No MCP server or hooks are proposed. State remains outside this tree using the
design's `index.json`, `sessions/<rs-id>.json`, `debates/<dq-id>.json`, `debates/<dr-id>.json`,
`debates/<dr-id>/transcripts/` and `server.json`: all shared formats at the chosen state root.

## Limitations

- **Inferred:** F1 still owes an isolated install/refresh smoke test, exact skill selector check, executable
  permission/resource packaging check, PATH resolution and state tests. Help and documents cannot prove those
  end-to-end behaviors. Tests must use a temporary HOME/CODEX_HOME, not the operator's installation.
- **Inferred:** No automatic Codex `bin/` PATH behavior was verified. Keep the separate command link and loaded
  skill's absolute command path. Installing the plugin alone does not promise a terminal `voyager` command.
- **Inferred:** No universal `AskUserQuestion` replacement or skill-shell data-variable injection was verified.
  Keep terminal/headless question fallbacks and XDG state. Hooks and hook data variables exist; saying Codex
  has neither would be wrong. A host-owned state directory is not shared with the other host by implication.
- **Inferred:** Keep the skills-directory route only as an explicit fallback for older clients, with its actual
  front-matter name and no duplicate plugin skill. It is not the recommended Codex packaging anymore.
- **Inferred:** This is local CLI packaging research, not a claim of public-directory eligibility or hosted
  execution of Voyager's local reader. Operator decisions 20–22 and the reader/debate contracts are unchanged.

## Changes to the design

The following are the exact replacement paragraphs and rows in [DESIGN.md](../DESIGN.md), grouped by location.
The Architecture tree additionally gains the two Codex metadata files above and identifies the shared skill,
command and installer. No Voyager runtime is implemented here.

### Baseline: installed software

```markdown
- Claude Code 2.1.285 and Codex CLI 0.160.0 are installed. Claude Code's plugin reference (code.claude.com,
  "Plugin manifest reference", read 2026-10-07): standard layout `skills/<name>/SKILL.md`, `commands/`, `hooks/`,
  `bin/` ("Files here are on the Bash tool's PATH while the plugin is enabled"), `${CLAUDE_PLUGIN_DATA}` for state
  kept across updates, and `claude plugin validate`. Claude Code's Markdown renderer emits OSC 8 hyperlinks for
  `http://` and `https://` URLs only (its issue tracker: "Markdown links with custom URL schemes ... not rendered
  as OSC 8 hyperlinks"; "OSC 8 hyperlinks not clickable in agent view output pane" is an open report). Codex's
  skills documentation (learn.chatgpt.com "build-skills", read 2026-10-07): skills are `SKILL.md` files under
  `.agents/skills` in the repository, `$HOME/.agents/skills` or `/etc/codex/skills`, with `name` and `description`
  required, invoked with `$skill-name` or `/skills` or implicitly; `codex plugin add|list|marketplace|remove`
  exists in 0.160.0. The follow-up [Codex packaging research](research/codex-packaging.md) reads the plugin
  format and CLI 0.160.1 on 2026-10-07; section "Architecture" adopts its shared layout.
```

### Decisions: row 17

```markdown
| 17 | Packaging: a separate repository `voyager`, a Claude Code plugin served from its checkout through a local marketplace like Orbit's, and a Codex plugin with `.codex-plugin/plugin.json` and `.agents/plugins/marketplace.json`, installed by `voyager install codex`; one shared skill and runtime | recommended | Architecture |
```

### Architecture: State

```markdown
**State.** `${CLAUDE_PLUGIN_DATA}` when set (Claude Code creates `~/.claude/plugins/data/voyager/` and keeps it across
updates), else `$XDG_STATE_HOME/voyager` or `~/.local/state/voyager`: `index.json` (document id → local path, so a
link survives a rename), `sessions/<rs-id>.json`, `debates/<dq-id>.json`, `debates/<dr-id>.json` and
`debates/<dr-id>/transcripts/`, `server.json` (port, token, pid). Nothing of this is written into a repository.
This is one shared resolver and record format, not a promise of one physical directory across hosts. Neither
host documents exporting its plugin data variable into an ordinary skill shell: Claude substitutes it in skill
text, and Codex documents `PLUGIN_DATA` plus the Claude alias for hook commands. Voyager has no hooks and keeps
the XDG fallback for shell-launched commands; it does not guess a host cache or data path.
```

### Architecture: Codex distribution and activation

```markdown
For Codex: the [packaging research](research/codex-packaging.md) (RS-MUXMYWHKJUSG, 2026-10-07, CLI 0.160.1)
recommends a real local-marketplace plugin. The same repository root carries `.codex-plugin/plugin.json`
(`skills: "./skills/"`) and `.agents/plugins/marketplace.json` beside the Claude metadata; both hosts consume
`skills/author/SKILL.md`, templates, contracts and `bin/voyager`. `voyager install codex` registers the checkout
with `codex plugin marketplace add <checkout>` and installs `codex plugin add voyager@voyager`, then links the
command into a directory already on PATH. It must report either stage's failure, avoid a duplicate standalone
skill, and refresh the Codex install when updating the checkout. Codex's cached plugin is not a live symlink.
No automatic plugin `bin/` PATH contract was found; the skill can also resolve the absolute `bin/voyager` path
from the loaded skill file, two directory levels above `skills/author`, without assuming the project CWD.

Codex supports explicit selection through `/skills` or `$` and implicit selection from the description; keep
`name: author` and implicit invocation enabled. The plugin identity is `voyager:author`; F1 verifies the selector
exposed by the installed CLI instead of promising a directory-derived `$voyager-author` alias. The former
skills-directory symlink is only an explicit compatibility fallback for clients without plugin support, with
the command link and XDG state retained. Codex's question tool is host/mode dependent, so the portable fallback
remains a plain terminal question ending the turn (ops/tab_status.mjs detects it). Codex has hooks, but Voyager
uses none; its documented hook data variables do not establish a skill-shell state environment.
```

### Authoring: question instruction

```markdown
> **3. Ask only what evidence cannot settle, one at a time.** A question is warranted only when the answer could
> change scope, the result or who is allowed to decide, and nothing you can read settles it. Never ask what the
> conversation, the task, a decision line or an answered Voyager question already settled; never ask the same
> question twice. Each question names the options with your recommendation first and why. In an interactive
> Claude session ask with AskUserQuestion, one call, one question; in Codex use its question tool when available,
> otherwise a plain prompt that ends the turn;
> in a headless session (`claude -p`, `codex exec`, a chain unit) ask nothing: write the question into the document
> (step 5) and, if it is required, route the task as the agent brief says.
```

### Authoring: Provider fallback

```markdown
**Provider fallback.** AskUserQuestion → the host's question tool when available, otherwise a plain prompt
(Codex) → a written question plus a route (headless). `${CLAUDE_PLUGIN_DATA}` when actually supplied → the XDG
state dir. Claude's plugin `bin/` on PATH → `voyager install codex` links the command, or the skill resolves its
bundled command by absolute path. Select the Codex plugin's `author` skill through `/skills` or `$`; no standalone
`$voyager-author` alias is promised. The shared skill and runtime need no hooks or MCP server.
```

### Delivery: F1

```markdown
| F1 | Repository scaffold: both host manifests and local marketplaces, shared skill/runtime layout, `install.sh`, `voyager where`, `voyager install codex` (plugin install plus command link; explicit legacy skill fallback), state dir resolution, tests harness | `.claude-plugin/`, `.codex-plugin/plugin.json`, `.agents/plugins/marketplace.json`, `bin/voyager`, `lib/state.mjs`, `install.sh`, `tests/` | RS-MUXMYWHKJUSG: [Codex packaging note](research/codex-packaging.md) | 2 | `claude plugin validate .`; `node --test`; isolated HOME/CODEX_HOME plugin install, list and refresh smoke test; resolve the loaded skill's command; verify the CLI selector, PATH link, XDG fallback and no duplicate skill |
```
