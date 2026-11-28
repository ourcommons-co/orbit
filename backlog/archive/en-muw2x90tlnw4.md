---
id: EN-MUW2X90TLNW4
title: Make the TOKENS preview fill its pane and read at a glance
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: [BF-MUW2X8XJZ6GA]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: >-
      renderPane (ops/tokens.mjs) draws each provider as a header line (a level mark, the title and its state:
      a percentage, "on credits", "no data", "no budget set") followed by one line per window: the label, a bar
      sized to the width it was given, filled to the window's percentage and coloured green, amber or red by the
      warn and stop thresholds, then the percentage, the amount and the reset time. A window with no percentage
      (no budget) shows its amount with no bar instead of a "-" column. A blank line separates providers. Tests
      in tests/ops-tokens.test.mjs render fixture data at widths 50, 80 and 120 and assert the order, the bar's
      fill for 0%, 50% and 100%, and that no line (ANSI stripped) is wider than the width.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      The preview no longer prints the fixed description paragraph or the raw "amber 80% · red 95%" line. A
      one-line legend at the foot says what the colours mean in words ("amber from 80%, red from 95% ·
      ~/.config/orbit/tokens.json"), and the description moves to the full-screen view (_ops_tokens_view) only.
      A test asserts the preview has no description paragraph and the full view still has it.
    check: { command: "node --test tests/ops-tokens.test.mjs && zsh -n ops/ops_menu.zsh", expected_exit: 0 }
  - id: AC3
    done: true
    text: >-
      A provider whose reading is stale (as_of older than 10 minutes) says so on its header line in dim text
      with its age ("read 3h ago"), not only the clock time, so a stale reading cannot be mistaken for a live
      one. A test pins the wording for a 3-hour-old reading.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC4
    done: true
    text: >-
      The Ops menu's own rows and footer fit the list pane: the BACKLOG row's counts and the footer's key help
      are shortened, or dropped from the right a part at a time, so neither ends in fzf's cut-off "··" at the
      list width the screenshot shows (about 78 columns). A test renders the rows at that width and asserts no
      line overflows.
    check: { command: node --test tests/ops-tokens.test.mjs tests/ops-ui.test.mjs, expected_exit: 0 }
  - id: AC5
    done: true
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md's TOKENS section describes the new preview (headers, bars, legend, stale age) and says the
      description is in the full-screen view; its "Behaviour the tests pin" list names the new tests.
    check: { command: "grep -qi 'bar' docs/OPS-MENU.md", expected_exit: 0 }
  - id: AC6
    done: true
    covers: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included.
    check: { command: npm test, expected_exit: 0 }
---

The TOKENS preview is sparse and unpolished (operator's screenshot, 2026-10-06). The data fills the top quarter
of the pane and the rest is empty. Every rebuild repeats a five-line description of the view. The thresholds are
shown as a terse "amber 80% · red 95%" line. Claude Code with no budget set shows "-" in its percentage column on
each window. Nothing shows at a glance how near each limit is, and a reading hours old looks like a live one
apart from a small "as of 10:02". In the menu list beside it, the BACKLOG row and the footer are cut off with "··".

Wanted: a preview you read in a second. Each provider is a header and a bar per window, coloured by the
thresholds, with the amounts and reset times beside the bars. Stale readings say how old they are. The help text
lives in the full-screen view (enter), where there is room for it. Draw it from renderPane's data as today, so
providers added in tokens.json get the same layout.

Depends on BF-MUW2X8XJZ6GA, which adds Codex's credits and the "on credits" state: lay those out here.
