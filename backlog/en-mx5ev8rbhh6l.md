---
id: EN-MX5EV8RBHH6L
title: Edit multiline Seedling intake in a local editor before sending
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - RS-MW1GTTRI4WX2
blocked_reason: null
created: 2026-12-02
origin: { by: agent, via: drain, drain: en-mx5em9pgiuc7 }
tags: [ui]
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "New seedling opens a private local editor before multiline entry. The recent picker advertises that route before typing, and still resumes a saved note or accepts a short unmatched query. With and without fzf, Claude and Codex get the confirmed body once, with a separate one-line display label. MINT retains its short title and optional fifth mintBrief argument. Exercise real entry functions with fixture adapters."
    check:
      command: "grep -q 'Seedling and MINT submit the confirmed body' tests/seedling-composer.test.mjs && node --test tests/seedling-composer.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "Typing and pasting a long UTF-8 draft, including indentation, internal blank lines, trailing newlines and a literal scissors line, survive save, Edit again and Send. In a narrow PTY, navigate back to an earlier line, edit it, resize, navigate to the last line and edit there. Assert both visible viewport contents at the corresponding cursor positions via terminal rendering or a recorded visual check and exact returned bytes. Include a two-line prefill. Record editor and terminal versions and any unverified hosts."
    check:
      command: "grep -q 'navigate and resize a prefilled draft' tests/seedling-composer.test.mjs && node --test tests/seedling-composer.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: "Honor VISUAL then EDITOR, offer installed nano-compatible editing when unset, and explain the short-input fallback if unavailable. A missing editor, early GUI return, editor error, failed draft read or missing TTY sends nothing. Preserve the initial or last saved private draft for retry; reopen without retyping. Save or quit alone never sends. Explicit discard, blank Seedling, and empty optional MINT description have distinct tested outcomes. Clean up on send/discard without removing source notes."
    check:
      command: "grep -q 'recover the saved draft before sending' tests/seedling-composer.test.mjs && node --test tests/seedling-composer.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: "The Seedling and MINT sections and key hints teach how to open, save, edit again, send, cancel and recover, with the short-input route and blocking-editor requirement. Pin the guide against the actual new choices and add the adopter-facing fragment."
    check:
      command: "test -s changelog.d/en-mx5ev8rbhh6l.md && grep -qi 'edit again' docs/OPS-MENU.md && node --test tests/seedling-composer.test.mjs"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes ci-ok. Check affected tests and changed zsh syntax locally and record the CI run, SHA and result in the PR body."
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: doc, ref: docs/research/seedling-composer.md, from: RS-MW1GTTRI4WX2 }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/brainstorm_brief.mjs }
  outputs:
    - { kind: interface, ref: "New seedling and compatibility MINT editor handoff", ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/seedling-composer.test.mjs, ac: [AC1, AC2, AC3, AC4] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
  effects:
    writes: [ops/agents.zsh, ops/brainstorm.mjs, ops/brainstorm_brief.mjs, "ops/*composer*", "lib/*composer*", "tests/*composer*", tests/ops-ui.test.mjs, tests/ops-brainstorm.test.mjs, tests/ops-backlog.test.mjs, tests/ops-tooling.test.mjs, "tests/fixtures/seedling-composer/**", docs/OPS-MENU.md, changelog.d/en-mx5ev8rbhh6l.md, "backlog/*.md"]
    changes: [ops-view]
  capabilities: { required: [node-tests, shell-zsh], tier_hint: standard }
  consequence: low
  complexity: complex
---

A long idea needs an editable document before Orbit starts the interview. RS-MW1GTTRI4WX2 records the operator's visibility report, the exact paste that loses a separator in fzf, and the current local editor round-trip. Implement the proposed handoff in docs/research/seedling-composer.md. Keep provider feedback after Send and the existing project mint/mintBrief adapter contract. An editor cannot recover unsaved keystrokes after it crashes. Recovery here covers the original prefill and content actually saved.

The only prerequisite is the research and contract in RS-MW1GTTRI4WX2. EN-MW1GTT08VOEV supplies the existing adaptive brief. EN-MW1GTTDN5FST changes menu membership independently. The retired Morse proposal UI, preview opener and historical paste fixes need no changes. BF-MX88WSZ3IS4W repairs the line editor's display in the same callers (text erased at the first wrap, the hint drawn after the prompt); neither task waits on the other, and whichever lands second rebases over the first. Five points cover reuse of one editor handoff plus two callers, draft recovery and viewport testing.

## Tests that prove it

Use tests/helpers/ops-menu-pty.mjs for real keystrokes and tests/helpers/ops-fixture.mjs for a scratch project with separate temporary home and fake provider or mint adapter. Exercise the host caller end to end up to the launch boundary. Assert the emitted body and arguments, document and viewport contents, status and cleanup. Drive a real editor on a private file for navigation and resize. Use a fixture editor to force exit, missing-file and delayed-write paths. Pair documentation assertions with the actual menu controls. Check the existing fast-topic and MINT long-description tests against the new entry points. Treat a screen observation as evidence only for its recorded environment.

## Source decisions

Operator decision (2026-11-04): Seedling is the single operator entry point, with depth scaled to uncertainty: quick qualification for a clear, evidenced fix and fuller brainstorming for an uncertain idea. Chosen over a full interview and research sequence for every idea.

Operator decision (2026-11-04): Ordinary structured conversational feedback after a freestyle reply is sufficient; proactive suggestions while typing are not required. Explore whether Seedling should maintain mandatory fields/stages regardless of reply format, consulting the design map on early specification and idea development. The typing symptom is earlier text becoming invisible on a new line in a recalled Seedling or MINT description prompt, while the full input still submits.
