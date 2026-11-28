---
description: Monthly memory consolidation (the Orbit plugin). Drains MEMORY.inbox.md into a proposed index; writes proposal files only; never edits MEMORY.md, the inbox or topic files in place.
---

The user invoked `/memory-consolidate`. Produce a NEW proposed memory index for the operator to review. Never modify `MEMORY.md`, `MEMORY.inbox.md`, any topic file, or the live `_archive/` contents in place; the only outputs are the four proposal artefacts named in step 5. (The `memory-index-guard` PreToolUse hook blocks direct writes to the index and the inbox anyway; do not try to work around it.)

Memory dir: the folder `orbit memory dir` prints, `~/.claude/projects/<slug>/memory/` where the slug is the main checkout's path with every character that is not a letter or digit replaced by `-` (its own git repository; commit the proposal files there when done). Run `orbit memory init` before step 1: it makes the folder its own git repository if it is not one yet, committing the files already there by name (never `-A`), and leaves an existing repository alone.

Run this monthly, or as soon as the SessionStart lint line reports 25 or more inbox rows pending (`memory-index-lint ...; inbox N rows pending`). 25 pending rows is still strict-valid; 26 fails `--strict`.

1. **Baseline.** Run `orbit memory lint` and record bytes, lines, rows, dropped rows, closed-marker rows, dangling links, orphans, staged bodies, and `inbox N rows pending`.
2. **Snapshot and validate the inbox first.** Record the inbox hash with `cat MEMORY.inbox.md 2>/dev/null | shasum -a 256 | cut -d' ' -f1` (a missing or zero-byte inbox hashes as the empty input and contributes no rows) and copy the inbox to a temp path for reference. Then run `orbit memory lint --json`: it validates the LIVE inbox (the file the hash was taken from) with the shared validator, and `inboxErrors` must be `[]`. If the inbox is invalid (malformed row, dangling link, forbidden marker, duplicate), STOP: print the diagnostics and write none of the proposal artefacts. A human fixes the inbox (or the topic file it points at) before consolidation runs. The same JSON lists `stagedFiles`: the staged bodies in `_staged/` (below). If one names a file no inbox row names, STOP the same way: the swap refuses a staged body with no disposition.
3. **Read.** Read `MEMORY.md` and the front-matter (`name`, `description`, `metadata.type`) of every topic file. Read in full only the files touched in the last 30 days: `git -C <memory dir> log --since=30.days --name-only --format= | sort -u`, plus every file named by an inbox row.

   **Read the staged body of every inbox row that has one.** `orbit memory inbox-add --topic-file` stages an edit to a topic the live index already links as `_staged/<file>` and leaves the live `<file>` as the operator approved it; nothing loads the staged copy. For each inbox row whose file has a staged copy, read `_staged/<file>` in full with its row, beside the live body: placing that row installs the staged body, not the live one, so the disposition is a judgement on the staged text. Record its sha256 with `shasum -a 256 < _staged/<file> | cut -d' ' -f1` as you read it; the swap installs only those bytes. Say in the summary what each staged edit changes.
4. **Disposition every inbox row, exactly once.** Each valid inbox row gets one of: **placed** in its named section of the proposed index; **archived** (its subject is finished project state, or it exceeds the retention cap; the row goes to `_archive/ARCHIVE.proposed.md`); **dropped** as a duplicate of a rule the repository already states (CLAUDE.md, AGENTS.md, a gotchas list; the topic file stays). Record the disposition and a one-line reason per row in the summary. No inbox row may be silently omitted. For a row with a staged body, **placed** installs the staged body over the live one (the live body is kept under `_archive/`); **archived** and **dropped** leave the live body as it is and move the staged body under `_archive/`.
5. **Write exactly four artefacts** (and nothing else): `MEMORY.proposed.md`, `_archive/ARCHIVE.proposed.md` (may be empty apart from a heading), `MEMORY.proposed.summary.md`, and the disposition list `MEMORY.proposed.dispositions.json`. The proposed index follows the index rules (docs/MEMORY.md in Orbit): sections in the order Feedback, Procedural, Reference, Episodic, Project (last); one row per topic file, `- [name](file.md) - <hook <= 80 chars>` with an optional trailing `<!-- priority: high -->` or `<!-- priority: low -->`; hooks say when to open the file, with no dates, PR numbers, SHAs or status words; no row over 120 UTF-8 bytes including priority metadata; every link resolves; total <= 20 KiB and <= 180 lines. Existing index rows whose subject the repository already states as a rule are dropped (file stays); rows for finished project state move to the archive list.

   **The disposition list** (`MEMORY.proposed.dispositions.json`) is machine-readable, and `orbit memory swap` parses it strictly: a JSON object with exactly two keys, `inbox_sha256` (the step 2 snapshot) and `rows`, one entry per inbox row, each exactly once, with exactly the keys `file`, `disposition` (`placed`, `archived` or `dropped`) and, only for a row that has a staged body, `staged_sha256` (the hash recorded in step 3). Write it even when nothing is staged:

   ```json
   {
     "inbox_sha256": "<snapshot sha256>",
     "rows": [
       { "file": "<staged topic.md>", "disposition": "placed", "staged_sha256": "<sha256 of _staged/<staged topic.md>>" },
       { "file": "<topic.md>", "disposition": "archived" }
     ]
   }
   ```
   A row placed here must be linked by `MEMORY.proposed.md`. The swap refuses, with nothing changed, a staged body with no entry or no hash, a hash that differs from the bytes in `_staged/`, and an inbox row with no entry.

   **Retention: priority before section order.** Read priority from each row's trailing comment; untagged rows are normal, including existing index rows and orphan additions. An inbox row replaces the existing row for the same file, including its priority. After rule duplicates and finished project state are removed, select candidates globally in priority order high, normal, low, then section order Feedback, Procedural, Reference, Episodic, Project, keeping source order for ties. Budget headings, blank lines and metadata as well as rows against both caps. When the cap binds, low rows are the first moved to the archive list; normal rows go next, then high rows if necessary. Record capacity as the reason, keeping the topic files. Render the retained set in the canonical section groups, with a high row before a normal row in the same section (then low). Preserve each retained row's priority comment in the proposed index so future consolidation keeps the signal; normal may remain untagged. This is retention under the loader cap, not landing speed: the monthly/25-row trigger and the operator's swap at a quiet point stay unchanged.
