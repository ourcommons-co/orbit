# Voyager (working name Folio): document authoring and review beside Orbit (proposed design)

**Status: a proposed design, not a shipped feature.** Written on 2026-10-07 for DO-MUXJEOBM19FY from the settled
requirements of the markdown-viewer brainstorm and a recheck of the repository at `ad67354` (the brainstorm read
`4cac4fa`; the eleven commits between them changed docs/PROGRAM.md, the backlog and ops/ops_menu.zsh, none of the
interfaces this design builds on). Nothing in this document works yet: every `voyager ...` command, file and window
behaviour below is **proposed** unless a paragraph says **verified**, which means it was read in this repository or
in installed software on 2026-10-07 and names its source. Decisions the operator still owns are marked **operator
decision** and collected in "Decisions". The implementation breakdown is in "Delivery"; this task dispatches none
of it.

Voyager (the name the operator chose on 2026-10-07; the brainstorm called it Folio) is a **separate plugin** that works beside Orbit. It has three parts, each with its own
boundary:

1. **one authoring skill**, `voyager:author`, which writes and self-checks a document of one of eight categories
   from a template, asks the operator only what evidence cannot settle, and offers a review link once the draft
   exists;
2. **a template library**: eight templates, each with a curated example from one fixture project, versioned, with
   project overrides;
3. **a local reader helper**, `voyager` (a command, a small local server and, recommended, a thin native window), which
   opens a labelled document in its own window paired with the agent's Ghostty window, collects the operator's
   answers, and hands them back bound to the revision they answered. The reader is **replaceable**: everything the
   skill depends on is the helper's command surface and the records in "Contracts", not a particular window.

Voyager is not `/unblock` (plugin/commands/unblock.md stays the backlog-only clustered Q&A with its own worktree and
landing flow), not a task-dispatch surface (ops/backlog.zsh and ops/backlog_view.mjs keep Enter-opens and
d-dispatches), and not an approval gate: reading is optional, and nothing the reader does authorises execution,
publishing or merging.

## Baseline

What exists today, read on 2026-10-07 at `ad67354`, and what this design preserves of it.

**Verified in this repository.**

- plugin/commands/unblock.md: `/unblock` edits task files only, on a `chore/refresh-unblock-<date>` branch in its own
  worktree, asks cluster by cluster with one AskUserQuestion per cluster, writes `Operator decision (YYYY-MM-DD):`
  lines, and lands one backlog-only PR. Voyager never invokes it and never extends it; a Voyager question is a document
  question, not a backlog hold.
