# The memory loop

[Documentation index](README.md)

Claude Code keeps a project's auto-memory in `~/.claude/projects/<main checkout slug>/memory/`: topic files, and
an index, `MEMORY.md`, that every session loads. It loads only the first 25 KB or 200 lines, so rows past the cut
are silently dropped. Orbit's plugin keeps the index short and curated, in every adopted project:

1. **Write the topic file** in the memory folder (`orbit memory dir` prints it), with front matter
   (`name`, `description`, `metadata.type`). Its body names the task, pull request, run or repository path
   that produced the lesson (a task id such as `EN-MW1D2UMZQP9U`, `#1614`, a run id such as `2026-11-04-1`,
   or a path such as `plugin/scripts/memory-inbox-add.mjs`), so a later reader or an Einstein run can reach
   the evidence behind it. The citation belongs in the body and never in the hook: the hook is the compressed
   index, and the row rules below refuse a date or PR number there. Compress the index, never the evidence.
2. **Queue its index row**: `orbit memory inbox-add --section <Feedback|Procedural|Reference|Episodic|Project>
   --file <topic.md> --name "<short name>" --hook "<when to open it, at most 80 characters>"
   [--priority high|normal|low]`. Priority defaults to normal; any other value is refused with exit 2 and
   the priority rule named, leaving the inbox and any draft topic publication untouched. It validates the row
   and the topic's YAML front matter before adding it to `MEMORY.inbox.md` under a lock. Capture is refused
   (exit 2, with the rule named) if `name`, `description` or `metadata.type` is missing, blank or not a string,
   the front matter is malformed, the description exceeds 200 bytes in UTF-8, or the hook contains a date,
   SHA, PR number or status word. Refusals leave the inbox untouched; there is no `--force` override.
   Before capture: a repeated multi-step procedure → a skill; a stable repository fact → docs; a violated invariant → a test or guard; only a lesson that is none of those → memory.
   A similar existing topic name or description produces a warning while still queuing (exit 0): consider
   updating that topic. Similarity ignores case, punctuation and whitespace and allows edit distance up to
   20% of the longer field. It compares other topic files in the folder, even unindexed ones, skips malformed
   or unreadable existing topics, and never warns on the file being updated.
   A body that names none of a task id, a pull request, a run id or a repository path is still queued, and
   inbox-add warns (one line on stderr, exit 0) that the body should cite where the lesson came from. It warns
   rather than refuses because an older lesson copied from a conversation may have no source to name, and a
   refusal there would lose it.
3. **Commit both**: `orbit memory inbox-add` commits the topic and the inbox row in the memory folder (it is its
   own git repository), in one commit that names those two paths and nothing else. An add that changes nothing
   makes no commit. If the commit fails, the row stays queued, the command exits 0, and a warning prints the exact
   `git -C <dir>` command the caller must run.

**The memory folder must exist.** A capture needs the project's memory folder to exist: Claude Code creates it on
its first session in the project, and Orbit never does. `orbit memory inbox-add` refuses a folder that is not there
with `memory dir does not exist`, naming the folder, before it takes any lock or writes anything, so nothing is left
behind. The folder is derived from HOME (or `CLAUDE_CONFIG_DIR`) and the main checkout, so a session under another
home (a worker HOME, for one), a fresh clone or a second device resolves a different folder, and its capture is
refused rather than published into a store no session loads; `orbit memory dir` prints the folder a capture would use.

**The memory repository.** Claude Code creates the memory folder without git. It becomes its own git repository
the first time an Orbit command writes it: `orbit memory inbox-add` runs that step before its first write, and
`orbit memory init [--dir <memory folder>]` runs it on its own (`/memory-consolidate` runs it before reading the
folder's history). The step creates the repository only when the folder is not a git work tree of its own, which
also covers a folder inside another repository's work tree, as the swap requires; it then commits the files
already there in one commit, every path named (never `-A`, so stray temp and lock files stay out), and refuses the
write when that commit fails, rather than skipping it. A folder that is already its own repository is left as it
is. The read-only commands, `orbit memory dir` and `orbit memory lint`, never create it.

Agents never edit `MEMORY.md` or `MEMORY.inbox.md` directly: the plugin's `memory-index-guard` hook blocks it,
with a message saying what to do instead. It blocks the built-in edit tools (Edit, Write, MultiEdit), the shell
write forms (redirects, `tee`, `mv`, `cp`, `rm`, `dd` and the like), interpreter programs (python, node, perl or
ruby, given by `-c`, `-e`, `--eval`, a heredoc or a here-string) that name the index or the inbox and contain a
write, and `sed`, `perl` and `ruby` in-place edits with any suffix or delimiter. A program that reads the index and
writes some other file is blocked too: use the Write tool for a topic file. Reads are allowed. Still not covered:

- a path hidden in a shell variable or command substitution, or built at run time inside a program
- a script file run by path (`python3 fix.py`), or a program piped to an interpreter
- an interpreter or a write call the program scan does not list, and sed's `w` command
- `rsync`, `ln -f`, and `git checkout` or `git restore` in the memory repository
- MCP filesystem tools

Anything the guard cannot parse is allowed: it enforces the workflow and is not a security boundary.

**Lessons at task or unit end.** The default dispatch brief and BATCH agent brief ask once for at most one
lesson. Apply the four-way test above; if none qualifies, record `Lesson: none` in the PR body rather than
inventing a note. For a qualifying lesson, draft the topic inside the task's worktree and pass
`--topic-file <worktree topic path>` to `orbit memory inbox-add`, along with the usual row flags. `--file`
names the destination topic basename. The command validates the draft and row before publishing the topic
and queuing its row under the inbox lock; refusals leave existing topics and the inbox untouched. It can
update an existing topic and still reports similarity warnings. Without `--topic-file`, the existing
topic-in-memory-folder flow above is unchanged. Publication refuses a symlink destination so a topic
cannot alias a curated index or inbox file.

**An edit to an indexed lesson is staged.** The swap approves index rows, so a body published under a row the
index already holds would replace the approved text before anyone reviewed it, for Claude Code's own loader,
SEEDLING's brief and any session the operator starts by hand. So when the live index links the topic (or an earlier
edit of it is already staged), `inbox-add --topic-file` writes the draft to a **staged copy**, `_staged/<file>` in
the memory folder, leaves the live topic byte-equal, queues the row, and commits the staged copy and the inbox by
name. A second edit before the swap replaces the staged copy. A topic the index does not link is published live at
once, as before: nothing reads it until its row is placed. `orbit memory lint` lists staged copies (`stagedFiles` in
`--json`) and counts them as neither orphans nor dangling links.

