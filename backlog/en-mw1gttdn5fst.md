---
id: EN-MW1GTTDN5FST
title: "Route operator task creation through Seedling and remove the MINT menu choice"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: ["EN-MW1GTT08VOEV"]
blocked_reason: null
created: 2026-11-04
origin: {"by":"operator","via":"seedling","note":"~/orbit-dev-ideas/2026-11-04-a-bunch-of-different-ideas-for-seedlings-and-min.md"}
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "For Orbit's built-in backlog, WORK exposes Seedling as the single normal operator idea/task-creation entry and no standalone MINT menu choice. Entering an idea routes to the staged Seedling flow; existing backlog dispatch/resume and parked/rejected outcomes are unchanged. Pure menu/view fixture assertions cover row membership, order and preview/help, and real zsh wiring tests confirm the selected action."
    check:
      command: "grep -q 'WORK has no MINT row and SEEDLING opens the staged flow' tests/seedling-entry.test.mjs && node --test tests/seedling-entry.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    text: "orbit backlog new, the shared orbit-mint skill, wt mint compatibility and project commands.mint/commands.mintBrief contracts remain usable. Custom-backlog or no-backlog projects receive an accurate supported path and never a falsely advertised writable built-in Seedling worktree. Older saved/resumed MINT work is still accessible through existing recovery paths. Fixtures cover built-in, custom-adapter, no-backlog, cancellation and stranded legacy tasks."
    check:
      command: "grep -q 'custom-backlog and no-backlog projects get a supported path, and legacy MINT work resumes' tests/seedling-entry.test.mjs && node --test tests/seedling-entry.test.mjs tests/orbit-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md, command help and the view's pinned behavior list describe Seedling as operator intake and the retained CLI/adapter compatibility route. CHANGELOG.md under Unreleased states what orbit update changes and how an operator/adopter can use the retained compatibility command/custom adapter. No docs claim legacy mint machinery was deleted."
    check:
      command: "test -f tests/seedling-entry-docs.test.mjs && test -f changelog.d/en-mw1gttdn5fst.md && node --test tests/seedling-entry-docs.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the required ci-ok whole-suite checks, including privacy scan and operator documentation tests. Record CI run id, head SHA and result in the PR body; leave local suite-green unset until that evidence exists. Follow repository affected-test and shell syntax checks; unit agents do not run npm test locally."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "the staged Seedling brief (ops/brainstorm_brief.mjs, lib/seedling-intake.mjs)", from: EN-MW1GTT08VOEV }
    - { kind: path, ref: ops/menu_sections.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/ops_view.sh }
    - { kind: path, ref: ops/agents.zsh }
  outputs:
    - { kind: path, ref: ops/menu_sections.mjs, ac: [AC1] }
    - { kind: path, ref: tests/seedling-entry.test.mjs, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: [ops/menu_sections.mjs, ops/ops_view.sh, ops/ops_menu.zsh, ops/agents.zsh, lib/operator-help.mjs, tests/seedling-entry.test.mjs, tests/seedling-entry-docs.test.mjs, tests/ops-menu-sections.test.mjs, tests/ops-ui.test.mjs, tests/ops-tooling.test.mjs, "tests/fixtures/review-coverage-extra/*.json", docs/OPS-MENU.md, changelog.d/en-mw1gttdn5fst.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23704-403c-76b2-a247-c19114d1bc2c, usage: { input: 145871, cache_read: 3346816, output: 13927 }, context_pct: 63.8 }
---

## Review note (2026-11-27, checked at the head after #1584)

Still wanted; nothing is done. A spec block was added and the three checks tightened.

The MINT row is still in the WORK section, drawn in ops/ops_view.sh and launched from ops/ops_menu.zsh, and
docs/OPS-MENU.md still lists it. The line references below have moved.

**One consumer the task does not mention.** Morse's answer picker opens MINT's interview with a draft filled in
(docs/OPS-MENU.md, from EN-MWLIA21BRM31). Removing the menu row must keep that route working.

Each check passed on a placeholder test file holding one passing test. AC1 now names the test 'WORK has no MINT
row and SEEDLING opens the staged flow'; AC2 names 'custom-backlog and no-backlog projects get a supported path,
and legacy MINT work resumes', and no longer runs tests/ops-ui.test.mjs whole, which takes over three minutes.
AC3's text asks for a line under Unreleased in CHANGELOG.md, which CI refuses in a pull request: write the
fragment changelog.d/en-mw1gttdn5fst.md, which the check now requires. All three fail today.

Existing tests pin the row (tests/ops-ui.test.mjs and tests/ops-menu-sections.test.mjs name MINT many times), so
they change with it. ops/ops_view.sh is a sh file: ShellCheck applies. A new test file needs its entry in the coverage map (tests/fixtures/review-coverage-extra/).

The edge to EN-MW1GTT08VOEV is a policy prerequisite, kept: the replacement path must be in place before the row
goes, though no check here reads that task's outputs. NF-MWYB9589QOU9 (`orbit mint --from`) is the command-line
route that stays; it overlaps and is not a prerequisite.

## Summary

The operator should not decide whether an idea deserves Seedling or manual MINT. Remove the separate MINT menu choice after the staged Seedling path exists, while preserving authoring APIs used by agents and adopters.

## Scope, evidence and tests

Start at ops/ops_menu.zsh and ops/agents.zsh (_wt_mint, _wt_brainstorm); inspect menu row construction rather than assuming a single label change is sufficient. Preserve unknown custom-adapter contracts; do not silently route a project into unsupported backlog writes. Existing docs/OPS-MENU.md:63-64 and 455-496 describe the two paths and compatibility surfaces. Keep this a view/wiring change, not a deletion of CLI functionality or a new backlog schema.

Use tests/ops-ui.test.mjs, tests/ops-brainstorm.test.mjs and tests/orbit-backlog.test.mjs fixture patterns. Prove view rendering is read-only; launcher effects run only against fixtures. Run zsh -n on changed zsh and shellcheck -S warning on changed sh/bash files. Test misleading enabled entries, cancellation and legacy resume, not merely absence of the word MINT.

## Dependencies and related work

Depends on EN-MW1GTT08VOEV because the replacement operator path must be in place first. RS-MW1GTTRI4WX2 concerns input usability and can progress independently. Historical: NF-MVHOHD043ECX, NF-MV8UWCMR8ZO6 and BF-MV8UWCMR0QBK.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Seedling is the single operator entry point, with depth scaled to uncertainty: quick qualification for a clear, evidenced fix and fuller brainstorming for an uncertain idea. Chosen over a full interview and research sequence for every idea.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

Agent decision (2026-11-04, yolo): Split delivery into seven tasks: stratified quality policy/evaluation design; adaptive Seedling intake; removal of the operator MINT menu choice; multiline composer investigation; bounded concurrent-split design; verified landing progress; and quality-gated free agent minting. Keep the last dependent on the policy task and the menu change dependent on adaptive intake. Why: the independent UI/lifecycle improvements can progress while classifier, composer and orchestration choices get evidence. Alternatives: one large implementation task (rejected: mixes independent surfaces and unresolved designs); research every topic before any implementation (rejected: delays the already-agreed intake and landing behavior).

Agent decision (2026-11-04, yolo): Preserve existing mint CLI and project adapter contracts while removing MINT as an operator menu choice. Why: Seedling becomes the normal operator entry without breaking the shared authoring machinery agents need. Document the changed default and compatibility escape route in CHANGELOG.md. Alternatives: delete the mint CLI and adapters (rejected: conflicts with agent reuse and breaks adopters); retain a separate MINT menu path (rejected: defeats the single-entry decision).

## Validation at mint

The proposed test/report paths are intentionally new. The non-suite commands guard those paths before running tests, so absent implementation fails instead of a zero-test run appearing green. No implementation or test success is claimed by this task draft. Canonical template: templates/kinds/ops-view.md.

Mint validation (2026-11-04): backlog lint passed across 791 task files. The main checkout's backlog CLI ran lint --run-checks EN-MW1GTTDN5FST in the assigned backlog worktree and returned 0 with no already-passing warnings; suite-green checks were intentionally skipped by that command. ready EN-MW1GTTDN5FST --json returned ready:true, unknown:false, reasons:[] (structural readiness only, not dependency clearance or proof of implementation). No done marks were set and no local whole-suite run was made.

## Implementation decisions

Agent decision (2026-12-03, yolo): Keep Seedling available for note-only intake and offer wt mint from that note when a custom backlog configures both mint commands. Why: the existing sandbox and adapter determine supported writes. Alternatives: disable Seedling without the built-in backlog (rejected: loses note-only intake); send every ready draft to wt mint (rejected: incomplete adapters cannot run the interview).

Agent decision (2026-12-03, yolo): Keep the existing interview and stranded recovery and use the current static test coverage map. Why: Morse is retired on this base (docs/MORSE.md), and tests/test-affected.test.mjs requires zero extra map files. Alternatives: reinstate the retired Morse picker (rejected: conflicts with the documented retirement); add a review-coverage-extra file (rejected: violates the current inventory test).
