---
id: NF-MWU26X3R2TV3
title: Record a remote answer to a Morse question through the answer picker's host calls
type: NF
status: WONTFIX
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: >-
      A module takes a reply envelope and records it through answerPlan and saveAnswer (ops/morse_panel.mjs),
      the calls the answer picker makes, never through a path of its own and never as a correction. It refuses,
      writing nothing to the journal: an unknown or expired question reference, a reference whose submission
      token no longer matches, a question already delivered, applied, closed, cancelled or stale, an answer that
      is not one of the options where the question has options, free text over the bound or not confirmed by a
      second message, an unauthenticated or unpaired sender, and any question outside the eligibility rule: one
      item, not multi-select, not a mint proposal, and a class on a short allowlist (clarification, decision,
      scope). Everything else, an unknown class included, is answered at the Mac. Named test: 'a remote reply is
      refused when the question changed'.
    check:
      command: "grep -q 'a remote reply is refused when the question changed' tests/morse-remote.test.mjs && node --test tests/morse-remote.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: >-
      The same envelope delivered twice, before or after the answer is applied, after a crash between the
      journal write and the module's own record, and from two processes at once, leaves one decision and reports
      the first outcome each time. Named test: 'a replayed remote reply leaves one decision'.
    check:
      command: "grep -q 'a replayed remote reply leaves one decision' tests/morse-remote.test.mjs && node --test tests/morse-remote.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: >-
      No reply can set, widen or revoke a grant, change settings, start or stop a host, settle an action, answer
      a provider's permission prompt or send a message: the module exports no such call, and an envelope naming
      one is refused. Adversarial paraphrases of permission, landing, credential and deletion requests that the
      keyword triage misses are fixtures, each either refused or listed in docs/MORSE.md as a known miss. The
      operator can list and revoke a paired sender from a terminal; a revoked sender's earlier references are
      refused. The paired identity is the channel's (an account, not a device) and the record says so. An
      enrolled worker session can neither pair a sender nor submit an envelope. Named test: 'a remote reply can
      only answer'.
    check:
      command: "grep -q 'a remote reply can only answer' tests/morse-remote.test.mjs && node --test tests/morse-remote.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: >-
      docs/MORSE.md has a "Remote answers" section: the contract, every refusal, the eligibility rule and the
      paired-sender record, and that no channel ships with it.
    check:
      command: "grep -q 'Remote answers' docs/MORSE.md"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes the required ci-ok run; its run id, head SHA and result are in the PR body.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/morse/broker.mjs }
    - { kind: path, ref: lib/morse/answers.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
    - { kind: path, ref: ops/morse.mjs }
  outputs:
    - { kind: interface, ref: "the remote reply envelope and its outcome", ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: "docs/MORSE.md, Remote answers", ac: [AC4] }
  effects:
    writes: ["lib/morse/remote.mjs", "lib/morse/contracts.mjs", "ops/morse.mjs", "ops/morse_panel.mjs", "tests/morse-remote.test.mjs", "docs/MORSE.md", "changelog.d/*.md", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence and a complex task; it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

Selected by NF-MWU197UTO06S; the evidence and the reasons are in docs/research/ghostty-fork-decision.md ("Phone and watch", "Proposed answer contract").

Operator decision (2026-11-24): the phone and watch side starts with notify and answer: a push when an agent needs the
operator, and a Morse question answered by a tap or dictation. Considered: notify only, and a full terminal on iPhone.

This is the part that does not depend on the channel: the envelope, its checks and the journal write, over an in-process
transport. It opens no socket and sends nothing off the machine. `notOperator` (ops/morse.mjs) refuses an operator verb
without a terminal, so a reply must not go through the CLI, and the module must not weaken that check for anyone else.
`decide` without a token turns an identical answer to an applied question into a correction, so the token is required.

Operator decision (2026-11-26): approved as is, on unblock: it stays TODO as the channel-free contract and the prerequisite of NF-MWU26XEE22IT.
