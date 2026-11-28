---
id: EN-MWLIA1RY0EYM
title: "Click instead of type: make Orbit choices, mints and dispatches one press or click"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - EN-MWLIA1WUPNIL
  - EN-MWLIA21BRM31
  - EN-MWLIA25VT8YS
  - EN-MWLIA2AQF8G2
  - EN-MWLIA2G5GUJL
  - EN-MWLIA2KXVLJT
  - EN-MWLIA2Q0FPIM
  - EN-MWLIA2V7WNKH
  - EN-MWLIA2ZWJSCA
  - EN-MWLIA34E7PDU
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Every member is DONE, and docs/OPS-MENU.md's 'Keys and glossary' lists every key and click the members added, in one table."
    check:
      command: "grep -q 'click' docs/OPS-MENU.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/HANDOFF.md }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/DESIGN-NOTES.md }
  outputs:
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC1] }
  effects:
    writes: ["docs/OPS-MENU.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 116.201908, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 2082, cache_creation: 1423173, cache_read: 452128378, output: 719126 }, context_pct: 45.8 }
---

The operator asked on 2026-11-18 for fewer keystrokes and no copy and paste: their three requests (cycle Morse's options, accept an agent's mint proposal in one step, dispatch several tasks at once) and the eight further suggestions. The research behind each is Ghostty's documented features (mouse reporting, OSC 8, OSC 777, the command palette, the quick terminal, OSC 52, focus-follows-mouse) and fzf 0.73's click events.

The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act; text an agent or worker printed never becomes a clickable action.

## Members

| Task | What it adds |
|---|---|
| [EN-MWLIA1WUPNIL](en-mwlia1wupnil.md) | Morse options: number keys, click to select and double-click to review in the answer picker |
| [EN-MWLIA21BRM31](en-mwlia21brm31.md) | Mint proposals through Morse: an agent proposes, the operator picks Mint it, Edit first or Discard |
| [EN-MWLIA25VT8YS](en-mwlia25vt8ys.md) | BACKLOG multi-dispatch: mark ready tasks by key or click and dispatch them from one review |
| [EN-MWLIA2AQF8G2](en-mwlia2aqf8g2.md) | Morse console in the quick terminal: pull it down from any tab, answer, dismiss |
| [EN-MWLIA2G5GUJL](en-mwlia2g5gujl.md) | Morse desktop notifications: one click-to-focus notification per new question, rate limited |
| [EN-MWLIA2KXVLJT](en-mwlia2kxvljt.md) | OSC 8 links on task ids, pull requests and file paths in Orbit views |
| [EN-MWLIA2Q0FPIM](en-mwlia2q0fpim.md) | Clickable key hints and lens bars in the Ops pickers |
| [EN-MWLIA2V7WNKH](en-mwlia2v7wnkh.md) | Ghostty: Orbit command palette entries and an opt-in focus-follows-mouse |
| [EN-MWLIA2ZWJSCA](en-mwlia2zwjsca.md) | Copy without selecting: y copies a body, an id or a command through OSC 52 |
| [EN-MWLIA34E7PDU](en-mwlia34e7pdu.md) | Pretype operator-only commands at the prompt wherever a view would ask for a paste |

## Order

Independent unless their `depends_on` says otherwise: EN-MWLIA2AQF8G2 needs the console (EN-MWLHOZK9WX26), EN-MWLIA34E7PDU follows the MORSE row (EN-MWK1WMD4O20O), and EN-MWLIA21BRM31 follows the Morse lane's stage 1 tasks. Members that edit ops/fzf_style.sh (EN-MWLIA25VT8YS, EN-MWLIA2Q0FPIM, EN-MWLIA2ZWJSCA) or tests/ops-ui.test.mjs should not run at the same time.
