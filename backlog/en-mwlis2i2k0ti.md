---
id: EN-MWLIS2I2K0TI
title: "Morse operator surfaces: queue, quarantine, messages, mint proposals and the console"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - BF-MWK1WKDY0LW4
  - BF-MWK1WNTJ42C1
  - EN-MWLH4B6G3RWH
  - EN-MWLIADRAYWH6
  - EN-MWLHRRSZOVP1
  - EN-MWLIA21BRM31
  - EN-MWK1WMD4O20O
  - EN-MWLHOZK9WX26
  - EN-MWLIA2AQF8G2
  - EN-MWLIA34E7PDU
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Every member is DONE, and docs/MORSE.md's 'Operator surfaces' describes the console, the queue, the lanes, MESSAGES and mint proposals as they shipped."
    check:
      command: "grep -q 'orbit morse console' docs/MORSE.md && grep -q 'propose-mint' docs/MORSE.md"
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
    - { kind: path, ref: docs/MORSE.md }
  outputs:
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC1] }
  effects:
    writes: ["docs/MORSE.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 116.201908, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 2082, cache_creation: 1423173, cache_read: 452128378, output: 719126 }, context_pct: 45.8 }
---

The operator-facing Morse work chosen on 2026-11-18, gathered so one drain can run it in order: one worker, because the members share lib/morse/** and ops/ops_menu.zsh. The two stage 1 bug fixes of EN-MWK1WQUCI4XH come first because the rest edit the files they edit. EN-MWK1WMD4O20O waits on T-MW1QPLDL0KH9, which is in the Router lane and not in this scope, so a drain reports it held until that lands.

## Members, in the order they can run

| Task | What it closes |
|---|---|
| [BF-MWK1WKDY0LW4](bf-mwk1wkdy0lw4.md) | Morse: the ask guard points an interactive enrolled session to orbit morse ask |
| [BF-MWK1WNTJ42C1](bf-mwk1wntj42c1.md) | Morse: write the test files its modules name, and test the config check and the hook stepping aside |
| [EN-MWLH4B6G3RWH](en-mwlh4b6g3rwh.md) | Morse: queue the operator's conversation behind question turns instead of refusing it |
| [EN-MWLIADRAYWH6](en-mwliadraywh6.md) | Morse lanes: keep conversation out of formal instructions, and prove it |
| [EN-MWLHRRSZOVP1](en-mwlhrrszovp1.md) | Morse MESSAGES: see every message Morse receives and sends, and keep a bounded log of them |
| [EN-MWLIA21BRM31](en-mwlia21brm31.md) | Mint proposals through Morse: an agent proposes, the operator picks Mint it, Edit first or Discard |
| [EN-MWK1WMD4O20O](en-mwk1wmd4o20o.md) | Ops menu: a MORSE row to grant, run, stop and read the coordinator's status |
| [EN-MWLHOZK9WX26](en-mwlhozk9wx26.md) | HOME split deck: Morse in NEEDS YOU, a MORSE block and the Morse console beside HOME |
| [EN-MWLIA2AQF8G2](en-mwlia2aqf8g2.md) | Morse console in the quick terminal: pull it down from any tab, answer, dismiss |
| [EN-MWLIA34E7PDU](en-mwlia34e7pdu.md) | Pretype operator-only commands at the prompt wherever a view would ask for a paste |

The click members that do not touch lib/morse are EN-MWLIA1RY0EYM's. EN-MWLIA21BRM31 is a member of both initiatives; the shared admission starts it once.
