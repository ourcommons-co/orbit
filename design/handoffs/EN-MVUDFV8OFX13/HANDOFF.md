---
task: EN-MVUDFV8OFX13
title: Make HOME the permanent first Ops landing item
created: 2026-10-30
inputs:
  - kind: task
    ref: backlog/en-mvudfv8ofx13.md
  - kind: note
    ref: ~/orbit-dev-ideas/2026-10-30-give-ops-panel-a-default-landing-item-atm-the-de.md
  - kind: source
    ref: ops/ops_menu.zsh
  - kind: source
    ref: ops/for_you.mjs
  - kind: map
    ref: MSAD-11A-MENU_TITLES_UNAMBIGUOUS
  - kind: map
    ref: PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES
output: design/handoffs/EN-MVUDFV8OFX13/
selected:
  artifact: null
  revision: null
  export: null
  sha256: null
---
# Design handoff for EN-MVUDFV8OFX13

A scoped design session works from the inputs above and writes only to this folder. It compares two or three alternatives,
then the one chosen is recorded here (artifact, revision and the export's hash) with
`orbit ui-design handoff select --task EN-MVUDFV8OFX13 --artifact <artifact> --revision <revision> --export <file in this folder>`.
Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.
No repository upload, no credential and no screenshot embedded merely to satisfy a format.

## Inputs
- task: backlog/en-mvudfv8ofx13.md
- note: ~/orbit-dev-ideas/2026-10-30-give-ops-panel-a-default-landing-item-atm-the-de.md
- source: ops/ops_menu.zsh
- source: ops/for_you.mjs
- map: MSAD-11A-MENU_TITLES_UNAMBIGUOUS
- map: PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES

## Output
- design/handoffs/EN-MVUDFV8OFX13/: the chosen artboard's export (PNG, PDF, HTML, zip) and this record

## UI design evidence

Preflight: `orbit ui-design preflight --provider codex` (2026-10-30, headless)
reported refero-skill unavailable, refero-mcp unavailable, claude-design unavailable.
The session's installed Refero skill and connected read-only MCP tools were usable;
live style, screen and flow searches/gets succeeded despite the CLI inventory result.

Map: MSAD-11A-MENU_TITLES_UNAMBIGUOUS applied to HOME's label and Enter behavior;
PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES retained for existing
actions (HOME needs no optional capability); SDAE-05-GIVEN_WHEN_THEN_CRITERIA
applied in SPEC.md. Queries and non-applicable UI guidance are recorded there.

Refero: Warp style `40a9c295-7a6f-48b3-ae15-2c4d171cf8fb`, Enode dashboard screen
`c0166bb9-b639-42d7-9c75-b09f1fa4aa56`, responsive HOME flow `12152`. Only persistent
navigation, empty overview and restrained semantic accents were adapted. Orbit's
existing terminal design remains the reference lock, without borrowed web styling.

Design: Claude Design artifact/revision/export sha256 pending; handoff check:
pending before implementation and after checks. The direct-build target is the
existing Ops revision plus the operator's specified change, recorded in SPEC.md.
This small navigation fix needs no new visual target or assets.

States: loading/missing and stale facts remain unavailable; healthy zero and
populated snapshots show the existing overview; capability gates are retained;
alert appearance/disappearance preserves focus or uses next-survivor/WORK recovery;
40/60/80-column layouts stay bounded. Enter refreshes HOME without closing Ops.

Comparison: pure 40/60/80-column and 8/24-line fixtures preserve the existing
bottom overview, row alignment and semantic labels. Real fzf PTY at 160 columns
checks startup, overview, Enter, section keys, focus and alert changes; the existing
Ops UI tests cover 40/60/80-column terminal layouts. No Claude Design export or
screenshot comparison is claimed.

Functional: `node --test tests/ops-home.test.mjs tests/ops-menu-sections.test.mjs
tests/operator-docs.test.mjs` passed (87 tests, no skips), including a real zsh
startup publication and the existing cache-only preview invariant. Full
affected-file and AC2 results are recorded in the PR body.

Accessibility: pure cell-width assertions and real fzf keyboard/PTY checks passed
for labels, focus order, divider skipping, Enter behavior and focus retention.
Existing focus and color roles are retained, with plain text conveying states.
No new contrast token; browser roles, browser zoom and a browser WCAG audit do not
apply to this terminal change. No screen-reader audit is claimed.

Skipped: Claude Design unavailable in Codex/headless; export remains pending.
Image generation and visual alternatives are outside the task's no-redesign scope.
