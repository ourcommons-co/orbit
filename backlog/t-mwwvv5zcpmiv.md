---
id: T-MWWVV5ZCPMIV
title: Offer Gemini in the dispatch chooser and an interactive agy tab
type: EN
kind: ops-view
status: DONE
owner: agent
stream: implement
points: 3
depends_on: [T-MWWVV57PZYIT]
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "The dispatch chooser (ops/router_dispatch_choice.mjs, the BACKLOG d key) offers a 'Gemini (via Antigravity), headless' row whose preview names the pinned profile it would run and every readiness reason from pinnedProfileReady when it cannot, built by a pure function tested over fixture activations; choosing it runs the same pinned dispatch as orbit dispatch --headless --provider antigravity --profile carbon-medium. The case 'the chooser offers Gemini with its readiness' in tests/router-dispatch-choice.test.mjs covers ready, not activated and yolo off."
    check:
      command: "grep -q 'the chooser offers Gemini with its readiness' tests/router-dispatch-choice.test.mjs && node --test tests/router-dispatch-choice.test.mjs tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md describes the Gemini chooser row next to the DeepSeek one, and its 'Behaviour the tests pin' list names the new case."
    check:
      command: "grep -q 'Gemini (via Antigravity), headless' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: view-test
    text: "orbit router report's gate summary (lib/router/report.mjs, gatesForReport) lists every registry harness, Antigravity included, instead of a hard-coded claude, codex and mirror: with a current activation whose gates cover antigravity, the report line reads 'antigravity: automatic available by exception (G1 pass, ...)'. The case 'the report's gate summary names every harness' in tests/router-report.test.mjs covers it."
    check:
      command: "grep -q \"the report's gate summary names every harness\" tests/router-report.test.mjs && node --test tests/router-report.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/router_dispatch_choice.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
  outputs:
    - { kind: interface, ref: ops/router_dispatch_choice.mjs Gemini row, ac: [AC1] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC2] }
    - { kind: interface, ref: lib/router/report.mjs gatesForReport surfaces, ac: [AC4] }
  effects:
    writes: [ops/router_dispatch_choice.mjs, ops/agents.zsh, tests/router-dispatch-choice.test.mjs, docs/OPS-MENU.md, lib/router/report.mjs, tests/router-report.test.mjs]
    changes: [ops-view]
  capabilities: { required: [node-tests, shell-zsh], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a217cd-29ea-7d23-95dc-d8226c0bdd9a, usage: { input: 106226, cache_read: 4884864, output: 12496 }, context_pct: 44.5 }
---

NF-MWWRKC0OCHUR made Gemini reachable from the command line only: `orbit dispatch <id> --headless --provider
antigravity --profile <id>`. The BACKLOG dispatch chooser has a "DeepSeek (via Codex), headless" row with a readiness
preview (ops/router_dispatch_choice.mjs, ops/agents.zsh); Gemini has none. Add the same row for Gemini, defaulting to
`carbon-medium`, with its readiness reasons in the preview. An interactive `agy` tab (resume of a Gemini conversation
in the operator's terminal) is the second half of the operator's deferred scope. Mint it separately if the row lands
first, because an interactive session under the operator's HOME would read their own Google sign-in, and that needs
its own decision.

Found during the Gemini activation (2026-11-26): `orbit router report`'s gate summary loops over `['claude', 'codex', 'mirror']`
(lib/router/report.mjs, gatesForReport), so an activated Antigravity, whose gates are in place, never appears there.
Read the surfaces from chain/harnesses.mjs instead (AC4).

Agent decision (2026-11-26, yolo): ship the headless row and track interactive resume in T-MWXIVW7VC0S2. Why: the headless path already has an authorized Google worker identity and interactive resume needs its own identity decision. Alternatives: open agy under the operator's HOME now (rejected: that could use their personal Google sign-in); delay the chooser until interactive resume is decided (rejected: the chooser can already use pinned dispatch).
