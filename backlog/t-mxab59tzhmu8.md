---
id: T-MXAB59TZHMU8
title: "Add the Ops BUGBASH entry and docs/BUGBASH.md"
type: NF
status: TODO
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on:
  - T-MXAB58FTR9JT
  - T-MXAB597NJB5K
  - T-MXAB59JRSQSG
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-bugbash-feature.md", session: f2a80755-2045-4bf2-957c-0503a11d4537 }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: "ops/bugbash_view.mjs builds the view from fixture rows as pure functions: hunts (run, sources, outcome, findings, cost), plans awaiting approval, and for a live bash each member's rung n of N, attempts and budget used. tests/ops-bugbash.test.mjs pins them with ANSI stripped, and a named test 'view writes nothing' digests the fixture tree before and after."
    check:
      command: "grep -q 'view writes nothing' tests/ops-bugbash.test.mjs && node --test tests/ops-bugbash.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: view-test
    text: "The WORK section has a BUGBASH row after EINSTEIN. Enter offers hunt (with an optional focus), approve a waiting plan, and drain an approved bugbash initiative, each by running the commands of the earlier tasks. The zsh wiring is pinned in tests/ops-menu-sections.test.mjs, with zsh -n clean on the changed files."
    check:
      command: "grep -q 'BUGBASH' tests/ops-menu-sections.test.mjs && node --test tests/ops-menu-sections.test.mjs tests/ops-bugbash.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: "docs/OPS-MENU.md has a BUGBASH section and its 'Behaviour the tests pin' list names tests/ops-bugbash.test.mjs. docs/BUGBASH.md reads as one guide from hunt to bash. changelog.d/t-mxab59tzhmu8.md has one bullet."
    check:
      command: "grep -q 'BUGBASH' docs/OPS-MENU.md && grep -q 'tests/ops-bugbash.test.mjs' docs/OPS-MENU.md && test -f changelog.d/t-mxab59tzhmu8.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included; the final head's ci-ok run is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/einstein_view.mjs" }
    - { kind: path, ref: "ops/bugbash.mjs", from: T-MXAB58FTR9JT }
    - { kind: path, ref: "ops/bugbash_approve.mjs", from: T-MXAB597NJB5K }
    - { kind: path, ref: "ops/drain.mjs", from: T-MXAB59JRSQSG }
  outputs:
    - { kind: path, ref: "ops/bugbash_view.mjs", ac: [AC1] }
    - { kind: path, ref: "tests/ops-bugbash.test.mjs", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC3] }
  effects:
    writes:
      - "ops/bugbash_view.mjs"
      - "ops/*.zsh"
      - "tests/ops-bugbash.test.mjs"
      - "tests/ops-menu-sections.test.mjs"
      - "docs/OPS-MENU.md"
      - "docs/BUGBASH.md"
      - "changelog.d/t-mxab59tzhmu8.md"
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

The operator's front door to the bugbash in Ops, alongside EINSTEIN in WORK: start a hunt on demand, approve a waiting plan in one sitting, and watch a live bash with each bug's rung on the ladder. The view only reads; dispatch remains the operator's through the drain and its grant.

## Decisions carried from the seedling

Operator decision (2026-12-05): the operator approves the proposed bugbash plan as a whole (dropping or editing items) before any task is minted; only then is the drain runnable. Supersedes the earlier same-day decision that each finding is qualified one by one in a pool. Chosen over per-finding qualification and over auto-minting with the drain start as the only gate. Selection still stays with the operator, consistent with the Einstein decision of 2026-11-04.
Operator decision (2026-12-05): a hunt starts on demand, with an optional focus (an area, or changes since a ref); no schedule or post-merge trigger in v1.

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).