6. **Summary file** (`MEMORY.proposed.summary.md`) must contain: before/after numbers; the inbox snapshot SHA-256 and row count; rows added (from the inbox and from orphans); rows rewritten; rows moved to the archive list; rows dropped as duplicates (each with the rule line it duplicates); the per-row inbox dispositions from step 4, with each staged body's sha256 and what its edit changes; and the **swap commands**, written out but NOT run, with the memory dir as an absolute path, as one subshell so a changed inbox or staged body aborts before any live file moves and a failure never closes the operator's terminal. The lines marked `# each ...` are templates: write one line per staged body they name, with its file and its sha256 (the date is the same `<YYYY-MM-DD>`; `<topic>` is the file name without `.md`), and none when nothing is staged:

   ```bash
   (
     set -e
     cd '<memory dir>'
     test "$(cat MEMORY.inbox.md 2>/dev/null | shasum -a 256 | cut -d' ' -f1)" = "<snapshot sha256>" || { echo "inbox changed since the proposal; re-run /memory-consolidate"; exit 1; }
     test "$(shasum -a 256 < _staged/<topic>.md | cut -d' ' -f1)" = "<staged sha256>" || { echo "staged body changed since the proposal; re-run /memory-consolidate"; exit 1; }   # each staged body
     cp MEMORY.md _archive/MEMORY.<YYYY-MM-DD>.md
     cp <topic>.md _archive/<topic>.<YYYY-MM-DD>.topic.md   # each placed staged body whose live file exists
     cp MEMORY.inbox.md _archive/MEMORY.inbox.<YYYY-MM-DD>.drained.md 2>/dev/null || : > _archive/MEMORY.inbox.<YYYY-MM-DD>.drained.md
     mv _staged/<topic>.md _archive/<topic>.<YYYY-MM-DD>.staged.md   # each archived or dropped staged body
     mv _staged/<topic>.md <topic>.md   # each placed staged body
     mv MEMORY.proposed.md MEMORY.md
     mv _archive/ARCHIVE.proposed.md _archive/ARCHIVE.<YYYY-MM-DD>.md
     : > MEMORY.inbox.md
     git add MEMORY.md MEMORY.inbox.md MEMORY.proposed.summary.md _archive/MEMORY.<YYYY-MM-DD>.md _archive/MEMORY.inbox.<YYYY-MM-DD>.drained.md _archive/ARCHIVE.<YYYY-MM-DD>.md
     git add <topic>.md _staged/<topic>.md _archive/<topic>.<YYYY-MM-DD>.topic.md   # each placed staged body (no _archive/ path when no live file was replaced)
     git add _staged/<topic>.md _archive/<topic>.<YYYY-MM-DD>.staged.md   # each archived or dropped staged body
     git commit -m "memory-consolidate: swap in <YYYY-MM-DD> proposal"
   )
   ```
   The old index, the drained inbox and every live body a staged one replaces are preserved under `_archive/` so the swap is recoverable; the drained inbox is the canonical zero-byte empty file. Name every path in `git add`; never `-A` (stray `.tmp` or lock files must not be committed). These lines are `orbit memory swap`'s steps, in its order (`SWAP_STEPS` in the plugin's memory-swap.mjs): check-inbox-hash (the inbox and each staged hash), archive-index (the index and each replaced live body), archive-drained-inbox (the inbox and each unplaced staged body), install-proposal (each placed staged body, then the index), install-archive-list, empty-inbox, git-add, git-commit. A change to one changes the other.
7. **Verify** with `orbit memory lint --file <memory dir>/MEMORY.proposed.md --strict --index-only` (must exit 0: 0 dropped, 0 closed-marker, 0 dangling; and it must be <= 20 KiB / 180 lines). `--index-only` is required here because the live inbox is legitimately over its limit at drain time and must not fail the check on the proposal. Paste the line into the summary. Do not report success otherwise.
8. **Commit** the four proposal files in the memory repo (`git add` them by name, never `-A`). Report the four file paths, the lint line, the inbox SHA-256 and each staged body's sha256, and stop. **The operator runs the swap from a terminal after review; that step is never automated and never performed through a tool call.**

The swap is the operator's alone: they run the commands above by hand, or Ops MEMORY's swap, which runs the reviewed `orbit memory swap` (the plugin's memory-swap.mjs: it takes only the snapshot SHA-256 and the date from the summary, never its command text, parses the disposition list strictly, checks the inbox snapshot and every staged body's sha256 (again under the inbox lock), the strict lint and the archive targets, installs a staged body only for a placed row whose hash matches, and reads their typed confirmation from the terminal). Never by an agent or a tool call: the script refuses with no terminal, as in an agent's Bash tool.
