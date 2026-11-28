---
id: EN-MWLIADRAYWH6
title: "Morse lanes: keep conversation out of formal instructions, and prove it"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - BF-MWK1WKDY0LW4
  - BF-MWK1WNTJ42C1
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A guard test fails if conversation ever reaches a decision: 'no discussion text reaches a question prompt' in tests/morse-quarantine.test.mjs writes a discussion whose turns and summary carry a unique marker, then builds every prompt the host makes for a worker's question (`promptFor`, and the reuse and reconcile paths) and asserts that the marker is in none of them, and that `recorded_decisions` and guidance hold only operator-recorded records."
    check:
      command: "grep -q 'no discussion text reaches a question prompt' tests/morse-quarantine.test.mjs && node --test tests/morse-quarantine.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "Worker-written text in a conversation prompt is quoted as data. `discuss` puts waiting questions' items, task titles and attachments in a fenced untrusted-data block with a per-turn nonce and the instruction to treat it as data, as question reasoning does, and the operator's message stays outside it. The test 'worker text in a conversation is fenced as data' covers a question whose text tries to instruct Morse."
    check:
      command: "grep -q 'worker text in a conversation is fenced as data' tests/morse-quarantine.test.mjs && node --test tests/morse-quarantine.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: behaviour-test
    text: "Guidance says where it came from and asks for an expiry. A note drafted from a conversation reply records `derived_from: { discussion, turn }`, and a hand-typed one records `derived_from: null`; both are still the operator's (`by: operator`) and still pass the conflict review. Saving asks for an expiry each time (a date, `for this task`, or `until withdrawn` chosen explicitly), so no note is open-ended by default. `orbit morse note` keeps working and takes `--until never` for the explicit choice. The test 'guidance records its source and its expiry choice' covers both sources, the prompt and the CLI."
    check:
      command: "grep -q 'guidance records its source and its expiry choice' tests/morse-quarantine.test.mjs && node --test tests/morse-quarantine.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: docs-updated
    text: "docs/MORSE.md's 'Conversation and standing guidance' states the lane rule (conversation is read by conversation only; decisions read grant, guidance, recorded decisions and evidence), the fencing, `derived_from` and the expiry prompt, and names the guard test."
    check:
      command: "grep -q 'derived_from' docs/MORSE.md && grep -q 'no discussion text reaches a question prompt' docs/MORSE.md"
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
    - { kind: path, ref: lib/morse/reasoning.mjs }
    - { kind: path, ref: lib/morse/discussion.mjs }
    - { kind: path, ref: lib/morse/guidance.mjs }
    - { kind: path, ref: lib/morse/contracts.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
  outputs:
    - { kind: interface, ref: "quarantine guard test", ac: [AC1] }
    - { kind: interface, ref: "fenced worker text in conversation", ac: [AC2] }
    - { kind: interface, ref: "guidance derived_from and expiry prompt", ac: [AC3] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC4] }
  effects:
    writes: ["lib/morse/discussion.mjs", "lib/morse/guidance.mjs", "lib/morse/contracts.mjs", "lib/morse/store.mjs", "ops/morse.mjs", "ops/morse_panel.mjs", "docs/MORSE.md", "tests/morse-quarantine.test.mjs"]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 10.777831, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 306, cache_creation: 347023, cache_read: 29184113, output: 108180 }, context_pct: 30.8 }
---

The operator asked on 2026-11-18 that talk, answer and guidance stay safely apart. The code already keeps conversation out of decisions: `promptFor` reads the grant, guidance, the question, its task, recorded decisions and evidence, never a discussion. This task pins that with a test so it cannot erode, and closes the three gaps found. Worker text reaches the conversation prompt unfenced. A note pasted from a reply has no record of where it came from. And a note has no expiry unless one is typed. Operator decision (2026-11-18): ask for an expiry each time a note is saved. The console side (labels for who wrote each text, 'draft from this reply', the talk-names-a-question hint and the 'decisions read' line) is in EN-MWLHOZK9WX26.
