---
id: EN-MWLHOZK9WX26
title: "HOME split deck: Morse in NEEDS YOU, a MORSE block and the Morse console beside HOME"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 8
tags: [ui]
depends_on:
  - EN-MWLH4B6G3RWH
  - EN-MWK1WMD4O20O
  - EN-MWLIADRAYWH6
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: "HOME's NEEDS YOU lists Morse. With one Morse question waiting, HOME no longer reads 'nothing needs you': `needsYou()` in ops/for_you.mjs takes `needsYouItems()` from ops/morse_home.mjs, urgent only when a question is the operator's alone, naming the MORSE row. A MORSE block (`homeBlock()`) sits between NEEDS YOU and BACKLOG: in renderHome's collapse order its compact form comes just before AGENTS compacts, and it is dropped just before BACKLOG is dropped. HOME starts no new reader: the Morse snapshot comes from the attention collection the menu already runs. The test 'HOME lists a waiting Morse question and shows the MORSE block' in tests/for-you-preview.test.mjs covers a fixture journal with a delegated question, a permission question, a stopped host and an unreadable journal, at 100, 60 and 40 columns and in short panes."
    check:
      command: "grep -q 'HOME lists a waiting Morse question and shows the MORSE block' tests/for-you-preview.test.mjs && node --test tests/for-you-preview.test.mjs tests/morse-home.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: view-test
    text: "`orbit morse console` draws `consolePane()` and redraws it on the menu's 0.5-second tick, reading the journal only. It has three lanes: `t` talk (EN-MWLH4B6G3RWH's queue, cancel with `x`); `enter` answer, through the existing reviewed `respond()`; and `g` guidance, through the existing reviewed guidance flow. It also has `s` sessions and `a` activity, both read only, and `esc` back. Opening and closing it submits nothing and leaves the host running, and only the answer and guidance lanes write a record, each after its review screen. The test 'the console writes only through a reviewed lane' in tests/morse-console.test.mjs drives the keys over a pseudo-terminal with a fixture journal and a fixture model, and asserts that the journal is unchanged after talk-only, esc and close paths."
    check:
      command: "grep -q 'the console writes only through a reviewed lane' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: view-test
    text: "In a project with `morse.enabled`, the Agent Deck's Ops tab opens the console in a right split of about 40% beside the Ops menu. `m` in Ops focuses the split and `m` in the console focuses Ops, and the unfocused split dims through Ghostty's existing `unfocused-split-opacity`. Without the key, or under 100 columns, there is no split, and the MORSE row opens the console full height. Investigate first how Agent Deck can open a split (ops/agent-deck.applescript, ghostty/config.ghostty); if it cannot, say so in the PR, ship the MORSE-row path and mint the split as a follow-up. A source-level test in tests/ops-ui.test.mjs pins the split launch and its fallback, and `zsh -n` passes on the changed zsh files."
    check:
      command: "node --test tests/ops-ui.test.mjs && zsh -n ops/ops_menu.zsh"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: docs-updated
    text: "docs/OPS-MENU.md's HOME section shows the MORSE block and Morse in NEEDS YOU, its Morse section describes the console, the split, the lanes, the queue and the keys, and its 'Behaviour the tests pin' list names the new tests. docs/MORSE.md's 'Operator surfaces' names `orbit morse console`. The PR body carries the '## UI design evidence' record from design/handoffs/EN-MWLHOZK9WX26/HANDOFF.md, compared with the selected export."
    check:
      command: "grep -q 'orbit morse console' docs/OPS-MENU.md && grep -q 'orbit morse console' docs/MORSE.md && node ops/ui_design.mjs handoff check --task EN-MWLHOZK9WX26"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, with zsh -n on the changed zsh files; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC6
    covers: view-test
    text: "The console keeps the lanes visibly apart. Every block of text carries who wrote it: `you`, `Morse · advice` for a conversation reply, `worker · unverified` for a question or message a worker wrote, `Morse · suggestion` for a recommendation. NOW shows what decisions read: `decisions read: grant r<n> · <n> guidance notes · <n> decisions · never discussions`, counted from the journal. A talk reply has a `draft from this reply` action, which pre-fills the guidance or answer lane with the reply's text, marked as drafted, and saves only through that lane's review with EN-MWLIADRAYWH6's `derived_from`. A talk message that names a pending question's task or id shows `this doesn't answer <task> · enter to switch to answer` and is never converted. The test 'the console labels who wrote each text and never turns talk into an answer' in tests/morse-console.test.mjs covers the labels, the decisions-read counts, a draft saved through review, and a message naming a question that stays a message."
    check:
      command: "grep -q 'the console labels who wrote each text and never turns talk into an answer' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 300
spec:
  inputs:
    - { kind: path, ref: design/handoffs/EN-MWLHOZK9WX26/HANDOFF.md }
    - { kind: path, ref: design/handoffs/EN-MWLHOZK9WX26/DESIGN-NOTES.md }
    - { kind: path, ref: design/handoffs/EN-MWLHOZK9WX26/Main.dc.html }
    - { kind: path, ref: ops/morse_home.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
  outputs:
    - { kind: interface, ref: "HOME NEEDS YOU and MORSE block", ac: [AC1] }
    - { kind: interface, ref: "orbit morse console", ac: [AC2] }
    - { kind: interface, ref: "Agent Deck Ops split", ac: [AC3] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC4] }
    - { kind: interface, ref: "console provenance labels, decisions-read line, draft from this reply", ac: [AC6] }
  effects:
    writes: ["ops/for_you.mjs", "ops/morse_home.mjs", "ops/morse_console.mjs", "ops/morse.mjs", "ops/ops_menu.zsh", "ops/agent-deck.applescript", "docs/OPS-MENU.md", "docs/MORSE.md", "tests/for-you-preview.test.mjs", "tests/morse-console.test.mjs", "tests/ops-ui.test.mjs"]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 38.589241, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 770, cache_creation: 679248, cache_read: 134372187, output: 313887 }, context_pct: 64.3 }
---

The operator chose this design on 2026-11-18: proposals 1, 4, 5 and 6 with layout 10 of the HOME and Morse proposal. The design target is recorded and selected in design/handoffs/EN-MWLHOZK9WX26/. That folder holds HANDOFF.md (the canvas, its revision and the export's hash), DESIGN-NOTES.md (what to build, the lanes and their safety rule, keys, states, colours and what is out of scope) and the three artboards: Main, AnswerReview and ConsoleStates. Build from those. The artboards are HTML recreations of terminal output, so take the layout, copy, glyphs and states from them, not CSS sizes.

The pieces are ready in ops/morse_home.mjs, tested in tests/morse-home.test.mjs:

- `morseModel()`, a pure view model over the journal
- `talkState()`
- `statusLine()`
- `homeBlock()`, as `{ full, compact }` like HOME's other blocks
- `consolePane()`
- `needsYouItems()`, in the item shape of `needsYou()`
- `receiptLine()`
- `laneBar()`

Extend them rather than writing new renderers. Once EN-MWLH4B6G3RWH has landed, add the queue to `morseModel()` from its journal records.

Order: this depends on the queue task, which shows queued messages, and on the MORSE row task EN-MWK1WMD4O20O, since both edit ops/ops_menu.zsh and the MORSE row's actions. AC1 touches neither, so it may land as its own first pull request if the operator wants HOME fixed sooner. The lane quarantine (operator decision, 2026-11-18) is AC6 here and EN-MWLIADRAYWH6 in lib/morse. Programs are retired, so nothing here names them. DRAIN is left as it is.
