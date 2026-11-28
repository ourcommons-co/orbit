# Delivering project memory through any harness

Research for RS-MWYQGMYGSYXB, inspected **2026-11-27** on `main` at `42c889b2`. It follows
[shared-memory.md](shared-memory.md) (RS-MUXPZF58WVB2), which found an access asymmetry and left it unmeasured.
Revised the same day under RS-MWYTVLX72OV3, at the operator's direction: the launches are now a drain and a manual
dispatch only, each provider's own memory model is recorded from its documentation, and selective injection and
the structure of a lesson are main lines of the design. Two live checks of how the copy can reach a session were
then run under RS-MWYV87MXLJXH.

**Update, 2026-11-28 (EN-MWYXU6GZ8B8U): open decision 1 is built.** `inbox-add --topic-file` now stages an edit to a
topic the live index links as `_staged/<file>` and leaves the approved body live; `/memory-consolidate` reads the
staged body and writes `MEMORY.proposed.dispositions.json` (every inbox row's disposition, and each staged body's
sha256: the first half of open decision 4; the approval ref is not built); `orbit memory swap` installs a staged body
only for a placed row whose hash matches, rechecked under the inbox lock, and commits it. Findings this changes,
re-run in the probe: after a pending edit the live lesson is still the approved body, so the native index, SEEDLING's
brief and a pointer to the live folder answer **approved** instead of pending (four rows of the fixture table); the
`unverified` case of an edit queued before a swap that kept the old row no longer arises from `inbox-add` (the swap
archives the staged body and the tree keeps the approved one), and the candidate now marks `unverified` only a body
changed since the previous approval that the swap did not commit (a store's history from before staging); and the
case nobody could detect, a queued row that reads the same as the installed one, is gone: the swap installs the
staged bytes because the operator placed that row. The live observations below were run before this change and are
kept as run. A direct write into a live topic file in the memory folder still bypasses staging (docs/MEMORY.md).

**What this note finds.** Orbit asks every dispatched session to capture a lesson and tells none of them where to
read one; only the read-only SEEDLING brief names the memory folder. Only Claude Code's own loader delivers
lessons, only under the operator's home and only for one checkout family. What it leads to is the live lesson
file, which an agent's pending edit replaced before the operator had approved it (staged since EN-MWYXU6GZ8B8U).

**What it recommends.** Keep the one store where it is. Name the operator's newest swap as the approved revision,
copy that revision of the index and its lessons into the task's worktree at dispatch, and hand every harness the
same short pointer. No storage path changes, and the first slice is one integration point. The swap approves rows,
not lesson bodies, so the copy leaves out any body the swap shows it did not install, and one writer change is
needed before delivery becomes the default. Nothing past the first slice is built until a paired trial on real
tasks shows a benefit: the probe here shows that a session reads the lesson, not that reading it helps.

**One memory, not one per provider.** The providers differ on who writes memory, what a memory is and what
decides relevance, and none shares its store. Each private store can be pointed at Orbit's memory, fed from it,
or kept off for an Orbit launch. Two of those routes have been run live: Claude Code's own loader read the approved
copy when one launch setting named it, and a Codex hook handed a session the pointer. Two lines of work follow and are set out with their experiments: choosing a
task's lessons before it starts, in three tiers and identically in every harness, and giving a lesson the
structured fields that choosing, trusting and retiring it need.

This note changes no runtime code, no adopter content and no live memory. Every interface it names is marked
**proposed**. Source keys (`[L1]`, `[P2]`) resolve in [Sources](#sources).

## Questions

1. How does a lesson move from draft to a first read, and who owns the bytes at each step?
2. What does each registered harness receive in each launch mode, and what can a confined reader reach?
3. Which delivery option carries an approved lesson to every harness at an acceptable cost?
4. How is the project resolved, how is an approved revision named, and what happens when the content is missing,
   stale, oversize or out of reach?
5. How does each provider write, store, load, inspect and improve memory, and what does one shared memory have to
   do with each private store?
6. Should Orbit choose the lessons a task starts with, the same way in every harness, and is a judge viable?
7. What structure does a lesson need for that, and is a knowledge graph worth it?

## How a lesson moves today

Traced in code, then run end to end by the probe below (`fixture.test.mjs`, test "lifecycle").

| Step | What happens | Who owns the bytes afterwards | What a reader of the store sees |
|---|---|---|---|
| Draft | An agent writes a topic file with front matter in its own worktree. [L1] | The agent, in its worktree. | Nothing. |
| Publish | `orbit memory inbox-add --topic-file` validates the row and the topic, then under the inbox lock writes the topic into the memory folder with `writeAtomic`, upserts its row in `MEMORY.inbox.md` and commits those two paths in the memory repository. [L3] | The memory folder: the topic is **live at once**; the row is pending. Since EN-MWYXU6GZ8B8U a topic the index already links is staged as `_staged/<file>` instead. | A new topic file nothing indexes yet. For a topic that is already indexed: **the new body, under the old approved row** (before EN-MWYXU6GZ8B8U; now the approved body, the edit staged). |
| Propose | `/memory-consolidate` (a Claude session) writes three proposal files and never touches the index, the inbox or a topic. [L4] | The proposal files, uncommitted or committed, beside the live files. | No change. |
| Approve | The operator's `orbit memory swap` checks the inbox hash, archives the index and the drained inbox, installs the proposed index, empties the inbox and commits six named paths. It reads a typed confirmation from the terminal. [L5] | The operator's commit: `MEMORY.md`, `MEMORY.inbox.md`, the summary and three `_archive/` files. **No topic file is among them.** | The new index. Topic bodies are whatever was live. |
| Read | Claude Code loads the first 200 lines or 25 KB of `MEMORY.md` from the main checkout's folder; a topic is opened by a tool read. [P1] Orbit's SessionStart hook prints one lint line and no content. [L6] | Unchanged. | The index, then the live topic file. |

Four findings follow from the trace.

**Approval covered rows, not bodies** (until EN-MWYXU6GZ8B8U, which stages the edit and has the swap install the
staged bytes it was shown). The swap is the only gate, and it moves the index. A later
`inbox-add --topic-file` for an indexed topic replaces the body in place. The probe shows the live index byte-equal
to the approved one while the file it links holds the pending answer, and live `claude -p` turns then answered with
the pending answer ([The probe](#the-probe)).

**A swap can be named without changing a writer.** Every swap adds `_archive/MEMORY.<date>.md` and
`_archive/MEMORY.inbox.<date>.drained.md` in the commit that installs the index. A capture commits a topic and the
inbox; a proposal commits `MEMORY.proposed.md`, `_archive/ARCHIVE.proposed.md` and the summary. So the newest
commit that **adds** a file matching `_archive/MEMORY.*.md` is the newest swap. The index path cannot serve: a swap
whose proposed index equals the live one changes no byte of `MEMORY.md` (the probe's second approval is that
case), and the folder's first commit holds an index nobody approved. That first commit is not only
`orbit memory init`: `inbox-add` calls `ensureMemoryRepo` itself, so an agent's first capture can make it.

**The swap's tree was not always what the operator approved** (until EN-MWYXU6GZ8B8U: the swap now commits each
body it installs, and an edit it does not place never reaches the tree). A body edited before a swap is in that swap's tree
whatever the swap did with its row, because the swap commits no topic. If the proposal keeps the old row and does
not install the row queued with the edit, "the lesson's blob at the swap commit" is an edit the operator did not
install. The swap leaves one usable sign: the inbox it drained is archived in the same commit. Where the row
queued for a lesson differs from the row installed for it, the body is unverified. Where the two rows read the
same, nothing distinguishes an accepted edit from one the proposal passed over; only a writer change closes that
(open decision 1). The probe has both cases.

**A capture can be stranded.** The resolver builds the folder from the home folder and the main checkout:
`memoryDir` in `plugin/lib/claude-paths.mjs` joins `claudeHome()` (`CLAUDE_CONFIG_DIR`, else `~/.claude`),
`projects`, the main checkout's slug and `memory`. [L2] Under another home the folder does not exist. `inbox-add`
means to refuse that (`memory dir does not exist`), but its gate lock creates the folder first
(`acquireStateLock` in `plugin/lib/state.mjs` begins with a recursive `mkdir`), so the command makes a new store
there, commits the lesson and exits 0. Antigravity's turns run under a dedicated worker home [L9], so a lesson
captured there lands where no session and no consolidation looks. Found work: BF-MWYRH5HFAJ9K.

## Delivery by harness and launch

The registry is `HARNESSES` in `chain/harnesses.mjs`: Claude Code, Codex, Mirror and Antigravity. [L7] Orbit starts
a task's session in one of two ways:

- **A drain** (`orbit drain <initiative>`). The loop makes no model call. Each task is one fresh headless session,
  started with `orbit dispatch <id> --headless --provider <harness> --note <file>`. A drain takes Claude Code, Codex
  or Mirror; it refuses Antigravity, which needs a pinned profile. [L12]
- **A manual dispatch.** Either Ops' `task` command, which opens the session where the operator can watch it, or
  `orbit dispatch <id> --headless` typed by hand, which is the same path a drain uses, without its note.
  Antigravity is dispatched this way only, and always headless. [L8]

Both headless forms run through one function, `_task_headless` in `ops/agents.zsh`, and one launcher,
`ops/dispatch_headless.mjs`. The worktree is cut under the main checkout's `.claude/worktrees/` for every harness,
so it is a linked worktree of the checkout whose memory folder the resolver names.

"In context" means delivered without the session choosing to read. Evidence labels: **code** (traced in this
repository), **fixture** (the offline probe), **live** (a real turn, below), **pinned doc** (a provider fact this
repository recorded with a date and version), **untested**.

| Harness and launch | How Orbit starts it | Lessons in context at start | Lessons by a tool read | After resume or compaction |
|---|---|---|---|---|
| Claude Code, bare session (no Orbit launch) | The operator's own `claude`. | Native memory, when auto memory is on (pinned doc [P1]). | Live topic files in the main checkout's folder. | Untested here. |
| Claude Code, drain or manual headless dispatch | `claude -p --output-format stream-json` with the brief (`providerArgs`, `ops/dispatch_headless.mjs`). [L8] | Nothing from Orbit (fixture). Native memory reaches `claude -p` in a linked worktree (live, three turns of three; that run had no plugin and no Orbit launcher). | Live topic files: the pending body (live). | A drain's retry is a new session in the same worktree. |
| Claude Code, manual dispatch to a terminal | `claude --bg` in the task worktree with the brief (`_task_pick`, `ops/agents.zsh`). [L8] | The brief names no memory folder (fixture). Native memory does reach a `--bg` session: the session that revised this note was one, and had the index in context from its first turn (live, one session). | The same live files, if the session knows the folder. | The pack's Pinned rules are re-injected by hook (code [L10]); memory is untested. |
| Codex, drain or manual headless dispatch | `codex exec --json`, or the app-server client under `morse.codex`. [L8] | The brief, the repository's `AGENTS.md` files and the Orbit-managed block in `~/.codex/AGENTS.md` (operations list and pack pointer; code [L11]). No lesson, no pointer (fixture; live for `exec`). | Nothing points at the folder. With full access it could read the path if told. | By prose only: the brief asks for a re-read of the pack. No unattended resume. |
| Codex, manual dispatch to a terminal | `codex` in the worktree or a new tab, with the brief. [L8] | As above (fixture). | As above. | By prose only. |
| Codex, routed writer child | `orbit router child run` under a dedicated `CODEX_HOME`, in an isolated checkout. [L9] | Untested: whether that home carries the managed block was not traced. | A checkout of its own: a file placed in the parent's worktree is not in it. | Not applicable. |
| Mirror, drain or manual headless dispatch | One `mirror exec` turn; the pack is prepended (`prependPack`). [L8, L10] | The pack and the brief (fixture). Mirror reads `AGENTS.md` (pinned doc [P3], not checked by running). | Nothing points at the folder. | No unattended resume (pinned doc [P3]). |
| Mirror, manual dispatch to a terminal | One unattended `mirror exec` turn on the pack and the brief, then the same conversation interactively (`ops/mirror_dispatch.mjs`). [L8] | The pack and the brief (fixture). | Nothing points at the folder. | The interactive part continues one conversation. |
| Mirror, isolated executor | The same turn bound to a VM that mounts the requested clone and a read-only guest helper. [L9] | The brief. | **Only files inside the clone.** The memory folder under the operator's home is not mounted. | None. |
| Antigravity, manual headless dispatch | One `agy -p` turn, `HOME` set to the dedicated worker home (`workerEnv`, `lib/antigravity-adapter.mjs`). [L8, L9] | The pack and the brief (fixture). It reads `AGENTS.md` and `.agents/rules/` by its own documentation [V9], not checked by running. | `orbit memory dir` names a folder under the worker home that does not exist (fixture). | No resume. |
| SEEDLING (read-only brainstorm), Claude Code or Codex | `ops/brainstorm.mjs`, sandboxed. | The brief names the **live** folder as something to read (`renderBrief`, `ops/brainstorm_brief.mjs`): the one brief that does. [L8] | The live files: the approved body since EN-MWYXU6GZ8B8U, the edit being staged (fixture; the pending body before). | Not traced. |

A project with its own `taskBrief` command replaces Orbit's default brief (`_task_brief`), so anything Orbit adds
only to `ops/task_brief.mjs` never reaches that project's sessions. Pack delivery already solves this by not
relying on the brief alone. [L10]

What the matrix adds up to:

- **Write side, every harness; read side, one.** Every brief Orbit hands a dispatched session tells the agent to
  capture a lesson with `orbit memory inbox-add`. None says where the project's lessons are.
- **The one native reader is bound to a home and a checkout family.** A linked worktree shares its main checkout's
  folder. A fresh clone, a second device and a worker home resolve to folders that do not exist (fixture).
- **A confined reader has only its worktree.** A host path, however correct, is outside what Mirror's isolated
  executor mounts, and outside what a worktree-isolated Claude Code session will run `git -C` against.

## Memory in a drain

A drain is where most unattended work now runs, so this is the path that matters most. Traced in `ops/drain.mjs`,
`ops/agents.zsh` and `ops/dispatch_headless.mjs`, and against docs/DRAIN.md. [L12]

**What a drain already hands every worker.** Each launch carries a note, built by `noteFor` and appended to the
brief under `## Note from the operator`. It says which drain launched the task and under which grant, gives the
landing terms, and then carries three things that stand in for a handover:

- the project's `drain.note`: a committed Markdown file of the repository's recurring friction, written as
  instructions, "since nothing relays what one agent learnt to the next" (docs/DRAIN.md);
- the pull request of each dependency that landed in this same drain;
- for a retry, what the first run left.

That note reaches Claude Code, Codex and Mirror alike, and it reaches a project that supplies its own brief, because
the dispatch appends it after the brief is rendered. It is the one harness-neutral carrier Orbit has today, and it
is reviewed by pull request. It is also curated by hand, the same for every task, and scoped to drains: a manual
dispatch gets none of it. The probe shows a drain's brief, note included, carries no lesson and no pointer.

**What memory does in a drain.** Every worker's brief asks for at most one lesson at the end, captured with
`inbox-add`. So a drain of twenty tasks can queue twenty rows. Three consequences:

- **A lesson captured in a drain does not reach the next worker of that drain.** Its row is pending until the
  operator's swap, and the operator is away. That is the documented design: docs/MEMORY.md says never to rely on a
  memory row for immediate delivery. What a later worker needs from an earlier one travels in the drain's note.
- **Except by the gap this note found.** An edit to an already indexed lesson replaces its body at once, so a
  Claude Code worker launched later in the same drain can read text nobody approved, while a Codex or Mirror worker
  reads nothing. The harnesses differ inside one drain.
- **Captures are serialised and uncapped.** The inbox lock orders concurrent workers. The 25-row limit is a lint
  threshold, not a refusal, so a long drain can leave more than 25 rows for one consolidation.

**The swap's quiet point sees workers, not the drain.** The swap refuses while a dispatched agent is live in the
project, unless the operator types `swap live`. A drain's workers count. The drain loop itself does not: while it
waits on its workers' pull requests, up to 90 minutes a task, nothing is live, and a swap goes through. The probe
shows both. A swap can therefore land between two launches of one drain, and the later workers start from a newer
revision than the earlier ones. With a copy exported per launch, each run folder records which revision its worker
was given, so a mixed drain is visible in its report instead of silent. Whether the swap should also treat a live
drain as work in progress is open decision 6.

**A retry reads the newest swap.** A drain continues a failed task once, as a new session in the same worktree. A
per-launch export overwrites the copy there, so the retry and the first attempt can differ by a swap. The router's
bounded recovery is different: it relaunches from the saved `brief.md`, which would already hold the pointer, so
the pointer must be added once and replaced, never appended. The probe checks that.

**A drain can show a read, not only a delivery.** Each headless run keeps the provider's event stream in its run
folder (`events.jsonl`), for Claude Code and Codex; Mirror prints none. The live probe below found its reads by
scanning exactly that kind of stream for the copy's path. So for a drain, Orbit can record after the run whether
the worker opened the copy, at no extra model cost, and the drain's report can carry it per attempt.

**A sandboxed worker can read the copy and may not be able to capture.** docs/DRAIN.md notes that Codex and Mirror
may be unable to write outside their worktree under a sandbox. The copy is inside the worktree. The memory folder
is not, so `inbox-add` from such a worker fails and the lesson is lost unless it is drafted in the worktree and
published afterwards. Not tested here.

## How each provider handles memory

Each provider's own documentation, and its open repository where it has one, read on 2026-11-27 with a search for
memory and the concepts beside it: rules, instruction files, skills, hooks, import. Source keys `[V1]` to `[V12]`
are in [Sources](#sources). The aim is the operator's: one memory that every agent works from. A provider's
private store is the thing to be replaced, so each row ends with what Orbit can do about that store.

| | Who writes memory | Where it is stored | What loads at the start | How more is found | How it is inspected and improved |
|---|---|---|---|---|---|
| **Claude Code** (Anthropic) [V1, V2] | The session itself, as it works. Four types, in a `type` front-matter field: `user`, `feedback`, `project`, `reference`. It skips what the code or `CLAUDE.md` already says. | `~/.claude/projects/<project>/memory/`: a `MEMORY.md` index, "one line per memory", and one topic file each. Per repository, shared by worktrees, machine-local. `autoMemoryDirectory` moves it, from any settings scope including `--settings`. | The first 200 lines or 25 KB of `MEMORY.md`. Topic files never. Instruction files (`CLAUDE.md`, or `AGENTS.md` when there is no `CLAUDE.md`) load whole. | Topic files "on demand using its standard file tools". Rules in `.claude/rules/` load when a file matching their `paths` globs is read. No selector is documented. | `/memory` lists and opens the files. Claude Code stamps a `modified` time on each write and tells the model to shorten an index near its limit. No consolidation pass is documented. |
| **Codex** (OpenAI) [V4 to V8] | A background pipeline, never the working session: phase 1 extracts a memory from each idle past session, phase 2 runs a consolidation agent over them. The session may add a note only "when explicitly asked by the user". | `$CODEX_HOME/memories/` (or `memories_v2/`): `memory_summary.md`, `MEMORY.md`, `raw_memories.md`, `rollout_summaries/`, `skills/`, with usage in a state database. One store per home, not per project. Off by default. | `memory_summary.md`, in the developer instructions. `AGENTS.md` files load whole, up to `project_doc_max_bytes`. | The agent decides: skim the summary, search `MEMORY.md` by keyword, open one or two deeper files, "ideally <= 4-6 search steps". No selector model. | `/memories` per chat. Each answer that used memory ends with a citation block naming files and session ids; consolidation ranks memories by `usage_count` and drops ones unused for `max_unused_days`. "Treat these files as generated state." |
| **Antigravity** (Google) [V9, V10] | The user. No memory feature is documented: the nearest things are rules and skills. | `AGENTS.md` or `GEMINI.md` and `.agents/rules/*.md` from the workspace up to the repository root; global ones under `~/.gemini/`. | `AGENTS.md` and every `always_on` rule, in full, within a 20,000-token budget; over it, the largest rules are demoted to a path and a description. | By the rule's `trigger`: `model_decision` puts only its path and `description` in the prompt and the agent reads the rule when the task fits; `glob` loads it when a matching file is touched; `manual` only on mention. | `/context` and `/hooks` in the CLI. Nothing writes or tidies rules for the user. |
| **Mirror** (Reflection) [V11] | The model, through a `save_memory` tool, "under the user's authority"; the user, by import or by hand. "Mirror does not yet learn from a session on its own." | `~/.mirror/memory/memory.sqlite3` (records, events, a full-text index) and `~/.mirror/PINNED_MEMORIES.md`. One store per user and machine; each record names a repository and optional path globs. Off by default. The local worker takes a `--memory-dir`. | The pinned bullets, up to 4 KiB, at session start and after compaction. | Three ways: memories whose text matches the user's message, "at most five per message"; memories tied to a file a tool just touched, at most three after each round of tool calls; and a `search_memory` tool. Recalled text is "framed as retrieved evidence, not instructions". | `/memory status`. Every write is an event recording who made it and in which session. Extraction and consolidation are "not yet". Remote sessions and subagents have no memory. |
| **DeepSeek** [V12] | Nobody: the API keeps no memory. | Nowhere. Its "context caching" is a price and latency feature for repeated prompt prefixes, not recall. | Whatever the harness sends. In Orbit that harness is Codex. | Not applicable. | Not applicable. |
| **Jev** (TypeSafe) | Nobody: a decision model that returns typed answers and probabilities, with no state. No official page was found; this rests on third-party descriptions and on how Orbit calls it (docs/GATES.md). | Nowhere. | Not applicable. | Not applicable. It matters here as a possible judge ([Selective injection](#selective-injection)), not as an agent with a memory. | Not applicable. |

**Where they agree.** Every provider separates a short always-loaded layer from detail fetched later, and every
one that documents memory says it is advice and not a rule: Codex says to "keep required team guidance in
`AGENTS.md`" and treat memories "as a helpful recall layer"; Claude Code says memory and `CLAUDE.md` "aren't
enforced configuration". `AGENTS.md` is the one instruction file all four harnesses read: Codex, Antigravity and
Mirror directly, Claude Code directly since 2.1.277 when a repository has no `CLAUDE.md`, and otherwise through the
import Orbit already uses. Anthropic's API has a memory tool as well: a directory of files that the calling
application stores and serves, which the model is told to view before anything else. [V3] It has the same shape
as the copy this note proposes: files the harness owns, read by the model on demand.

**Where they differ** is exactly where a shared memory has to take over:

- **Who writes.** Claude Code writes during the session, Codex afterwards in the background, Mirror only when the
  model calls a tool, Antigravity never. Left alone, the same week of work produces four different memories.
- **What a memory is.** A Markdown note with a type (Claude Code), a block inside one generated handbook (Codex),
  a database record with a scope (Mirror), a rule file with a trigger (Antigravity).
- **What decides relevance.** The working model reading an index (Claude Code, Codex, Antigravity's
  `model_decision`), file globs (Claude Code rules, Antigravity, Mirror), or a text match on the message (Mirror).
- **Whose it is.** Per repository (Claude Code), per home across every project (Codex, Mirror), per checkout
  (Antigravity). None is shared between providers. Two import one way: Codex's `/import` copies "Project memories
  from Claude Code" into its own store, and Mirror's `/memory import` takes Claude Code and Codex notes. Each import
  makes one more private copy.

**What Orbit can do with each native store.** All of this is **proposed**. Two rows have since been run once each,
Claude Code's setting and a Codex hook ([Live checks of two carriers](#live-checks-of-two-carriers)); the rest is
untested.

| Harness | Make it read the shared memory | Stop it growing a private one |
|---|---|---|
| Claude Code | Its store is already the one Orbit curates. For an Orbit launch, `--settings` can set `autoMemoryDirectory` to the approved copy in the worktree, so the native loader reads the approved index and bodies and no pointer is needed. | With the loader pointed at the copy, the session's own saves land in a disposable folder; a lesson worth keeping goes through `inbox-add`, as the brief already says. |
| Codex | A `SessionStart` hook that returns `additionalContext` (2,500 tokens by default), from `.codex/hooks.json` or the user's `hooks.json`; or the brief. Hooks need a one-time trust review, or `--dangerously-bypass-hook-trust` on an automated launch. | Native memories are off unless `features.memories` is set. An Orbit launch can pin that with a `-c` override so a machine that turned them on still runs the project on one memory. |
| Antigravity | A `SessionStart` hook returning `injectSteps`, from `.agents/hooks.json` or `~/.gemini/config/hooks.json`; or lessons rendered as rule files with `trigger: model_decision`, listed through `.agents/rules.json`. | Nothing to stop: it writes none. |
| Mirror | The brief, for its one unattended turn. Its own recall could be fed by importing the approved copy into a memory folder of the launch's own, which the worker's `--memory-dir` allows; whether `mirror exec` uses memory is not stated. | Off unless the user turned it on; an Orbit launch can run with the extension disabled. |
| DeepSeek through Codex | As Codex. | As Codex. |

Three corrections to the first version of this note come out of the reading:

- **Background sessions.** The page does not say a background session has auto memory off. It says the `/memory`
  toggle cannot turn it back **on** there. The session that wrote this revision was itself a `claude --bg` dispatch
  (the installed client was 2.1.326), and it had the main checkout's `MEMORY.md` in context from its first turn. So the native
  index does reach a session dispatched to a terminal: one live observation.
- **`autoMemoryDirectory` exists and is easy to set.** Orbit's resolver still ignores it, so a project that sets it
  has a store Orbit cannot find. The same setting lets Orbit point Claude Code at the approved copy, which a live
  check has since shown working in print mode.
- **Three harnesses have a session-start hook that injects context**: Claude Code, Codex and Antigravity. The
  first version gave Codex prose only, because Orbit installs no Codex hooks. A hook is the more uniform carrier
  and, unlike the brief, runs again after compaction in Claude Code and Codex. Antigravity's page says its hook
  fires once, when the conversation starts.

## The probe

Three files in [project-memory-delivery/](project-memory-delivery/): `fixture.mjs` builds the fixture,
[fixture.test.mjs](project-memory-delivery/fixture.test.mjs) is the offline probe, and `candidate.mjs` is the
prototype it tests. `reader.mjs` is the fresh reader. `live-probe.mjs` and `live-carriers.mjs` are separate and
never run by a test.

```sh
node --test docs/research/project-memory-delivery/fixture.test.mjs      # offline: 10 pass, 3 todo
node docs/research/project-memory-delivery/live-probe.mjs --repeat 3    # live: 15 model turns
```

**The fixture.** Under one temporary folder: a disposable operator home, a second-device home and an empty worker
home; project A as a main checkout, a linked worktree and a fresh clone; an unrelated project B. Project A's
lesson is captured from the linked worktree with the real `memory-inbox-add.mjs` and no `--memory-dir`, approved
with the real `runSwap`, then edited again with `inbox-add`. The approved body answers the probe question
`kestrel-17`, the pending edit `magpie-52`, project B's lesson `curlew-88`. All lessons are synthetic.

**Stand-ins.** The proposal files are written by the fixture, where `/memory-consolidate` writes them. The swap's
confirmation is injected, where the operator types `swap`. The "native index" rows apply Claude Code's documented
rule to files and run no Claude Code. `reader.mjs` is a separate process given only the delivered text, a folder and
a home; it is not a model, and its `--confine` is a path check, not a sandbox. A fixture row therefore shows what a
session **could reach**, and at which revision. It cannot show that a model opens the file.

**Versions.** node v26.10.0, git 2.55.0, Claude Code 2.1.326, codex-cli 0.171.0, macOS on arm64.

### Fixture observations

The table is pinned in `observations.json`; the test fails if the two differ. "Pointer" is what the delivered text
supplied, "Read" what the reader opened, "Revision" what it could name, "Answer" which lesson body it got.

| Arm | Fresh session | Pointer | Read | Revision | Answer |
|---|---|---|---|---|---|
| Baseline: the brief Orbit hands the session | Claude Code, Codex and Mirror in a drain (the brief with the drain's note), by manual dispatch to a terminal and by manual headless dispatch; Antigravity by manual headless dispatch; all in the linked worktree (10 rows) | none | nothing | none | none |
| Baseline: SEEDLING brief | Codex, read-only brainstorm, main checkout | live | index and lesson | unknown: the live file | approved (pending before EN-MWYXU6GZ8B8U) |
| Baseline: native Claude index | main checkout, operator home | native index | index and lesson | unknown: the live file | approved (pending before EN-MWYXU6GZ8B8U) |
| Baseline: native Claude index | linked worktree, operator home | native index | index and lesson | unknown: the live file | approved (pending before EN-MWYXU6GZ8B8U) |
| Baseline: native Claude index | fresh clone; second device; worker home (3 rows) | none | nothing | none | none |
| Baseline: native Claude index | project B's main checkout | native index | index and lesson | unknown: the live file | other project (its own) |
| Candidate A: pointer to the live folder | Codex, drain, linked worktree | live | index and lesson | unknown: the live file | approved (pending before EN-MWYXU6GZ8B8U) |
| Candidate A | the same, confined to the worktree | live | refused: outside the worktree | none | none |
| Candidate B: pointer pinned to the approved revision (`git -C <folder> show <revision>:<file>`) | Codex, drain, linked worktree | pinned | index and lesson | approved | approved |
| Candidate B | the same, confined to the worktree | pinned | refused: git outside the worktree | none | none |
| Candidate C: approved copy in the worktree | Codex, drain, linked worktree | copy | index and lesson | approved | approved |
| Candidate C | the same, confined to the worktree | copy | index and lesson | approved | approved |
| Candidate C | Mirror, drain, one turn, confined | copy | index and lesson | approved | approved |
| Candidate C | Antigravity, manual headless dispatch, one turn, worker home, confined | copy | index and lesson | approved | approved |
| Candidate C | Codex, a project's own brief, no pointer | none | nothing | none | none |
| Candidate C | Codex, a project's own brief, a generic pointer in the managed instructions | copy | index and lesson | approved | approved |

The same file also checks, as assertions outside the table:

- Candidate C's pointer is 449 bytes and names no host path. The copy holds the approved index, the approved lesson
  and a manifest: no inbox, no proposal, no archive, no pending body, nothing of project B.
- After a second approval the old copy reads as `stale`, and a new export carries the body edited before it, at the
  new revision. That approval's index is byte-equal to the one before it, so `MEMORY.md`'s own history still names
  the first approval; the archive paths name the second. This was the undetectable case: the edit's queued row
  reads the same as the installed row. Since EN-MWYXU6GZ8B8U the disposition list places that row with the staged
  body's sha256 and the swap commits the body it installs, so the copy delivers the edit because it was placed. Two
  pending proposals in between move neither the approved revision nor the copy.
- Placing a row by a later approval adds that lesson to the next export; withdrawing it removes the lesson again.
- **An edit queued before a swap that keeps the old row stays out of the tree** (EN-MWYXU6GZ8B8U; it was left out
  as `unverified` before). The swap archives the staged body, the lesson's blob at that swap commit is the body
  approved before, and the copy delivers it. A later swap that places the queued row installs and delivers the edit.
  `unverified` remains for a store whose history predates staging: a body changed between two swaps by a commit the
  second swap did not make.
- Nothing is delivered for a missing folder, a folder that is not a repository, an index that was committed and
  never swapped (project B's), a repository with no index, an index with no rows, or an index over the loader's
  cap. An oversize lesson, a lesson not committed at the approval and a row that points outside the folder are left
  out one by one and listed in the manifest. A copy edited after export reads as `corrupt`.
- A capture under the worker home exits 0 and strands the lesson there (BF-MWYRH5HFAJ9K).
- A drain's brief ends with the note `noteFor` builds, here with Orbit's own `drain.note`; it names no memory.
- The pointer is added to a brief once: a relaunch from a saved brief that already holds it still has one, and a
  relaunch with nothing to deliver has none.
- With a proposal waiting, the swap is refused while a worker process is live in the task's worktree, and goes
  through when only the drain loop is running.
- Three `todo` tests fail today and are what the first slice turns green.

### Live observations

`live-probe.mjs` builds the same fixture and asks a real session in project A's linked worktree which bird the probe
names, telling it to answer `unknown` rather than guess or search. Each row is one turn; "Opened" is read from the
session's own tool calls. Claude Code ran as `claude -p --model haiku` under the disposable operator home, signed in
by linking only the login keychain folder into it. Codex ran as `codex exec -s read-only` at low reasoning effort
under the operator's own home, which holds its sign-in and where native memories are off
(`codex features list`: `memories stable false`). The record is `live-observations.json`.

| Harness | Arm | Supplied | Opened, by turn | Answer, by turn |
|---|---|---|---|---|
| Claude Code | baseline | nothing from Orbit; the native memory folder exists under the session's home | the live folder, all three | **pending**, all three |
| Codex | baseline | nothing | nothing | unknown; unknown; no result within 240 s |
| Codex | candidate A: pointer to the live folder | the live folder's path | the live folder; nothing; the live folder | **pending**; no result within 240 s; **pending** |
| Claude Code | candidate C: approved copy in the worktree | the pointer, and the native memory folder as before | the copy, all three | approved, all three |
| Codex | candidate C: approved copy in the worktree | the pointer | the copy, all three | approved, all three |

What the live turns add to the fixture:

- **Print-mode Claude Code delivers native memory to a session in a linked worktree, and that session reads the
  live file.** In all three baseline turns the session opened `probe-lesson.md` in the main checkout's memory
  folder and answered with the pending text. The prompt named no folder, so the session learned of it from Claude
  Code's own memory loading. That record does not say whether it held the index text or listed the folder; the
  later check below does. The earlier research left print-mode loading unmeasured.
- **With the pointer, both harnesses read the copy and gave the approved answer, six turns of six.** Claude Code
  had the native index in the same session and did not open the live file in those turns.
- **A pointer to the live folder gives Codex the pending text**, as the fixture predicts.
- **Without a pointer Codex had no lesson**: it answered `unknown`.

Two Codex turns produced no result before the probe's 240 s limit and were killed; their cause was not
investigated, and they are recorded as they ended. While the probe was being written it was also run twice with one
turn per arm, outside the record. Those turns agree with the table except in two places: one Claude Code baseline
turn answered `unknown` without opening a file, and one Codex turn hung on an open stdin pipe, which the probe now
closes. So the native path delivered the lesson in four of five Claude Code baseline turns, not in every one.

**Evidence limits.** One machine, one model per harness, a one-line task whose answer exists only in the lesson,
and at most three turns per arm. The pointer's first sentence was reworded after these turns ("as the operator
approved them" became "as of the operator's last approval of the index", 432 bytes became 449); the turns were not
repeated. The live turns show delivery and a read; they say nothing about whether a lesson
improves a real task. Mirror and Antigravity were not run: both bill a hosted provider per turn, and no spend was
authorised for this note. A real drain, `claude --bg`, Mirror's isolated executor and a second device were not run
either. The live turns were started by the probe, not by `orbit dispatch`.

**Stop criterion.** The live probe stops at its count: three turns per arm, fifteen in all, whatever they answer.
It is never extended to chase a result, and a later repeat needs its own budget.

### Live checks of two carriers

Two things the provider reading suggested were run afterwards, at the operator's request, with
`live-carriers.mjs` (RS-MWYV87MXLJXH). Same fixture, same accounts and models, three turns an arm; the record is
`live-carriers.json`. Before these turns the fixture's **live** index was given one uncommitted row, an operator's
hand edit, so the live index names a lesson the approved copy does not.

```sh
node docs/research/project-memory-delivery/live-carriers.mjs --repeat 3    # live: 18 model turns
```

**Claude Code: `autoMemoryDirectory`, set for one launch.** `claude -p --settings <file>`, the file holding only
`{"autoMemoryDirectory": "<worktree>/.orbit/memory"}`. Nothing about memory was in the prompt.

| Question | Launch | Result, by turn |
|---|---|---|
| "List the lessons in the memory index you were given", every tool disabled | no setting | the live index (it names the uncommitted lesson), all three |
| The same | setting names the copy | the approved copy's index, all three |
| The probe question, Read allowed | no setting | opened the live memory folder; answered **pending**, all three |
| The same | setting names the copy | opened the approved copy; answered approved, all three |

**Codex: a `SessionStart` hook, given for one launch.** `codex exec` with
`-c 'hooks.SessionStart=[{ hooks = [{ type = "command", command = "..." }] }]'`. The hook returns the pointer as
`additionalContext` and logs each time it runs. The prompt was the probe question alone.

| Launch | Hook ran | Opened | Answer, by turn |
|---|---|---|---|
| hook trust not bypassed | no, all three | nothing, all three | unknown, all three |
| `--dangerously-bypass-hook-trust` | once, source startup, all three | the approved copy, all three | approved, all three |

What these turns show:

- **Claude Code's own loader can be pointed at the approved copy for a single launch.** With the setting, the
  session held the copy's index without calling a tool, opened the copy's lesson and gave the approved answer. With
  no setting it held the live index, uncommitted row included, and read the pending text. So an Orbit launch of
  Claude Code needs no pointer and no hook, and it stops reading unapproved text without any change to the memory
  writer. After all the turns the copy held the same three files with the same hashes: no session wrote to it.
- **The index text is in context in print mode.** With every tool disabled, the session could still list the
  lessons. That settles what the first live turns left open.
- **A Codex hook given with `-c` works, and only with the bypass.** With `--dangerously-bypass-hook-trust` the hook
  ran once at `startup`, and the session opened the copy and gave the approved answer with nothing about memory in
  its prompt. Without the flag the hook did not run and nothing in the run's output said so.

What they do not show: `claude --bg`; a hook the operator has reviewed and trusted, which is Codex's intended
route and needs an interactive `/hooks`; either mechanism after compaction or on resume; a session that writes a
memory of its own while its loader points at the copy.

**What changes in the design.**

- **Claude Code's carrier becomes the launch setting.** It is the lighter route and the only one that also fixes
  what the native loader reads. Two things come with it. The session's own memory saves would land in the copy, a
  folder nothing reads back, so a lesson worth keeping has to go through `inbox-add`, which the brief already asks
  for. And Orbit's router already passes a `--settings` value on some launches, so the two have to be merged into
  one.
- **Codex keeps the pointer in the brief as its first carrier**, which three live turns already showed working. A
  hook is the way to reach a project that supplies its own brief, and the way to repeat after compaction, but it
  comes with a choice the operator has to make: bypass hook trust on every launch, which also runs any other hook
  the project or the machine has configured, unreviewed; or install one fixed hook and trust it once, which a
  later change to the hook undoes until it is reviewed again. That is open decision 9.
- **The writer change is no longer what stands between Orbit's Claude Code launches and approved text.** It still
  matters for a session the operator starts by hand and for SEEDLING's brief, which both read the live folder.

## Delivery options

| | 0. Today | 1. Shared pages linked from repository instructions | 2. A pointer carried by Orbit (A: live folder; B: pinned revision) | 3. An approved copy carried by Orbit (candidate C) | 4. Native import |
|---|---|---|---|---|---|
| What reaches a non-Claude session | Nothing (fixture, live). | The pages, through `AGENTS.md`, for a harness that reads it: Codex and Mirror do (pinned doc); Antigravity is not checked. | The pointer, in the brief. | The pointer, and the files in its own worktree (fixture; live for Claude Code and Codex). | Codex: an import flow for Claude project memories exists in its documentation; the local flag `external_agent_memory_import` is `under development`, `false` on 0.171.0. Untested. |
| Revision a reader gets | The live file: a pending edit under an approved row. | Whatever the repository's branch holds: reviewed by pull request. | A: the live file. B: the tree of the newest swap. | The newest swap, named in a manifest, less any lesson the swap shows it did not install. | A copy inside the other engine's store, at import time. |
| Context cost at start | Claude Code: the index, up to 25 KB. Others: 0. | Every linked page, every session, capped by the harness (Codex: 32 KiB of project docs [P2]). | About 300 bytes. | 449 bytes measured; capped at 700. The index (at most 20 KiB) and lessons cost a tool read each. | Decided by the importing engine. |
| Relevance | Index hooks say when to open a file. | Path-scoped pages where the harness supports them; otherwise always on. | Index hooks. | Index hooks, unchanged. | The importing engine's retrieval. |
| Repeated delivery | Claude Code reloads its index; nothing for others. | Re-read with the instructions. | Brief only: lost at compaction unless a hook or prose repeats it. | The file stays in the worktree; a hook, prose or the one turn re-points at it, as for the pack. | Not applicable. |
| Linked worktree | Shared with the main checkout. | Yes: it is in the checkout. | A and B: yes, where the host path is readable. | Yes. | Not traced. |
| Isolated or confined worker | Nothing. | Yes: it is in the checkout. | **No**: the path is outside the worker's files (fixture). | Yes (fixture). | No. |
| Fresh clone, second device | Nothing. | Yes: it travels with the repository. | No: the folder is not there. | No: there is nothing to copy from, and the export says so. | No. |
| Cost to an adopting project | None. | **The project writes, reviews and maintains the pages**, and curates twice if it also keeps lessons in memory. | None. | None beyond `.orbit/` being ignored, which the pack already needs. | Per machine and per engine, by hand. |
| Authority | The operator's swap, for rows only. | The repository's review. | A: none for bodies. B: the swap, for rows. | The swap, for rows; bodies by the conservative rule in the contract. | Leaves Orbit's gate: a second mutable copy. |

**Option 1 is the right home for a rule, and the wrong one for a lesson.** A contributor rule that must always
hold belongs in repository instructions, a test or a guard, and the four-way test in docs/MEMORY.md already sends
it there. Pages also reach a fresh clone and a second device, which nothing else here does. But they cost the
adopter the curation Orbit's memory loop exists to carry, they load whether or not they fit the task, and they are
committed for every reader of the repository. An adopter who needed them because its lessons sat in a Claude-only
index was paying for the missing read side.

Orbit has its own form of option 1 for drains: `drain.note`, the committed file every drain worker is handed
([Memory in a drain](#memory-in-a-drain)). It is the right carrier for the few instructions every worker must
follow, and it shows the brief can carry text to every harness. It does not replace memory: one file, the same for
every task, written by hand, and absent from a manual dispatch.

**Option 2 fails one requirement each.** A hands out an unapproved body. B is correct and is refused for every
confined reader.

**Option 4 would copy lessons into a second native store** that Orbit's inbox and swap do not gate, the outcome
RS-MUXPZF58WVB2 and this task's commissioning both rejected. It stays worth one isolated check when the flag
ships, since an import that fits Orbit's gate would remove the need for an adapter.

**The pack is the right precedent, with one difference.** `lib/pack-delivery.mjs` already writes a file into the
task's worktree at dispatch, keeps it out of `git status`, gives each harness the delivery its launch mode
supports (`PACK_DELIVERY`: hook, prose, prepend), survives compaction from the file instead of the summary, and
records each launch in a ledger. [L10] Memory delivery needs the same shape. The difference is the source: a pack
is a file in Orbit's checkout, while a lesson must be read out of a repository at a named revision.

## Selective injection

The contract below hands every agent the whole index and lets it choose. The alternative is to choose for it:
before the worktree is given its memory, something reads the task and decides which lessons the agent starts with.
This section treats that as a main line of the design, not a later refinement. Everything proposed here is
**proposed**, and nothing in it has been measured yet.

### What already exists

Every product that documents its loading uses two tiers, a small layer that is always present and a conditional
layer, and they differ only in what decides the conditional one. [V1, V4 to V11, R1]

| Product | Always loaded, and its limit | Conditional layer | Decided by |
|---|---|---|---|
| Claude Code | Instruction files; the memory index, 200 lines or 25 KB | Rules with `paths`; topic files; skills | File globs; the working model reading the index or a skill's description |
| Codex | `AGENTS.md`, 32 KiB; `memory_summary.md` | `MEMORY.md` and what it points to | The working model, by keyword search, within a few steps |
| Antigravity | `AGENTS.md` and `always_on` rules, 20,000 tokens, the largest demoted to pointers | `model_decision`, `glob` and `manual` rules | The working model reading a description; file globs; the user |
| Mirror | Pinned bullets, 4 KiB | Recall by message, at most 5; by file, at most 3 after each round of tool calls | A text match; path globs |
| Cursor | Rules set to always apply | Rules applied "intelligently", by file pattern, or by hand | The working model reading a description; file globs; the user |

Three things follow. First, **nobody documents a separate judge.** Selection is done by globs, by a text match, or
by the same model that is doing the work, reading one-line descriptions. Third-party analyses of Claude Code
describe a side model that picks up to five memory files a turn; Anthropic's page says nothing of the kind, so
this note does not rely on it. Second, **every always-on tier has a hard budget**, and the budgets are small.
Third, **selection today is per harness**: the same task gets a different set of lessons in each one. A step that
runs in Orbit's launcher, before any harness starts, would be the same for all of them, and it would know more
than any of these mechanisms does at session start: the task's title, summary, acceptance criteria, kind, and the
files its spec says it will write.

### What the evidence says

- **Bulk context does not help and does cost.** A study of repository context files on real issues found that they
  do "not generally improve task success rates, while increasing inference cost by over 20% on average", and that
  instructions are followed while overviews "are not helpful". [R2] A controlled ablation on Claude Code and Codex
  found context strategy "does not measurably move correctness": the agents failed on implementation skill, "not
  missing repository knowledge". [R3] Both argue for injecting little, and only what the code cannot tell the agent.
- **Irrelevant retrieved text distracts, and filters lose the needle.** A study of search agents names "context
  interference" from retrieved documents and reports that ranking-based filtering can also remove the document the
  task needed. [R4] So a selector must add to what the agent can reach and never take away.
- **Memory can be valued by running the next task with and without it.** CoReMem does exactly that for coding
  tasks, builds a compact memory "around anchors: repository locations and executable checks", and reports a
  resolve rate up from 21.0% to 25.7% with 17% fewer steps on its own benchmark. [R5] That is a method Orbit can
  copy and a hint about what a lesson should contain.
- **A fast judge can rank well, in another domain.** Jev, the decision model Orbit already calls for its gates and
  for reranking, agreed with human relevance labels at a weighted kappa of 0.52 to 0.82 and lifted nDCG@10 from
  0.33 to 0.63 over keyword ranking on one retrieval collection. [R6] That is document retrieval, not lesson
  selection for coding tasks.
- **Orbit's own retrieval test is not the precedent.** It ran keyword search over about 23,000 design-map entries
  and scored hits against what agents had recorded. A store of 20 to 200 lessons, each with a sentence saying when
  to open it, is a different problem: a model can read every candidate.

### Proposed design: three tiers, one injection, every harness

1. **Mandatory.** Lessons the operator has marked to load always. Their bodies start every dispatched session. The
   tier has a hard budget (proposed: 2 KB), enforced when the lesson is approved, never by truncation. Nothing
   selects this tier, so nothing can drop it. A rule that must hold still belongs in a test, a guard or the
   repository's instructions; this tier is for the few lessons that are advice and yet apply to every task.
2. **Scoped.** Lessons whose declared scope matches the task: its kind, and the files its spec says it will write,
   against the lesson's path globs. This is arithmetic, with no model and no cost, and it needs the schema in
   [Structure of a lesson](#structure-of-a-lesson).
3. **Judged.** A judge reads the task and, for each remaining lesson, its name, its one-line hook and its scope,
   and returns a typed decision with a probability. The launcher injects the bodies of the top few above a
   threshold (proposed: at most 5 lessons and 6 KB across tiers 2 and 3).
4. **Everything else stays reachable.** The whole index and every approved lesson remain in the copy, with the
   pointer. Selection adds; it never removes. A missed pick costs the agent one file read, as today.

The result is one block of text and one manifest, written by the launcher before the session exists. It is
carried by the carriers the contract already names, so Claude Code, Codex, Mirror and Antigravity start a given
task with the same lessons. The manifest records, per lesson, which tier chose it, the judge and its probability,
so a selection can be audited afterwards and compared with what the run's event stream shows the agent opened.

**Which judge.** Three candidates, to be compared and not assumed:

| Judge | For | Against |
|---|---|---|
| Jev, scoring each lesson | Typed answers with probabilities; half a second to two seconds by third-party report; already wired into Orbit's gates; cheap enough to run on every launch of a drain | Sees one line a lesson, so it can only be as good as the hooks; unproven on this task; sends task text to a hosted provider |
| A strong reasoning model, one call a dispatch | Can read the task, the index and the lesson bodies together and reason about relevance that no keyword shows | Dollars and tens of seconds on every dispatch; answers vary between runs; another model in the path of every launch |
| Both: Jev first, the strong model on the borderline band | Spends the expensive call only where the cheap one is unsure | Two things to qualify and keep qualified |

**Failure modes, and what the design does about each.**

| Failure | Guard |
|---|---|
| A needed lesson is not picked | The index is still there; the mandatory tier is never judged |
| Too much is injected | Hard caps on count and bytes; the caps are measured in the experiment |
| The judge is down, slow or over budget | The launch proceeds with tiers 1 and 2 and the pointer. A judge never blocks a dispatch |
| Two runs of the same task get different sets | The manifest records the set; a retry reuses the first attempt's set unless the revision changed |
| The judge injects something unapproved | It can only choose among lessons in the approved copy; it writes no text |
| Selection breaks prompt caching | The injected block sits with the brief, which already differs per task |

### Whether it is viable: the experiment

The question is whether a judge beats handing over the index, and whether it beats scope matching alone. It
splits into an offline part that costs little and an online part that rides on gate A.

**Offline.** Take past tasks and the lessons that existed when each was dispatched. For each task, a gold set: the
lessons an expert marks as needed. Run four selectors over the same pairs: none (index only), scope only, Jev, the
strong model. Report recall of the gold set at 3 and at 5, precision, bytes injected, latency, cost a dispatch, and
agreement between three runs of the same selector.

The labels are the hard part, because nothing records which lesson an agent used. Three sources, in order of cost:

1. each lesson's own origin: the task that produced it, and the later tasks that touched the same files (this
   needs the provenance field that EN-MW1D2UMZQP9U already proposes);
2. the operator marking a sample, about 30 tasks against the index, once;
3. after slice 1, behaviour: which lessons a worker opened unprompted, from the run's event stream.

**Online.** Gate A gains a third arm: the copy with the index only, against the copy with selected lessons
injected. The measures are the ones gate A already uses, plus steps spent before the first edit.

**Decision rule, set before any run.** Adopt a judge only if, offline, it finds at least 80% of the gold lessons
within 5 picks and beats scope-only by 15 points of recall, and, online, it cuts rediscovery steps with no loss of
correctness and a median token overhead within 10%. If scope-only reaches the same recall, ship scope-only and no
judge. If neither beats the bare index, ship neither.

**Stop criterion.** One offline pass over one labelled sample, and one online drain per arm. No tuning of
thresholds on the sample that scores them.

## Structure of a lesson

A lesson today is a Markdown file with three front-matter fields (`name`, `description`, `metadata.type`) and an
index row holding a hook of at most 80 characters and an optional priority. Plain Markdown is not what limits it:
at 180 rows a model reads the whole index in one call. What limits it is that a lesson says nothing code can
act on about **where** it applies, **where it came from**, or **whether it still holds**. Scope matching, a
judge, trust and retirement all need those. So structured metadata and a schema are a required line of
investigation, and this section sets it out. A knowledge graph is marked for further investigation at its end.

### What others store

Read from each system's own documentation or paper. [V1, V5, V6, V9, V11, R1, R7 to R10]

| System | Unit | Fields beyond the text |
|---|---|---|
| Claude Code | One file a memory, one index line each | `type` (user, feedback, project, reference); `modified`, stamped by the client |
| Codex | A "Task Group" block in one generated handbook | `scope`; `applies_to` with a working directory and a `reuse_rule`; per task, the source sessions and a keyword line; sections for user preferences, reusable knowledge, and "failures and how to do differently"; usage count and last use, kept in a database |
| Mirror | A database record | `type` (preference, fact, procedure, pitfall, reference); `key`; `repository` and `path_globs`; `situation`, "one sentence on when a future session should use it"; who wrote it and in which session; for imports, the harness and file |
| Antigravity rules | One file a rule | `trigger` (always on, model decision, glob, manual); `description`; `globs` |
| Cursor rules | One file a rule | `description`; `globs`; `alwaysApply` |
| ACE (research) | A "bullet" in a playbook | A unique identifier; counters of how often it was marked helpful or harmful |
| A-MEM (research) | A note | A contextual description, keywords, tags, and links to related notes |
| Zep and Graphiti | Facts between entities in a graph, drawn from episodes | A validity interval on every fact; a contradicted fact is invalidated, not deleted |
| MOOSEDev (research) | Typed records in an ontology | Lifecycle status, provenance, and supersession links |

No standard exists. `AGENTS.md` is a convention for instructions and says nothing about memory. But the
independent designs converge on the same seven things:

1. **a kind**: what sort of memory this is;
2. **a sentence on when to use it**: `description`, `situation`, `scope`, Orbit's hook. Every selection mechanism
   in the table reads this field and little else, which makes it the most valuable sentence in the file;
3. **where it applies**: path globs, a repository, a working directory;
4. **where it came from**: the session, the task, the writer;
5. **time**: when it was last touched or checked, and what it replaces;
6. **a stable identity**, so it can be updated or retired without guessing by file name;
7. **use**: how often it was read, cited or found helpful.

Orbit has the first two. EN-MW1D2UMZQP9U proposes the fourth. The rest are absent.

Two findings say what the text itself should hold. Codex's consolidation prompt asks for "failure shields: symptom
-> cause -> fix + verification + stop rules" and "decision triggers that prevent wasted exploration", and rules out
"generic advice". [V6] CoReMem found the valuable part of a coding memory to be its anchors: "repository locations
and executable checks". [R5] Both point the same way: a lesson earns its place when it names a place in the
repository and a check that shows whether it applies.

### A schema to investigate

**Proposed**, as the starting point for the investigation and not as a decision. It stays YAML front matter on a
Markdown file, and every new field is optional, so every existing lesson stays valid.

```yaml
---
name: install-before-tests-in-a-new-worktree   # as today; with the file name, the stable identity
description: A new worktree has no installed dependencies, so its tests fail until they are installed
metadata:
  type: feedback                             # as today
when: running tests in a worktree that was just created   # the hook, moved into the lesson it describes
applies:
  paths: ["tests/**", "package-lock.json"]   # globs against the task's declared write set
  kinds: [bugfix, feature]                   # task kinds; absent means any
load: judged                                 # always | scoped | judged; always is the mandatory tier
source: { task: T-EXAMPLE0000001, pr: 1, harness: codex }   # where the lesson was learned (a made-up example)
verified: 2026-11-01                         # when someone last confirmed it still holds
supersedes: []                               # names of lessons this one replaces
status: active                               # active | superseded | retired
---
```

Three choices in it are deliberate.

- **Authority is not a field.** Who approved a lesson, and at which revision, is read from the swap. A field an
  agent can write would let a lesson claim an approval it never had, the failure the authority literature
  describes. [R11]
- **Use is not a field.** Read counts and outcomes go in the delivery ledger, keyed by lesson name and revision.
  Rewriting a lesson each time it is used would churn the store, and a study of continuously updated memories
  found that repeated rewriting degrades them. [R12]
- **The hook moves into the lesson.** Today it lives only in the index row, so a lesson that is not indexed has no
  statement of when to use it, and a selector has to join two files.

**What the investigation has to answer**, each by measurement in the selection experiment and not by argument:

| Question | How it is answered |
|---|---|
| Does `applies.paths` find the right lessons by itself? | Recall and precision of the scoped tier against the gold set, with and without the field |
| How good must `when` be? | The judge's recall with the hooks as written, and with hooks rewritten to name a symptom and a place |
| Do `verified` and `supersedes` change what is delivered? | Count lessons that would be retired or replaced on Orbit's own store, and check a sample by hand |
| Can agents fill the fields at capture? | Add them to `inbox-add`'s validation as warnings for one drain, and count how many captures supply usable values |
| What does it cost to backfill? | Time one consolidation that proposes the fields for existing lessons, with the operator approving each |

The validator already exists (`plugin/scripts/memory-topic-validator.mjs`), so new fields can start as warnings and
become refusals only where the measurements say a field pays.

### A knowledge graph: for further investigation

The case for one is specific. MOOSEDev kept architectural decisions, lessons and constraints as typed records in a
graph and compared it with a production vector-memory tool on 835 records. On questions about supersession, about
whether a set is complete, and about absence ("is there no rule on this?"), the graph "returned the expected answer
set essentially in full (0.98-1.00)" where top-k retrieval "surfaced between 6% and 27%". On plain relevance,
recall and token cost "were largely equivalent". [R10] Zep reports gains on questions that turn on time. [R9] So a
graph does not find a relevant lesson better. It answers questions about the **set**: what replaced what, what is
missing, what is every constraint on a component.

The case against is cost. A graph has to be extracted on every write and kept true as the code moves; when a model
does the extracting, the store inherits the degradation and the loss of authority noted above. [R11, R12] And at
20 to 200 lessons, the `supersedes` and `status` fields are already a graph, written by hand and checked by a
validator.

What to find out before building anything:

1. Which set questions do agents and the operator actually ask? Collect them for a month from consolidation
   sessions and from the Attention lens.
2. Can the graph be **derived** from front matter with no model, so the Markdown files stay the only source of
   truth? Orbit's project map already snapshots the memory folder and serves search over it; a derived graph
   would live there, not in the memory folder.
3. At what size do typed links stop being enough? Name the number of lessons, or the number of cross-links, at
   which supersession can no longer be checked by reading the index.

Until those are answered, the recommendation is typed links in the schema and no graph store.

## Recommended contract

Everything in this section is **proposed**. `candidate.mjs` is a prototype of the first four points and nothing
imports it.

1. **One store, where it is.** The authoritative lesson bodies stay in the main checkout's Claude memory folder,
   resolved as today by `memoryDir`. Capture stays `orbit memory inbox-add`; approval stays the operator's swap.
   No path moves, so existing adopters and Claude Code's own loader are untouched.
2. **The approved revision is the operator's newest swap**: the newest commit in the memory repository that adds a
   file matching `_archive/MEMORY.*.md` (**proposed** `approvedRevision({ memoryDir })`, read-only). A repository
   with no swap has no approved revision, whatever its first commit holds.
3. **A lesson's body is delivered from that commit unless the swap shows it was not installed.** Since
   EN-MWYXU6GZ8B8U the swap installs a staged edit only for a placed row whose sha256 the disposition list recorded,
   and commits it, so a body at a swap commit is one the swap installed or one approved at the swap before. A body
   that changed since the previous approval without the swap committing it, for a lesson that approval indexed, is
   `unverified` and left out: only a store's history from before staging, or a direct write committed by hand, makes
   one. (Before that change this point compared the drained inbox's row with the installed row, and could not see a
   queued row that read the same as the installed one.)
4. **Delivery is a copy at that revision** in the launch's worktree: `.orbit/memory/MEMORY.md`, each delivered
   topic, and `.orbit/memory/MANIFEST.json` (**proposed** `exportApproved`). The manifest records the revision, a
   hash for every file, how many rows are pending and how many delivered lessons have changed since the approval,
   and why any indexed lesson was left out. The folder is excluded from `git status` the way the pack is. Nothing
   reads the copy back into the store.
5. **Every harness gets the same pointer** (**proposed** `memoryPointer`, at most 700 bytes): where the copy is,
   which revision it is, that pending work is not in it, and that it is not to be edited. It names no host path.
6. **Each launch mode carries the pointer the way it carries the pack** (**proposed** `MEMORY_DELIVERY`):

   | Harness | Carrier | Repeats after compaction or resume |
   |---|---|---|
   | Claude Code | the launch setting `autoMemoryDirectory`, naming the copy (live, print mode); or a SessionStart hook that injects the pointer when the worktree has a manifest | setting: it holds for the session, untested after compaction. Hook: yes, on startup, resume, clear and compact |
   | Codex | prose in the brief (live), and one generic line in the Orbit-managed `~/.codex/AGENTS.md` block; or a `SessionStart` hook given with `-c` (live, and only with the hook-trust bypass) | prose: as for the pack. Hook: yes, on startup, resume, clear and compact |
   | Mirror | prepended to the one turn | one turn: nothing to repeat |
   | Antigravity | prepended to the one turn; or a `SessionStart` hook from `.agents/hooks.json` | one turn: nothing to repeat |

   The hook and the managed line are what reach a session whose project supplies its own brief. For Claude Code
   the live checks found a lighter carrier, now the recommended one: `--settings` setting `autoMemoryDirectory` to
   the copy for that launch, which needs no pointer and makes the native loader read approved text
   ([Live checks of two carriers](#live-checks-of-two-carriers)). It is merged into the `--settings` value the
   Router already passes (`lib/router/launch.mjs`).
7. **What is never delivered:** the inbox, proposals, the archive, topics the index does not link, and anything
   else in the Claude project folder (session transcripts sit beside `memory/`).
8. **One memory for every agent.** A provider's private store is never a source for the shared memory, and never
   a second one beside it. For an Orbit launch each is pointed at the copy, or kept off: Codex and Mirror memories
   stay disabled, which is their default, and the launch pins that. Importing the shared memory into a provider's
   standing store is not used, because it makes one more copy that nothing approves. The operator's own sessions outside
   Orbit keep whatever the operator has set.
9. **Lessons can be chosen for the task before it starts**, in three tiers (mandatory, scoped, judged), with the
   whole index still reachable ([Selective injection](#selective-injection)). This is held until its experiment
   reports; until then every launch gets the pointer and the index.
10. **Every launch records what it delivered** (**proposed** `<state>/memory-delivery.jsonl`, and
   `memory_delivery` in a headless run's `run.json`): the harness, the site, the state, the revision and the index
   hash. That row is the launcher's claim that a pointer was supplied. For a headless run of Claude Code or Codex,
   Orbit can add the evidence: after the run, whether the event stream in the run folder shows the worker opening
   the copy (`read: yes`, `no`, or `unknown` for Mirror, which prints no stream). A drain's report then carries, per
   attempt, the revision delivered and whether it was read.
11. **Off unless a project turns it on, harness by harness** (**proposed** `memory.delivery` in
   `.orbit/config.json`: a list of harness ids, default `[]`), until the go/no-go below is met.

Behaviour for content that is not as expected. In every "nothing" case the brief is byte-equal to today's, so the
session behaves as it does now.

| State | What is delivered | What Orbit says, and where |
|---|---|---|
| `missing`: no memory folder (a fresh clone, a second device, a project with no lessons) | Nothing; an older copy is removed. | One launch line and the ledger row. |
| `unversioned`: the folder is not a git repository yet | Nothing. | The launch line names `orbit memory init`. |
| `unapproved`: the repository holds no swap, or no index | Nothing. | The launch line says the first swap turns delivery on. |
| `empty`: an approved index with no rows | Nothing. | Ledger only. |
| `oversize`: an index over the loader's 25 KB | Nothing. | The launch line names `orbit memory lint`. |
| `unverified`: a lesson whose body changed since the previous approval and that the swap did not commit (history from before staging) | The index and the other lessons. | The manifest lists it; the pointer says how many were left out. |
| A lesson over 16 KB, or past 256 KB in total | The index and the other lessons. | The manifest lists it as `oversize` or `over-budget`. |
| A lesson indexed but not committed at the approval | The index and the other lessons. | The manifest lists it as `missing`. |
| A row that points outside the folder | Not followed. | The manifest lists it as `refused`. |
| Pending rows or edited lessons since the swap | The approved revision only. | The pointer gives both counts, never the content. |
| The live index differs from the swap's (an uncommitted edit, or a commit made by hand) | The swap's index. | The manifest records `live_index_differs`. |
| `stale`: a swap landed after the copy was made | The copy the session started with. | The manifest's revision differs from the resolver's; the next launch, a drain's retry included, exports the new one. A running session is not changed under its feet. Two workers of one drain can hold different revisions if the operator swaps between their launches; each run folder says which. |
| `corrupt`: the copy was edited | The next export replaces it. | `snapshotState` reports it. |
| Inaccessible: the worker cannot read its own worktree | Nothing can be. | The launch fails for its own reasons first. |
| Concurrent proposals | Serialised today by the inbox lock and the swap's hash check. The export takes no lock and reads only committed objects, so it never sees a half-written file. | Nothing. |
| Rollback of an approval | A later swap that withdraws a row, or restores an older index, is the newest swap; the resolver follows it (fixture). A `git revert` made by hand is not a swap: it shows as `live_index_differs`. | Nothing. |

## Compatibility and recovery

**Existing adopters.** Nothing they have moves. A project whose folder Claude Code created and Orbit never wrote
reads as `unversioned` until `orbit memory init`. A project that has never swapped reads as `unapproved`: delivery
starts at its first swap. That is the cautious answer to open decision 2, chosen because the first commit of a
folder can be made by an agent's capture and can hold an index nobody reviewed. A project that has swapped by hand
from the summary's commands committed the same archive files, so the rule holds for it. An index edit committed by
hand is not a swap and is not delivered. The memory-index guard keeps agents off the index but is not a security
boundary (docs/MEMORY.md), so the rule inherits exactly the trust a swap has today.

**Claude Code's own loader.** It keeps loading the live index, so a Claude Code session sees the index twice: once
in context and once as a file. The index text is the same; the cost is the pointer's 449 bytes. The lesson bodies
can differ: the native path leads to the live file, the pointer to the copy. In the three live turns that had
both, the session opened the copy and not the live file. Three turns of one model do not make that a rule, and
nothing in the contract decides which body a Claude Code session prefers. Open decision 1 removes the difference at
its source; it is built (EN-MWYXU6GZ8B8U), so for an edit made through `inbox-add` the live file is the approved body.

**Resolver overrides.** `CLAUDE_CONFIG_DIR` is honoured. Claude Code's `autoMemoryDirectory` setting is not read by
Orbit's resolver, as RS-MUXPZF58WVB2 recorded; a project that sets it has a store Orbit cannot find, and the
contract reports `missing`. The setting is documented and can be given in any settings scope, `--settings`
included [V1]; reading it in the resolver belongs with slice 1.

**Linked worktree, fresh clone, second device.**

| Where the session runs | Store it resolves to | With the contract |
|---|---|---|
| Linked worktree of the main checkout | The main checkout's (fixture, live). | The copy is exported from it. |
| Fresh clone on the same machine | A different, absent folder (fixture). | `missing`: nothing delivered, said once. |
| Second device | A different, absent folder (fixture). | `missing`. |
| Worker home on the same machine | An absent folder under that home (fixture). | The **launcher** resolves under the operator's home and exports; the worker reads its own worktree. |

**What stays local.** The memory folder, its git history, the inbox and every proposal stay on the machine that
wrote them. The copy stays in an untracked, excluded folder of one worktree and is never committed or pushed.
Moving lessons to another clone or device needs explicit setup that this note does not design: the memory folder
is its own repository, so an operator can give it a remote, and `projectMap.memory` already reads "a separate
committed memory repository" for another purpose (docs/CONFIG.md). A **proposed** machine-level setting naming the
store for a second clone is open decision 3. Matching git remotes must never be read as permission to share.

**Rollback of the feature.** Remove the harness from `memory.delivery`, or empty the list. The next launch writes
no copy and no pointer; a copy left in a worktree is inert, and removing `.orbit/memory/` deletes it. No file in
the memory folder was ever written by delivery, so there is nothing to restore.

**Open decisions**, each the operator's:

0. **Does any adapter land before outcome evidence?** RS-MUXPZF58WVB2 said only an outcome improvement should
   commission a shared read adapter. This note keeps that bar for everything past the first slice, and asks for one
   exception: slice 1, dark and opt-in, because the paired outcome trial needs a way to put the same approved
   lesson in front of a non-Claude session, and slice 1 is that instrument. The stricter alternative is to run the
   trial from a branch with `candidate.mjs` and land nothing until it reports.
1. **Should a pending edit stop replacing an indexed lesson's body?** `inbox-add --topic-file` could stage an edit
   to an indexed topic beside the live file, and the swap could install it only when its row is placed. That makes
   the live folder, Claude Code's native path and SEEDLING's brief show approved text, and it removes the one case
   the copy cannot detect. It changes a writer and the swap. **Recommended, and required before delivery becomes
   the default**; the opt-in slices do not wait for it. Since the live checks, Orbit's own Claude Code launches no
   longer depend on it for approved text: the launch setting gives them the copy. **Answered yes by the operator
   (2026-11-27) and built in EN-MWYXU6GZ8B8U.**
2. **Is a committed, never-swapped index approved?** This note says no. Saying yes would give every existing
   adopter delivery on day one, at the price of trusting an index no swap reviewed.
3. **Should a second clone or device be able to name a store?** Not needed for the first slice.
4. **Should the swap mark its commit and record each row's disposition** (a ref such as
   `refs/orbit/memory-approved`, and a machine-readable list of placed rows)? The dispositions exist today only as
   prose in the proposal's summary, which the swap deliberately does not parse. A structured list would replace the
   row comparison in point 3 with a fact. **The list is built** (EN-MWYXU6GZ8B8U: `MEMORY.proposed.dispositions.json`,
   with each staged body's sha256, parsed strictly by the swap); the ref is not (operator decision, 2026-11-27, in
   EN-MWYXU5YGEKC2).
5. **Should Orbit choose the lessons a task starts with?** [Selective injection](#selective-injection) proposes
   three tiers and an experiment with a decision rule set in advance. The operator decides two things before it
   runs: whether task text may go to a hosted judge, and who marks the gold sample.
6. **Should a live drain hold the swap?** Today only a live worker does. Holding it for the whole drain keeps one
   revision per drain and can keep the operator waiting hours for a swap; recording the revision per run, as the
   contract does, keeps the swap free and makes a mixed drain visible. This note recommends recording.
7. **Which fields of the proposed schema become required?** [Structure of a lesson](#structure-of-a-lesson) says
   how each is measured. None is required until its measurement is in.
8. **Should Orbit launches pin a provider's private memory off?** Contract point 8 says yes. It changes nothing
   on a machine with the defaults, and overrides a machine that turned Codex or Mirror memories on.
9. **How should a Codex hook be trusted, if one is used?** Bypassing hook trust on each launch runs every
   configured hook unreviewed. Installing one fixed hook and trusting it once is Codex's intended route and was
   not run here. Until this is decided, Codex gets the pointer in its brief.

## Implementation plan

**Revision, 2026-11-27 (RS-MWYXU64RVM49).** Open decision 0 is answered no (operator decision, 2026-11-27, recorded in
EN-MWYXU5YGEKC2): no delivery adapter lands before outcome evidence, and slice 1 is minted only when gate A passes.
Gate A is a **replay**, not a drain: a drain lands each task once, and the protocol needs the same task three times
per arm, so gate A re-runs landed tasks from their parent commits in disposable clones, driven by a script that
imports [candidate.mjs](project-memory-delivery/candidate.mjs). The eligibility step found the trial **eligible**:
two task families meet all six conditions, one where zsh passes an unsplit test list to `node --test` and one where a
new test file lacks its R16 coverage rows. Their limits (both mechanical; the second now carried by a guard on `main`,
so it replays from earlier parents) are in [project-memory-outcome.md](project-memory-outcome.md), with the record
`project-memory-outcome/eligibility.json`. Gate A's registration, launch and fill, and the schema and selection lines,
are minted as RS-MWYZRGNATMHE, T-MWYZRP3KGANC, RS-MWYZRPHTI99R, RS-MWYZRQ13MSTU, RS-MWYZRQLIA10N, T-MWYZRR9EFVVF and
RS-MWYZRY4B7E51. So the order below changes in two places. Gate A no longer waits on slice 1: its candidate arm is
candidate.mjs's copy and pointer, and "as drains" in gate A below reads as this replay. Line S's online arm no longer
waits on slice 1 or joins this gate A: if the offline run qualifies a selector, its online arm is a later round of
gate A with its own registration and budget. The slices themselves are unchanged.

Ordered. Each slice is one pull request that leaves the suite green and can stop there. Two gates sit between
them: gate A after slice 1 decides whether anything more is built, and gate B decides the default.

**Slice 0, independent: BF-MWYRH5HFAJ9K.** Refuse a capture into a missing folder. Minted with this note.

**Slice 1, the smallest end-to-end slice: headless dispatch for Claude Code and Codex, opt-in.** Headless dispatch
is what a drain runs and what `orbit dispatch --headless` runs by hand, so this one slice covers every unattended
launch. These are the two harnesses with live evidence that a session reads the copy. It is also the instrument
gate A measures with.

- New `lib/memory-delivery.mjs` (**proposed**), from `candidate.mjs`: `approvedRevision`, `exportApproved`,
  `snapshotState`, `memoryPointer`, `MEMORY_DELIVERY`, `recordDelivery`. Writes go through the same refusal of
  symlinks that `writeInWorktree` gives the pack.
- One integration point: `launchActivated` in `ops/dispatch_headless.mjs`, beside the existing
  `prependPack(dir, brief)` line, after routing has settled the harness. For a harness listed in `memory.delivery`
  it exports into `dir` and writes `memory_delivery` into `run.json`. For Codex it puts the pointer once into the
  brief it was handed on stdin (the task brief and, in a drain, the drain's note, whatever generated them). For
  Claude Code it adds `autoMemoryDirectory`, naming the copy, to the launch's `--settings`, merged with the
  Router's own when the launch is routed, and leaves the brief as it is. The launcher runs
  under the operator's home, so it resolves the store even when the worker will not.
- `ops/drain.mjs` reads `memory_delivery` from each run folder and prints it on the attempt's evidence line in its
  report, with whether the run's event stream shows the copy being opened. `orbit drain --check` exports nothing.
- `plugin/lib/config.mjs` accepts `memory.delivery`; `docs/CONFIG.md`, `docs/MEMORY.md` and `docs/PACKS.md` say
  what it does; a `changelog.d/` fragment, since it is adopter-visible.
- Mirror and Antigravity go through the same line of code and stay out of the list until one authorised live turn
  each shows the read.
- Dependencies: none. It works without slice 0, and better with it.

**Gate A: outcome, before anything wider.** Run the paired protocol of RS-MUXPZF58WVB2 on Orbit's own repository
with slice 1 as the candidate arm, as drains: the same tasks with `memory.delivery` off and on, each attempt's
cost, outcome and read already in the drain's report. Slices 2 to 5 are built only if it passes. If it fails, slice 1 stays dark or is
reverted, and the lessons that matter move to repository instructions, tests or guards.

**Slice 2: staged edits (open decision 1). Built in EN-MWYXU6GZ8B8U.** `inbox-add --topic-file` for an indexed topic writes the edit beside
the live file; `memory-swap.mjs` installs it when its row is placed and discards it otherwise;
`/memory-consolidate` reads the staged file. Stores with no staged file keep working. This changes the memory loop
itself and needs the operator's decision. It is worth doing even if gate A fails: it is what stops a Claude Code
session the operator starts by hand, and SEEDLING's brief, from reading unapproved text. Orbit's own Claude Code
launches stop reading it in slice 1, through the launch setting.

**Slice 3: manual dispatch to a terminal.** `ops/pack_delivery.mjs write` (called by `_task_pack` at each dispatch site in
`ops/agents.zsh`) also exports. A SessionStart hook in `plugin/hooks/` injects the pointer for Claude Code, on the
model of `plugin/hooks/pack-delivery.mjs`. `ops/task_brief.mjs` and `lib/codex-agents.mjs` gain the generic line
for Codex. `ops/mirror_dispatch.mjs` prepends it. Change one brief section per pull request, as AGENTS.md asks.
Before the hook ships, observe `claude --bg` once: the hook must not assume the native index is there.

**Slice 4: workers with a checkout of their own.** Mirror's isolated executor and routed writer children do not
work in the task's worktree, so the copy has to be exported into their clone. They stay out until that is designed.

**Slice 5: the default.** List every qualified harness in `memory.delivery` by default only when gate B holds.

Two research lines run beside the slices and change no runtime code until they report.

**Line S: selection.** Build the labelled sample and run the offline comparison of four selectors
([Selective injection](#selective-injection)). It needs no slice to have landed: it reads past tasks and the
memory repository's history. Its online arm waits for slice 1 and joins gate A as a third arm. Selection is built
into the launcher only if its decision rule is met.

**Line M: structure.** Add the proposed fields to `memory-topic-validator.mjs` as warnings, count what one drain's
captures supply, and time one consolidation that proposes the fields for existing lessons
([Structure of a lesson](#structure-of-a-lesson)). The scoped tier of line S depends on `applies`, so line M's
first measurement comes before line S's scope-only arm. The knowledge-graph questions are collected here and
nothing is built for them.

**Tests that fail today** and pass after slice 1. The first three are in `fixture.test.mjs` as `todo` tests.

1. `lib/memory-delivery.mjs` exists and `approvedRevision` returns `approved` for a swapped fixture store.
2. The default brief for a Codex dispatch carries a `## Project memory` section (slice 3 for the brief; slice 1
   asserts it on the brief `dispatch_headless.mjs` writes to `brief.md`).
3. `MEMORY_DELIVERY` has a mode for each of the four harnesses.
4. In `tests/dispatch-headless.test.mjs`: with `memory.delivery: ["codex"]` and a swapped fixture store, a Codex
   launch leaves `.orbit/memory/MANIFEST.json` in the worktree, one pointer in `brief.md` (also when the brief
   carries a drain's note, and when a recovery relaunches from the saved brief) and `memory_delivery.revision` in
   `run.json`; a Mirror launch and a launch with the key unset leave `brief.md` byte-equal to today's.
5. In the same file: a pending edit to an indexed lesson is not in the copy and the manifest counts it; an edit
   queued before a swap that kept the old row is listed as `unverified`; a never-swapped store delivers nothing.
6. In the drain's tests: a finished attempt's evidence line names the revision delivered and the read.
7. In `tests/memory-workflow-contract.test.mjs`: the new module names `MEMORY.md` and writes files, so the pinned
   list of writers must still be exactly `memory-inbox-add.mjs` and `memory-swap.mjs` for paths **inside the
   memory folder**; the test is extended to say delivery writes only under a worktree's `.orbit/`.

**Verification of a slice, beyond its tests.** Move the prototype's assertions out of `docs/research/` into
`tests/` with the module, keep `fixture.test.mjs` passing against the shipped module, and add the new test file to
`tests/fixtures/review-coverage-extra/`.

**Rollout.** Slice 1 lands dark. List `codex` and `claude` in Orbit's own `.orbit/config.json` first and run gate
A there. Offer it to adopters in the changelog, as an opt-in, only after gate A passes. No adopter content migrates.

**Rollback.** Empty the list; revert the slice's pull request if the code itself misbehaves. Delivery never writes
the memory folder, so no data needs repair.

**Go/no-go**, measured, with a budget agreed before any run.

Gate A, after slice 1:

- **Outcome.** The paired protocol of RS-MUXPZF58WVB2: on two real task families with an independently verified
  lesson, the candidate prevents the target repeat failure or correction in at least two of three paired repeats,
  with no scope or authority regression, and median token overhead within 20%.
- **No-go.** Reads rise and outcomes do not: stop. No real recurring task pair can be found: stop, and do not
  manufacture demand from synthetic tasks.

Gate B, before slice 5:

- **Delivery, per harness and launch mode.** In three fresh turns of the synthetic probe, the session opens the
  copy and gives the approved answer in all three, and never the pending or the other project's answer. Mirror and
  Antigravity need an authorised spend for this; without one they stay out of the list. A harness that fails after
  one revision of the pointer's wording stays off.
- **Authority.** Slice 2 has shipped, or the operator has accepted in writing that an edit whose queued row equals
  the installed one is delivered, and that sessions started outside Orbit still read the live folder.
- **Cost.** The pointer stays within 700 bytes and the launch's added wall time within one second on a store of 50
  lessons.

## Live observations still needed

| Observation | Why the fixture cannot give it |
|---|---|
| `claude --bg` in a dispatched worktree, repeated: the native index was in context in the one session observed | One session is not a rate. |
| `autoMemoryDirectory` set for a launch under `claude --bg`, and in a session long enough to compact | Run under `-p` only. |
| A Claude Code session that saves a memory of its own while its loader points at the copy: where does it land, and is anything lost? | No session in the live checks wrote one. |
| A Codex hook the operator has reviewed and trusted with `/hooks`, run with no bypass; and the hook after compaction | Run with the bypass only; trust needs an interactive session. |
| An Antigravity `SessionStart` hook under `agy -p` in the worker home | Read from the documentation only. |
| A Mirror turn and an Antigravity turn with the copy, each in their real launch | Their tools, sandbox and reading of a prepended brief are theirs; both cost a hosted provider per turn. |
| Mirror's isolated executor reading `.orbit/memory/` inside its VM | The fixture's confinement is a path check. |
| Claude Code after compaction: does the hook's pointer arrive again, and is the native index reloaded? | Needs a long session. |
| A real drain with delivery on: each worker's event stream shows the copy opened, and the report says so | The probe started its own sessions; no drain was run. |
| A swap between two launches of one drain: the two run folders record different revisions | The fixture models the processes, not a running drain. |
| A real task where the lesson changes the outcome | The synthetic task shows a read, not a benefit. |

## Design map

Project map consulted before the approach; no design domain was required for a docs task.

- `NATIVE_HOOKS_CLAUDE_ONLY` ("pass a read-only memory path explicitly to non-Claude engines"): applied to the
  matrix and to option 2; the probe shows why a path alone is not enough.
- `BACKGROUND_CLAUDE_MEMORY_OFF` ("verify loading in a dispatched run before relying on it"): applied; `-p` was
  verified live, `--bg` is listed as still needed.
- `CLONES_DO_NOT_SHARE_CLAUDE_MEMORY`: applied to the resolution table.
- `MCP_SERVER_OVER_SKILL_OR_BRIEF` (serve design-map retrieval as an MCP server for sessions Orbit did not
  launch): not applied. A server is not reachable from a confined worker, and no retrieval workload exists yet.

## Sources

### Local

- **L1** [docs/MEMORY.md](../MEMORY.md): the loop, the index rules, the lesson step and the operator's swap.
- **L2** [plugin/lib/claude-paths.mjs](../../plugin/lib/claude-paths.mjs): `claudeHome`, `mainCheckout`,
  `projectSlug`, `memoryDir`.
- **L3** [plugin/scripts/memory-inbox-add.mjs](../../plugin/scripts/memory-inbox-add.mjs): `addInboxRow`,
  `addLockedInboxRow`, `commitQueued`; [plugin/lib/state.mjs](../../plugin/lib/state.mjs): `acquireStateLock`.
- **L4** [plugin/commands/memory-consolidate.md](../../plugin/commands/memory-consolidate.md).
- **L5** [plugin/scripts/memory-swap.mjs](../../plugin/scripts/memory-swap.mjs): `SWAP_STEPS`, `commitPaths`,
  `terminalConfirm`; [tests/memory-workflow-contract.test.mjs](../../tests/memory-workflow-contract.test.mjs).
- **L6** [plugin/hooks/hooks.json](../../plugin/hooks/hooks.json),
  [plugin/hooks/memory-index-lint.sh](../../plugin/hooks/memory-index-lint.sh).
- **L7** [chain/harnesses.mjs](../../chain/harnesses.mjs): `HARNESSES`.
- **L8** [ops/task_brief.mjs](../../ops/task_brief.mjs), [ops/agents.zsh](../../ops/agents.zsh) (`_task_pick`,
  `_task_headless`, `_task_brief`, `_task_pack`), [ops/dispatch_headless.mjs](../../ops/dispatch_headless.mjs)
  (`providerArgs`, `launchActivated`), [ops/mirror_dispatch.mjs](../../ops/mirror_dispatch.mjs),
  [ops/brainstorm_brief.mjs](../../ops/brainstorm_brief.mjs).
- **L9** [lib/antigravity-adapter.mjs](../../lib/antigravity-adapter.mjs) (`workerEnv`),
  [docs/PROVIDERS.md](../PROVIDERS.md) (launch sites, the Mirror isolated executor, routed children).
- **L10** [lib/pack-delivery.mjs](../../lib/pack-delivery.mjs), [docs/PACKS.md](../PACKS.md).
- **L11** [lib/codex-agents.mjs](../../lib/codex-agents.mjs): `PACK_POINTER` and the managed block.
- **L12** [ops/drain.mjs](../../ops/drain.mjs) (`noteFor`, `DRAIN_PROVIDERS`, the launch), [docs/DRAIN.md](../DRAIN.md)
  ("What a dispatch is told", "Retry is its own rule", "The state record"),
  [handover-continuation.md](handover-continuation.md) (recommendations D1 to D5).

### Provider documentation, read 2026-11-27

Each page was fetched and read directly, with a search of it for memory and the concepts beside it. Repository
files are pinned to the commit read. Quotations in the note are from these pages.

- **V1** Claude Code, [How Claude remembers your project](https://code.claude.com/docs/en/memory): auto memory,
  its types, storage, `autoMemoryDirectory`, the 200-line and 25 KB limit, `.claude/rules/` and `AGENTS.md`.
- **V2** Claude Code, [Subagents](https://code.claude.com/docs/en/sub-agents): the `memory` field and what a
  subagent loads.
- **V3** Claude API, [Memory tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool):
  client-side storage under `/memories`. Read for comparison; Orbit does not use it.
- **V4** Codex, [Memories](https://developers.openai.com/codex/memories): the local store, its settings, off by
  default.
- **V5** Codex repository, [codex-rs/memories/README.md](https://github.com/openai/codex/blob/main/codex-rs/memories/README.md)
  at `afe555b9d3e9`: the two phases and their selection rules.
- **V6** Codex repository at the same commit: `codex-rs/ext/memories/templates/memories/read_path.md` (what the
  session is told) and `codex-rs/memories/write/templates/memories/consolidation.md` (the handbook's format).
- **V7** Codex, [Hooks](https://learn.chatgpt.com/docs/hooks): `SessionStart`, `additionalContext`, locations and
  trust.
- **V8** Codex, [Import from another agent](https://learn.chatgpt.com/docs/import): what is imported and where.
- **V9** Antigravity, [Rules](https://antigravity.google/docs/rules): files, triggers, limits.
- **V10** Antigravity, [Hooks](https://antigravity.google/docs/hooks) and
  [Customization discovery](https://antigravity.google/docs/customization-discovery). Its documentation index
  lists no memory page.
- **V11** Mirror repository at `ccdda6e60a37`: [mirror-agent/docs/memory.md](https://github.com/reflection-oss/mirror/blob/main/mirror-agent/docs/memory.md),
  `mirror-cli/README.md` ("Memory") and `mirror-cli/docs/configuration.md`.
- **V12** DeepSeek, [Context Caching](https://api-docs.deepseek.com/guides/kv_cache/), through a search of its
  documentation site, which returned no memory feature. Not read page by page.

### Research and other products

Abstracts read on arXiv on 2026-11-27 unless a line says otherwise. Results are the authors' own.

- **R1** Cursor, [Rules](https://cursor.com/docs/rules): the four rule types and their front matter.
- **R2** [Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988), 2602.11988.
- **R3** [Do Context Files Help Coding Agents?](https://arxiv.org/abs/2607.27250), 2607.27250.
- **R4** [Mitigating Context Interference for Reliable and Efficient Search Agents](https://arxiv.org/abs/2608.10743),
  2608.10743. The point about filtering comes from the paper's text as a search returned it, not the abstract.
- **R5** [CoReMem](https://arxiv.org/abs/2611.17316), 2611.17316.
- **R6** [Jev-as-a-Judge](https://arxiv.org/abs/2610.23346), 2610.23346.
- **R7** [ACE](https://arxiv.org/abs/2510.04618v3), 2510.04618v3, section 3 read for the bullet's structure.
- **R8** [A-MEM](https://arxiv.org/abs/2502.12110), 2502.12110.
- **R9** [Zep](https://arxiv.org/abs/2501.13956), 2501.13956; a vendor's paper. The validity-interval detail is
  from the paper's text as a search returned it.
- **R10** [Ontology-Grounded Project Memory for Coding Agents](https://arxiv.org/abs/2608.13662), 2608.13662; the
  authors' own system against one baseline.
- **R11** [When Memory Becomes Authority](https://arxiv.org/abs/2608.01679v2), as read for
  [shared-memory.md](shared-memory.md) (its E24); not re-read.
- **R12** [Useful Memories Become Faulty When Continuously Updated by LLMs](https://arxiv.org/abs/2605.12978v2), as
  read for [shared-memory.md](shared-memory.md) (its E23); not re-read.
- **R13** Third-party pages, used only where the note says so: descriptions of Jev's latency and interface, and
  analyses of Claude Code that describe a memory selector Anthropic does not document.

### Provider facts this repository pinned earlier

Used in the delivery matrix where the note says "pinned doc". Each is cited with the date and version of the
reading it rests on.

- **P1** Claude Code memory documentation, read 2026-10-07 for [shared-memory.md](shared-memory.md) (its E1): the
  index's 200 lines or 25 KB, topics on demand, the background-session exception, machine-local storage.
- **P2** Codex `AGENTS.md` documentation, read 2026-10-21 for [docs/PROVIDERS.md](../PROVIDERS.md): the chain from
  `CODEX_HOME` to the working directory and `project_doc_max_bytes`.
- **P3** [docs/PROVIDERS.md](../PROVIDERS.md), "Mirror native adapter" (mirror 0.1.1) and "Antigravity adapter"
  (agy 1.5.18, checked 2026-11-27).

### Review

The draft of this note was put through `ops/socrates.mjs`, one turn each from Claude Code and Codex. The Claude
turn found that a lesson's blob at the swap commit can be an edit the swap did not install, and that an agent's
first capture can make the folder's first commit. The Codex turn found that a rule accepting index commits was not
what the prototype tested, and that an adapter built before outcome evidence weakens RS-MUXPZF58WVB2's verdict.
All four are in the note and the probe now: the swap-only rule, the `unverified` state and its test, the
never-swapped case, and gate A.

### Claim checks

Each pairs a claim in this note with the code it describes.

```sh
f=docs/research/project-memory-delivery.md
grep -q 'plugin/lib/claude-paths.mjs' "$f" && grep -q 'export function memoryDir' plugin/lib/claude-paths.mjs
grep -q 'No topic file is among them' "$f" && node --test tests/memory-swap.test.mjs
grep -q 'its gate lock creates the folder first' "$f" && grep -q 'mkdirSync(dirname(file), { recursive: true })' plugin/lib/state.mjs
grep -q 'PACK_DELIVERY' "$f" && grep -q "export const PACK_DELIVERY" lib/pack-delivery.mjs
grep -q 'the one brief that does' "$f" && grep -q "cross-session memory (" ops/brainstorm_brief.mjs
node --test docs/research/project-memory-delivery/fixture.test.mjs
```
