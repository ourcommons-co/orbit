# Click instead of type: design notes

There are two artboards in this folder. Both are HTML recreations of terminal output, so take the layout, copy and
glyphs from them, not CSS sizes:

- `ClickPickers.dc.html`: panels 1–3
- `ClickSurfaces.dc.html`: panels 4–10, and panel 7 also shows 9

Each numbered panel is one member task of EN-MWLIA1RY0EYM:

| Panel | Task | What it shows |
|---|---|---|
| 1 | EN-MWLIA1WUPNIL | Number keys, Tab, click to select and double-click to review in the answer picker |
| 2 | EN-MWLIA21BRM31 | A mint proposal: Mint it, Edit first, Discard; only the operator decides |
| 3 | EN-MWLIA25VT8YS | BACKLOG marks and the single dispatch review (start now, wait, refused) |
| 4 | EN-MWLIA2AQF8G2 | The Morse console in the quick terminal over any tab |
| 5 | EN-MWLIA2G5GUJL | One OSC 777 notification; clicking it focuses the Ops pane |
| 6 | EN-MWLIA2KXVLJT | OSC 8 links on ids, pull requests and paths, with Ghostty's hover preview |
| 7 | EN-MWLIA2Q0FPIM | Clickable lens names and key hints |
| 8 | EN-MWLIA2V7WNKH | Navigation-only palette entries; the focus-follows-mouse opt-in |
| 9 | EN-MWLIA2ZWJSCA | `y` copies and confirms with a toast |
| 10 | EN-MWLIA34E7PDU | `p` places an operator-only command at the prompt; nothing runs |

## The rule every member keeps

- A single click or key only selects or focuses.
- Anything that writes a record or starts an agent needs a second act: Enter, a double-click, or the confirm on a
  review screen.
- Text an agent or worker printed never becomes a clickable action or a link target. Links and pretyped commands
  are built from Orbit's own ids.
- Mouse reporting is on only while a view that reads clicks is drawn, and it is always reset on exit.

## Ghostty facts these rely on

Checked against the Ghostty configuration reference on 2026-11-18. Orbit's machines run Ghostty 1.4.0.

- `mouse-reporting` is on by default.
- The regex `link` option cannot be set yet; OSC 8 links open on Cmd+click and get hover previews (`link-previews`).
- OSC 9 and OSC 777 show desktop notifications, and clicking one focuses its terminal. Ghostty shows them even while
  its window is focused.
- `command-palette-entry` takes any keybind action. Only navigation actions are used: `text:` would type into the
  focused pane.
- `focus-follows-mouse` defaults to off, and stays that way here.
- `clipboard-write` is allowed by default, so OSC 52 works.
- Ghostty's split scripting failed qualification on 1.4.0 (docs/ARISTOTLE.md). Panel 4 is the console's route that
  does not depend on splits.
