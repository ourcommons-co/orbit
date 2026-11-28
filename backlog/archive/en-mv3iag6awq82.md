---
id: EN-MV3IAG6AWQ82
title: Render Markdown low-fi in every Ops text view through one module
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: [EN-MV3IAFFWEXJ0]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "ops/markdown_view.mjs exports `renderMarkdown(text, { width })`: headings bold in the accent role with a blank line above, `**bold**`/`*em*`/`` `code` `` styled with the style module's roles, links as their text with the URL dim after them, list items and numbered items kept and wrapped under their marker, fenced code dim and never re-wrapped, tables left as they are, horizontal rules as a dim line, YAML front matter dropped; hard wraps undone and the result wrapped to width, as ops/backlog_view.mjs's paragraphs()/layout() do today. Under NO_COLOR the output is the plain wrapped text. tests/ops-markdown.test.mjs covers each rule over fixture text and the width edge cases (a word longer than the width, width under 20)."
    check:
      command: "node --test tests/ops-markdown.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "ops/backlog_view.mjs's full view renders a task's summary through renderMarkdown and tests/ops-backlog.test.mjs passes with its assertions unchanged; the memory review view (ops/ops_menu.zsh _ops_memory_review) renders MEMORY.proposed.summary.md through `node ops/markdown_view.mjs <file> --width N` instead of cat; the brainstorm picker's recent ideas excerpt and NOT LANDED's task preview use it too. Each view's zsh only pipes; what is shown is the module's output."
    check:
      command: "node --test tests/ops-backlog.test.mjs tests/ops-ui.test.mjs tests/ops-markdown.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md says which views render Markdown and what the rendering does and does not do (no images, no tables), and its \"Behaviour the tests pin\" list names tests/ops-markdown.test.mjs; docs/STYLE.md's Layout section names the Markdown roles."
    check:
      command: "grep -q 'ops-markdown' docs/OPS-MENU.md && grep -qi 'markdown' docs/STYLE.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-features-0-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, reason: "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)", pr: 679, cost_usd: 8.74, cycle_minutes: 41, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Only task files get any Markdown treatment, and only the paragraph and list shapes: ops/backlog_view.mjs:472-500
undoes hard wraps and recognises list items and fences. Every other Markdown the Ops menu shows, the memory
proposal (ops/ops_menu.zsh:758-767), idea notes and stranded task files, is `cat` or a grep excerpt, so headings,
emphasis and links read as their source. The brainstorm asked for a low-fi viewer inside Orbit; the smallest shape
is one renderer the existing views share, built on the style module (EN-MV3IAFFWEXJ0) so it uses the same roles as
everything else. NF-MV3IAG1W4DDN's `o` key is the companion route for when the operator wants a real viewer.

Surfaces: ops/markdown_view.mjs (new), ops/backlog_view.mjs, ops/ops_menu.zsh, ops/backlog.zsh, docs/OPS-MENU.md,
docs/STYLE.md, tests/ops-markdown.test.mjs (new).

Agent decision (2026-10-11, yolo): a renderer of Orbit's own, not glow, bat or a Markdown library. Why: Orbit's
install already carries no pager or viewer, a new dependency per machine for a read-only pane is more than the
pane is worth, and the backlog view already has half of it. Alternatives: glow (rejected: a brew dependency and
its own theme), marked-terminal or similar npm packages (rejected: package.json has one dependency, yaml, and the
plugin and views are kept dependency-light), a browser preview (rejected: the 2026-10-10 brainstorm kept Ops in
the terminal).

Source: the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised", thread 2.

Agent decision (2026-10-12, yolo): route undone, back to owner agent. Why: the route only mirrored EN-MV3IAFFWEXJ0's
premise question, and that question is withdrawn (its two source pins were outside the files the no-edit rules name);
the style module landed, so this task's dependency is met. Alternatives: leave it for the operator (rejected: nothing
left to decide).

Agent decision (2026-10-24, yolo): markers that carry structure stay visible (a heading's # marks, a code span's backticks, fence lines, list markers); bold, em and link syntax give way to their roles. Why: AC2 keeps tests/ops-backlog.test.mjs unchanged, and it compares the full view's summary words with the source's, `show` included; under NO_COLOR a heading still reads as one. Alternatives: strip every marker (rejected: breaks those unchanged assertions and flattens headings under NO_COLOR); keep every marker (rejected: ** and * are noise once styled).
Agent decision (2026-10-24, yolo): *em* takes the info role. Why: the style module has no italic role and callers write no escapes of their own. Alternatives: italic SGR 3 (rejected: not a style-module role); dim (rejected: dim reads as secondary, the opposite of emphasis).
Agent decision (2026-10-24, yolo): a code or table line wider than the pane is split at the width column, never cut or word-wrapped. Why: the BACKLOG view keeps every line within its width, and a cut would hide the tail of the MEMORY review's swap commands. Alternatives: cut with an ellipsis (rejected: loses command text); leave it wide (rejected: fzf re-wraps it).
Agent decision (2026-10-24, yolo): the text layout (textCols, cut, wrap) moves into ops/markdown_view.mjs and backlog_view.mjs re-exports it. Why: one measurer for every view, and no import cycle. Alternatives: import it from backlog_view.mjs (rejected: a cycle, as backlog_view.mjs imports the renderer); a second copy (rejected: two measurers drift).
Agent decision (2026-10-24, yolo): NOT LANDED keeps its seven-line tip preview: the row's line, then the task file rendered. Why: the smallest change to a view docs/OPS-MENU.md describes as a bar; a task only on a branch has no file, so its line stays. Alternatives: a side preview (rejected: changes the view's layout); the file alone (rejected: shows nothing for a branch-only task).
Agent decision (2026-10-24, yolo): the Recent ideas excerpts come from one `markdown_view.mjs --excerpt Verdict` call for all six notes. Why: the menu preview redraws often. Alternatives: one node process per note (rejected: six starts per draw); keep the grep (rejected: AC2 names the module).
