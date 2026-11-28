---
id: RS-MUXMYWHKJUSG
title: Research Codex plugin packaging for Voyager and what it shares with the Claude plugin
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-07
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/voyager/research/codex-packaging.md exists with these sections: "## Questions" (the six below, verbatim);
      "## Findings" (one subsection per question, each claim marked verified, with the primary source's URL or the
      installed command's output and the date and Codex version read, or inferred); "## Shared layout" (a proposed
      directory tree for the voyager repository that names, for every file, whether it is shared by both hosts,
      Claude-only or Codex-only, and the smallest split if one directory cannot serve both); "## Limitations" (what
      Codex has no equivalent for and the fallback the design keeps); and "## Changes to the design" (the exact
      paragraphs of docs/voyager/DESIGN.md it amends). Every Orbit and Voyager path it names exists on main or in
      docs/voyager/DESIGN.md's proposed tree.
    check: { command: "test -f docs/voyager/research/codex-packaging.md && for s in Questions Findings 'Shared layout' Limitations 'Changes to the design'; do grep -q \"^## $s\" docs/voyager/research/codex-packaging.md || exit 1; done", expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      The six questions are each answered in "## Findings" with at least one primary source: (1) what a Codex plugin
      bundles (skills, MCP connectors, assets; whether a command can ride on PATH as a Claude plugin's bin/ does);
      (2) its manifest and marketplace formats, and how a local checkout serves one, the pattern Orbit's
      .claude-plugin/marketplace.json uses for Claude; (3) whether one directory can be both a Claude plugin and a
      Codex plugin, and the smallest split when it cannot; (4) how a Codex skill reaches a bundled command or helper
      (PATH, an MCP connector, or neither); (5) the Codex equivalents of ${CLAUDE_PLUGIN_DATA} for state and of
      implicit versus explicit skill invocation for voyager:author; (6) what has no equivalent (AskUserQuestion,
      hooks, bin/) and the fallback. At least four distinct source URLs appear, from the vendor's own documentation
      or the installed CLI's output.
    check: { command: "test \"$(grep -o 'https\\?://[^ )>]*' docs/voyager/research/codex-packaging.md | sort -u | wc -l)\" -ge 4 && for n in 1 2 3 4 5 6; do grep -q \"^### $n\\.\" docs/voyager/research/codex-packaging.md || exit 1; done", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-accurate
    text: >-
      docs/voyager/DESIGN.md is amended in the same pull request: its Architecture section's Codex paragraph no
      longer says the Codex plugin format "was not read for this design" and instead states the packaging the
      research found, its Decisions row 17 names it, and its Delivery table makes F1 depend on this task's note and
      reshapes "voyager install codex" accordingly. tests/voyager-design.test.mjs still passes.
    check: { command: "! grep -q 'was not read for this design' docs/voyager/DESIGN.md && grep -q 'codex-packaging.md' docs/voyager/DESIGN.md && node --test tests/voyager-design.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included (the note names no person, project or home folder, and its links resolve).
    check: { command: npm test, expected_exit: 0 }
---

docs/voyager/DESIGN.md (PR #83, renamed in #84) designs Voyager, the document-authoring and review plugin, as a
Claude Code plugin (manifest, one skill, a `bin/` on PATH, `${CLAUDE_PLUGIN_DATA}` for state) and, for Codex, a
skill symlinked into `~/.agents/skills` by `voyager install codex`. Its Architecture section states a limitation:
"Codex's own plugin packaging (`codex plugin add` from a marketplace) was not read for this design". Codex CLI
0.160.0 has `codex plugin add|list|marketplace|remove`, so a real Codex plugin may be possible, and the answer
shapes the repository layout that Delivery item F1 (the scaffold) fixes: which files are one shared source (the
skill, the templates, the contracts, the `voyager` command, the state dir) and which are per-host packaging.

This is a research note, written by Codex (the host whose packaging is in question), read-only against the Codex
documentation and the installed CLI. It designs nothing beyond the shared layout and amends the design's Codex
paragraphs; it installs no plugin and changes no global configuration. Dispatch it to Codex from BACKLOG (d on the
row, Codex). The design's other operator decisions (20 to 22) are unchanged by it.
