---
id: NF-MV3IAG1W4DDN
title: "Open the file behind an Ops row in the system's Markdown viewer with o"
type: NF
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "A pure function in ops/open_file.mjs decides how a path opens: the command is `open` on darwin and `xdg-open` elsewhere, ORBIT_OPENER overrides it (tests, and an operator who wants a fixed viewer), the path must be a regular file under the main checkout, a worktree under $ORBIT_WT, the ideas folder or the memory folder (anything else is refused with a reason, as path-safety.test.mjs's rules do), and nothing is executed in the test: tests/ops-open-file.test.mjs asserts the chosen command, the refusals, and that `node ops/open_file.mjs <path>` with ORBIT_OPENER pointing at a stub runs it with the path."
    check:
      command: "node --test tests/ops-open-file.test.mjs tests/path-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "`o` opens the file behind the row in these views and the key help says so: BACKLOG's task full view (the task file), NOT LANDED (the selected task file), MEMORY → review (MEMORY.proposed.summary.md), and the brainstorm picker's recent ideas (the idea note). The view stays open afterwards. Where the row has no file the bar says so."
    check:
      command: "node --test tests/ops-backlog.test.mjs tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md lists `o` in each of those views' key tables, says it uses the viewer the system assigns to .md files (System Settings on macOS, the xdg default elsewhere) and that ORBIT_OPENER overrides it, and its \"Behaviour the tests pin\" list names tests/ops-open-file.test.mjs."
    check:
      command: "grep -q 'ORBIT_OPENER' docs/OPS-MENU.md && grep -q 'ops-open-file' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-ops-surfaces-0-3, unit: 5, model: gpt-6.1-sol, pr: 215, cycle_minutes: 65, ci_attempts: 1, first_pass: true }
---

No Ops view opens a file outside the terminal: there is no `open`, `xdg-open`, $EDITOR or pager call in bin, lib,
ops, zsh or plugin. The operator reads task files through the full view (ops/backlog.zsh:73-82), and ideas, memory
proposals and stranded task files through `cat` and grep excerpts in ops/ops_menu.zsh:107-110,191,758-767. The
brainstorm asked for the simplest route first: one key that hands the file to whatever Markdown viewer the operator's
system already prefers. EN-MV3IAG6AWQ82 is the in-terminal alternative; both stand.

Surfaces: ops/open_file.mjs (new), ops/backlog.zsh (_backlog_open), ops/ops_menu.zsh (NOT LANDED, memory review,
recent ideas), ops/fzf_style.sh key help, docs/OPS-MENU.md, tests/ops-open-file.test.mjs (new).

Agent decision (2026-10-11, yolo): the system default opener with one env override, no Orbit config key. Why:
the system already holds the operator's choice of viewer; a config key would be a second place to say it.
Alternatives: a `viewer` key in .orbit/config.json (rejected: per-project is the wrong scope for a personal
preference), $EDITOR (rejected: an editor is not a viewer, and Ops views are read-only by design).

Source: the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised", thread 2.
