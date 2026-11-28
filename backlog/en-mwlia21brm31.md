---
id: EN-MWLIA21BRM31
title: "Mint proposals through Morse: an agent proposes, the operator picks Mint it, Edit first or Discard"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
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
    text: "`orbit morse propose-mint --title T --summary S [--why W] [--type EN|BF|NF|...] [--task <origin id>]` from an enrolled session records a `MintProposal` (closed contract in lib/morse/contracts.mjs, bounded: title 120, summary 2,000, why 1,000 characters), stamped with its sender, and prints its id; it is refused outside an enrolled session. The same draft offered twice by one session for one origin task is one proposal. The proposal is a question of class `scope` with the fixed options Mint it, Edit first and Discard, and authority `operator` whatever the grant says: Morse may add a recommendation and never answers it. The test 'an agent proposes a mint and only the operator decides it' in tests/morse-mint-proposal.test.mjs covers record, dedupe, the bounds, the refusal outside a session and that the host never answers it at any stage."
    check:
      command: "grep -q 'an agent proposes a mint and only the operator decides it' tests/morse-mint-proposal.test.mjs && node --test tests/morse-mint-proposal.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "Choosing Mint it (in FOR YOU, the MORSE panel or the console, through the reviewed answer picker) opens MINT's existing interview in a new tab with the draft prefilled, `origin: { by: agent, via: morse, session, proposal }` on the task it writes; Edit first opens the same interview with the draft editable and marked unreviewed; Discard closes the proposal with a reason. Nothing is minted without the interview's own confirmation, and the proposer is told the outcome at its next turn boundary as a Morse message. The test 'Mint it opens MINT prefilled and the task records where it came from' drives the three choices over a fixture project with a stubbed tab opener."
    check:
      command: "grep -q 'Mint it opens MINT prefilled and the task records where it came from' tests/morse-mint-proposal.test.mjs && node --test tests/morse-mint-proposal.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: docs-updated
    text: "docs/MORSE.md gains 'Mint proposals' (the command, the bounds, the fixed options, operator-only authority, the outcome message), docs/CONFIG.md's built-in backlog origin list names `via: morse`, and the Claude and Codex briefs that tell an agent to suggest follow-up work point it to `orbit morse propose-mint` where Morse is enabled."
    check:
      command: "grep -q 'propose-mint' docs/MORSE.md && grep -q 'via: morse' docs/CONFIG.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/broker.mjs }
    - { kind: path, ref: lib/morse/contracts.mjs }
    - { kind: path, ref: lib/morse/triage.mjs }
    - { kind: path, ref: ops/backlog_mint.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: design/handoffs/EN-MWLIA1RY0EYM/ClickPickers.dc.html }
  outputs:
    - { kind: interface, ref: "orbit morse propose-mint and the MintProposal contract", ac: [AC1] }
    - { kind: interface, ref: "Mint it / Edit first / Discard", ac: [AC2] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC3] }
  effects:
    writes: ["lib/morse/broker.mjs", "lib/morse/contracts.mjs", "lib/morse/triage.mjs", "lib/morse/store.mjs", "ops/morse.mjs", "ops/morse_panel.mjs", "ops/backlog_mint.mjs", "ops/for_you.mjs", "chain/briefs/", "docs/MORSE.md", "docs/CONFIG.md", "tests/morse-mint-proposal.test.mjs"]
    changes: [cli-surface, backlog-schema, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 115.215092, session: d1264255-bc31-4125-a03d-3ae4949067dd, usage: { input: 2064, cache_creation: 1414627, cache_read: 448051398, output: 713977 }, context_pct: 44.9 }
---

When an agent wants a follow-up task today it says so in its transcript, and the operator retypes or pastes it into MINT. This makes the proposal a record the operator answers with one choice. It deliberately does not let a click run MINT unattended: the interview still asks and confirms, and minting without an interview stays with EN-MW1GTUWDR4DW (quality-gated agent minting). A clickable `orbit://` link was rejected: Cmd+click hands the link to macOS, so any text printed in any terminal could launch Orbit actions.

The design is on the canvas "Orbit HOME · split deck with Morse console" (https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP), artboards ClickPickers and ClickSurfaces, recorded in design/handoffs/EN-MWLIA1RY0EYM/ (HANDOFF.md, the two exports and DESIGN-NOTES.md). The rule for every member: a single click or key only selects or focuses; anything that writes a record or starts an agent needs a second act (Enter, a double-click, or the confirm on a review screen). Text an agent or worker printed never becomes a clickable action.

## Agent decisions

Agent decision (2026-11-19, yolo): each choice closes the proposal, and the proposer learns the outcome from a Morse notice (correlated to the proposal) rather than from the answer's delivery. Why: a decided question stays in FOR YOU while no host delivers it, and AC2 asks for a Morse message at the next turn boundary. Alternatives: leave the decision to be delivered as an answer (rejected: it lingers as waiting, and a proposer that never awaits it learns nothing); a new message kind (rejected: notice already reaches a session at its boundary).
Agent decision (2026-11-19, yolo): the task's origin reaches the mint command in ORBIT_MINT_ORIGIN and originOf refuses any shape but a Morse proposal's. Why: the interview runs the project's mint command unchanged, and an env stamp is how a drain's origin already arrives. Alternatives: a --origin flag on backlog_mint.mjs (rejected: a project's own mint command would not take it); stamping the task after minting (rejected: a second write the operator did not confirm).
Agent decision (2026-11-19, yolo): briefs point to propose-mint from ops/task_brief.mjs (the Claude and Codex task briefs) where the project has Morse on, not from the yolo FOUND_WORK_STEP. Why: in yolo an agent mints found work itself, and the step is shared text the yolo rules print. Alternatives: change FOUND_WORK_STEP (rejected: changes the printed yolo rules for every project); change chain/briefs/AGENT.md (rejected: a chain brief change needs its own attributable PR).