This mode lets a BATCH agent capture a lesson without directly editing or committing in the memory folder:
its only permitted memory write is through `inbox-add`, which commits the topic and the row. When it warns that the
commit failed, the agent copies the warning under `Lesson` in the PR body instead of committing. List the captured topic name under `Lesson` in the
PR body. A refused capture is `Lesson: none` with the reason, never a retry that bypasses the gate. BATCH
also records `unit-end.lesson` as the name or `none`; an absent field means unknown.

**Consolidation.** Monthly, or once the SessionStart lint line (the plugin's `memory-index-lint` hook) reports 25
inbox rows pending, run `/memory-consolidate` (Ops → MEMORY → consolidate). It drains the inbox into a proposed
index (`MEMORY.proposed.md`, an archive list, a summary and a disposition list) and never touches the live files.
For every inbox row with a staged copy it reads the staged body with its row, since placing the row installs that
body. The **disposition list**, `MEMORY.proposed.dispositions.json`, is machine-readable: every inbox row once, its
disposition (`placed`, `archived` or `dropped`), and, for a row with a staged copy, the sha256 of the staged body the
proposal read. Consolidate is
only a proposal, so it stays free at any time, including during live work.

**Priority is for retention under the loader cap, not landing speed.** `--priority high` gives a lesson
precedence over normal and low rows when consolidation selects what fits within 20 KiB / 180 lines.
Selection uses priority before section order; low rows move to the archive list first when the cap binds,
then normal, then high if necessary. Retained rows keep the usual section groups, ordered high, normal,
low within each section. A trailing `<!-- priority: high -->` or `<!-- priority: low -->` records the signal;
untagged rows, including legacy rows and orphan additions, mean normal. The comment is separate from the
80-character hook but counts toward the 120-byte row limit and the index cap, and is kept in the proposed
index for future consolidation. An upsert replaces that topic's priority; omitting the flag resets it to
normal. This does not change the monthly/25-pending-row trigger. Landing is still the operator's swap at
a quiet point. If the next agent must receive a lesson at once, apply the four-way test: make it a guard,
test, doc, skill or brief as appropriate; never rely on a memory row for immediate delivery.

**The swap is the operator's alone**: from a terminal, by hand from the summary's commands, or Ops → MEMORY → swap
(`orbit memory swap`), which checks the inbox has not changed since the proposal, lints the proposal strictly and
reads a typed confirmation from the terminal, so no agent can run it. The swap waits for a **quiet point**:
no live program lane, chain run or dispatched agent in the project. It names live work and refuses ordinary
`swap` confirmation; the operator may type the exact override `swap live` to proceed knowingly. This keeps
agents in the same run loading the same memory and preserves a design-map study's exposure control. At a
quiet point, the existing typed `swap` confirmation is unchanged. Liveness is checked again before files move.

**The swap's hash check.** `orbit memory swap` parses the disposition list strictly and, with the inbox hash, rechecks
every staged body's sha256 under the inbox lock it already holds. It refuses with nothing changed when a staged body
has no disposition or no hash, a hash differs from the bytes in `_staged/`, an inbox row has no entry, or a placed row
is not linked by the proposed index; a store with nothing staged needs no list and swaps exactly as before. Then,
inside its usual steps: every live body a placed staged body replaces is copied to `_archive/<topic>.<date>.topic.md`
first, the staged body of an archived or dropped row moves to `_archive/<topic>.<date>.staged.md` (the live body
stays), each placed staged body is installed over its live file, and the commit names those paths with the six it
always names. A failure after the first body moves exits 3 and names every topic file moved; a replaced body is
restored by copying its `_archive/` copy back, as the old index is. The summary's hand-run commands move the same
files in the same order.

**Not covered.** Staging covers edits made through `inbox-add --topic-file`. A direct write into a live topic file
in the memory folder (the Write tool, the residual bypasses the guard's header lists) still changes an approved body
at once. A direct write into `_staged/` after the proposal read it changes the hash, so the swap refuses.

**The index rules**: sections in the order Feedback, Procedural, Reference, Episodic, Project; one row per topic
file, `- [name](file.md) - <hook>` with the optional priority comment above; a hook says when to open the file,
with no dates, PR numbers, SHAs or status words; no row over 120 bytes including metadata; every link resolves;
at most 20 KiB and 180 lines. `orbit memory lint` reports
against them (`--strict` fails on a breach).

Ops → MEMORY browses Loaded, Inbox, Attention and Archive, plus Proposal while one waits. The cap band shows
what sessions can load; Inbox rows and topic previews show priority. Tab changes lens, enter reads a topic,
and c / r / s consolidate, review and swap.
Attention reports staleness after `memory.staleMonths` (default six) from the memory repo’s committed history;
untracked or locally edited topics are not tagged stale. See [the MEMORY browser](OPS-MENU.md#memory-browse-the-loaded-index-inbox-and-attention).
