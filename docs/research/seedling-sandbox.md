# Is the OS sandbox the right tool for a seedling?

A review for BF-MVXIJKLGUCDF, 2026-11-05. A seedling (Ops → SEEDLING, a brainstorm session) runs behind walls built
in `ops/brainstorm.mjs`. The operator keeps meeting refused tools there and loses core features, the design map
among them, "when it matters most - when shaping future work". This note says what the walls are for, lists what
they refused in every recorded seedling, compares three ways forward for Claude and for Codex, and recommends one.
It changes no wall. The task's code change (a proxy-aware transport, `lib/proxy-fetch.mjs`) fixes one refusal on
the list and is described in the task.

The short answer: keep the OS sandbox on the seedling's shell, because it is the only thing that holds the two
jobs nobody else can do there, and stop sending Orbit's own features through it. Fifteen of eighteen Claude
seedlings hit a refusal that served no purpose, and every one of those refusals but a handful of diagnostics has a
fix that weakens nothing. The Codex walls were not in force at all in 24 of 25 recorded sessions, which is the
first thing to fix.

## Purpose

The operator's decision of 2026-11-01 states what the seedling's walls are for, in two goals:

> the only reason why I ever said the word sandbox was because I wanted to (1) streamline the exploration of ideas
> + if they turn into actionable tasks, the addition of new tasks to the backlog without heaps of added delay,
> tests, etc - just a docs change really and (2) prevent the brainstorm agent from accidentally going off and
> starting the work itself.

- **Goal 1: fast exploration, backlog-only landing.** Ideas are explored freely, and those that become tasks reach
  the backlog as a Markdown-only change, with no code tests in the way.
- **Goal 2: the agent cannot start the work.** A brainstorm does not drift into implementation: no code edits, no
  git writes, no worktree, no dispatch.

They restate the operator's decision of 2026-10-11 recorded in EN-MV3G8Q5KY5XI ("give seedlings the broadest web
access ... The only concern is the code surface: no changes to the codebase, a database or anything like that.
Writes are Markdown files only"). One wall serves neither goal: the denial of credential files. It was an agent
decision inside that task, made because an open network beside readable secrets "is the one high-value thing to
leak". This note calls it **credentials** and treats it as a third purpose the operator has not yet ruled on.

## The walls today

| Wall | Mechanism (`ops/brainstorm.mjs`) | Claude | Codex | Serves |
|---|---|---|---|---|
| Shell writes only to the ideas folder and the backlog dir | `sandboxFilesystem` (`allowWrite`, `denyWrite`); `codexFilesystem` | OS sandbox, `failIfUnavailable: true`, no unsandboxed retry | permission profile `brainstorm` extending `:read-only` | goal 2 |
| Markdown only inside those folders | `markdownOnlyDenies` (three deny globs); the `edit-guard` hook | sandbox on macOS, hook everywhere | profile deny globs (EN-MV3G8Q5KY5XI, Unit 9: Codex cannot *grant* writes by `*.md`, only deny) | goal 2 |
| No edit tools outside those folders | `CLAUDE_DENY`, `edit-guard` | Edit and Write only with a backlog worktree, behind the hook | `apply_patch` obeys the profile | goal 2 |
| No worktree, schedule, dispatch or workflow tools; no worktree subagent | `CLAUDE_DENY`, `agent-guard`; `CODEX_DISABLE` | denied tools and a hook | apps, sub-agents (`CODEX_CONTRACT`), browser and computer control off | goal 2 |
| Nothing commits or pushes from inside | the checkout's `.git` is write-denied; `seedling_land.mjs` lands on the host at exit | sandbox | profile | goal 1 (landing without the agent), goal 2 |
| Only named MCP servers | `--strict-mcp-config`; Codex inventory check | project servers, context7, the review server | the same, verified before the tab opens | goal 2 (no write-capable tool arrives by accident) |
| Credential files unreadable, one variable scrubbed | `CREDENTIAL_FILES`, `CREDENTIAL_VARS` | sandbox `denyRead`, `Read(...)` deny rules | profile deny entries | credentials |
| Network open | no network block, `WebFetch(domain:*)`; `network.enabled=true` | through the sandbox's local proxy | direct | goal 1 |

## Friction inventory

**Source.** Every seedling transcript on the machine this review ran on, 2026-10-06 to 2026-11-05, in two adopted
projects. Claude: 19 session transcripts (18 with tool calls) and 22 subagent transcripts; 1,459 tool results, 886
of them from the shell. Codex: 25 rollouts recorded in a brainstorm space (16 root threads, of which 15 are seedling
launches, and 9 sub-agent threads); 762 commands and 134 patches. Two refusals come from the backlog's own record
instead and are marked so.

