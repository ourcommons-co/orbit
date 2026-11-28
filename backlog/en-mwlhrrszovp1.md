---
id: EN-MWLHRRSZOVP1
title: "Morse MESSAGES: see every message Morse receives and sends, and keep a bounded log of them"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
tags: [ui]
depends_on:
  - BF-MWK1WKDY0LW4
  - BF-MWK1WNTJ42C1
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`orbit morse log --messages [--session <address>] [--task <id>] [--since <ISO>] [--json]` prints every message and question exchange Morse has a record of, oldest first. Each line has its time, the sender as the broker stamped it, the recipient or purpose, the kind, the task, the body, and its delivery receipt (pending, delivered and when, or applied for an answer). Bodies are printed as data with control characters removed, and credentials never appear, because the broker keeps them out of records. It reads the live journal, the checkpoint and the message log below, and runs no model. It is read-only and refuses nothing an enrolled session could not already read. The test 'the message log shows who said what to whom and whether it arrived' in tests/morse-messages.test.mjs drives it as a child process over a fixture journal with two workers, a question, Morse's answer and a message between workers."
    check:
      command: "grep -q 'the message log shows who said what to whom and whether it arrived' tests/morse-messages.test.mjs && node --test tests/morse-messages.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "Nothing is lost to compaction, and nothing is added to the send path. When the journal is folded into its checkpoint, the message and question records being folded are appended to `<morse dir>/messages.jsonl` (mode 0600, under the git-ignored `.orbit/`) before they are pruned. A send or an ask writes nothing more than it does today, so the broker gains no extra write, fsync or lock. The log rotates at `morse.messageLog.maxBytes` (default 8 MB) into at most `morse.messageLog.keep` files (default 4), so it never grows past about 32 MB. It drops records older than `morse.messageLog.days` (default 90). The test 'compaction keeps the messages it prunes, and the log stays inside its cap' covers compaction, rotation, the age limit and a send path that writes one journal line, with an injected clock and small caps."
    check:
      command: "grep -q 'compaction keeps the messages it prunes, and the log stays inside its cap' tests/morse-messages.test.mjs && node --test tests/morse-messages.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: behaviour-test
    text: "Every Morse store says how big it is. `orbit morse status --details` (and `--json`) lists the journal, checkpoint, snapshot, evidence, transcripts, reviews and message log, each with its size and its cap or compaction point. A store over its cap is one attention row in FOR YOU naming the store. The test 'status lists each store with its size and cap' covers it."
    check:
      command: "grep -q 'status lists each store with its size and cap' tests/morse-messages.test.mjs && node --test tests/morse-messages.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: behaviour-test
    text: "The Morse console and the panel have a read-only MESSAGES view: one row per message or question exchange, sender → recipient, kind, task and age, with the body and the receipt trail in the detail. It can be filtered by session and task, and it redraws only on the console's existing tick. It is built by a pure function over the same records as `orbit morse log`, without reading the rotated log files unless the operator pages past the live records. The test 'the MESSAGES view shows sender, recipient and receipt for each exchange' covers it, with widths at 100, 60 and 40 and NO_COLOR."
    check:
      command: "grep -q 'the MESSAGES view shows sender, recipient and receipt for each exchange' tests/morse-messages.test.mjs && node --test tests/morse-messages.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    covers: docs-updated
    text: "docs/MORSE.md says what the message log keeps, for how long, its caps, its mode and that it is local only. Its 'Broker and state' and 'Activity and evidence retention' sections name `messages.jsonl` and `orbit morse log --messages`. docs/CONFIG.md lists the three `morse.messageLog` keys."
    check:
      command: "grep -q 'messages.jsonl' docs/MORSE.md && grep -q 'messageLog' docs/CONFIG.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/store.mjs }
    - { kind: path, ref: lib/morse/broker.mjs }
    - { kind: path, ref: lib/morse/attention.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: ops/morse_home.mjs }
    - { kind: path, ref: design/handoffs/EN-MWLHRRSZOVP1/Messages.dc.html }
  outputs:
    - { kind: interface, ref: "orbit morse log --messages", ac: [AC1] }
    - { kind: interface, ref: "messages.jsonl written at compaction, rotated and capped", ac: [AC2] }
    - { kind: interface, ref: "orbit morse status --details store sizes", ac: [AC3] }
    - { kind: interface, ref: "MESSAGES view", ac: [AC4] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC5] }
  effects:
    writes: ["lib/morse/store.mjs", "lib/morse/messages.mjs", "lib/morse/attention.mjs", "ops/morse.mjs", "ops/morse_home.mjs", "ops/morse_panel.mjs", "docs/MORSE.md", "docs/CONFIG.md", "tests/morse-messages.test.mjs"]
    changes: [cli-surface, config-schema, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 18.701887, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 464, cache_creation: 467474, cache_read: 56613694, output: 181875 }, context_pct: 42.9 }
---

The operator asked on 2026-11-18 to see what Morse receives and sends, for debugging, for audit and out of curiosity. The condition is that it adds no lag, no tokens and no GitHub Actions cost, and that its files cannot grow without bound.

Morse records every message today (`message.accepted` and `message.delivered`, with a stamped sender and a body of at most 4 KB), and every question with its decision and receipts. But nothing shows them well, and nothing keeps them:

- Activity lists the last 500 events and shows a message only as "message accepted".
- `orbit morse inbox` shows the caller's own messages, and nobody else's.
- Compaction folds the journal into its checkpoint at 4 MB.
- `prune` then drops delivered messages 7 days after delivery.
- The evidence export covers turns, questions, grants and guidance, but not messages.

This task fixes that at no cost on the hot path. The log is written only when compaction folds records the journal already holds. It is read only on request, needs no model, and stays local and git-ignored, so nothing reaches CI. The tests use small caps and an injected clock.

The design for the MESSAGES view is in design/handoffs/EN-MWLHRRSZOVP1/ (the Messages artboard of the HOME and Morse canvas). Where EN-MWLHOZK9WX26's console has landed, the view opens from it with `v`. Otherwise it opens from the MORSE panel.
