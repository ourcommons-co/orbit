---
id: EN-MV934L4P5YYA
title: "Program status view: word-wrapped layout at the preview width, spacing between stages, lanes and units, and each unit's dependency edges"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: agent, program: 2026-10-15-1, run: 2026-10-15-1-survive-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "`renderProgramStatus` (ops/program_watch.mjs) wraps every text line itself at `width` (the preview's `FZF_PREVIEW_COLUMNS`, which the bars already use) on word boundaries, with a hanging indent that keeps a continuation under the text it continues (the title, the `Outcome:` paragraphs, the stage headings, the unit titles, the decision lines): no line is wider than `width` by `visibleWidth` (ops/clean_view.mjs) and no word is split. `_wt_program_status` (ops/agents.zsh) opens its preview window without fzf's `wrap` for this view (an ops_fzf size or flag in ops/fzf_style.sh that drops `wrap`), so fzf adds no `↳` continuation. Named test 'program status wraps its text at the preview width on word boundaries' in tests/ops-program-watch.test.mjs: the program fixture with a long title and outcome rendered at 60 and 100 columns; every line fits, no line starts or ends inside a word, continuation lines are indented under their first line; it fails on the parent commit."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "Structure and spacing: one blank line before the summary block and before every `Stage` heading; the stage heading carries its state and `n/m units closed`; the lane line and its unit rows sit two columns deeper; a unit row is `<mark> <n> <unit id>` with the task id and title beside it when they fit in `width` and on the next line, indented under the unit id, when they do not; the PR state is the row's last token (`PR #354 merged 9882802` or `PR #354 open`), never run into the title. Named test 'program status separates stages and aligns unit rows' in tests/ops-program-watch.test.mjs over the program fixture, ANSI stripped; it fails on the parent commit."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: "Dependency edges: under each unit, for every task of the unit that `depends_on` a task of another unit of the program, a line `← after unit <n> (<task id>)` for the same stage or `← after stage <stage> unit <n> (<task id>)` for an earlier stage, and for a dependency on a task outside the program `← after <task id> (outside the program)`; a unit with no edges shows none. The status query (`programStatus`, chain/program.mjs, beside `task_titles` at :332) exposes `task_depends` from the backlog records it already reads, so the view stays pure over the status. Named test 'program status shows each unit's dependency edges' in tests/ops-program-watch.test.mjs over a fixture where unit 2's task depends on unit 1's and a stage-2 unit's task on a stage-1 task, plus one outside task; a program with no edges shows no arrow."
    check:
      command: node --test tests/ops-program-watch.test.mjs tests/program.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's Program status paragraph (PROGRAMS: plan and track work) describes the wrapped layout at the preview width, the spacing, the unit row shape and the dependency arrows, and its 'Behaviour the tests pin' list names the three new tests."
    check:
      command: grep -q 'after unit' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included.
    check:
      command: npm test
      expected_exit: 0
---

Found by program 2026-10-15-1's planning session on 2026-10-15 from the operator's screenshot of Ops → PROGRAMS →
Program status for that program, under program mint slot 2. The operator: "the program UI is absolutely awful",
"the new-lines are all busted so that each sentence starts with the second character", "there is also no visual
spacing or dependency mapping or anything", and "I am also cautious to introduce simultaneous unit execution until
the layout at least makes sense with 1 lane of units". The last point is the product consequence: `limits.lanes`
stays at 1 for Orbit's programs until this view reads well at one lane.

