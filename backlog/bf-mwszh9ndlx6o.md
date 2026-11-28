---
id: BF-MWSZH9NDLX6O
title: Count an emoji that the terminal draws two columns wide as two, so Morse and Ops rows neither wrap nor lose their divider
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWEN534LX6K8
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`textCols` (ops/markdown_view.mjs), `cols` (ops/backlog_map_render.mjs) and `visibleWidth` (ops/clean_view.mjs) each return 2 for every one of ✋ 📨 ⌚ ⏰ ⚡ ✅ ❌ ❓ ➕ ⭐ ⏳ 界, 1 for every one of ● ○ ⏸ ≡ › ▶ ✓ ✗ ⠿ → and 0 for a combining mark (U+0301), U+200D and U+FE0F; ✋ followed by U+FE0F is 2. The case 'every width helper counts a wide emoji as two and a text glyph as one' in tests/ops-markdown.test.mjs holds it, and fails on the code before the fix, where textCols gives 1 for ✋ ⌚ ⏰ ⚡ ✅ ❌ ❓ ➕ ⭐ ⏳ and visibleWidth gives 2 for ⏸ and ▶ and 1 for 界."
    check:
      command: "grep -q 'every width helper counts a wide emoji as two and a text glyph as one' tests/ops-markdown.test.mjs && node --test tests/ops-markdown.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "A console frame with a waiting question fits its terminal. `consoleFrame` (ops/morse_home.mjs) over the fixture of tests/morse-home.test.mjs, with its question's text long enough to fill the rail row, the question also in the stream (streamItems) and selected, at 183x42, 80x24 and 100x12: no line is wider than the terminal; laid out as a terminal does (a longer line wraps), the frame is no taller than the height, and the frame's own first line (the 📨 MORSE header, with the NOW row below it where the height holds both) is on row 1; at 183x42 and 100x12 the rail's divider │ is in the same column on every body row. The case measures cells itself, with a literal set of the fixture's two-column glyphs (✋ 📨) and one cell for the rest, so it does not depend on the helper under test. The case 'a console frame with a waiting question neither wraps nor moves its divider' in tests/morse-home.test.mjs holds it, and fails on the code before the fix, where the ✋ rows are one column too wide."
    check:
      command: "grep -q 'a console frame with a waiting question neither wraps nor moves its divider' tests/morse-home.test.mjs && node --test tests/morse-home.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: regression-test
    text: "A FOR YOU row is cut to its width. `renderRows` (ops/for_you.mjs) with an agent item and a drain item whose ✋ labels are longer than the row, at widths 30, 60 and 120, gives rows no wider than the width by the case's own count (✋ as two), each ending in '…'; a row that fits exactly is not cut. The case 'a FOR YOU row with a wide symbol is cut to the width it is given' in tests/for-you.test.mjs holds it, and fails on the code before the fix, where each cut row is one column too wide."
    check:
      command: "grep -q 'a FOR YOU row with a wide symbol is cut to the width it is given' tests/for-you.test.mjs && node --test tests/for-you.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    text: "One table, not four: the wide ranges live once, in ops/markdown_view.mjs, exported as one per-code-point function that `textCols`, `cut`, `splitStyled`, `fold`, ops/backlog_map_render.mjs, ops/for_you.mjs's `cells` and ops/clean_view.mjs's `visibleWidth` all use; ops/for_you.mjs keeps its grapheme step on top, ops/backlog_map_render.mjs has no EMOJI table and tests/for-you-preview.test.mjs no longer swaps ✋ before measuring. docs/STYLE.md says where the width rule is, what it counts and the U+FE0F rule of the task body, and changelog.d/bf-mwszh9ndlx6o.md has one bullet (nothing to opt out of)."
    check:
      command: "! grep -q 'wideRanges = ' ops/for_you.mjs && ! grep -q 'const EMOJI = ' ops/backlog_map_render.mjs && ! grep -q 'Extended_Pictographic' ops/clean_view.mjs && ! grep -q \"replaceAll('✋'\" tests/for-you-preview.test.mjs && grep -q 'U+FE0F' docs/STYLE.md && test -f changelog.d/bf-mwszh9ndlx6o.md && node --test tests/for-you-preview.test.mjs tests/backlog-map-render.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/markdown_view.mjs }
    - { kind: path, ref: ops/menu_sections.mjs }
    - { kind: path, ref: ops/morse_home.mjs }
    - { kind: path, ref: ops/morse_console.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: ops/backlog_map_render.mjs }
    - { kind: path, ref: ops/clean_view.mjs }
    - { kind: fixture, ref: tests/morse-home.test.mjs }
    - { kind: doc, ref: docs/STYLE.md }
  outputs:
    - { kind: interface, ref: "ops/markdown_view.mjs: the one code-point width function, and textCols over it", ac: [AC1, AC4] }
    - { kind: interface, ref: "consoleFrame: no row wider than the terminal, one divider column", ac: [AC2] }
    - { kind: interface, ref: "fitRow and renderRows: a row cut to its width in cells", ac: [AC3] }
    - { kind: doc, ref: "docs/STYLE.md, the width rule; changelog.d/bf-mwszh9ndlx6o.md", ac: [AC4] }
  effects:
    writes: ["ops/ops_view.sh", "ops/markdown_view.mjs", "ops/backlog_map_render.mjs", "ops/for_you.mjs", "ops/clean_view.mjs", "tests/ops-markdown.test.mjs", "tests/morse-home.test.mjs", "tests/for-you.test.mjs", "tests/for-you-preview.test.mjs", "tests/ops-tooling.test.mjs", "tests/fixtures/review-coverage-extra/text-width.json", "docs/STYLE.md", "changelog.d/bf-mwszh9ndlx6o.md", "backlog/bf-mwszh9ndlx6o.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2092c-4212-77e0-9a4a-cea11b3e77e8, usage: { input: 80436, cache_read: 1289344, output: 8009 }, context_pct: 20.3 }
---

A waiting question pushes the Morse console out of shape: its ✋ rows are one column wider than Orbit thinks, so the
divider moves, a full row wraps, and the extra line scrolls the console's top line off the screen. The same wrong count
cuts FOR YOU and Ops rows one column too late. Count the symbol as the terminal draws it, in one place.

## What was seen

2026-11-23, the Morse console at 183x42 in Ghostty, with a question waiting:

- The question row's timestamp and the rail's divider sat one column to the right of the other rows'.
- The NEEDS YOU row overflowed and wrapped onto a blank line.
- That extra line scrolled the console's top line (reported as the NOW line) off the screen.

It was found after #1463 landed, and #1463 does not fix it.

## Cause (confirmed on 90caa770 by importing the helpers)

`cpCols` in ops/markdown_view.mjs, under `textCols`, returns 1 for ✋ (U+270B) and 2 for 📨 (U+1F4E8): its emoji range
starts at U+1F300, so every character of the older blocks with East_Asian_Width=W counts 1 (U+231A, U+23F0, U+26A1,
U+2705, U+270B, U+274C, U+2753, U+2795, U+2B50 and the rest). Which helper says what:

| Helper | ✋ ⏰ ✅ | ⏸ ▶ | 界 | Verdict |
| --- | --- | --- | --- | --- |
| `textCols`, `cut`, `splitStyled`, `fold` (ops/markdown_view.mjs) | 1 | 1 | 2 | wrong |
| `fitRow` (ops/menu_sections.mjs) and everything in ops/morse_home.mjs, ops/morse_console.mjs, ops/morse_terminal.mjs, ops/help_view.mjs, ops/keep_awake_view.mjs, ops/backlog_view.mjs, ops/memory_view.mjs, ops/durable_plan_view.mjs | 1 | 1 | 2 | wrong, through `textCols`; right once it is |
| `cols` (ops/backlog_map_render.mjs): its own copy plus an EMOJI table | 2 | 1 | 2 | right, a second table |
| `cells` (ops/for_you.mjs): graphemes over Unicode 17's W/F ranges | 2 | 1 | 2 | right and complete, a third table |
| `visibleWidth` (ops/clean_view.mjs; also ops/chain_watch.mjs, ops/program_watch.mjs, ops/preview_scroll.mjs): any Extended_Pictographic is 2 | 2 | 2 | 1 | wrong the other way |

So HOME's panes, drawn with `cells`, were right while FOR YOU's rows, cut with `fitRow`, were not. The shell layer has
no width helper of its own. Confirming evidence: AC1 to AC3's cases on the parent commit.

## The fix

- Move `wideRanges`, with its Unicode source and terms comments, from ops/for_you.mjs to ops/markdown_view.mjs, and make
  `cpCols` use it: 0 for what it counts 0 today, 2 inside the ranges, else 1. Export it; every helper in the table uses
  it. It runs per character of every row drawn, so answer ASCII first and search the ranges by bisection.
- ops/markdown_view.mjs imports only ops/style.mjs and node, so ops/backlog_map_render.mjs, ops/for_you.mjs and
  ops/clean_view.mjs can import it without a cycle. Keep `cols`' plain-ASCII fast path.
- `visibleWidth` becomes `textCols`. Its views draw no text-presentation pictograph of their own; a test whose expected
  text moves by a column is updated, not the rule.
- `cells` keeps its grapheme step (a ZWJ emoji or a flag is one cluster of two): it only loses its table.
- Must stay 1, being East_Asian_Width N or A: ● ○ ⏸ ≡ › ▶ ✓ ✗ ⠿ →.
- **U+FE0F.** The selector itself takes no column. After a base that is already two wide it adds nothing: certain, and
  tested. After a narrow base (⚠️) terminals differ (one that clusters graphemes draws two, a wcwidth one draws one) and
  Orbit draws no such pair in a measured row, so each caller keeps its answer: `textCols` the base's width, `cells` two
  for the cluster. Nothing tests that pair.
- Nothing else in the console's layout changes. ops/morse_home.mjs needs no edit: it reads `textCols` throughout.

Tests follow the named cases above. The console case lives in tests/morse-home.test.mjs (pure frames, no
pseudo-terminal). tests/fixtures/review-coverage-extra/text-width.json adds the new readers: ops/markdown_view.mjs for
tests/backlog-map-render.test.mjs, tests/for-you.test.mjs, tests/for-you-preview.test.mjs, tests/ops-chain-watch.test.mjs,
tests/ops-program-watch.test.mjs and tests/ops-worktrees.test.mjs, and ops/backlog_map_render.mjs and
ops/clean_view.mjs for tests/ops-markdown.test.mjs. In tests/ops-tooling.test.mjs only the title of 'fit and
visibleWidth measure emoji as two cells ...' or an expected text may need to follow.

## Decisions

Agent decision (2026-11-23, yolo): the shared table is for_you.mjs's Unicode 17 one, kept in ops/markdown_view.mjs. Why: it is the only complete one, and every wrong helper already imports that file. Alternatives: extend cpCols with the map's EMOJI list (rejected: a fourth partial table); a new module (rejected: no gain over the file that says it holds the shared layout).
Agent decision (2026-11-23, yolo): `visibleWidth` is included. Why: it must agree on the same symbols and is one line once the function is shared. Alternatives: leave it as found work (rejected: ⏸ and ▶ would still count two there); grapheme clusters in `textCols` (rejected: cut, wrap and fold split by code point, a wider change).
Agent decision (2026-11-23, yolo): the frame case expects the frame's own first line, the 📨 MORSE header, with NOW below it. Why: `consoleFrame` puts the header above NOW, and a short console drops NOW on purpose. Alternatives: expect NOW first (rejected: it would fail on a correct frame); leave the top unasserted (rejected: the scrolled-off top is the report).

## Related

- BF-MWSXI5C9MVYX (the question screen draws straight and whole) and BF-MWSQT6O3DZ2C (the picker and terminal replies)
  touch the same screens; run this after BF-MWSQT6O3DZ2C.
- T-MWM592452M7Z is the live Ghostty check of the console split. No live terminal is needed here.

## Reproduction and hypothesis

On the dispatched parent bcd045d1, `node --test --test-name-pattern='every width helper' tests/ops-markdown.test.mjs`
fails with `textCols: ✋`, actual 1, expected 2. The incomplete range expression at
ops/markdown_view.mjs:30–33 omits older East Asian wide emoji; clean_view.mjs:77–84 also uses a conflicting
pictograph rule. Hypothesis: sharing the existing Unicode 17 W/F table fixes measurement, clipping and divider
padding without changing layout. Confirm with independent cell counts on waiting-question frames and FOR YOU
rows; refute if those still wrap or move the divider after the shared measurement change.

The independent pre-fix regressions also failed with a 183×42 frame occupying 43 terminal rows and a FOR YOU
row occupying 31 cells at width 30. Command: `node --test --test-name-pattern='a console frame with a waiting question|a FOR YOU row with a wide symbol' tests/morse-home.test.mjs tests/for-you.test.mjs`.
The shared `cpCols` now uses the existing Unicode table with an ASCII fast path and binary search. The same
frame regression passes without any change to morse_home.mjs, confirming the measurement hypothesis.
Sibling search: the map, FOR YOU and clean view's duplicate rules are covered here; chain/program watch and
preview scrolling inherit visibleWidth. No additional duplicate width tables were found in ops or lib.

## Compatibility follow-up

The affected PTY checks at 40 and 80 columns exposed a measured narrow-base selector pair that the brief did not
account for: ops/ops_view.sh's DRAIN row uses 🌪️. With the complete table its base U+1F32A counts one while
fzf clusters it as two. `env -u ORBIT_MORSE_DIR -u ORBIT_MORSE_TOKEN -u ORBIT_MORSE_SESSION node --test --test-name-pattern='grouped menu PTY:.*columns' tests/ops-ui.test.mjs`
fails at 40 and 80 with fzf's `··` clipping marker specifically on DRAIN. Hypothesis: using the already-wide
cyclone 🌀 on this row preserves the requested per-code-point/selector rule and restores those PTY bounds.

Agent decision (2026-11-24, yolo): use 🌀 for the Ops DRAIN row so it has an unambiguous two-cell base. Why: the shared Unicode table exposes its existing narrow-base selector pair, and the affected fzf checks prove clipping. Alternatives: widen narrow bases with U+FE0F in textCols (rejected: violates the task's explicit selector rule and requires cluster-aware clipping); leave the glyph and update the PTY expectations (rejected: hides real fzf clipping).
