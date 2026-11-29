---
id: NF-MWU26XEE22IT
title: Send Morse questions to the operator's phone and take the answers back over the chosen channel
type: NF
status: WONTFIX
owner: agent
stream: implement
kind: feature
points: 8
depends_on: [NF-MWU26X3R2TV3]
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: >-
      One sender process per project, started by the operator and holding a lease, sends each question that
      newly needs the operator over the chosen channel and reads replies by outbound requests alone, with Ops
      closed and with the Morse host stopped. It follows the notify delay and hourly cap but keeps its own
      receipts: a question is pending, sent or failed for the phone apart from the desktop record, a capped or
      failed send is retried, and a crash between sending and recording at most repeats a push whose reference
      is the same. It resumes after sleep or a restart, and withdraws or marks a question answered elsewhere. A
      push says when the host is stopped. Named test over a fake channel server: 'the phone sender works with
      Ops closed'.
    check:
      command: "grep -q 'the phone sender works with Ops closed' tests/morse-phone.test.mjs && node --test tests/morse-phone.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: >-
      What leaves the machine is exactly what the operator chose, per project, off by default: control
      characters removed, each part cut, no credential, path or worktree unless the question's own text holds
      it, and nothing for a question the remote contract refuses beyond the words that one needs the operator at
      the Mac. Named test: 'only the chosen text leaves the machine'.
    check:
      command: "grep -q 'only the chosen text leaves the machine' tests/morse-phone.test.mjs && node --test tests/morse-phone.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: >-
      Free text is saved only after the operator confirms it in a second message. A reply counts only from the
      paired sender identity and names an unexpired single-use reference; every other update is dropped and
      counted. A channel outage, a rejected credential and a rate limit are each shown in orbit morse status and
      never lose a question, which stays in FOR YOU. The credential is read from a 0600 file or the Keychain,
      never from the repository, argv or the journal. Named tests: 'a reply from another sender is dropped',
      'dictated text waits for its confirmation'.
    check:
      command: "grep -q 'a reply from another sender is dropped' tests/morse-phone.test.mjs && grep -q 'dictated text waits for its confirmation' tests/morse-phone.test.mjs && node --test tests/morse-phone.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: >-
      Review item: docs/MORSE.md, "Remote answers", records one real question answered by a tap and one by
      dictation on a real phone, and what the paired watch showed and accepted, before the feature is called
      delivered; a watch that cannot answer is said so and routed to the operator. It and docs/CONFIG.md
      describe setup for a new adopter, what is sent and who can read it, pairing, what to do about a lost
      phone, and how to turn it off; no account, device or topic is named in the repository.
    check:
      command: "grep -q 'lost phone' docs/MORSE.md && grep -q 'morse.phone' docs/CONFIG.md"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes the required ci-ok run; its run id, head SHA and result are in the PR body.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: interface, ref: "the remote-answer contract (docs/MORSE.md, Remote answers)", from: NF-MWU26X3R2TV3 }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: lib/morse/attention.mjs }
    - { kind: doc, ref: docs/research/ghostty-fork-decision.md }
  outputs:
    - { kind: interface, ref: "the phone sender", ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: "docs/MORSE.md, Remote answers", ac: [AC4] }
  effects:
    writes: ["lib/morse/phone.mjs", "ops/morse.mjs", "plugin/lib/config.mjs", "tests/morse-phone.test.mjs", "docs/MORSE.md", "docs/CONFIG.md", "changelog.d/*.md", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence (it writes plugin/lib/config.mjs) and a complex task; it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Its spec inputs now also name the remote-answer contract NF-MWU26X3R2TV3 defines: this task records phone
answers through that contract and into its "Remote answers" section, which is why it depends on that task, but
the inputs did not say so. Every non-suite check was run at this head and fails today, as it should.

Selected by NF-MWU197UTO06S; the evidence and the reasons are in docs/research/ghostty-fork-decision.md ("Phone and watch").

Operator decision (2026-11-24): the phone and watch side starts with notify and answer: a push when an agent needs the
operator, and a Morse question answered by a tap or dictation. Considered: notify only, and a full terminal on iPhone.

Sends question text off the machine through a third party, so nothing here starts before the operator chooses the channel
and the text. Watch delivery and dictation on the chosen channel are unqualified: try one real question on a real phone
and watch before anything else. Configuration key names here are proposed.

Operator decision (2026-11-26): decision 3 of docs/research/ghostty-fork-decision.md is a Telegram bot (the Mac long-polls, pairing by a first message; Telegram can read the text). Decision 4: the question's own text and options may leave, control characters removed and each part cut, per project and off by default. Unblocked; it still waits on NF-MWU26X3R2TV3.
