# HOME implementation target

Revision: existing Ops at `13eddcd1358dad10913dd5fcc782066c84dc6e02`, plus the
operator's 2026-10-30 permanent HOME decision. This small navigation change uses
the existing terminal design system; it does not depend on a new visual artifact.
Claude Design export remains pending (no Codex/headless surface), not selected.

## Reference lock and decisions

Designing a permanent project overview for Ops operators in the terminal. Keep
the existing fzf rows, hidden IDs, preview, keyboard focus, semantic palette and
cell bounds. No image assets or web styling.

| Decision | Source | Application |
| --- | --- | --- |
| Permanent first destination, key 1 | Operator/task | HOME above optional FOR YOU, then keys 2–4 unchanged |
| Restrained semantic accents | Refero Warp style `40a9c295-7a6f-48b3-ae15-2c4d171cf8fb` | Retain Orbit info/warn/accent roles; no borrowed palette |
| Overview remains in empty states | Refero Enode screen `c0166bb9-b639-42d7-9c75-b09f1fa4aa56` | Keep HOME even with zero attention rows |
| Same content/navigation across sizes | Refero flow `12152` | Preserve destinations at 40/60/80 columns |
| Clear destination label | MSAD-11A-MENU_TITLES_UNAMBIGUOUS | HOME: project overview; Enter stays in Ops |
| Capability gates | PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES | Existing actions retain gates; HOME has no optional dependency |
| State examples | SDAE-05-GIVEN_WHEN_THEN_CRITERIA | Fixtures below |

The web references supply only these narrow patterns; existing Ops remains the
dominant visual target. AAEG-16-THREE_UX_SURFACES is brainstorming guidance and
AAPW-04A-SEMANTIC_ACCESSIBLE_HTML_PROMPTING concerns HTML; neither prescribes a
terminal redesign.

## Observable examples (target revision above)

- Loading: given no local snapshot, opening Ops selects HOME immediately and
  shows the overview with unknown facts explicitly unavailable.
- Empty: given healthy sources with no alerts, HOME remains first and the
  overview shows known counts; the FOR YOU attention group is absent.
- Success: given alerts, HOME precedes them, key 1 focuses HOME without accepting,
  keys 2–4 focus WORK/MAINTAIN/CONFIG, and Enter on HOME refreshes its preview.
- Error/stale: expired or absent facts remain unavailable, never healthy zeroes.
- Permission/capability: missing optional project commands hide their existing
  actions (or show unavailable under u); HOME remains available.
- Recovery: when alerts appear/disappear, preserve a surviving selected ID;
  when the selected alert disappears use the next survivor, then WORK fallback.
- Responsive: 40/60/80-column rows and overview remain cell-bounded; short panes
  retain existing truncation. No new scrolling, focus or color mechanism.
- Accessibility: keyboard-only reachability, visible existing fzf focus, textual
  labels independent of color, dividers skipped, no focus theft during refresh.
  Check terminal equivalents of WCAG 2.2 keyboard, focus order, consistent
  navigation and reflow; do not claim a browser/assistive-technology audit.

## Tool availability

CLI preflight (codex, headless, 2026-10-30) reported refero-skill, refero-mcp and
claude-design unavailable. This session's installed Refero skill and connected
read-only tools were usable: style, screen and flow searches and gets above
succeeded. Claude Design remains unavailable; no login or export was fabricated.

## Design-map queries (project first)

- project: why was Ops menu attention grouping and identity-based refresh chosen
- interfaces-and-apis: Prefer unambiguous permanent HOME navigation over conditional attention destinations in a terminal menu
- all domains: permanent Ops HOME overview user interface states usability accessible semantic html prototype

Validation results will be recorded in HANDOFF.md and the PR body.
