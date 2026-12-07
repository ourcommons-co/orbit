---
id: T-MXAB59TZHMU8
title: "Add the Ops BUGBASH entry and complete docs/BUGBASH.md into one unified guide"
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
    text: "The WORK section places a BUGBASH row alongside EINSTEIN and ARISTOTLE (`ops/menu_sections.mjs`, `ops/ops_view.sh`, `ops/ops_menu.zsh`, `ops/help_view.mjs`, `ops/menu_state.mjs`). Enter offers hunt (with an optional focus), approve a waiting plan, and drain an approved bugbash initiative, each by running the commands of the earlier tasks. The WORK row placement and zsh wiring are pinned consistently in tests/ops-menu-sections.test.mjs and tests/ops-ui.test.mjs, with zsh -n clean on the changed files."
    check:
      command: "grep -q 'BUGBASH' tests/ops-menu-sections.test.mjs && node --test tests/ops-menu-sections.test.mjs tests/ops-bugbash.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: "docs/OPS-MENU.md updates the Grouped Ops menu WORK row order alongside EINSTEIN and ARISTOTLE, has a BUGBASH section, and its 'Behaviour the tests pin' list names tests/ops-bugbash.test.mjs. docs/BUGBASH.md (created in T-MXAB580TM4RP and extended in T-MXAB58FTR9JT, T-MXAB58WCQHLK, T-MXAB597NJB5K, and T-MXAB59JRSQSG) is completed here into one unified guide from hunt to bash, with valid Markdown links and anchors (`tests/operator-docs.test.mjs`). changelog.d/t-mxab59tzhmu8.md has one bullet."
    check:
      command: "grep -q 'BUGBASH' docs/OPS-MENU.md && grep -q 'tests/ops-bugbash.test.mjs' docs/OPS-MENU.md && test -f docs/BUGBASH.md && test -f changelog.d/t-mxab59tzhmu8.md && node --test tests/operator-docs.test.mjs"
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
    - { kind: path, ref: "ops/menu_sections.mjs", ac: [AC2] }
    - { kind: path, ref: "tests/ops-bugbash.test.mjs", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC3] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC3] }
  effects:
    writes:
      - "ops/bugbash_view.mjs"
      - "ops/menu_sections.mjs"
      - "ops/ops_view.sh"
      - "ops/help_view.mjs"
      - "ops/menu_state.mjs"
      - "ops/*.zsh"
      - "tests/ops-bugbash.test.mjs"
      - "tests/ops-menu-sections.test.mjs"
      - "tests/ops-ui.test.mjs"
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

The operator's front door to the bugbash in Ops, alongside EINSTEIN and ARISTOTLE in WORK: start a hunt on demand, approve a waiting plan in one sitting, and watch a live bash with each bug's rung on the ladder, while completing `docs/BUGBASH.md` (created in T-MXAB580TM4RP) into one unified guide. The view only reads; dispatch remains the operator's through the drain and its grant.

## Decisions carried from the seedling

Operator decision (2026-12-05): the operator approves the proposed bugbash plan as a whole (dropping or editing items) before any task is minted; only then is the drain runnable. Supersedes the earlier same-day decision that each finding is qualified one by one in a pool. Chosen over per-finding qualification and over auto-minting with the drain start as the only gate. Selection still stays with the operator, consistent with the Einstein decision of 2026-11-04.
Operator decision (2026-12-05): a hunt starts on demand, with an optional focus (an area, or changes since a ref); no schedule or post-merge trigger in v1.
Operator decision (2026-12-07): clarify in title/AC3 that docs/BUGBASH.md (created in T-MXAB580TM4RP) is completed into one unified guide here, and ensure WORK menu placement alongside EINSTEIN and ARISTOTLE updates ops/menu_sections.mjs, docs/OPS-MENU.md, tests/ops-menu-sections.test.mjs, and tests/ops-ui.test.mjs consistently per the pre-drain Socrates critique of T-MXAB5A9S9HAV (chosen over conflicting WORK order against ARISTOTLE and duplicate docs/BUGBASH.md ownership).

Source note: ~/orbit-dev-ideas/2026-12-05-bugbash-feature.md (revision 3; handoff from `lib/seedling-intake.mjs --handoff`). Initiative: [T-MXAB5A9S9HAV](t-mxab5a9s9hav.md).
