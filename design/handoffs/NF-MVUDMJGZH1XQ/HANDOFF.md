---
task: NF-MVUDMJGZH1XQ
title: ""
created: 2026-10-30
inputs:
  - kind: task
    ref: backlog/nf-mvudmjgzh1xq.md
  - kind: source
    ref: ops/ops_menu.zsh
  - kind: source
    ref: ops/for_you.mjs
  - kind: map
    ref: MSAD-11A-MENU_TITLES_UNAMBIGUOUS
  - kind: map
    ref: PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES
output: design/handoffs/NF-MVUDMJGZH1XQ/
selected:
  artifact: null
  revision: null
  export: null
  sha256: null
---
# Design handoff for NF-MVUDMJGZH1XQ

A scoped design session works from the inputs above and writes only to this folder. It compares two or three alternatives,
then the one chosen is recorded here (artifact, revision and the export's hash) with
`orbit ui-design handoff select --task NF-MVUDMJGZH1XQ --artifact <artifact> --revision <revision> --export <file in this folder>`.
Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.
No repository upload, no credential and no screenshot embedded merely to satisfy a format.

## Inputs
- task: backlog/nf-mvudmjgzh1xq.md
- source: ops/ops_menu.zsh
- source: ops/for_you.mjs
- map: MSAD-11A-MENU_TITLES_UNAMBIGUOUS
- map: PH2CB9DF12D60C65BBEC96-S1-MENU_AVAILABILITY_FROM_CAPABILITIES

## Output
- design/handoffs/NF-MVUDMJGZH1XQ/: the chosen artboard's export (PNG, PDF, HTML, zip) and this record

## UI design evidence
Preflight: <tool: state, ...; the orbit ui-design preflight line>
Map: <codes applied, or none found with the query>
Refero: <style, screen and flow ids used, or auth-required | unavailable | skipped: why>
Design: <artifact, revision and export sha256 from the handoff record; handoff check: selected | drift | pending>
States: <the observable examples implemented: loading, empty, error, success, permission, recovery, responsive>
Comparison: <viewports, screenshots, mismatches and the fixes>
Functional: <the command and its result>
Accessibility: <the tool, its findings and the fixes; keyboard and focus, names and roles, contrast, resize>
Skipped: <tool: why, or none>

## UI design evidence

Preflight: `orbit ui-design preflight --provider codex` (2026-10-30, headless)
reported refero-skill unavailable, refero-mcp unavailable, claude-design unavailable.
The session's installed synced Refero skill and connected read-only MCP were usable:
style, screen and flow searches and gets succeeded despite the CLI inventory report.

Map: MSAD-11A-MENU_TITLES_UNAMBIGUOUS applied to On / Off / Back;
SDAE-05-GIVEN_WHEN_THEN_CRITERIA applied to SPEC.md; project optional-capability
entry was read but does not apply to this host-scoped control. Queries in SPEC.md.

Refero: Warp style `40a9c295-7a6f-48b3-ae15-2c4d171cf8fb`; Enode reachability
screen `ffc0ac77-9141-4207-b76b-f2fbe0d87cb2`; Chargetrip settings flow `9269`.
Adapted restraint, explicit named choices and visible state; no web styling copied.

Design: Claude Design artifact, revision and export SHA-256 pending. Handoff check:
pending. Existing Ops components and operator decisions are the direct-build target
in SPEC.md; no new assets or visual design system. No export comparison is claimed.

States: Off, Starting, On, Stopping, Failed, Unknown (missing/stale/inspection),
Unsupported; startup, release, recovery, permissions, shared callers and resize.

Comparison: pure 30/40/60/80-column fixtures and real fzf PTY at 120 columns retain
Orbit's terminal rows, preview and focus. Rendered state labels were checked with
ANSI removed. No selected-export screenshot comparison is claimed.

Functional: test commands and final results are recorded in the PR body.
Accessibility: keyboard focus and Escape are inert; Back is first, explicit Enter
applies a choice, stable IDs preserve selection. Cell bounds and text labels carry
state independently of existing semantic colors. Browser roles, zoom and a browser
WCAG audit do not apply; no screen-reader audit is claimed.

Skipped: Claude Design unavailable in Codex/headless; required export stays pending.
Image generation and redesign are outside scope. No credentials or sign-in attempted.
