---
id: EN-MWLH4B6G3RWH
title: "Morse: queue the operator's conversation behind question turns instead of refusing it"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - BF-MWK1WKDY0LW4
  - BF-MWK1WNTJ42C1
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A message sent while a reasoning turn is running is recorded as queued (`conversation.queued`, with its discussion, its text and its attachments' hashes) and acknowledged with its position, instead of `reserveTurn`'s 'try again' refusal. Each discussion holds at most 5 queued messages, each at most 6,000 characters, and a sixth is refused with the limit named. The queue survives a restart because it is in the journal. `orbit morse chat cancel <id>` and the panel's cancel remove a queued message that has not started, and a cancel after it has started is refused with the reason. The test 'a busy Morse queues the message instead of refusing it' in tests/morse-queue.test.mjs covers queue, cap, restart and cancel."
    check:
      command: "grep -q 'a busy Morse queues the message instead of refusing it' tests/morse-queue.test.mjs && node --test tests/morse-queue.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "Questions run first. A queued conversation turn starts only when no question can be reasoned about now (no open question under its attempts with the grant and budget allowing it), and a question that arrives while messages are queued is reasoned about before them. A conversation turn never preempts or cancels a running question turn, and it never takes more than its share of the budget: the next queued message waits while starting it would leave fewer than `morse.conversationReserve` reasoning turns this hour (default 5) for questions. The test 'a question that arrives later still runs before the queued conversation' covers the ordering and the reserve, with an injected clock and a fixture model."
    check:
      command: "grep -q 'a question that arrives later still runs before the queued conversation' tests/morse-queue.test.mjs && node --test tests/morse-queue.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: behaviour-test
    text: "The running host drains the queue: after a tick's question work, it starts at most one queued conversation turn, in FIFO order across discussions, and records its reply in the discussion as `orbit morse chat` does today. With no host running, an open panel drains it the same way while it is open. Closing the panel leaves the queue for the host or the next panel. A queued message whose discussion's guidance or grant changed while it waited runs against the current snapshot, and its reply notes the change, as `discuss` does now. `orbit morse status --json` lists the queue (id, discussion, position and age, without the text unless `--details` is passed). The test 'the host drains one queued message per tick after questions' covers host and panel draining."
    check:
      command: "grep -q 'the host drains one queued message per tick after questions' tests/morse-queue.test.mjs && node --test tests/morse-queue.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: docs-updated
    text: "docs/MORSE.md's 'Conversation and standing guidance' says what queuing does: questions first, the reserve, the cap, cancel, and that a queued message is still advice. docs/CONFIG.md lists `morse.conversationReserve`. Neither says any more that a busy Morse refuses a message."
    check:
      command: "grep -q 'conversationReserve' docs/MORSE.md && grep -q 'conversationReserve' docs/CONFIG.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/turns.mjs }
    - { kind: path, ref: lib/morse/discussion.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: lib/morse/store.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
  outputs:
    - { kind: interface, ref: "conversation.queued / conversation.cancelled journal records", ac: [AC1] }
    - { kind: interface, ref: "orbit morse chat cancel", ac: [AC1] }
    - { kind: interface, ref: "question-first ordering and the conversation reserve", ac: [AC2] }
    - { kind: interface, ref: "orbit morse status --json queue", ac: [AC3] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC4] }
  effects:
    writes: ["lib/morse/turns.mjs", "lib/morse/discussion.mjs", "lib/morse/host.mjs", "lib/morse/store.mjs", "lib/morse/contracts.mjs", "ops/morse.mjs", "ops/morse_panel.mjs", "docs/MORSE.md", "docs/CONFIG.md", "tests/morse-queue.test.mjs"]
    changes: [cli-surface, config-schema, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.234652, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 142, cache_creation: 266565, cache_read: 9399222, output: 61086 }, context_pct: 22.6 }
---

Today the operator's conversation, question triage and document reviews share one reasoning slot (lib/morse/turns.mjs). While a turn runs, `reserveTurn` throws "Morse is considering another request; try again when it finishes", so talking to Morse during busy periods fails, and conversation spends the same hourly budget the workers' questions need. The HOME redesign (design/home-morse-console-proposal-2026-11-18.md in the project; canvas "Orbit HOME · split deck with Morse console") gives the operator a talk lane that is always available. This task makes that true without letting conversation delay a worker: messages queue, questions always run first, and a reserve of turns is kept for questions.

The journal is format 2. These are new record types, so an old reader refuses them rather than dropping them (docs/MORSE.md, "Activity and evidence retention"); say so in the changelog fragment (`changelog.d/EN-MWLH4B6G3RWH.md`). Document reviews keep today's refusal: a review is an explicit action and can wait for a free slot.

Operator decision (2026-11-18): the sizing and spec stand as written: a reserve of 5 reasoning turns per hour for questions, at most 5 queued messages per discussion, and no expiry for a queued message.

Order: this lane owns lib/morse/**, so it runs after the stage 1 tasks of EN-MWK1WQUCI4XH that still edit it (BF-MWK1WKDY0LW4, BF-MWK1WNTJ42C1), and it can run beside the components branch (ops/morse_home.mjs, which writes no lib file). The console's queued row reads the new state once both have landed.