- ops/backlog_mint_brief.mjs: the mint session's interview ("Interview the operator until you know what is wrong
  or wanted, why, and what done looks like"), the kind pick from `KINDS` with the template read as rules, `lint`,
  and ONE blocking AskUserQuestion that confirms the task and collects landing consent. docs/TEMPLATES.md and
  templates/kinds/*.md define the kinds and their `required` tags; `ops/backlog_cli.mjs lint` enforces `covers`.
  A Voyager `minted-task` document is this task file: Voyager reuses the interview and the kind rules and adds nothing
  to the front matter.
- ops/backlog_cli.mjs `parseTask` takes the YAML front matter and keeps the rest as `body`; `lint` checks the front
  matter fields and never the body. So a Voyager label in the body (an HTML comment after the front matter) is
  invisible to the backlog. tests/voyager-design.test.mjs pins this with a task file that carries one.
- chain/plan-check.mjs `parsePlan` splits a plan into front matter and body the same way; docs/BATCH.md names the
  plan format. A `program-plan` document is a plan file with the label in its body.
- ops/backlog.zsh (`enter open`, `d dispatch`, `ctrl-u unblock`) and ops/backlog_view.mjs: the BACKLOG view and its
  separation of opening from dispatching. Voyager adds no key there.
- ops/agent-deck.applescript: the deck is found by saved role tab IDs and terminal UUIDs, never by a title (`recoveryPlan`), and fills
  the screen with `perform action "toggle_maximize"` on the focused terminal, not native fullscreen. ops/tab_status.mjs
  pins a terminal by id (`--term`), and ops/agents.zsh captures that id at launch (`_AGENT_TERM`, line 1432). Voyager's
  window pairing uses the same identities: a terminal id or window id, never a title.
- ops/review_once.mjs: one read-only critique turn by one model on one idea note. Its `reviewerArgs` is the
  provider-launch pattern Voyager's debate adapter reuses (Codex `exec --json --ephemeral` under the read-only
  `orbit_review` permission profile, its one writable path a private temporary folder, with every other MCP server off; Claude `-p --output-format json --setting-sources '' --strict-mcp-config
  --no-session-persistence --tools Read,Grep,Glob`). It is a single critique, not a debate; docs/OPS-MENU.md line
  879 still names a `tools/plan-debate` that is absent from this checkout (`ls tools`: no such directory).
- chain/briefs/AGENT.md and plugin/lib/autonomy.mjs: the headless unit loop (gate, worktree, refresh, do, end, PR),
  `route <id> <class> --detail` for what only the operator can answer, and `YOLO_POINTER`: launcher-declared `ORBIT_SESSION_ROLE=scoping` keeps BRAINSTORM, MINT and /unblock
  questions; execution retains the tagged, capped `ASK_TAGS` (`access`, `irreversible`, `rule-clash`, `premise`).
  Headless sessions cannot ask in either role.
- docs/PROGRAM.md: "The pull request that lands this document is the design review, and the operator's merge is
  the design approval" for DO-MUW8WRA5FLE3. That is a task-specific gate written into that task; Voyager preserves it
  and invents none for other documents.
- docs/BATCH.md section 8 and docs/research/program-transports.md: program-to-agent messaging (events
  `question`, `answer`, `freeze`, `decision`, enforced by the run writer). Voyager's operator answers travel through files
  the agent reads, not through that protocol; the two are adjacent, and neither depends on the other.
- docs/OPS-MENU.md "BRAINSTORM": the brainstorm brief "keeps the superpowers brainstorming skill's questions but
  replaces its write-and-commit-a-spec ending with the idea note". Voyager does the same kind of replacement for its
  own ending (section "Authoring", routing).
- .claude-plugin/marketplace.json and plugin/.claude-plugin/plugin.json: Orbit is a local-marketplace plugin served
  from its checkout, with `commands/`, `hooks/`, `lib/` and `scripts/`. Voyager packages the same way, in its own
  repository (section "Architecture").

**Verified in installed software** (this machine, 2026-10-07; versions in parentheses; a different machine
re-verifies before relying on it).

- Ghostty 1.3.1 `ghostty.5.md`: `link` ("Match a regular expression against the terminal text ... TODO: This can't
  currently be set!"), `link-url` ("URLs are matched on hover with ... command (macOS) pressed and open using the
  default system application"), `link-previews` (`osc8` mode since 1.2.0). `Ghostty.sdef`: classes `application`,
  `window`, `tab`, `terminal`; properties `id`, `focused terminal`, `selected tab`, `working directory` and others,
  **no bounds, position or size**; commands `new window`, `close window`, `activate window`, `perform action`,
  `focus`. Ghostty's URL matcher (`src/config/url.zig` on the project's main branch) matches the schemes `https?`,
  `mailto`, `ftp`, `file`, `ssh`, `git`, `tel`, `magnet`, `ipfs`, `ipns`, `gemini`, `gopher`, `news`, plus absolute
  and relative file paths: a custom `voyager://` link is not clickable in Ghostty.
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
- superpowers 6.4.1 (`~/.claude/plugins/cache/claude-plugins-official/superpowers/6.4.1`, MIT per its LICENSE):
  `brainstorming/SKILL.md` has a `<HARD-GATE>` ("Every path ends with your human partner approving the required
  design ... Conversational design approval only permits writing the spec; written-spec approval only permits
  invoking writing-plans"); `writing-plans/SKILL.md` ends with an "Execution Handoff" that asks for an execution
  method and names `subagent-driven-development` or `executing-plans`. Voyager reuses the intent-discovery questions
  and the self-review shape and declines the gates and handoffs (section "Authoring", routing). No vendor file is
  edited or copied verbatim.
- macOS 26.6.2, Swift 6.3.3 command-line tools, one display, Google Chrome and Safari installed; no Marked,
  Obsidian, Typora, VS Code, `glow`, `pandoc` or `mdcat` on this machine.

**Unverified or absent.** The brainstorm's idea note was not available (the ideas directory is machine-local;
this brief is self-sufficient). The earlier adopting project's debate tool was not found. Whether a clicked OSC 8
link in Claude Code's agent view reaches the system opener was not tested (the reader spike in "Delivery" tests
it). Whether Codex's TUI renders a bare `http://127.0.0.1:...` URL as text Ghostty's matcher sees was not tested.

**Dependencies.** `depends_on` stays empty: every interface above is on `main`. The program layer (docs/PROGRAM.md)
and NF-MUW7E3BY1O7Q are adjacent, and the one small change Voyager wants from Orbit (exporting the launch terminal id
to the agent's environment, Delivery F8) is optional with a fallback.

## Decisions

Settled requirements are mapped to the section that carries them; recommendations are marked; what the operator
still owns is marked **operator decision**. No row introduces a new human gate.

| # | Decision | Status | Where |
|---|---|---|---|
| 1 | Three parts: one authoring skill, eight templates with curated examples, a replaceable local reader helper; distinct from `/unblock` | settled | Architecture |
| 2 | Start from existing instructions, source and conversation; ask only material missing questions, one at a time, never a repeat; self-check from the template | settled | Authoring |
| 3 | Bounded category enum of eight; logs, handoffs, cursors, status updates and arbitrary Markdown are not enrolled; adding a category is a Voyager change | settled | Templates |
| 4 | Eligibility is a validated, versioned label, never inferred from title or extension; existing backlog, plan and program formats are preserved | settled | Contracts |
| 5 | Label representation: a `<!-- voyager:document {...} -->` HTML comment, the first block after any YAML front matter (not a front-matter key, not a sidecar) | recommended, with reasons | Contracts |
| 6 | Portable (ids, schema and template versions) versus local (paths, sessions, windows) | settled | Contracts |
| 7 | The review link is offered only after the draft is written; generating, labelling or saving never opens a window; clicking opens or focuses the review window paired 50/50 with the right Ghostty window; closing restores the prior layout; command fallback | settled | Reader |
| 8 | Reading is optional; no click-before-push, no generic review gate; a required question holds only its dependent work; save, click, toggle and close never authorise | settled | Permissions |
| 9 | Responses are bound to a document revision and a question digest; submit is the explicit completion; unanswered, rejected and deferred are distinct; plan checkboxes are not questions; comments never become answers | settled | Contracts, Permissions |
| 10 | Debate is selective, chosen by the drafting agent for a named consequential technical decision after research; intent and authority go to the operator; never routine, never an acceptance test, never a human gate | settled | Debate |
| 11 | Debate contracts exist now; the runner is a later task; absence of a runner is an `unavailable` result, not a block | settled | Debate, Contracts |
| 12 | Keep Orbit general; both agent workflows (Claude Code, Codex) supported or limited explicitly | settled | Architecture |
| 13 | Reader: a thin native WKWebView window ("Voyager Reader") over a local helper server, with the same page served to a browser as the fallback; existing previewers are not adopted | **recommended**, confirmed after the spike (Delivery F4) | Reader |
| 14 | Link mechanism: a `http://127.0.0.1:<port>/open/<session>?t=<token>` URL, because neither Ghostty nor Claude Code hyperlinks a custom scheme; `voyager open <doc>` is the command fallback | recommended, spike-confirmed | Reader |
| 15 | Completion mechanism: an explicit **Submit** in the reader that freezes the responses at a sequence number, and a one-line terminal notice from the helper when the agent asks (`voyager wait`); a terminal answer is equivalent | recommended | Contracts, Permissions |
| 16 | Round and call limits: `max_rounds` ≤ 3, `max_calls` ≤ 7, wall time and cost caps, set in the request and enforced in code; a critique is one round of ≤ 2 calls; a model can lower nothing and raise nothing | recommended (the ceiling is a schema maximum, the default per request is lower) | Debate |
| 17 | Packaging: a separate repository `voyager`, a Claude Code plugin served from its checkout through a local marketplace like Orbit's, and a Codex plugin with `.codex-plugin/plugin.json` and `.agents/plugins/marketplace.json`, installed by `voyager install codex`; one shared skill and runtime | recommended | Architecture |
| 18 | Project overrides live in `.voyager/templates/`, extend a Voyager template by name and version, and cannot add categories | recommended | Templates |
| 19 | State lives under `${CLAUDE_PLUGIN_DATA}` when Claude Code provides it, else `~/.local/state/voyager` (XDG); never in the repository | recommended | Architecture |
| 20 | Where the `voyager` repository lives and its final name | **operator decision**, not blocking (the design holds under any name) | Architecture |
| 21 | Whether version one ships the native reader window or the browser presenter only | **operator decision** after the spike report; the recommendation is the native window | Reader, Delivery |
| 22 | Whether Orbit's launcher exports the terminal id (`VOYAGER_TERMINAL_ID`) so pairing never guesses | **operator decision**, recommended yes (Delivery F8, two lines in ops/agents.zsh) | Reader |
| 23 | Default `split` 0.5 and side `right`; per-project override in `.voyager/config.json` | recommended | Reader |
| 24 | Retention: abandoned sessions expire after 30 days, debate transcripts after 30 days, both pruned by `voyager prune` | recommended | Contracts, Debate |

## Architecture

```
voyager/                                  a separate repository (operator decision 20 names it)
├── .claude-plugin/
│   ├── plugin.json                     Claude-only; name "voyager"; skills, bin
│   └── marketplace.json                Claude-only local marketplace, as Orbit's is
├── .codex-plugin/plugin.json            Codex-only compatibility manifest; skills "./skills/"
├── .agents/plugins/marketplace.json     Codex-only catalog; local source "./"
├── skills/
│   └── author/SKILL.md                 shared; name "author", plugin identity voyager:author
├── templates/<category>/
│   ├── TEMPLATE.md                     outline, required sections, self-check list; front matter: version
│   └── EXAMPLE.md                      the curated example (fixture project "Tidepool")
├── contracts/
│   ├── contracts.schema.json           this design's schema, copied and versioned there
│   └── examples.json                   this design's examples, the validator's fixture
├── bin/voyager                           shared command (node); Claude adds PATH, Codex needs a link or absolute path
├── lib/                                shared implementation
│   ├── state.mjs                       state dir resolution
│   ├── contracts.mjs                   validator
│   ├── markdown.mjs                    label and question (de)serializer
│   ├── sessions.mjs                    session records and locking
│   ├── server.mjs                      local helper server
│   ├── pairing.mjs                     window pairing
│   └── debate.mjs                      debate adapter
├── reader/
│   ├── page/                           one HTML page: outline, search, choices, free text, submit
│   └── VoyagerReader.swift               the thin WKWebView window, compiled on install (like orbit deck)
├── install.sh                          shared installer with host branches; Codex plugin install plus command link
└── tests/
```

**The skill.** `voyager:author` is a plugin skill (`skills/author/SKILL.md`), so Claude Code lists it as
`voyager:author` and the operator or the model invokes it; `disable-model-invocation` stays off so a drafting agent
that recognises an eligible document can use it. It has no hooks: nothing runs on every tool call. Its text is in
"Authoring".

**The command.** `voyager` is the only runtime surface the skill depends on. Proposed subcommands, each a later
task:

| Command | Does |
|---|---|
| `voyager label <path> --category <c> [--template <name>] [--subject <kind>:<ref>]` | writes or refreshes the label; refuses an unlisted category |
| `voyager check <path>` | validates the label, every question and the body's section coverage against the template; exit 0 or a list |
| `voyager question add|withdraw <path> ...` | adds or withdraws a question; the agent never answers one |
| `voyager link <path>` | creates a `linked` session and prints the review URL and the fallback command; opens nothing |
| `voyager open <path\|doc-id>` | the command fallback for the click: opens or focuses the review window |
| `voyager wait <path> [--timeout <s>]` | blocks until a submission exists for the current revision or the timeout; prints one line |
| `voyager consume <path>` | applies a submission to the document's questions; prints applied and stale |
| `voyager holds <path>` | lists open required questions and the work they hold; exit 1 when any |
| `voyager answer <path> <question> ...` | records a terminal answer the operator typed (the skill calls it) |
| `voyager debate request|run|result ...` | the debate adapter (section "Debate") |
| `voyager prune` | removes expired sessions and transcripts |
| `voyager where` | prints the state dir, the plugin root and the presenter in use |

**State.** `${CLAUDE_PLUGIN_DATA}` when set (Claude Code creates `~/.claude/plugins/data/voyager/` and keeps it across
updates), else `$XDG_STATE_HOME/voyager` or `~/.local/state/voyager`: `index.json` (document id → local path, so a
link survives a rename), `sessions/<rs-id>.json`, `debates/<dq-id>.json`, `debates/<dr-id>.json` and
`debates/<dr-id>/transcripts/`, `server.json` (port, token, pid). Nothing of this is written into a repository.
This is one shared resolver and record format, not a promise of one physical directory across hosts. Neither
host documents exporting its plugin data variable into an ordinary skill shell: Claude substitutes it in skill
text, and Codex documents `PLUGIN_DATA` plus the Claude alias for hook commands. Voyager has no hooks and keeps
the XDG fallback for shell-launched commands; it does not guess a host cache or data path.

**Distribution and activation.** For Claude Code: `install.sh` runs `claude plugin marketplace add <checkout>` and
`claude plugin install voyager@voyager`, the pattern Orbit's install.sh uses; `voyager update` pulls the checkout and
refreshes the plugin. The skill is active in every session once installed, and the authoring rules say when it
applies (an eligible category, named explicitly or recognisable from the request). Voyager is not routed from Orbit's
briefs in this design: a later, optional Orbit change (Delivery F8) lets ops/backlog_mint_brief.mjs say "if the
`voyager` command is on PATH, write the task through `voyager:author` with category minted-task" so a mint gets the
same self-check without a second interview. Until then, the operator or the agent invokes `voyager:author` in the
mint session by name.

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

For headless agents (`claude -p` under chain/briefs/AGENT.md, or `codex exec`): the skill never waits on a reader.
A required question is written into the document and the task is routed with `route <id> product --detail
"voyager: <question id>"`, as AGENT.md section 3 already says for what only the operator can answer; the review link
is printed in the PR body for the operator to click later.

**Boundaries.** The skill depends on `voyager` and the contracts only. The reader depends on the helper's HTTP API
and the session records only. The debate adapter depends on the request and result contracts and the provider
CLIs only. Any one of the three can be replaced without changing the other two, and this design's acceptance of a
reader is the "Reader" comparison, not a product name.

## Authoring

The proposed `skills/author/SKILL.md`, in full. Text in angle brackets is filled by the skill at run time.

> ---
> name: author
> description: Write or revise one document of a bounded category (research report, spec, implementation plan,
> minted task, decision record, rollout plan, review report, program plan) from its template, asking the operator
> only what evidence cannot settle, and offer a review link once the draft exists. Not for logs, handoffs,
> cursors, status updates or code.
> ---
>
> You are drafting one document with Voyager. Read CLAUDE.md or AGENTS.md first; the repository's rules override
> anything here. If `orbit yolo rules` prints rules, follow them; repository rules hold. In yolo, `ORBIT_SESSION_ROLE=scoping` keeps BRAINSTORM, MINT and /unblock questions; execution follows its ask rules, even for found-work mints. Codex asks in prose; headless cannot ask.
>
> **1. Category and template.** The category is one of research-report, spec, implementation-plan, minted-task,
> decision-record, rollout-plan, review-report, program-plan. Take it from the request; if the request names none
> and the document is clearly one of them, say which and why in one line and continue; if it is none of them,
> this skill does not apply: say so and stop (no label, no review link). Run `voyager check --template <category>`
> to print the template in force (a project override under `.voyager/templates/` when there is one, else Voyager's)
> and its curated example. The example is runtime guidance for shape and depth, never content to copy.
>
> **2. Gather before asking.** Read, in order: the request and the conversation so far; the files it names; for a
> minted-task document, the task file the mint command wrote and the kind template it names (templates/kinds/ in
> Orbit) as rules; for a revision of an existing document, its label, its open questions and their resolutions
> (`voyager check <path>`); the repository's docs the template's "Sufficient context" list names. Verify every claim
> you will make: a fact needs a file, a command output or a cited source. A missing fact is researched, not asked.
>
> **3. Ask only what evidence cannot settle, one at a time.** A question is warranted only when the answer could
> change scope, the result or who is allowed to decide, and nothing you can read settles it. Never ask what the
> conversation, the task, a decision line or an answered Voyager question already settled; never ask the same
> question twice. Each question names the options with your recommendation first and why. In an interactive
> Claude session ask with AskUserQuestion, one call, one question; in Codex use its question tool when available,
> otherwise a plain prompt that ends the turn;
> in a headless session (`claude -p`, `codex exec`, a chain unit) ask nothing: write the question into the document
> (step 5) and, if it is required, route the task as the agent brief says.
>
> When you are invoked from Orbit's mint interview (ops/backlog_mint_brief.mjs), that interview is the interview:
> it has already asked what is wrong or wanted, why and what done looks like, and its one blocking question
> confirms the task and collects landing consent. Do not repeat any of it; write the task file from its answers
> and the kind template, and add nothing to the front matter.
>
> **4. Write.** Write the document from the template's outline. Then label it: `voyager label <path> --category
> <category>` (for a task file, `--subject backlog-task:<id>`; for a batch plan, `--subject batch-plan:<path>`;
> for a program file, `--subject program:<path>`).
> The label is an HTML comment after the front matter; never edit it by hand. Labelling opens nothing.
>
> **5. Residual questions.** A question that needs the document's context to answer well goes into the document:
> `voyager question add <path> --id <q-id> --prompt "..." --kind single|multiple|text [--option id=label ...]
> [--required --holds "<the work it holds>"] [--recommend "..."]`. Mark it `--required` only when a named piece of
> work cannot proceed without the answer; say which work in `--holds`. An optional question holds nothing and may
> be left unanswered forever. A question is never an implementation checkbox: a plan's task list keeps its `- [ ]`
> items, and those are not questions.
>
> **6. Self-check.** Run `voyager check <path>`: it lists the template sections that are missing or empty, questions
> that are malformed, and claims flagged `[unverified]`. Fix what it lists. Then read the whole document once as
> the operator would, against the template's self-check list, and fix what you find; say in one line what the
> self-check changed. Decide whether one technical decision in the document deserves independent scrutiny
> (section "Debate" of docs/voyager/DESIGN.md): if you can name the decision, the alternative and why further
> scrutiny could change it, request it; otherwise record the skip (`voyager debate skip <path> --reason
> no-consequential-decision`). Never debate intent or authority: those are operator questions.
>
> **7. Offer the link.** Only now: `voyager link <path>` prints a review URL and the fallback command. Show both in
> one line: "Review: <url> (or `voyager open <path>`)". Say which questions are open and which are required. Do not
> open the window yourself.
>
> **8. Answers.** When you need a required answer to continue dependent work, run `voyager wait <path> --timeout
> <s>`; it returns one line when a submission exists, or on timeout. Then `voyager consume <path>`: it applies
> responses bound to the current question wording and reports stale ones, which you show and ask about again
> only if still needed. An answer typed in the terminal is recorded with `voyager answer`; it is as good as a
> reader answer. Unrelated work never waits on a question. `voyager holds <path>` tells you what is still held.
>
> **9. What this skill does not do.** It does not commit, push, open a pull request or merge: the repository's
> rules and the task's own authority say when those happen, and a saved draft, a click, a toggled choice or a
> closed window changes none of that. It does not run the superpowers brainstorming gate or the writing-plans
> execution handoff: when those skills are active, their questions are welcome, their approvals and handoffs are
> not Voyager's, and this skill's steps 4 to 8 replace "write the spec and commit it". It does not edit `/unblock`,
> Orbit's templates or any installed plugin.

**Routing, explicitly.** Claude Code loads the skill when the model or the operator invokes it; the description
names the eight categories and excludes the rest, so an agent asked for a "handoff" or a "status update" is not
routed here. Three routes exist: explicit (`/voyager:author spec docs/<name>.md` or "write this as a Voyager spec"); from the
mint interview (the brief names it, Delivery F8, until then by name); from a brainstorm's ready idea, where the
brainstorm brief's ending (an idea note, docs/OPS-MENU.md) stays and the operator chooses to draft the spec with
Voyager afterwards. No route is a hook on every document write.

**Double interviews.** The mint interview owns the minted-task questions; the skill says so in step 3. The
superpowers brainstorming skill, when the operator has it active, asks intent questions the skill reuses by
reading the conversation (step 2); the skill does not re-ask them and does not run brainstorming's gate.

**Provider fallback.** AskUserQuestion → the host's question tool when available, otherwise a plain prompt
(Codex) → a written question plus a route (headless). `${CLAUDE_PLUGIN_DATA}` when actually supplied → the XDG
state dir. Claude's plugin `bin/` on PATH → `voyager install codex` links the command, or the skill resolves its
bundled command by absolute path. Select the Codex plugin's `author` skill through `/skills` or `$`; no standalone
`$voyager-author` alias is promised. The shared skill and runtime need no hooks or MCP server.

**Curated examples are guidance, not training.** Each EXAMPLE.md is read by the skill at run time for shape and
depth; nothing in Voyager fine-tunes, caches or feeds examples into a model outside the session that drafts.

## Templates

Eight templates, `templates/<category>/TEMPLATE.md`, each with front matter `{ category, version, sections:
[{ name, required }], context: [...], self_check: [...] }` and a body that is the outline with one line of guidance
per section. `templates/<category>/EXAMPLE.md` is a complete, short, labelled document from one fixture project,
**Tidepool**, a fictional note-syncing app with two clients and a sync server, used by every example so the
examples cross-reference each other. The outline and the example sketch for each category follow; the fixture
documents themselves are Delivery F3.

**Ownership.** Voyager's templates and the category allowlist change only through a Voyager pull request that changes,
together, the enum in `contracts.schema.json`, the template, its example and the tests (the same rule docs/TEMPLATES.md
sets for Orbit's kind templates: "A template is code"). A template's `version` is an integer that rises when a
required section is added, removed or renamed; the label records the version the document was written to, and
`voyager check` reports a document behind the current version without changing it. A project overrides a template
under `.voyager/templates/<name>.md` with front matter `extends: voyager:<category>@<version>`; an override may add
sections and self-checks and may not remove a required section or add a category. An agent that finds a template
wanting records that in memory (docs/MEMORY.md), as Orbit's rule says, never by editing the template in a drafting
session.

### research-report

Outline: Question; Method (sources, dates, what was not read); Findings (each with evidence); Measurement, when
any; Recommendation; Open questions; Sources. Sufficient context: the task or request, the code the question is
about, prior research in the repository. Self-check: every finding cites a source with a date; "verified" and
"inferred" are told apart; the recommendation follows from the findings alone.

Fixture example: *Tidepool: which conflict-resolution strategy fits offline notes?* Compares keep-both, last writer
wins and a CRDT against the fixture corpus; measures note sizes; recommends keep-both with an operator question on
what loss is acceptable (the document `fd-0k3v9t2m8q4x7r1a` in docs/voyager/examples.json is the spec that follows
it).

### spec

Outline: Status line; Problem; Baseline (what exists, verified); Decisions (table with status); Design (by
component); Contracts and data; Failure modes; Verification; Out of scope. Sufficient context: the research or idea
it builds on, the code it changes, the repository's rules. Self-check: every proposed command is marked proposed;
every decision row has a status; each open operator question is a Voyager question, not prose.

Fixture example: *Tidepool sync conflict handling*: the spec for keep-both with a marker, carrying
`q-conflict-policy` (single choice, required, holds "Implementation plan, step 2"), `q-platforms` (multiple) and
`q-retention` (text, deferred).

### implementation-plan

Outline: Goal and spec reference; Preconditions; Tasks (numbered; each with files, steps as `- [ ]` items, tests,
verification command); Order and dependencies; Rollback; Done means. Sufficient context: the spec, the test
layout, the branch and landing rules. Self-check: every task has a verification command; checkboxes are execution
steps and no operator question is among them; no task assumes an answer to an open required question.

Fixture example: *Tidepool conflict marker, plan*: four tasks; step 2 is held by `q-conflict-policy` until the
operator answers, and the plan says so in one line rather than guessing.

### minted-task

Outline: the backlog task file as Orbit's mint writes it (front matter with `acceptance_criteria`, `kind`,
`covers`, `points`, `depends_on`; body with what and why); the Voyager label after the front matter; optional
questions in the body. Sufficient context: the mint interview, the kind template as rules, `list` and the archive
for adjacent work. Self-check: `lint` passes; each required tag of the kind is covered by a criterion with a check;
the body answers what, why and what done looks like without a second interview.

Fixture example: *NF-FIXTURE000001 Add a keep-both conflict marker* (kind feature), labelled with `subject:
backlog-task`. The file lints under `ops/backlog_cli.mjs` because the label is body text.

### decision-record

Outline: Context; Decision; Options considered (each with consequences); Evidence; Consequences; Status and date;
Supersedes. Sufficient context: the spec or discussion that raised it, the constraints. Self-check: at least two
options with evidence; the decision names who made it (operator, or agent within its grant); a reversed decision
names what supersedes it.

Fixture example: *DR-3 Keep both copies on conflict*: the record written after `q-conflict-policy` is answered,
citing the debate result `dr-9q2w4e6r8t1y3u5i` and its dissent.

### rollout-plan

Outline: Scope; Preconditions; Phases (each with entry criteria, steps, verification, exit criteria); Rollback per
phase; Monitoring; Communication; Abort criteria. Sufficient context: the plan, the deployment surface, the
on-call or operator contact rules. Self-check: every phase can be rolled back and says how; abort criteria are
measurable; no phase proceeds on an unanswered required question.

Fixture example: *Tidepool sync format v2 rollout*: three phases; phase 3 is held by `q-retention`.

### review-report

Outline: Scope reviewed; Method; Findings (numbered, severity, evidence, disposition); What went well; Actions
(owner, task id); Lessons; Dissent. Sufficient context: the artefacts reviewed, the earlier plan or spec, the run
log. Self-check: every finding has evidence and a disposition; actions name a task or say none; dissent is kept
rather than smoothed.

Fixture example: *Tidepool sync incident 2026-09 postmortem*: the consolidated review of a failed rollout, with
F1 to F6 and one retained dissent.

### program-plan

Outline: choose by `subject.kind`; both formats keep their own front matter, with the Voyager label in the body
and a Rationale section. `program-plan` remains the category for both subjects.

**Subject: `batch-plan`.** Outline: the batch plan format in docs/BATCH.md section 3, by reference rather than a
copied key list. Sufficient context: the backlog's READY rows, docs/BATCH.md section 3, the standing grant and any
run-specific authorisation. Self-check: `orbit chain plan-check <plan file>` passes; each unit names tasks that
exist and are actionable; the grant terms are quoted, not paraphrased.

**Subject: `program`.** Outline: the program file format in docs/PROGRAM.md section 3, by reference rather than a
copied key list. Sufficient context: the backlog's READY rows and dependency edges, the landed lane plans,
docs/PROGRAM.md section 3 and the program grant (`chain.programGrant`, docs/PROGRAM.md section 9). Self-check:
`orbit chain program check <program file>` passes; its lane plans pass `orbit chain plan-check <plan file>`;
surfaces and dependencies meet the program format's rules; the program-grant terms are quoted, not paraphrased,
and any terms outside that grant have their own authorisation.

Fixture example: *batches/tidepool-sync-1/PLAN.md*: two units, labelled with `subject.kind: batch-plan`;
*batches/tidepool-sync/PROGRAM.md*: two stages over landed lane plans, labelled with `subject.kind: program`.
Both are proposed Tidepool fixtures; docs/voyager/examples.json carries their `program-plan` labels.

## Contracts

The records, as `docs/voyager/contracts.schema.json` (JSON Schema draft 2020-12) defines them; `docs/voyager/examples.json`
holds a named valid example for each shape, a named invalid example for each rule with the layer that refuses it
(`schema` or `semantic`) and the rule's text, and the allowed and refused state transitions. The five contracts:

| Contract | `schema` | Lives | Portable |
|---|---|---|---|
| Document | `voyager.document/1` | in the Markdown file | yes |
| OperatorQuestion | `voyager.question/1` | in the Markdown file | yes |
| ReviewSession | `voyager.review-session/1` | state dir `sessions/` | no |
| DebateRequest | `voyager.debate-request/1` | state dir `debates/` | no (its summary is copied into Document.debate) |
| DebateResult | `voyager.debate-result/1` | state dir `debates/` | no (same) |

**Serialization in Markdown.** A labelled file is:

```markdown
---
id: NF-FIXTURE000001            # existing YAML front matter, when the format has one, untouched
title: Add a keep-both conflict marker
...
---
<!-- voyager:document {"schema":"voyager.document/1","id":"fd-9w8e7r6t5y4u3i2o","category":"minted-task", ...} -->

Body as the format defines it ...

<!-- voyager:question {"schema":"voyager.question/1","id":"q-conflict-policy","required":true, ...} -->
> **Question q-conflict-policy (required; holds: Implementation plan, step 2).** When both devices edit the same
> note offline, which copy wins by default?
> A. Keep both copies (recommended: no edit is lost, and the operator resolves it once)
> B. Newest edit wins
> C. Ask on next open
```

The `voyager:document` comment is the first non-blank block after the front matter (or the first block of a file
without one). The JSON is one line, no newlines, so a `grep -c 'voyager:document'` counts documents. A `voyager:question`
comment is followed by the question rendered in plain Markdown as a blockquote with lettered options, so any
viewer shows it and nothing renders it as a task checkbox. The comment is the record; the blockquote is a rendering
`voyager check` regenerates from it, and a hand edit to the blockquote is reported as drift, not read as an answer.

Why an HTML comment and not a front-matter key: the front matter belongs to the format that owns the file
(ops/backlog_cli.mjs lint, chain/plan-check.mjs, the program file), each of which has its own idea of which keys
are valid, and a Voyager key there would be visible to every renderer that shows front matter. Why not a sidecar
`.voyager.json`: it drifts apart from the file on rename or move and does not travel with it in a pull request. The
comment is invisible in every Markdown renderer (verified: CommonMark treats an HTML block as raw HTML; browsers
and Marked-style previewers hide comments), survives every front-matter parser in this repository (`parseTask` and
`parsePlan` keep it as body), and is portable.

**Subject semantics (proposed, Delivery F2).** `program-plan` needs `subject.kind` to be `batch-plan` or `program`;
`minted-task` needs `subject.kind: backlog-task`. `subject.ref` names the existing record in its own format.
These are semantic rules: the schema already allows those subjects, and other categories may omit a subject.
`program-plan-no-subject` is a schema-valid label refused by the proposed semantic validator; the two valid
`program-plan` examples cover one subject each. No category or schema enum changes.

**Identity.** `Document.id` is `fd-` plus sixteen base-36 characters, generated once by `voyager label` and never
changed; the local `index.json` maps it to a path so a rename keeps the link. `OperatorQuestion.id` is a slug the
agent chooses, unique within the document. Sessions, requests and results have `rs-`, `dq-`, `dr-` ids.

**Revision binding.** `Document.revision` is an integer the agent (through `voyager`) increments on every content
save; the reader never changes it. A question records `asked_in_revision`. Every response and comment carries
`bound_revision` (the revision the operator was reading) and, for a response, `question_digest`: the SHA-256 of
the question's `prompt`, `answer.kind` and option ids and labels, so a reworded question invalidates answers to the
old wording even when the revision has moved for other reasons. `voyager consume` applies a response only when its
digest equals the current question's; otherwise it is **stale**: kept in the session, listed, never applied.

**Question and answer states.** `open` → `answered` | `rejected` | `deferred` (each only from an operator
response or a terminal answer, by `voyager consume` or `voyager answer`); `deferred` → `open` (the agent asks again);
`open` | `deferred` → `withdrawn` (the agent, with a reason and revision); `answered`, `rejected` and `withdrawn`
are final: to change an answered question the agent adds a new one and withdraws the old. An agent, a debate or a
subagent never writes `resolution`. `required: true` needs a non-empty `holds`; `required: false` holds nothing.

**Choice and text validation.** `single`: exactly one choice from `options` (2 to 12 options). `multiple`: between
`min_choices` (default 1) and `max_choices` (default all) distinct choices from `options`. `text`: a non-blank
string of at most `max_length`. `allow_text` on a choice question allows a free-text note beside the choice; without
it a note is refused. `reject` and `defer` need a `reason`. examples.json names each rule (`question-single-two-choices`,
`question-unknown-choice`, `question-multiple-over-max`, `question-text-over-length`, `question-text-empty-answer`,
`question-other-text-not-allowed`).

**Unknown fields and versions.** Every contract has `additionalProperties: false` except the namespaced `ext`
object, which a reader preserves verbatim and never interprets outside its own namespace. `schema` carries the
major version; a reader that meets a major it does not know refuses to write the record and reports it (it may
display it). A minor change (a new optional field under `ext`) needs no version change.

**Portable versus local.** Document and OperatorQuestion carry no path, session id, window id, port or token
(examples `document-local-path` and `document-session-id` are refused). ReviewSession carries all of those, and is
never committed; `voyager link` writes it to the state dir and prints a URL that encodes only the session id and a
token.

**Operator choices versus execution checkboxes.** A `- [ ]` item in a plan is a step for the implementer; the
reader renders it read-only and never turns it into a response (transition `session-checkbox-is-not-answer`). A
Voyager question is a `voyager:question` comment with lettered options; the reader renders it as radio buttons, check
boxes or a text field whose values are responses. A comment (`ReviewSession.comments`) is a note on a passage;
it is submitted alongside responses when the operator ticks "include comments" and never changes a question's
state (example `session-comment-as-answer`).

**ReviewSession state and the completion mechanism.** `linked` (the link exists; nothing open) → `open` (a click
or `voyager open`) → `submitted` (the operator presses Submit: the reader freezes a copy of the drafts as
`submission` at `seq`) → `consumed` (the agent ran `voyager consume`: `consumption` lists applied and stale question
ids). `open` → `closed` (the window closed with no drafts) or `abandoned` (closed with drafts; a later open
restores them) → `expired` after the retention period. A later Submit before consumption replaces the frozen copy
at a higher `seq`; after consumption a new Submit starts from the current document revision. Drafts are saved on
every change (the reader never loses an answer to a crash) and are never consumed. Every write to a session file
goes through the helper under a lock with a `seq` check, so the reader and the agent cannot interleave writes: the
agent's `consume` of `seq` 3 refuses if the file is at `seq` 4, re-reads, and consumes 4.

**Debate records.** DebateRequest fixes the document revision and content digest it was raised against, the
decision (proposition, alternatives, requirements to keep), the trigger (consequence, why scrutiny could change
it, the facts already researched), the mode, the roles, and the limits. DebateResult records the outcome, usage,
findings with evidence and dispositions, the author's reconciliation, dissent and provenance. Section "Debate" has
the semantics; examples.json has one valid result per outcome.

## Debate

Debate is a **planning aid the drafting agent may choose**, never a verification step, an acceptance test or a
human approval. It exists for one case: the drafter can name a consequential technical decision in the document, an
alternative, and a reason further scrutiny could change the decision, and has already researched the facts. Intent
("which loss is acceptable?") and authority ("may this ship?") are operator questions; a request whose proposition
is one of those is refused by `voyager debate request` with `skip_reason: intent-or-authority-question`.

**Two modes.** `critique`: one independent read-only critique turn by the other provider (the shape of
ops/review_once.mjs, which stays as it is for idea notes), one round, at most two calls (critic, then the author's
reconciliation). `debate`: draft → critique → revision, up to `max_rounds`, where a round is one critic call
followed by one author revision call; the author's reconciliation is a final call outside the rounds. Both modes
end in the same DebateResult.

**Selective invocation.** Step 6 of the skill asks the drafter to decide, once, after the self-check. Most documents
skip, and the skip is recorded (`outcome: skipped`, a reason from the enum) so the document's history shows the
choice. A debate request names `trigger.facts_researched` (at least one item; `debate-request-no-research` is
refused) because the earlier reports showed two models accepting a false premise: research first, then debate.

**Roles and providers.** `roles.author` is the drafting agent's provider; `roles.critic` is the other one by
default (`claude` ↔ `codex`), a model override allowed. The critic runs read-only on a snapshot of the repository
with the document at the request's `content_sha256`, using the launch pattern verified in ops/review_once.mjs
(`reviewerArgs`: Codex `exec --json --ephemeral` under the read-only `orbit_review` permission profile with other MCP
servers off; Claude `-p --output-format
json --setting-sources '' --strict-mcp-config --no-session-persistence --tools Read,Grep,Glob`). The critic returns
structured findings; the author revises the document on a scratch copy and returns the revision and dispositions;
the runner validates each reply against the contract before it keeps anything.

**Limits are enforced in code, outside the models.** The request sets `max_rounds` (schema ceiling 3), `max_calls`
(ceiling 7: three rounds of two calls plus the reconciliation), `max_wall_seconds`, `max_cost_usd` (from the
providers' JSON usage and chain/prices.json-style prices) and `max_output_tokens_per_call`. The runner counts
every call before it is made and stops with `outcome: capped` and `limit_hit` when the next call would exceed a
limit. Nothing a model returns can change a limit: a result carrying `limits` is refused
(`debate-result-raises-limits`), and a reviewer's "complexity: high, needs more rounds" is a finding, not a budget.
`depth` is `0` by construction: the runner refuses a request it did not receive from the drafting agent at depth
0, so a critic or an author revision call cannot start a debate (`debate-request-nested`).

**Findings, dispositions and reconciliation.** Every finding has an id, a round, a severity, a claim, evidence
(file, URL, command, document, or explicitly `unverified`) and a disposition (`accepted`, `rejected`, `deferred`,
`operator-question` with the question id it became). After the last round the **initiating author** reconciles:
each requirement the request listed is `preserved`, `changed` or `dropped` with a note for the latter two
(`debate-result-dropped-silently` is refused), evidence was rechecked, and the premises checked are named. A
result without a reconciliation is not `resolved` (`debate-result-resolved-no-reconciliation`): convergence alone is
insufficient. `unresolved` keeps at least one `dissent` entry (holder, finding, position).

**Outcomes.** `skipped` (no request, no calls, a reason), `resolved`, `unresolved` (dissent retained), `capped`
(a limit hit; findings so far kept), `failed` (a stage failed, including output validation and archival; nothing
invalid is archived), `unavailable` (no runner, no provider, not authenticated, not permitted, offline). None of
them blocks the document: the skill records the result, folds accepted findings into the draft (which raises the
revision; `document.result_revision` says to which), writes a two-line provenance into `Document.debate` (result id,
outcome, summary, dissent) and goes on to the review link. An `operator-question` disposition becomes a Voyager
question; the agent never answers it by vote.

**Retention and cleanup.** The runner owns a scratch checkout, the transcript folder and the provider processes;
it removes the checkout and kills the processes on every exit path, keeps `debates/<dr-id>.json` and the
transcripts for 30 days, and `voyager prune` removes them. Transcripts never enter the document.

**Missing tool.** When `voyager debate run` is absent or the provider CLI is missing, `voyager debate request` still
writes the request and the result is `unavailable`; the skill continues. The earlier adopting project's local tool
was not found; if it is, Delivery F7 inspects it for reuse, and nothing here depends on it.

## Reader

The operator reads many Markdown files, does not edit code, and wants to read a document in a simple separate
window while discussing it with its drafting agent in Ghostty. The reader must show long documents well (outline,
search, tables, images, diagrams), present Voyager questions as choices and a text field, preserve the label and
front matter untouched, cope with the agent changing the file while it is open, and pair with the right Ghostty
window.

**Candidates** (sources read 2026-10-07; what is installed is in "Baseline"):

| Candidate | Long documents, outline, search | Tables, images, Mermaid | Choices and free text | Metadata preserved | Concurrent change | Pairing | Verdict |
|---|---|---|---|---|---|---|---|
| Marked (marked2app.com; "Marked 3 is the latest version"; macOS only; paid) | yes: "automatically generates a table of contents ... typeahead search", regex search | tables and images yes; Mermaid not stated on the page read | no: "exclusively a previewer" | yes (read-only) | yes: "picks up your changes every time you save ... scroll to your most recent edit" | its own window; no scripting read | strong previewer, no response channel: answers would have to be typed in the terminal |
| Obsidian (obsidian.md/help, Obsidian URI) | yes (outline, search in vault) | yes, Mermaid built in | no structured responses; edits the file in place | risk: it rewrites files it edits | yes | its own window | an editor with a vault model; `obsidian://open?path=` works outside a vault "search for the most specific vault which contains the specified file path", so it needs a vault above the repository; editing in place can lose the label |
| VS Code preview (code.visualstudio.com/docs/languages/markdown) | outline yes; preview search not documented | Mermaid built in ("renders Mermaid diagrams in mermaid fenced code blocks"), tables, images | no | yes (preview) | yes ("previews automatically update") | an editor window | the operator does not edit code; it is a code editor |
| A browser page served by the local helper (Chrome or Safari, installed) | yes, in the page (outline from headings, find-in-page, in-page search) | tables and images yes; Mermaid through a client-side renderer | **yes**: the page renders Voyager questions as inputs with Submit | yes: the page writes through the helper | yes: the page polls the revision and reloads, keeping drafts | a browser window is one of many; `System Events` can move it, identity is weak | the fallback presenter; everything but pairing |
| **A thin native window over the same page** (a Swift WKWebView app, compiled on install as ops/agent-deck.applescript is by `orbit deck`) | same page | same page | same page | same page | same page | **its own window with stable identity; sets its own frame natively**; moves the Ghostty window with `System Events` | **recommended** |

**Recommendation.** One HTML page, served by the local helper, presented in a thin native window ("Voyager Reader",
about 150 lines of Swift: a window, a WKWebView, a URL handler, a close hook) and, when the window is unavailable
(no Swift toolchain, build failed, operator preference `presenter: browser`), in the default browser. Every
existing previewer fails the one requirement they were not built for, structured answers bound to a revision, and
Obsidian fails metadata preservation. The native shell is the smallest thing that gives the reader a window of its
own with a stable identity and frame control; the page does everything else and is the same in both presenters.
**Operator decision 21** confirms this after the spike report (Delivery F4).

**Link mechanism.** The link printed after `voyager link` is `http://127.0.0.1:<port>/open/<rs-id>?t=<token>`.
Ghostty hyperlinks `https?://` and Claude Code emits OSC 8 for `http(s)` only (Baseline), so a custom scheme
would not be clickable in either; a localhost URL is, with command-click in Ghostty (`link-url`). The helper binds
to the loopback address only, with a per-start random token; a GET without the token is refused. The click reaches
the default browser, which requests the URL; the helper launches or focuses the reader window for that session
and answers the browser with a one-line page ("Opened in Voyager Reader; you can close this tab"), or, with the
browser presenter, serves the reader page itself. The leftover tab is the cost of using the only clickable link
both terminals support; the fallback `voyager open <path>` has none.

**Click/open flow** (proposed):

1. `voyager link` wrote `sessions/<rs-id>.json` in state `linked` with `document.path`, `linked_revision`, the agent's
   `tool`, `session_id` when known, and `terminal` (see association). Nothing opened.
2. The click or `voyager open` arrives. If a window for this document is already open (`index.json` maps the document
   id to an open session), it is focused and the session stays `open` (a duplicate open is a focus). Otherwise the
   helper starts the reader, which opens the page for `rs-id`; state → `open`, `seen_revision` set.
3. Pairing: the reader asks the helper which Ghostty window to pair with (association, below), reads that window's
   frame and state through `System Events` (position, size, and whether it is fullscreen), records them as
   `pairing.prior`, computes the usable frame of the display the Ghostty window is on, and sets the Ghostty window
   to the left `split` share and itself to the rest (`side: right` by default; `split` 0.5). `pairing.applied`
   records the frame it set.
4. The operator reads, drafts answers (saved on every change), presses Submit (state → `submitted`).
5. Close: the reader restores `pairing.prior.frame` to the Ghostty window (a maximized window gets its full frame
   back, which is what `toggle_maximize` had produced; the reader does not call `toggle_maximize`, which cannot be
   queried and would flip a window the operator had un-maximized), writes `closed` or `abandoned`, and exits when
   no other session is open.

**Source-agent and window association.** Three sources, in order, recorded in `agent.terminal.source`:
`launcher`: ops/agents.zsh knows the terminal id it launched the agent in (`_AGENT_TERM`); with Delivery F8 it
exports `VOYAGER_TERMINAL_ID`, `voyager link` records it, and the window is the one whose tab holds that terminal
(Ghostty's `id of focused terminal of tab` is readable). `front-window-at-click`: without the id, the Ghostty window
that is frontmost when the click happens (the operator clicked in it), read as ops/tab_status.mjs line 233 does. `operator-picked`: when Ghostty has several windows and the front one
is not Ghostty, the page shows a one-time picker of Ghostty windows by their selected tab's title and working
directory, and the pick is recorded. Identity is the window id, never the title.

**Cases** (each a test in Delivery F6):

- *Duplicate opens*: a second click on the same link focuses the open window; a click on a link for a document
  whose session was consumed opens a new session from the current revision.
- *Several reviews*: each document has its own window and session; the second window pairs with the same Ghostty
  window by tiling the reader side (two readers stack vertically in the right half); `voyager open` with no argument
  lists open sessions.
- *Manual resizing*: once the operator moves or resizes either window, the reader stops enforcing the split for
  that session (`pairing.skipped: operator-resized`) and restores `prior` on close anyway.
- *Multiple displays*: the display is the one holding the Ghostty window's centre; both windows stay on it;
  `pairing.display` records it; a display that disappears leaves the windows where macOS puts them and restore is
  best-effort.
- *Fullscreen*: a Ghostty window in native fullscreen is not resized (`skipped: fullscreen`); the reader opens as a
  normal window on the same display, which macOS shows beside the fullscreen space, and the status line says why.
- *Missing permissions*: moving the Ghostty window needs the Accessibility permission for the reader app (System
  Events). Without it the reader opens unpaired (`skipped: no-accessibility`), says so once with the System Settings
  pane to open, and never prompts again that session. The reader's own window needs no permission.
- *Reader failure*: if the native window fails to start, the helper falls back to the browser presenter for that
  open and records `presenter: browser`; if the helper is not running, `voyager open` starts it; if the page cannot
  reach the helper (the agent's shell ended and took it down), the page says so and keeps drafts in the browser's
  storage until the helper is back. A crash loses no drafts: they are written on every change.
- *Manual fallback*: `voyager open <path>` always works from any shell; `voyager show <path>` prints the questions and
  `voyager answer` records answers with no window at all.

**What remains untested.** Whether a click in Claude Code's agent view reaches the system opener (an open report
says OSC 8 links are not clickable there; a bare URL may still be matched by Ghostty). Whether the Codex TUI leaves
the URL as plain text Ghostty can match. Whether `System Events` can read and set a Ghostty window's frame on
macOS 26 with the Accessibility permission granted to a locally compiled app, and how the permission prompt
behaves for an unsigned app. Whether WKWebView in a locally compiled app can load `http://127.0.0.1` without an
App Transport Security exception. These are the reader spike (Delivery F4), which installs nothing globally.

**No installation in this task.** This design installed no reader, changed no global configuration, granted no
permission and automated no window.

## Permissions

**Eligibility opens nothing.** `voyager label` and every save write the file only. The review link is printed, not
followed; `voyager link` creates a `linked` session and opens no window (`session-save-opens-nothing`).

**Clicking, saving, toggling and closing are not approval.** A click opens a window; a draft save stores a draft;
a toggle changes a draft; a close stores `closed` or `abandoned`. None of them changes a question's state, and no
question's state authorises a commit, push, merge, dispatch, publication or run. Only Submit produces a submission,
and a submission answers questions: it approves nothing beyond the answer itself.

**No click before push, no generic review gate.** When no required question is open, a document is pushed,
committed, landed or acted on under the repository's and the task's existing authority (AGENTS.md "Making a
change", the task's landing consent from the mint interview, a batch run's authorisation, a yolo grant) exactly as
it would be without Voyager. Voyager adds no hook, no pre-push check and no status the landing flow reads. A reviewer,
human or model, cannot add a Voyager gate to a task by asking for one in a finding: a finding becomes a Voyager question
only when the drafting agent raises it, and a question holds only what its `holds` names.

**Required questions hold their dependent work only.** `voyager holds <path>` lists open required questions and the
work each holds; the skill checks it before starting that work and nothing else. Unrelated work in the same task,
and every other task, proceeds. A required question is answered in the reader or in the terminal (`voyager answer`),
with equal standing.

**Submission and completion.** Submit freezes the drafts at a sequence number; the agent consumes a submission
once; a response is applied only when its digest matches the question (otherwise stale, listed, never applied); the
agent reports what it applied and asks a stale question again only if still needed. The helper prints one terminal
line when `voyager wait` returns; that line is the first version of the notification and is designed to be replaced
(a `question`/`answer` event on the program's log, NF-MUW7E3BY1O7Q, is a candidate once that protocol exists), and
the choice of a final mechanism is **not settled** by this design.

**Stale answers, abandoned reviews, restarts.** A stale response stays visible in the session with the wording it
answered. An abandoned review keeps its drafts; a later open restores them; after 30 days it expires and is pruned,
never applied. An agent that restarts (a new session on the same worktree) runs `voyager check` and `voyager holds`
and finds the questions in the document and the submissions in the state dir by document id: nothing depends on
the agent's old session id. A reader that restarts reads the session file. The helper that restarts gets a new
port and token, and `voyager link` prints a fresh link; old links say "this link expired; run `voyager open`".

**Preserved authority.** Repository rules (AGENTS.md), task gates written into a task (docs/PROGRAM.md's merge-as-
approval for its own task), push and merge authority (the mint interview's landing consent, the standing grant,
`orbit yolo rules`), headless routing (AGENT.md section 3 `route`), and the yolo policy (plugin/lib/autonomy.mjs:
`ASK_TAGS` govern execution; launcher-declared scoping keeps operator questions) are inherited. In an execution
yolo session a Voyager question that is not one of the four tags is written into the document and routed, not asked;
a question that is one of them is asked as the yolo rules say. Scoping follows the launcher, never the activity;
using Voyager does not change the role. Headless sessions cannot ask in either role. The skill carries this policy as its step 9; the enforcement point is the one workflow boundary where
Voyager has a say, the start of work a required question holds (`voyager holds` in the skill, exit 1 when held), and
nowhere else. A project that wants a Voyager check in its own gates calls `voyager holds` from its own tooling; Voyager
installs none.

## Verification

How the implementation will prove the contracts and this design, and what this task already proves.

**Schema and examples (Delivery F2).** The validator uses Ajv 2020-12 in strict mode (`strictRequired` off, the
only relaxation the schema needs) and runs `contracts/examples.json`: every `valid` example validates against its
`contract`; every `invalid` example with `layer: schema` fails the schema; every `invalid` example with `layer:
semantic` passes the schema and fails the semantic validator by the named rule, with `context` supplying what the
rule compares against (the question's digest, the request's limits). This design ran that check on 2026-10-07 with
Ajv 8 in a scratch directory: the original 23 valid and 40 invalid examples behaved as declared. The later
`program-plan` subject examples are proposed additions for F2, not part of that recorded check. The semantic
rules the validator implements are exactly the `semantic` examples' rules plus the transitions.

**Transitions (F2).** `examples.json.transitions` is the table a state-machine test walks: for each row, build the
`from` record from the valid examples, apply the event through the library, and expect `to` for `allowed` and a
refusal that leaves the record unchanged for `refused`.

**Serialization (F2).** Round-trip: label a fixture task file, batch plan and program file, parse with `parseTask`
and `parsePlan` (Orbit), assert the front matter is byte-identical and the body carries the comment;
`ops/backlog_cli.mjs lint` passes on the labelled task. tests/voyager-design.test.mjs pins label survival and task
lint in this repository, and runs `checkPlan` and `checkProgram` on valid fixture files with and without their
labels: both pass and yield the same result. Invalid versions still fail the real checks.

**Skill and templates (F3).** A fixture-project run of the skill in a sandbox (`claude -p` with the plugin loaded
and `--tools Read,Write,Bash`) drafts each of the eight examples from a request and the fixture repository;
`voyager check` passes on each; a transcript assertion shows at most one AskUserQuestion per run and none on a
minted-task run from a mint brief. A `claude plugin validate` run passes on the plugin directory.

**Reader (F4 to F6).** The spike produces a dated report with the four untested items above answered by command
output and screenshots. The reader tests drive the helper's API (open, draft, submit, consume) without a window,
and a manual checklist covers the window cases listed in "Reader" on one and two displays.

**Debate (F7).** A fake provider (a script that returns canned JSON) proves the limits: a critic that asks for more
rounds gets `capped`; a malformed reply gets `failed` at `output-validation` with nothing archived; a nested request
is refused; cleanup runs on every exit path (a killed runner leaves no scratch checkout).

**This repository, now.** tests/voyager-design.test.mjs checks that this document has the eleven sections and the
eight categories with an outline and a fixture example each; that the schema has the five `$defs` with the version
strings this document names; that every example has a name, a contract, an expectation and a rule; that every
repository path this document cites exists; that the backlog parser keeps a Voyager label in the body and the lint
accepts it; that `/unblock` is unchanged by this design (its command file does not mention Voyager); and that the
cited `reviewerArgs` flags, `toggle_maximize`, `--term` and `YOLO_POINTER` are still where this document says.
tests/operator-docs.test.mjs checks the local links.

## Delivery

An implementation breakdown for the handoff, not a dispatch. Points are relative to this task's 5. Each deliverable
is independently reviewable and lands through its own pull request; F1 to F3 and F7 are Voyager-repository work, F8
is the one Orbit change.

| # | Deliverable | Files | Depends on | Points | Verification |
|---|---|---|---|---|---|
| F1 | Repository scaffold: both host manifests and local marketplaces, shared skill/runtime layout, `install.sh`, `voyager where`, `voyager install codex` (plugin install plus command link; explicit legacy skill fallback), state dir resolution, tests harness | `.claude-plugin/`, `.codex-plugin/plugin.json`, `.agents/plugins/marketplace.json`, `bin/voyager`, `lib/state.mjs`, `install.sh`, `tests/` | RS-MUXMYWHKJUSG: [Codex packaging note](research/codex-packaging.md) | 2 | `claude plugin validate .`; `node --test`; isolated HOME/CODEX_HOME plugin install, list and refresh smoke test; resolve the loaded skill's command; verify the CLI selector, PATH link, XDG fallback and no duplicate skill |
| F2 | Contracts: schema and examples copied from docs/voyager, Ajv validator, semantic rules, Markdown label and question (de)serializer, revision and digest, session store with lock and `seq` | `contracts/`, `lib/contracts.mjs`, `lib/markdown.mjs`, `lib/sessions.mjs`, `bin/voyager` (`label`, `check`, `question`, `holds`, `answer`, `consume`) | F1 | 5 | examples test (valid, invalid by layer, transitions); round trip against Orbit's `parseTask`/`parsePlan` fixtures; `backlog_cli.mjs lint` on a labelled task |
| F3 | Authoring skill and eight templates with Tidepool examples; routing text; sandbox run | `skills/author/SKILL.md`, `templates/*/TEMPLATE.md`, `templates/*/EXAMPLE.md` | F2 | 5 | `voyager check` on every example; the sandbox `claude -p` run with the AskUserQuestion count assertion; `claude plugin validate` |
| F4 | **Reader spike** (report only): localhost link click in Claude Code (plain and agent view) and Codex TUI under Ghostty; `System Events` read/set of a Ghostty window frame from a locally compiled app with Accessibility granted on macOS 26; WKWebView loading `http://127.0.0.1` | `docs/spikes/reader-2026-xx.md` | F1 | 2 | the report answers each item with command output; **decides operator decision 21** |
| F5 | Local helper and page: loopback server with token, `link`, `open` (browser presenter), `wait`, the review page (outline, search, Mermaid, questions as inputs, drafts, Submit, comments, revision poll) | `lib/server.mjs`, `reader/page/`, `bin/voyager` | F2 | 5 | API tests without a window (open, draft, submit, consume, stale, duplicate open, helper restart); a browser smoke test |
| F6 | Native reader window and pairing: the Swift shell, compile on install, association (launcher id, front window, picker), 50/50 split, restore, the cases in "Reader" | `reader/VoyagerReader.swift`, `lib/pairing.mjs` | F4, F5 | 5 | the window-case checklist on one and two displays; `skipped` reasons recorded; falls back to browser when the build is absent |
| F7 | Debate adapter: `debate request\|skip\|run\|result\|prune`, provider launch after `reviewerArgs`, code-enforced limits, output validation, scratch checkout and cleanup, provenance into the label | `lib/debate.mjs`, `bin/voyager` | F2 | 5 | fake-provider tests (capped, failed, nested refused, cleanup); one live critique run as a manual check, not in CI |
| F8 | Orbit integration (optional, in Orbit): export `VOYAGER_TERMINAL_ID` from ops/agents.zsh at launch; let ops/backlog_mint_brief.mjs name `voyager:author` when `voyager` is on PATH | `ops/agents.zsh`, `ops/backlog_mint_brief.mjs`, `tests/` | F3, F6 | 2 | tests/ops-ui.test.mjs and a mint-brief test for the conditional line; `npm test` |

Order: F1 → F2 → F3 and F4 in parallel → F5 → F6 and F7 in parallel → F8. The authoring core (F1 to F3, F5) is
usable with the browser presenter before F6, and without F7 (debate reports `unavailable`).

**Feasibility spike before committing.** F4 is the spike; F6 is not minted until its report is in. Its four
questions are the "What remains untested" list in "Reader". If the localhost link proves unclickable in the agent
view, the design stands with `voyager open` as the primary path there and the link elsewhere; if the Ghostty frame
cannot be set, the design stands with the browser presenter and `skipped: no-accessibility`, and operator decision
21 chooses whether F6 is built at all.

**Blocking product decisions.** None blocks F1 to F5. Operator decision 20 (the repository's name and location)
is needed before F1 is minted and is a naming choice. Decisions 21 and 22 are needed before F6 and F8 and are made
on the spike report. No decision above asks the operator to re-answer a settled requirement, and no deliverable adds
a document-review gate.

**Not done by this task.** No implementation, no plugin installed, no global configuration changed, no live
debate, no reader opened, no task minted or dispatched.
