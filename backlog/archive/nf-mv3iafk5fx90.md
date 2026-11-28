---
id: NF-MV3IAFK5FX90
title: "Add a text wordmark and a mark for Orbit, and show them on the Ops header, orbit help and install"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [EN-MV3IAFFWEXJ0]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "assets/ holds the brand: wordmark.txt (the word Orbit set in Unicode box or block glyphs, at most 3 lines and 32 columns, so it fits a narrow pane), mark.svg (a geometric mark: a ring and a dot, the accent colour from ops/style.sh, no text) and mark.icns built from the svg by `node ops/icon.mjs` on macOS (sips and iconutil; it skips with a reason elsewhere, like compileDeck). `ops/style.mjs` exports `wordmark()` and ops/style.sh `ops_wordmark`, each returning the text coloured with the accent role, or plain under NO_COLOR."
    check:
      command: "node --test tests/brand.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The wordmark appears in three places and nowhere else: the first line install.sh prints (above \"Orbit install from …\"), the top of `orbit help` with no argument (lib/operator-help.mjs; `orbit help <cmd>` stays as it is), and the Ops menu's header above its rows (ops_view.sh rows, through ops_fzf's --header), dropped when OPS_LIST_COLUMNS is narrower than the wordmark, as row 5's counts already drop. tests/brand.test.mjs asserts the text file's size limits, the svg's colour matches the accent role, and each placement over the existing fixtures (tests/install.test.mjs, tests/operator-help.test.mjs, tests/ops-ui.test.mjs patterns)."
    check:
      command: "node --test tests/brand.test.mjs tests/operator-help.test.mjs tests/ops-ui.test.mjs tests/install.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/STYLE.md has a Wordmark section: the three placements, the width rule, where mark.svg and mark.icns are used (EN-MV3IAFOHJG2B's deck icon), and that nothing else gets the logo. README.md shows the wordmark text once at the top."
    check:
      command: "grep -q '^## Wordmark' docs/STYLE.md && test -f assets/wordmark.txt && test -f assets/mark.svg"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included (the assets name no project or person)."
    check:
      command: "npm test"
      expected_exit: 0
---

Orbit has no mark: its only branding is the emoji tab titles 🟢 Ops, 🟠 Claude, 🟣 Codex
(ops/agent-deck.applescript:53-59). The operator wants Orbit to read as one product across the terminal
surfaces and to be shareable with testers; a wordmark the operator sees at install, in help and on the Ops header,
plus a mark the deck icon (EN-MV3IAFOHJG2B) can use, is the smallest brand that does that. The style guide
EN-MV3IAFFWEXJ0 writes is where its rules live, which is why this depends on it.

Surfaces: assets/ (new), ops/icon.mjs (new), ops/style.mjs, ops/style.sh, install.sh (first line),
lib/operator-help.mjs, ops/ops_view.sh, docs/STYLE.md, README.md, tests/brand.test.mjs (new).

Agent decision (2026-10-11, yolo): a text wordmark plus a geometric svg mark an agent can draw, not a designed
logo. Why: it is the only brand an agent can deliver without a designer, it is one commit to replace when the
operator has a real one, and the placements and width rules are the lasting part. Alternatives: an ASCII-art
banner (rejected: too tall for a pane header), an image logo only (rejected: the terminal cannot show it), no
logo until a designer does one (rejected: the placements are what the style guide needs to pin).

Agent decision (2026-10-11, yolo): three placements only. Why: a logo on every view is noise; install, help and
the menu header are where a newcomer looks first.

Source: the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised", thread 3.

Agent decision (2026-10-12, yolo): route undone, back to owner agent. Why: the route only mirrored EN-MV3IAFFWEXJ0's
premise question, and that question is withdrawn (its two source pins were outside the files the no-edit rules name);
the style module landed, so this task's dependency is met. Alternatives: leave it for the operator (rejected: nothing
left to decide).

Agent decision (2026-10-23, yolo): use a three-line, 19-column block wordmark and the existing accent role; wire the header in ops_menu.zsh through ops_view.sh header. Why: the compact text fits narrow panes and the existing header owns checkout and result context. Alternatives: a 32-column wordmark (rejected: it disappears in more panes); branding menu rows (rejected: it changes selectable content and violates the three-placement rule).
