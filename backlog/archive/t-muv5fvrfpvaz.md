---
id: T-MUV5FVRFPVAZ
title: "Add /handoff: carry a session's handoff across /clear without copy and paste"
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: "plugin/commands/handoff.md defines /handoff: the agent writes a self-contained handoff (goal, current state, decisions made, files touched, exact next steps, open questions, the commands or checks to rerun) and saves it with plugin/scripts/handoff-save.mjs, then tells the operator to type /clear and nothing else"
    check:
      command: test -f plugin/commands/handoff.md && grep -q handoff-save plugin/commands/handoff.md && grep -q /clear plugin/commands/handoff.md
      expected_exit: 0
  - id: AC2
    text: "plugin/scripts/handoff-save.mjs reads the handoff on stdin and writes it to <claude home>/projects/<slug of the session's working directory>/handoff.md (CLAUDE_CONFIG_DIR honoured, slug from plugin/lib/claude-paths.mjs projectSlug, so each worktree has its own); it also copies it to the clipboard when pbcopy, wl-copy or xclip exists, and a missing or failing clipboard never fails the save"
    check:
      command: node --test tests/handoff.test.mjs
      expected_exit: 0
  - id: AC3
    text: "plugin/hooks/handoff-load.mjs is a SessionStart hook registered in plugin/hooks/hooks.json with matcher clear, acting in every session (not only adopted repositories): when the payload's cwd has a pending handoff.md under 24 hours old it injects it as the new session's context, prefixed with a line saying it is a handoff from the previous session, and renames it to handoff.consumed.md so it loads once; an older one is ignored and left alone; it never blocks and always exits 0, even on a malformed payload"
    check:
      command: node --test tests/handoff.test.mjs && node -e "const h=require('./plugin/hooks/hooks.json').hooks.SessionStart;process.exit(h.some(e=>e.matcher==='clear'&&e.hooks.some(x=>x.command.includes('handoff-load')))?0:1)"
      expected_exit: 0
  - id: AC4
    text: "tests/handoff.test.mjs covers, against a temporary CLAUDE_CONFIG_DIR: save then load round trip; load consumes once (a second /clear injects nothing); a handoff saved in one worktree is not loaded in another; a stale handoff is ignored; no clipboard tool on PATH still saves; a malformed hook payload exits 0 with no output"
    check:
      command: node --test tests/handoff.test.mjs
      expected_exit: 0
  - id: AC5
    text: "plugin/.claude-plugin/plugin.json's description names /handoff, and README.md says how to use it (/handoff, then /clear) in a few lines"
    check:
      command: grep -q /handoff plugin/.claude-plugin/plugin.json && grep -q /handoff README.md
      expected_exit: 0
  - id: AC6
    text: "The whole suite passes, including tests/scan.test.mjs (no machine paths or names in the new files)"
    check:
      command: npm test
      expected_exit: 0
---

When the conversation moves to a new topic, the operator refreshes the context window by hand: asks the agent for a
handoff, copies it into a notes app, types /clear, then pastes it back into the new session. Make that two commands
and no pasting: `/handoff` makes the agent write the handoff to a file (and the clipboard, as a backup), and when the
operator types `/clear` a SessionStart hook on the `clear` source loads it into the fresh session by itself.

Claude Code cannot run /clear on the agent's behalf, so the operator still types it; everything else is automatic.
It works in every session on the machine, like the session log and the installed-copy guard, not only in
repositories that adopted Orbit. The handoff is keyed by the session's working directory (two worktrees never pick up
each other's), consumed once, and ignored after 24 hours so a forgotten one never surprises a later session.
