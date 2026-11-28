---
task: EN-MWLIA1RY0EYM
title: Click instead of type
created: 2026-11-18
inputs:
  - kind: artifact
    ref: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
  - kind: design-system
    ref: https://claude.ai/code/artifact/e8724c99-edba-42a3-97bb-9efb36facbfc
  - kind: notes
    ref: design/handoffs/EN-MWLIA1RY0EYM/DESIGN-NOTES.md
  - kind: ghostty
    ref: https://ghostty.org/docs/config/reference
  - kind: map
    ref: BAAA-03B-TRANSPARENCY_WITHOUT_OVERLOAD
output: design/handoffs/EN-MWLIA1RY0EYM/
selected:
  artifact: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
  revision: 1794969415-0b03
  export: ClickPickers.dc.html
  sha256: 5427e38ddd6a04471e7da609e40fe0e617bbae7e04c0bfb4295fd6ffbe55b435
---
# Design handoff for EN-MWLIA1RY0EYM: Click instead of type

A scoped design session works from the inputs above and writes only to this folder. It compares two or three alternatives,
then the one chosen is recorded here (artifact, revision and the export's hash) with
`orbit ui-design handoff select --task EN-MWLIA1RY0EYM --artifact <artifact> --revision <revision> --export <file in this folder>`.
Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.
No repository upload, no credential and no screenshot embedded merely to satisfy a format.

## Inputs
- artifact: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
- design-system: https://claude.ai/code/artifact/e8724c99-edba-42a3-97bb-9efb36facbfc
- notes: design/handoffs/EN-MWLIA1RY0EYM/DESIGN-NOTES.md
- ghostty: https://ghostty.org/docs/config/reference
- map: BAAA-03B-TRANSPARENCY_WITHOUT_OVERLOAD

## Output
- design/handoffs/EN-MWLIA1RY0EYM/: the chosen artboard's export (PNG, PDF, HTML, zip) and this record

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
