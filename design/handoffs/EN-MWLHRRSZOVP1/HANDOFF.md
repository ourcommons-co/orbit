---
task: EN-MWLHRRSZOVP1
title: Morse MESSAGES view
created: 2026-11-18
inputs:
  - kind: artifact
    ref: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
  - kind: design-system
    ref: https://claude.ai/code/artifact/e8724c99-edba-42a3-97bb-9efb36facbfc
  - kind: components
    ref: ops/morse_home.mjs
  - kind: map
    ref: BAAA-03B-TRANSPARENCY_WITHOUT_OVERLOAD
output: design/handoffs/EN-MWLHRRSZOVP1/
selected:
  artifact: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
  revision: 1794968367-359d
  export: Messages.dc.html
  sha256: b0cc736d9df50cf17fcb6bc4eeee3260342fa777a98bde6897d32241865a8adb
---
# Design handoff for EN-MWLHRRSZOVP1: Morse MESSAGES view

A scoped design session works from the inputs above and writes only to this folder. It compares two or three alternatives,
then the one chosen is recorded here (artifact, revision and the export's hash) with
`orbit ui-design handoff select --task EN-MWLHRRSZOVP1 --artifact <artifact> --revision <revision> --export <file in this folder>`.
Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.
No repository upload, no credential and no screenshot embedded merely to satisfy a format.

## Inputs
- artifact: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
- design-system: https://claude.ai/code/artifact/e8724c99-edba-42a3-97bb-9efb36facbfc
- components: ops/morse_home.mjs
- map: BAAA-03B-TRANSPARENCY_WITHOUT_OVERLOAD

## Output
- design/handoffs/EN-MWLHRRSZOVP1/: the chosen artboard's export (PNG, PDF, HTML, zip) and this record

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
