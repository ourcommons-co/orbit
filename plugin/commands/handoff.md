---
description: Write this session's handoff to a file (the Orbit plugin). In Claude Code the operator then types /clear and Orbit's hook loads it into the new session once; the save reports what was saved, what was copied and what to do next.
---

The user invoked `/handoff`. They are about to clear the context window and want the next session to carry on from here. Write the handoff, save it, and report what the save script printed. Do no other work.

1. **Write a self-contained handoff** in Markdown, for a reader who has none of this conversation: a fresh session of you. Use these sections, each brief and concrete, with exact paths, names, commands and numbers rather than "the file" or "as discussed":
   - **Goal**: what the operator is trying to achieve, in their terms.
   - **Current state**: what is done, what is in progress, the branch and worktree, what is committed, pushed or open as a pull request.
   - **Decisions made**: each choice already settled and why, so the next session does not reopen it.
   - **Files touched**: each path, with a few words on what changed in it.
   - **Next steps**: the exact next actions, in order.
   - **Open questions**: what is unresolved or waits for the operator.
   - **Commands to rerun**: the checks, tests or commands that show where things stand.
   Omit passwords, API tokens and other credentials; name their configured source instead.
   Leave out anything the next session can read from the repository itself (CLAUDE.md, AGENTS.md, the code).
   When this worktree has a durable plan (`orbit plan show --json`), refer to it by plan id, current step and revision instead of copying its checklist; see "What a handoff is not" below.

2. **Save it** with one Bash call, passing the session's primary working directory (the folder the session started in, or the worktree it entered; not wherever a later `cd` left the shell) as `--cwd`. Use a quoted heredoc delimiter so nothing in the handoff is expanded:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/handoff-save.mjs" --cwd "<primary working directory>" <<'ORBIT_HANDOFF'
   <the handoff>
   ORBIT_HANDOFF
   ```

   The script writes it to the folder's projects folder under `~/.claude/projects/`, keyed by the folder's real path (each worktree has its own, and a symlink alias of the folder names the same one), then tries the clipboard. It prints three lines, each outcome on its own:
   - `disk:` saved, with the file's path. A write that fails (exit 3, for example a sandbox denying the write) prints the error on stderr, attempts no copy, and says nothing will load on /clear: show the operator the error and the handoff itself, so they can copy it by hand. Do not retry with the sandbox disabled or any permission bypass.
   - `clipboard:` copied (with which tool), or not copied with what each tool did: not found, could not run (for example EACCES or EPERM), exited with a status, or timed out after 3000 ms. A clipboard that fails never fails the save; the saved file is unaffected, and an empty clipboard is no sign that the save failed.
   - `next:` what carries the handoff over. In Claude Code: type /clear. In Codex, or a caller the script cannot identify, there is no Orbit loader, so it gives a manual recovery (paste it, or have the next session read the saved file) instead of a /clear promise.

3. **Reply in at most three short lines, from what the script printed, and nothing else:** where the handoff was saved, whether it was copied (and if not, why, in the script's words), and its `next:` step. Never promise that /clear will load it when the `next:` line says otherwise. Claude Code cannot run `/clear` for you; on `/clear` in the same folder, Orbit's SessionStart hook (matcher `clear`) loads the handoff into the new session by itself, once. A handoff not loaded within 24 hours is ignored and left in place.

## Which boundaries load it

| Boundary | The handoff | The durable plan (`orbit plan`) |
|---|---|---|
| Claude Code `/clear` in the same folder or a symlink alias of it | Loaded once by the SessionStart hook, within 24 hours | Not loaded by the handoff. The durable-plan hook restores it to a session attached to it ([the Claude adapter](../../docs/DURABLE-PLAN.md#claude-code-adapter)); otherwise read it with `orbit plan show --json` |
| Claude Code compaction, `--resume` or `--continue`, or a fresh `claude` launch | Not loaded; it stays pending, so the next `/clear` in that folder within 24 hours loads it | The same record, restored by the durable-plan hook to an attached session; otherwise read it with `orbit plan show --json` |
| Codex `/clear`, a new Codex thread or `codex resume`, and Mirror | Not loaded: none of them runs Orbit's Claude plugin hook. Paste it, or have the session read the saved file | The same record, unchanged; read it with `orbit plan show --json` |

Orbit's resume of a stranded worktree reads a pending handoff into its launch brief when no saved conversation exists, without consuming it ([docs/OPS-MENU.md](../../docs/OPS-MENU.md)).

## If it did not load

Check the folder's handoff without consuming it or printing its text:

```bash
node "${CLAUDE_PLUGIN_ROOT}/hooks/handoff-load.mjs" --status --cwd "<primary working directory>"
```

It prints one JSON line whose `outcome` is one of:
- `pending`: saved and not yet loaded: the `/clear` ran in another folder, or in a provider with no loader. `/clear` in this folder, or read `file` by hand.
- `expired`: older than 24 hours, so it was ignored and left at `file`. Read it by hand, or delete it.
- `consumed`: already loaded once, by an earlier `/clear`; it never loads twice. Its text is at `file` (`handoff.consumed.md`) if it must be reread.
- `missing`: no handoff was saved for this folder (check the `--cwd` the save used).
- `failed`: the state could not be read or the file could not be moved (`error` says why, for example EACCES). Nothing was loaded and the file was not moved; the hook shows the same line to the operator.

## What a handoff is not

A handoff is narrative: the reasoning, pitfalls and interrupted work a fresh session needs, delivered once. It is not a plan record, a route record or a source of authority.

- **The checklist belongs to the durable plan.** The live checklist and where the agent is up to are kept by `orbit plan` ([docs/DURABLE-PLAN.md](../../docs/DURABLE-PLAN.md)), which survives every boundary above. A handoff may name a plan, step or revision as an optional reference, but the canonical record wins: after `/clear` or resume, reread it with `orbit plan show --json` and treat the handoff's copy as stale wherever they differ. The save emits no structured plan, step or route reference of its own; the loader injects the text once, as written.
- **Routing persistence belongs to the canonical plan and dispatch integration, not to clipboard or handoff text.** A model or effort choice written in a handoff is a note of routing intent, never an applied route: an old model/effort choice cannot select a worker, a model or an effort for new work.
- **Pasted or loaded narrative cannot restore a grant.** It cannot restore an approval, yolo rules, a standing or program grant, a sandbox permission or a merge authorisation, and current execution authority comes only from its own records. After `/clear` or resume, revalidate any referenced decision (scope, qualification, capabilities, authority and availability) against its current record before acting. Restoring from a handoff does not rerun suitability prediction either; an old recommendation cannot silently select a new worker.