The code as it is. `renderProgramStatus` (ops/program_watch.mjs:120-166) takes `width` (the CLI passes
`FZF_PREVIEW_COLUMNS`, :246) but uses it for the two bars only; its doc comment says "text lines are left whole
for the preview window to wrap (ops_fzf's preview is `wrap`)". ops_fzf (ops/fzf_style.sh:85-91) opens the preview
window as `right,62%,wrap,border-left` for `--size wide`, and fzf's `wrap` is character-level: a line is cut at the
pane's width wherever it falls and continued after a `↳`, which is what the operator reads as sentences starting
at their second character (the screenshot: `in the for` / `↳ eground`, `a clean m` / `↳ erged unit`). The
renderer emits the title, the `Outcome:` paragraphs (program and stage), the stage headings and each unit row as
one line each, with no blank line between the summary and the first stage or between stages (:135-152), and the
unit row (:149-150) runs mark, number, id, `· <task id>: <title>` and `· PR #n <state>` together. Nothing shows a
unit's dependencies: the status carries `task_titles` per unit (chain/program.mjs:332) but not `depends_on`, which
the backlog records it reads already hold (chain/program-check.mjs `programRecords`). ops/clean_view.mjs:94 has a
private `wrap(text, width)`; the memory view already renders at `FZF_PREVIEW_COLUMNS` (ops/memory_view.mjs).

Expected: the view reads as a one-lane timeline. Text wrapped by the renderer at the preview width on word
boundaries with hanging indents; a blank line before each stage; unit rows aligned with the PR state at the end;
and each unit's edges to the units it waits on, so the operator can see the order and why. The grant pins lanes
to 1 (batches/PROGRAM-GRANT.md); a second lane is not proposed until this has landed and the operator has seen it
(see the memory note "program status UI before lanes" in the planning session's record).

Surfaces: ops/program_watch.mjs, ops/agents.zsh (`_wt_program_status`'s preview window), ops/fzf_style.sh (a
`nowrap` choice), chain/program.mjs (`task_depends` beside `task_titles`), docs/OPS-MENU.md,
tests/ops-program-watch.test.mjs, tests/ops-tooling.test.mjs (its argv pin on the view, :936-945). chain/program.mjs
sits inside program 2026-10-15-1's lane surfaces (chain/**): a dispatch of this task while that program runs lands
beside its units through the same pull-request flow, or it goes into the next program; it is not admitted into
2026-10-15-1 (operator-fixed scope).

## Tests that prove it

- The layout as pure functions: `renderProgramStatus` over `programFixture` (tests/helpers/program-fixture.mjs)
  at two widths, ANSI stripped with the file's `plain`, widths measured with `visibleWidth`, as 'program status
  opens with unit and budget bars that fit 40 and 100 columns' does today.
- The dependency lines over a fixture whose backlog records carry `depends_on` across units and stages, and the
  status query's `task_depends` pinned in tests/program.test.mjs beside `task_titles`.
- The zsh wiring at source level: tests/ops-tooling.test.mjs's view argv pin ('program status opens the browser
  even before the first program') extended for the preview window without `wrap`; the real zsh view behind
  `{ skip: NO_ZSH }` as 'Program status preview is the dashboard in the real zsh view' does.
- The view writes nothing: the digest-before-and-after pattern of the ops view tests.

## Decisions

Agent decision (2026-10-15, yolo): wrap in the renderer at the width fzf hands it, and open the preview without fzf's `wrap`, rather than keep fzf's wrapping. Why: fzf's wrap is character-level and blind to indentation, so no renderer change short of wrapping can stop mid-word continuations, and the renderer already receives the width for its bars. Alternatives: keep fzf's wrap and shorten the lines (rejected: the titles and outcomes are the operator's own text, and the fixture's long title is the realistic case); show the dashboard in a pager instead of the fzf preview (rejected: the view's keys, live member chooser and reload live in fzf).

Agent decision (2026-10-15, yolo): dependency edges computed from the backlog's `depends_on` in the status query, not from the plan's unit order. Why: the plan order is what the planner chose; the edges are why, and the view should show the reason, including a dependency on a task outside the program. Alternatives: arrows from plan order alone (rejected: every unit would point at the one before it, saying nothing); read the backlog in the view (rejected: the view is pure over the status, which already reads the records).

Agent decision (2026-10-15, yolo): ops_fzf gains a `--wrap yes|no` style option (default yes) rather than a new `--size`. Why: wrap is independent of the pane's size and position, so a flag keeps the four sizes as they are and lets any view that wraps itself opt out. Alternatives: a `wide-nowrap` size (rejected: it doubles the size list for one view); pass `--preview-window` after `--` (rejected: ops-ui.test.mjs forbids a picker setting preview-window itself).

Agent decision (2026-10-15, yolo): a unit row's PR state sits at the right edge of the preview (`width`), not at a column shared by the rows. Why: the edge is the same for every row at any width, so the states line up without measuring the whole plan first, and a long title cannot push them out of view. Alternatives: a column after the widest row (rejected: one long task list pushes every PR state off the line); the PR on its own line (rejected: the row then no longer reads as one unit at a glance).

Agent decision (2026-10-15, yolo): a single word wider than the whole line (a long path or URL) is cut at the width, the one exception to "no word is split". Why: the line must still fit the preview, or fzf (now without wrap) hides its end. Alternatives: let that line overflow (rejected: its tail is hidden without wrap); cut it with "…" (rejected: the text is lost, not moved).

Agent decision (2026-10-16, yolo): the three tests from main that match the whole forecast and `Waiting on:` lines render at 400 columns rather than loosening their patterns. Why: they pin the line's content, not its layout, and the wrap tests pin the layout; a wide width keeps both exact. Alternatives: match across line breaks (rejected: the patterns would then depend on where a given width breaks the line); drop the end anchors (rejected: a lost tail would pass).
