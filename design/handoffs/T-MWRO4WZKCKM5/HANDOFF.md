---
task: T-MWRO4WZKCKM5
title: Morse console, conversation first, and the MORSE row
created: 2026-11-22
inputs:
  - kind: notes
    ref: design/handoffs/T-MWRO4WZKCKM5/SPEC.md
  - kind: artifact
    ref: Morse Ops Panel.dc.html
  - kind: components
    ref: ops/morse_console.mjs,ops/morse_home.mjs,ops/morse_row.mjs,ops/ops_menu.zsh,lib/morse/attention.mjs
  - kind: refero
    ref: 1d2903be-80cf-4804-af0b-355115053e85,7b2e2f53-3fa9-4c20-9c0a-221977539583,84407ff1-9cae-4ace-92db-5027844e3437,c1c2e9c3-86b5-4689-b61d-bec0da43a0e9,e34e50d1-6492-49fa-ae56-3c67bc812be9,496a097a-2191-46d6-a8ca-73711f6ef126
  - kind: map
    ref: AAEG-16-THREE_UX_SURFACES
  - kind: map
    ref: UXAI-S010-DESIGN_UI_FOR_ASYNC_AGENT_RESULTS
  - kind: map
    ref: BAAA-03B-TRANSPARENCY_WITHOUT_OVERLOAD
  - kind: map
    ref: SDAE-05-GIVEN_WHEN_THEN_CRITERIA
output: design/handoffs/T-MWRO4WZKCKM5/
selected:
  artifact: Morse Ops Panel.dc.html
  revision: 2026-11-22
  export: MorseConsole.html
  sha256: 40af505da8cefae1176ca0239b06c49791c3a55f65653e318d3c77135fa5c3e6
---
# Design handoff for T-MWRO4WZKCKM5: Morse console, conversation first, and the MORSE row

The selected design is the 2a artboard (the console) and 1b (the MORSE row and its preview) in `MorseConsole.html`,
a self-contained offline export: open it in a browser, click into the 2a window and use the keys. 1a records the
current state; 1c the row in other states; 2b is the sessions-first alternative that was not chosen.

Recorded with
`orbit ui-design handoff select --task T-MWRO4WZKCKM5 --artifact "Morse Ops Panel.dc.html" --revision 2026-11-22 --export MorseConsole.html`.
Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.

## Inputs
- artifact: Morse Ops Panel.dc.html (Claude Design project "Morse Ops Panel Redesign"), exported here as MorseConsole.html
- notes: SPEC.md (behaviour, data sources, states, examples)
- components: ops/morse_console.mjs, ops/morse_home.mjs, ops/morse_row.mjs, ops/ops_menu.zsh, lib/morse/attention.mjs
- refero: 1d2903be (Doppler activity log: speaker, text, metadata on separate rows), 7b2e2f53 and 84407ff1 (Linear
  keyboard shortcuts sheet: `?` panel), c1c2e9c3 (Cycle verify AI improvement: review with a named primary action),
  e34e50d1 and 496a097a (Cohere and OpenAI playgrounds: conversation centre, context rail, composer at the bottom).
  Adapted to the terminal grid, not copied.
- map: AAEG-16, UXAI-S010, BAAA-03B, SDAE-05 (applied as described in SPEC.md, "Principles")

## Output
- design/handoffs/T-MWRO4WZKCKM5/: MorseConsole.html, SPEC.md, IMPLEMENT.md, patches/morse-enter.patch and this record

## UI design evidence
Preflight: Refero ready (claude.ai connector); Claude Design: the artifact above
Map: AAEG-16, UXAI-S010, BAAA-03B applied; SDAE-05 for the examples in SPEC.md
Refero: the six screen ids above
Design: Morse Ops Panel.dc.html 2026-11-22, export MorseConsole.html sha256 40af505da8cefae1176ca0239b06c49791c3a55f65653e318d3c77135fa5c3e6; handoff check: selected
States: SPEC.md examples 1–13 implemented and pinned. Loading: `MORSE · reading the journal` before the first publish. Empty: `✓ nothing needs you`, `no discussion yet · t starts one`, `○ no enrolled sessions`. Error: `status unavailable: <why>`, never an empty NEEDS YOU (example 12). Success: `Saved. It goes to <session> at its next turn boundary.`, `Guidance saved · until you withdraw it.` Permission: `⚠ permission · only you decide`, ALWAYS YOURS in GRANT. Recovery: a question revised between review and save saves nothing and says so; `⚠ unresponsive` and `✗ dead` on the row and the header; an expired grant asks for renewal in NEEDS YOU (example 11). Responsive: the rail from 100 columns, one NEEDS YOU line under; NOW, then its second row, give way in short panes; the composer and the header stay.
Comparison: terminal renders at 160×40, 100×32 and 60×24 and the row preview at 80 columns (fixture journal, ops/morse_home.mjs consoleFrame and morsePreview) against the 2a and 1b artboards as transcribed from the export's markup and component script. They match in structure and copy, with these differences, each recorded in the task's Agent decisions: the turns meter keeps ▌/░ so it reads without colour; the heartbeat turns overdue on hostLive's limit, not 60 s; replies keep `Morse · advice` (the 2026-11-18 lane-quarantine decision); the row says `n enrolled`, not `n live`, because the row cannot verify processes; transfers sit under IN HAND and the stream, not NEEDS YOU; clicks are keys (`o` for a reply's `read …`, `x` dismisses SINCE YOU WERE AWAY, `1`–`3` the suggestions, `G` the `↓ latest` pill).
Functional: `node --test tests/morse-console.test.mjs tests/morse-home.test.mjs tests/ops-morse.test.mjs tests/morse-attention.test.mjs tests/for-you.test.mjs` pass, the console driven over a pseudo-terminal and in process with a fixture journal and model; `orbit test affected` files pass; the whole suite is the PR's ci-ok run.
Accessibility: keyboard only, with every action on a key and `?` listing them; NO_COLOR, with every state carrying a glyph and a word (●/○/⠿/✋/⚠/✗/✓/⇄) and the selected view and lane in brackets; the flash toggles reverse video, so it never relies on colour alone; narrow width, with every line fit to its width at 24–160 columns (tests/morse-home.test.mjs) and the caption shortening before the keys give way.
Skipped: screenshots of MorseConsole.html: Claude in Chrome could not load the export, from `file://` or from a localhost server (an error page), so the comparison used the export's markup transcription.