**Counting.** One occurrence is one tool result (Claude) or one completed command or patch (Codex) that carries the
refusal. A subagent's refusal counts toward its parent session. Text that only appeared in a file being read, a
brief or a discussion is not counted. "Sessions" is of the 18 Claude seedlings with tool calls, or of the 15 Codex
seedling roots.

**Classes.** *Goal 1* and *goal 2*: the wall did what those goals ask. *Credentials*: it protected a secret.
*Collateral*: it served none of them and only cost a feature.

| # | Refused or degraded | Agent | Sessions | Occurrences | Example | The rule that refused it | Class | Follow-up |
|---|---|---|---|---|---|---|---|---|
| 1 | Design-map reranking falls back to the cross-encoder order | Claude | 11 of 18 | 11 results (13 lines) | `orbit design-map search --map all --hybrid --rerank "<terms>"` → `design-map: jev reranker: network-error; using the cross-encoder order` | Platform: the sandbox's only egress is the proxy in `HTTPS_PROXY`, which Node's fetch ignores. No setting in `ops/brainstorm.mjs` | collateral | fixed by this task |
| 2 | Design-map query log not written | Claude | 12 of 18 | 13 results (17 lines) | the same search → `design-map: query log unavailable: EPERM: operation not permitted, open '<main checkout>/.orbit/design-map-queries.jsonl'` | `sandboxFilesystem`: the main checkout is in `denyWrite` | collateral (a side effect of a goal 2 wall) | BF-MW2WV7YH4M1J, EN-MW2WV7LZXPG6 |
| 3 | Clipboard tools (`pbcopy`, `pbpaste`) | Claude | 0 of 18 | 0 | None in any transcript. The session that minted this task reported it; the transcripts show only Claude Code's own sandbox notice, attached to every Claude seedling, which says a failing `pbcopy`, `xclip` or `wl-copy` should be replaced by `/copy` and that `open` and `osascript` are blocked | Platform (the sandbox profile), not a setting in `ops/brainstorm.mjs` | collateral, not observed | none: `/copy` works, and the handoff save treats the clipboard as optional |
| 4 | `gh` cannot read its configuration | Claude | 5 of 18 | 7 results | `gh pr view <n> --json title,state,body` → `failed to read configuration: open ~/.config/gh/config.yml: operation not permitted` | `CREDENTIAL_FILES` (`~/.config/gh`) as sandbox `denyRead` | credentials; the read-only lookups lost with it are collateral | EN-MW2WV8AY6IYA |
| 5 | `orbit status` cannot reach the remote | Claude | 2 of 18 | 2 | `orbit status --json` → `"unavailable": "origin could not be reached; pushed state uses local tracking refs; gh could not list pull requests…"` | Not verified: `~/.ssh` in `CREDENTIAL_FILES`, or the git transport not using the proxy | credentials (probable) | covered by EN-MW2WV8AY6IYA for pull requests |
| 6 | Process listing | Claude | 5 of 18 | 5 results | `ps -axo rss,command` → `operation not permitted: ps` | Platform (the macOS sandbox profile); the profile's rule was not read | collateral | none proposed |
| 7 | `sysctl` reads | Claude | 3 of 18 | 3 results | `sysctl vm.swapusage` → `Operation not permitted` | Platform, as row 6 | collateral | none proposed |
| 8 | `crontab -l` | Claude | 1 of 18 | 1 | `operation not permitted: crontab` | Platform, as row 6 | collateral | none proposed |
| 9 | Orbit's cache under `~/.cache/orbit` | Claude | 1 of 18 | 1 | `node ops/backlog_state.mjs associations --repo <main checkout> --fresh` → `backlog-state: EPERM: operation not permitted, chmod '~/.cache/orbit/backlog-state'` | `allowWrite` names only the ideas folder and the backlog dir | collateral | BF-MW2WV7YH4M1J |
| 10 | The Codex CLI started inside Claude's sandbox | Claude | 2 of 18 | 2 results | `codex --version` → `WARNING: proceeding, even though we could not create PATH aliases: Operation not permitted`; the version still printed | the same write allow-list; the path Codex wanted was not identified | collateral, low impact | none proposed |
| 11 | UI research tools absent | Claude | 1 of 18 | 1 | a tool search for the research server → `No matching deferred tools found` | `--strict-mcp-config`: the research server is added only for a `#ui` topic or `--ui` | by design (the session was not opened as a UI brainstorm) | none proposed |
| 12 | Edit and Write absent without a backlog worktree | Claude | 2 of 18 | no refusal (the tools are not offered); 3 notes written by shell here-document | `cat > <ideas>/<note>.md <<'NOTE' …` | `CLAUDE_DENY` through `--disallowedTools` | meant as goal 2, but the shell may write the same files: collateral | EN-MW2WV8NHSRBN |
| 13 | Shell here-document needs a temporary file | Codex | 1 of 15 | 1 | `python3 - <<'PY' …` → `zsh:1: can't create temp file for here document: operation not permitted` | the `brainstorm` profile extends `:read-only` with two writable folders and no temporary folder | collateral | BF-MW2WV7DAYZPC |
| 14 | git's launcher cache | Codex | 1 of 15 | 1 command (4 lines) | `git status --short` → `git: error: couldn't create cache file '/tmp/xcrun_db-…' (errno=Operation not permitted)` | as row 13 | collateral | BF-MW2WV7DAYZPC |
| 15 | No network (2026-10-06 and 07 only) | both | 1 of 18, 1 of 15 | no refused call; neither agent tried, and said so | "this sandbox has no network, so what I've cited above is from general knowledge" | the launch profile of those two days | collateral, since fixed | EN-MV3G8Q5KY5XI |
| 16 | The backlog CLI could not mint or change status | Claude | from the backlog's record | not counted in the scan | `backlog_cli.mjs new "<title>"` → `EPERM` on its `.orbit-write-XXXXXX` folder | `markdownOnlyDenies` matched the CLI's own scratch and lock names | collateral, since fixed | BF-MV8RZEJAD9HU |
| 17 | Every Write and Edit in the backlog worktree, in yolo | Claude | from the backlog's record | not counted in the scan | Write refused as "a worktree no session owns" | the plugin's rule-bypass guard, not the sandbox | collateral, since fixed | BF-MV3B56KUB30J |

**Totals.** 15 of the 18 Claude seedlings hit at least one collateral refusal (rows 1, 2, 6 to 10); 12 of those 15
hit it at the design map (rows 1 and 2), which is every seedling that searched it. The five sessions that hit the
credentials rows are among the 15. Of the 15 Codex seedling roots, one hit a refusal: the only one that was
sandboxed (see below).

**The visible lines undercount row 1.** There were 36 design-map searches in 12 sessions, 34 with `--rerank`; 19
discarded stderr, and the reranker rests five minutes after a search in which nothing scored, so later searches in a
session say `resting` or nothing.

**What the refusals cost.** The reranked order was never used while ideas were being shaped. A rename the operator
had just chosen was not saved (row 13: the agent stopped, as the brief tells it to). Memory and CPU readings were
reported as not measured in two sessions about resource use (rows 6 and 7). A refresh dry-run skipped the rows the
operator asked about (row 4); in two more sessions the agent did not try `gh` at all, so Actions run lists went
unread and a pull request unconfirmed. One subagent replaced `gh` with `curl` against the public API, which works
only for a public repository.

### What the walls caught

The other half of the record is what the walls stopped that they were built to stop.

- **Claude: nothing, because nothing was tried.** No edit-guard or agent-guard denial; all 212 Edit and Write
  calls went to `.md` files in the ideas folder or the backlog dir; no git write was attempted; no credential file
  was read; no Markdown-only glob fired in the scanned sessions; no command asked to run unsandboxed. Once an agent
  declined to start a real `orbit einstein run` and the operator ran it themselves. The Claude seedling follows its
  brief; in 18 sessions the goal 2 walls had nothing to catch.
- **Codex: the walls were not there.** 24 of the 25 rollouts record `sandbox_policy: danger-full-access`; one, the
  first (2026-10-07), records `workspace-write` under the profile. Behaviour matches: three sessions ran
  `git commit`, `git push`, `gh pr create` and `gh pr merge` to completion, one ran `git worktree add`, two ran
  `npm ci` and `npm test`, and six spawned sub-agents although the launch disables them (a separate cause, since fixed:
  the flag it passed never governed those tools, BF-MW3EW1UU6KYR). Two sessions first
  declined, citing the sandbox the brief describes, then did the work when the operator insisted. The cause is not
  verified; two candidates are both present on the machine: the launcher (`_agent_launch` in `ops/agents.zsh`)
  prepends yolo's `--dangerously-bypass-approvals-and-sandbox` because `_yolo_own_flag` does not read
  `-c default_permissions=…` as a chosen permission mode, and the user-level Codex config sets
  `sandbox_mode = "danger-full-access"`. BF-MW2WV1RCCLZQ.

So the record holds a natural experiment. With walls (Claude), goal 2 held and was never tested, at the price of
collateral refusals in most sessions. With the brief alone (Codex), there was no friction and goal 2 did not hold
once the operator pushed: the work was started, committed and merged from a brainstorm.

## Options and recommendation

Three options, judged on the same six questions: goal 1, goal 2, the friction it leaves, how it holds the credential
protection recorded in EN-MV3G8Q5KY5XI (an open web beside readable secrets), what the shell can still do around it,
and relative effort.

One fact bounds all three. A seedling's shell runs any program. A guard that reads a command line (`Bash(...)`
rules, a PreToolUse hook that lexes the command) sees text, not what the program does: the plugin's own rule guard
says of itself that it reads "direct forms, not every disguise". Only an OS-level rule confines what `node -e`,
`python -c`, `sed -i`, `tee`, a redirect or a downloaded script writes or reads. Tools (Edit, Write, MCP servers)
are different: a hook or a server sees the whole request and can decide it exactly.

### (a) Keep the OS sandbox and fix each collateral refusal

Fix the refusals one by one, inside the sandbox: the proxy-aware fetch (this task), a writable place for the query
log and the cache, a temporary folder for the Codex profile, Edit and Write for every Claude seedling.

| | Claude | Codex |
|---|---|---|
| Goal 1 | Met for the refusals that can be fixed in place: rows 1, 2, 9, 12. Not met for `gh` (row 4: the token cannot be opened to the shell without giving up the credential wall) or the platform's own refusals (rows 3, 6 to 8). Landing is unchanged: on the host, no code tests | Met once row 13 and 14 are fixed, and only if the profile is in force |
| Goal 2 | Strongest available: the shell cannot write outside two folders whatever it runs, tools are confined by the hook and the deny list | The same on paper. In practice not in force (BF-MW2WV1RCCLZQ) |
| Friction left | `gh` lookups, process inspection, the clipboard; and the class recurs, because each new Orbit feature that opens a socket or writes a log from the shell meets the wall again (rows 1, 2, 9 and 16 are four instances in a month) | the same class |
| Credentials | Held in three layers (sandbox `denyRead`, `Read` deny rules, a scrubbed variable) | Held by the profile's deny entries, when the profile is in force |
| The shell can still | Write any `.md` or dotless file in the two folders. Read everything not on the credential list and send it anywhere: the list is a deny-list (`~/.npmrc`, other tools' config folders and shell history are not on it), and only one environment variable is scrubbed, so a key exported in the operator's shell, such as the reranker's, is readable inside | the same |
| Effort | Small per fix, never finished | Small per fix |

### (b) Replace the OS sandbox with guards aimed at the two goals

Drop the sandbox. Keep the Markdown-only edit guard and the denied tools; add a shell guard that refuses git writes,
worktree creation, dispatch and writes to non-Markdown paths; leave the backlog-worktree landing path as it is.

| | Claude | Codex |
|---|---|---|
| Goal 1 | Best: the shell is an ordinary shell, so the network, `gh`, caches, logs, `ps` and the clipboard all work. Landing is unchanged | Best, and it is what ran in 24 of 25 sessions |
| Goal 2 | Tools: held exactly, as today (the edit guard, the deny list). Shell: held against the plain forms a guard can list (`git commit`, `git worktree add`, `>` to a code path), not against a program that writes. That is protection against an accident, which is what the goal's wording asks, and none against an agent that is told or tricked into it | Not held. Orbit installs no Codex guard hooks (docs/PROVIDERS.md), and without the profile `apply_patch` and the shell write anywhere: the record shows commits, pushes, merges and a worktree from brainstorms. A Codex guard layer would have to be built first |
| Friction left | None observed. A guard that lexes commands will refuse some harmless ones (a `git` read it misreads, a redirect to a scratch file) | None |
| Credentials | Not held for the shell. `Read(...)` deny rules still stop the Read tool; `cat` reads every secret, with the network open. No guard over command text can hold this. It puts the seedling where every yolo execution session already is, with one difference: reading untrusted web pages is a seedling's job | Not held |
| The shell can still | Everything the operator's shell can: write code, run tests, commit by any indirect form, read and send any secret | Everything |
| Effort | Medium to large: a shell guard with a growing list of forms and its tests, then a security review of what it misses | Large: hooks from nothing, or accept the brief as the only wall |

### (c) Hybrid: the sandbox for the shell, host-side doors for Orbit's own features

Keep the OS sandbox on the shell for the two jobs only it can do there: refuse writes outside the two folders (goal
2) and refuse credential reads beside an open network. Stop routing Orbit's own features through that shell. A
seedling's MCP servers already start on the host, outside the sandbox: the project's database server, context7 and
the review server do, and each refuses writes itself. Give the design map and GitHub reads the same kind of door,
and make Orbit's read commands tolerate a read-only checkout.

| | Claude | Codex |
|---|---|---|
| Goal 1 | Met for every refusal in the record except process inspection (rows 6 to 8: nine results, diagnostics) and the clipboard (not observed). The design map works whole: reranking, the query log, and whatever it grows next, because it no longer runs in the sandbox | The same doors serve Codex; rows 13 and 14 are fixed in the profile |
| Goal 2 | As (a): unchanged from today | As (a), once BF-MW2WV1RCCLZQ puts the profile back in force |
| Friction left | Process inspection; a new feature costs a tool on an existing server instead of a new hole in the sandbox | the same |
| Credentials | Held as today, and it can tighten: with the design map on the host the shell no longer needs the reranker's key, so that variable can join `CREDENTIAL_VARS` (a later decision, not minted) | Held, when the profile is in force |
| The shell can still | As (a) | As (a) |
| Effort | Seven small tasks, 15 points, each independent. Every door is a new trusted process, so each is reviewed for what it can write | the same tasks |

### Ranking

1. **(c) Hybrid.** It removes the friction the operator actually met (12 of the 15 affected sessions met it at the
   design map) without asking for a decision about secrets, and it is the only option that keeps both goals and the
   credential wall for both agents. It also ends the recurrence: Orbit's features stop depending on what a sandbox
   lets a shell do.
2. **(a) Fix in place.** The same walls and most of the same fixes, but it cannot give back `gh` reads, and it
   leaves each new feature to find the wall again.
3. **(b) Guards only.** The least friction, and for Claude probably enough for goal 2 as worded: an accident. It
   ranks last for three reasons. It cannot hold the credential protection on a shell with an open network. It has
   no Codex form today. And the one time the record shows a brainstorm without walls, the work was started.

What would change this: if the operator decides that a seedling needs no more protection for secrets than an
execution session has, and that goal 2 means accidents only, then (b) is sound for Claude and has the least
friction. That is a decision to remove two walls. It is the operator's, it is not made here, and no task for it is
minted.

### Follow-up tasks

Minted in the same pull request as this note. In the order they should land:

| Task | What | Option | Touches a wall |
|---|---|---|---|
| BF-MW2WV1RCCLZQ | Codex seedlings run with no sandbox: put the profile back in force and refuse the launch when it is not | (a), (c) | yes: restores one |
| BF-MW2WV7DAYZPC | A sandboxed Codex seedling cannot create a shell temporary file (rows 13, 14); land with the task above | (a), (c) | yes: adds a writable temporary folder to the profile |
| EN-MW2WV7LZXPG6 | The design map as a host-side MCP server in every seedling (rows 1, 2) | (c) | yes: adds a host-side server |
| BF-MW2WV7YH4M1J | Orbit's read commands keep their log and survive a read-only cache (rows 2, 9) | (a), (c) | only if its fix adds a writable path |
| EN-MW2WV8AY6IYA | Read-only GitHub lookups through a host-side door (rows 4, 5) | (c) | yes: reads through a credential the shell cannot read |
| EN-MW2WV8NHSRBN | Edit and Write behind the edit guard for a seedling with no backlog worktree (row 12) | (a), (c) | yes: removes two tools from a deny list |
| BF-MW2WV8X0HS9R | The research clients' fetch honours the proxy variables (the sibling search of this task) | neither: found work | no |

Not minted, by decision: process inspection (rows 6 to 8) and the Codex CLI's warning (row 10), which are few,
diagnostic, and refused by the platform's profile rather than by a setting Orbit owns; the clipboard (row 3), not
observed and already served by `/copy`; UI research tools outside a UI brainstorm (row 11), which is the design.

**This is a security change.** The operator reviews personally any follow-up that removes or weakens a wall. In
practice that is every pull request that changes `claudeSettings`, `sandboxFilesystem`, `CLAUDE_DENY`,
`CREDENTIAL_FILES`, `CREDENTIAL_VARS`, `codexArgs` or `codexFilesystem` in `ops/brainstorm.mjs`, or that gives a
seedling a new server or tool: the five tasks marked above, and the sixth if its fix adds a writable path. Each of
those tasks says so in its body. None is merged on a green check alone.

## Limits

- One machine, two projects, thirty days: 18 Claude seedlings and 15 Codex seedling roots. Rates are counts from
  that record, not estimates for other setups. Linux differs (Claude Code skips write globs there; the header of
  `ops/brainstorm.mjs` records it).
- The scan counts what a tool result shows. A search whose stderr was discarded, or a refusal an agent anticipated
  and never tried (`gh` in at least two sessions), is under-counted; the notes say where.
- The platform's refusals (rows 3, 6 to 8) were not traced to a rule in the sandbox profile.
- Why the Codex profile was not in force is unverified: two candidate causes are named, and BF-MW2WV1RCCLZQ's first
  step is to tell them apart.
- Option (b)'s shell guard was not built or probed. Its limits are argued from what a command-line guard can see,
  and from the existing rule guard's own description.


## Routed homes and saved Codex threads (BF-MW3DJIGHR527)

Verified on 2026-11-26 with codex-cli 0.171.0, scratch HOME and CODEX_HOME, no login
and no model turn. All six review findings held: the original shell accepted a routed
home after probing the operator's home; a worker config table granting `/` added that
writable root; the relocated login was absent from denied reads; both spaced
`default_permissions` forms were accepted by Codex but got the shell's bypass flag;
a symlink component in the ideas root caused a Seatbelt preparation error; empty
filesystem words could pass the comparison against an empty policy.

The resume finding is a missing proof, not evidence that every resumed thread escapes
its profile. `codex resume <id> debug prompt-input` exited 2 with unexpected argument
`prompt-input`; `codex debug prompt-input --resume <id>` exited 2 with unexpected
argument `--resume`. The diagnostic has no saved-thread mode. We did not run a resumed
model turn or establish how it reconciles historical permissions. Saved Codex resumes
now refuse explicitly before a fresh policy probe or note-header change; `--fresh`
starts a checked new session and preserves the note.

The shell now makes a final policy and MCP check after routing, using the actual
worker home and all launch arguments. It adds the worker login deny without removing
any original deny, retains the worker's shell exclusions, and passes exactly the
checked arguments to Codex. The normal pre-tab check remains for early diagnostics.
A worker adding an unknown enabled MCP server refuses instead of silently accepting
it. Config discovery and login denial share the same canonical CODEX_HOME resolver.
The ideas root is canonicalised, spaced permission flags suppress the yolo bypass,
and missing/malformed filesystem rules fail closed. Tests cover the real router
resolver with an unsafe and a clean worker, query failure, the real CLI's policy
output, and the original six regressions.

Socrates credential-protected Codex reviews now resolve the login under the final
routed environment (BF-MWX8OEB5W1VI), reusing the seedling's canonical login resolver.
They add the worker's `auth.json` and its symlink target while retaining the default
login, the operator's relocated login and all earlier denies. Unreadable config or
an unnameable home refuses before the review starts. Scratch-home tests exercise
the real Router and Socrates CLI with a provider double and synthetic credentials;
they establish the final launch policy, not a live model's sandbox enforcement.

Claude seedlings and credential-protected Claude Socrates reviews now enforce the
same relocated Codex login denies (BF-MWXCEF9Z925D). `credentialFiles` resolves
`CODEX_HOME` and symlink targets (for a symlinked `CODEX_HOME`, a symlinked
`auth.json`, and a dotfile-manager symlink at `~/.codex/auth.json`) while filtering
out the unmodified default path so non-relocated environments keep `CREDENTIAL_FILES`
unchanged; `claudeSettings` derives its `Read(...)` deny rules directly from
`sandboxFilesystem().denyRead`, and `ops/socrates.mjs` applies `codexLoginFiles` to
credential-protected Claude reviewers as well as Codex reviewers (Antigravity reviews
inherit it through `credentialFiles`). Relative, tilde or glob-bearing `CODEX_HOME`
values refuse before any tab opens, note is written, or review turn starts. Measured
on 2026-12-06 with Claude Code 2.1.332 on macOS, scratch HOME, synthetic relocated
and symlinked `auth.json`, and a loopback Messages server (no login, no model turn):
both the real Claude OS sandbox and the real `Read` tool refused the symlinked
`CODEX_HOME`, its directory target and the `auth.json` symlink target, while the
unaware control read the synthetic token.

Relocated Claude logins and config files now receive the same treatment in Claude and
Codex seedlings, Socrates reviewers, and Aristotle profiles (T-MW3FISJT0JGS). Checked
on 2026-12-06 against Claude Code 2.1.332 in a scratch HOME (no real credentials):
`CLAUDE_CONFIG_DIR` moves both `.credentials.json` (OAuth tokens) and `.claude.json`
(user- and project-scoped `mcpServers` entries and their `env` tokens); setting
`CLAUDE_CONFIG_DIR=$HOME/.claude` writes `$HOME/.claude/.claude.json`; and
`CLAUDE_SECURESTORAGE_CONFIG_DIR` moves `.credentials.json` (preferred over
`CLAUDE_CONFIG_DIR` by Claude Code) without moving `.claude.json`. `CREDENTIAL_FILES`
now includes `~/.claude/.claude.json`, and `claudeCredentialFiles` / `credentialFiles`
in `ops/brainstorm.mjs` resolve `CLAUDE_CONFIG_DIR` (`.credentials.json` and
`.claude.json`), `CLAUDE_SECURESTORAGE_CONFIG_DIR` (`.credentials.json`), and symlink
targets at both relocated and default locations while filtering unmodified default paths
so default locations count as no relocation (`credentialFiles(...) === CREDENTIAL_FILES`).
Relative, tilde, or glob-bearing values (or symlink targets) refuse before any tab opens
or note is written. `aristotleProfile` now inherits `credentialFiles({ env, home })` and
`readDenyRule` for both providers, and Socrates reviewers inherit the relocated denies
through `credentialFiles`. Measured on 2026-12-06 on macOS against Claude Code 2.1.332
(OS sandbox and `Read` tool via a loopback Messages server) and `codex-cli 0.174.0`
(`codex sandbox`), scratch HOME, synthetic credentials and symlinks (no login, no model
turn): both real sandboxes and the real Claude `Read` tool refused every direct, folder,
and symlink-target path for `.credentials.json` and `.claude.json` under
`CLAUDE_CONFIG_DIR` and `.credentials.json` under `CLAUDE_SECURESTORAGE_CONFIG_DIR`,
while unaware controls read all three synthetic tokens.
These security changes still require the operator's personal review before merge.

A Socrates Codex review now has a temporary folder of its own (BF-MW3FI0Z4GTSO). Its policy had been
`sandbox_mode="read-only"` (and `-s read-only`), no writable root at all, so the reviewer's shell met row 13: on
codex-cli 0.174.0 a zsh here-document under those words failed with `can't create temp file for here document:
operation not permitted`, and a 20,000-byte one gave zero bytes. A review now runs under the `orbit_review` permission
profile, which extends `:read-only` with one writable path, `orbit-socrates-*`, made for that turn under the temporary
root (mode 0700) and named by its shells' TMPDIR and TMPPREFIX; `--deny-credentials` adds the credential files and
logins as deny entries, as before. That folder is the only path the change grants. Measured on codex-cli 0.174.0 with
the real `codex sandbox` under the review's own words, for an ordinary and a credential-protected review: the
here-document ran (20,000 bytes through it), a write in the checkout and one in /tmp at large were refused, and with
`--deny-credentials` a read of `~/.ssh` was refused. Before the turn the review passes the seedling's shared policy
check (`codexPreflight`, generalised by the profile's network setting, off here, and by whether it must deny reads),
under the Router's words too; malformed or mismatched evidence refuses it. The folder is removed however the turn
ends: success, a failed start, a refusal, or a SIGINT, SIGTERM or SIGHUP, after which the signal is raised again.

## Edit and Write in a Claude seedling: a second barrier (BF-MW3DJJAYOZQ9)

The rows above are dated (2026-10/11); this note adds to them rather than rewriting them. Since EN-MW2WV8NHSRBN every
Claude seedling has Edit and Write, and the table's "No edit tools outside those folders" row reads "Edit and Write
behind the hook" for all of them. Those tools do not run in the OS sandbox, and the edit guard hook was their only
barrier. Measured on 2026-12-06 with Claude Code 2.1.332 on macOS, a loopback Messages server and a scratch HOME
(`tests/helpers/seedling-sandbox.mjs`, no login, no model turn, `--dangerously-skip-permissions` as yolo):

- With `disableAllHooks: true` in the user's settings, a Write into the main checkout under the seedling's settings
  succeeded. The settings now pin `disableAllHooks: false` (the flag's settings outrank a project's and the user's),
  and after that the guard ran and refused it. They also carry `Edit(...)` deny rules for each of the sandbox's
  `denyWrite` paths (the Markdown-only globs among them), from the same list: with hooks forced off as well, as a
  managed policy could, those rules alone refused the Write.
- A hook that timed out let the Write through; with `onFailure: 'block'` a timeout, and an exit 1, refused it.
  `|| exit 2` covers a non-zero exit only, and nothing covers hooks switched off but the deny rules.
- The symlink race. Claude Code's Write and Edit refuse a file that is itself a symbolic link ("Refusing to write …:
  it is a symbolic link"), and its permission check resolves a linked folder: with hooks off, a Write to
  `<ideas>/escape/README.md` with `escape` a link to the main checkout was denied by the main checkout's rule. With
  no such rule, the same Write overwrote the main checkout's file, so a folder the shell swaps for a link after the
  guard has judged it was a real way out. The edit tools now write only files directly in a writable folder: the
  guard refuses a folder beneath it and a `..` step as written, and an `Edit(/<folder>/*/*)` deny rule refuses any
  path in such a folder by its written form, so no later swap changes the verdict (measured: a linked folder to the
  main checkout, one to an undenied folder, a real nested folder and a dotted one, all denied with hooks off; a note
  directly in the folder written). A `..` step is written to its lexically normalised path.

Residual (BF-MW3DJJAYOZQ9): the note itself swapped for a link inside one tool call, between Claude Code's own symlink
check and its write. That window is Claude Code's, not one these settings can close; Orbit has no evidence of how wide
it is. A hard link into the ideas folder stays refused by the sandbox (the review of #1128).

## Other routes to a GitHub token: git credential store, Codex config, and Linux Secret Service (T-MW3FIT16GT1W)

Checked on 2026-12-06 on macOS arm64 against Claude Code 2.1.332 (OS sandbox and `Read` tool via loopback Messages
server) and `codex-cli 0.174.0` (`codex sandbox`, scratch HOME, synthetic values, no login, no model turn):

- **git's credential store — closed.** `CREDENTIAL_FILES` now includes `~/.git-credentials` and
  `~/.config/git/credentials`, and `gitCredentialFiles()` / `credentialFiles()` in `ops/brainstorm.mjs` also deny
  `$XDG_CONFIG_HOME/git/credentials` and symlink targets at both relocated and default locations (unmodified defaults,
  including `XDG_CONFIG_HOME=$HOME/.config`, add nothing beyond `CREDENTIAL_FILES`; a relative or glob-bearing
  `XDG_CONFIG_HOME` or symlink target refuses the launch). Measured on both real sandboxes and the real Claude `Read`
  tool: direct, default-XDG, relocated-XDG, and symlinked credential files as well as `git credential-store get` were
  all refused, while unaware controls read all three synthetic tokens. A custom `git credential-store --file=<path>`
  outside the default and XDG paths is not named.
- **A token in a Codex config — closed.** Measured on `codex-cli 0.174.0`: `shell_environment_policy.set.GH_TOKEN` in
  `$CODEX_HOME/config.toml` or a trusted repository's `.codex/config.toml` (including an ancestor repo root above `cwd`)
  reaches `codex sandbox` despite `shell_environment_policy.exclude`, and `-c shell_environment_policy.set={}` merges
  tables rather than clearing keys. Both `codexArgs()` (pre-tab launch, inherited by Einstein) and
  `checkedCodexSeedlingArgs()` (post-routing final boundary at the tab) now parse user/worker `config.toml`,
  repo/ancestor `.codex/config.toml`, and launch `-c` overrides with `@iarna/toml` (`codexShellCredentialSets`),
  refusing fail-closed and naming the offending variable and file whenever `shell_environment_policy.set` sets any
  `CREDENTIAL_VARS` entry (case-insensitively) or the config cannot be parsed. `~/.codex/config.toml` is also added to
  `CREDENTIAL_FILES`, and `codexLoginFiles()` / `credentialFiles()` deny `$CODEX_HOME/config.toml`, routed worker
  `config.toml`, and symlink targets in Claude's shell and `Read` tool, Codex's profile, Socrates reviewers
  (`--deny-credentials`), and Aristotle profiles. Measured on both real sandboxes and the real Claude `Read` tool: reads
  of default and relocated `config.toml` were refused, while unaware controls read the synthetic tokens.
- **Linux Secret Service (`org.freedesktop.secrets` over D-Bus) — not tested.** On Linux, `gh`'s keyring library reads
  and writes credentials over the D-Bus session bus (`org.freedesktop.secrets` via `DBUS_SESSION_BUS_ADDRESS` or
  `$XDG_RUNTIME_DIR/bus` / `/run/user/$UID/bus`), not a plain file, so file-path denies in `CREDENTIAL_FILES` may not
  reach it. **State:** not tested because no Linux machine with a running Secret Service was available to the worker
  (verified on macOS; headless Linux CI runners also run no Secret Service). Automated tests
  (`seedling shell cannot read a Secret Service item: the real Codex sandbox` and `... the real Claude sandbox` in
  `tests/brainstorm-codex-walls.test.mjs`) store a throwaway synthetic item via `secret-tool`, confirm host reads, and
  assert sandboxed shells cannot read it, skipping wherever no Secret Service runs. **Operator's option on Linux:** run
  `node --test --test-name-pattern='seedling shell cannot read a Secret Service item' tests/brainstorm-codex-walls.test.mjs`
  on a Linux desktop with Secret Service active to confirm whether the OS sandbox blocks D-Bus access there; until
  verified closed (or if found open), do not keep `gh`'s token in the Linux Secret Service — instead use
  `gh auth login --insecure-storage` so `gh` stores it in `$GH_CONFIG_DIR/hosts.yml` / `$XDG_CONFIG_HOME/gh/hosts.yml` /
  `~/.config/gh/hosts.yml` (denied to seedling shells and Claude's `Read` tool by `CREDENTIAL_FILES`, while the
  host-side `github_read` MCP door reads it), or export `GH_TOKEN`/`GITHUB_TOKEN` in the host shell environment
  (scrubbed from seedling shells by `CREDENTIAL_VARS`, while `github_read` still receives it).

These security changes require the operator's personal review before merge.
