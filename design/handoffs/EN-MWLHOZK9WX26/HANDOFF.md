---
task: EN-MWLHOZK9WX26
title: HOME split deck with the Morse console
created: 2026-11-18
inputs:
  - kind: artifact
    ref: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
  - kind: design-system
    ref: https://claude.ai/code/artifact/e8724c99-edba-42a3-97bb-9efb36facbfc
  - kind: notes
    ref: design/handoffs/EN-MWLHOZK9WX26/DESIGN-NOTES.md
  - kind: components
    ref: ops/morse_home.mjs
  - kind: refero
    ref: 25a3e885-0d43-4221-b14f-bc8168108ebb,57adf515-b9df-4d69-b1e5-635094067a1e,4a094449-e0ab-4893-8e58-c6239e7c228c,9a9cec0f-aa2b-4667-892f-1b2064d4e715,c1c2e9c3-86b5-4689-b61d-bec0da43a0e9
  - kind: map
    ref: AAEG-16-THREE_UX_SURFACES
  - kind: map
    ref: UXAI-S010-DESIGN_UI_FOR_ASYNC_AGENT_RESULTS
  - kind: map
    ref: BAAA-03B-TRANSPARENCY_WITHOUT_OVERLOAD
output: design/handoffs/EN-MWLHOZK9WX26/
selected:
  artifact: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
  revision: 1794969415-0b03
  export: Main.dc.html
  sha256: 9f1e27e504c064ed72a8b9168d69d5beed50b6f85f32ed1644e48ad6320de9da
---
# Design handoff for EN-MWLHOZK9WX26: HOME split deck with the Morse console

A scoped design session works from the inputs above and writes only to this folder. It compares two or three alternatives,
then the one chosen is recorded here (artifact, revision and the export's hash) with
`orbit ui-design handoff select --task EN-MWLHOZK9WX26 --artifact <artifact> --revision <revision> --export <file in this folder>`.
Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.
No repository upload, no credential and no screenshot embedded merely to satisfy a format.

## Inputs
- artifact: https://claude.ai/artifact/2p5iGbC8uNy1o2nymtytzP
- design-system: https://claude.ai/code/artifact/e8724c99-edba-42a3-97bb-9efb36facbfc
- notes: design/handoffs/EN-MWLHOZK9WX26/DESIGN-NOTES.md
- components: ops/morse_home.mjs
- refero: 25a3e885-0d43-4221-b14f-bc8168108ebb,57adf515-b9df-4d69-b1e5-635094067a1e,4a094449-e0ab-4893-8e58-c6239e7c228c,9a9cec0f-aa2b-4667-892f-1b2064d4e715,c1c2e9c3-86b5-4689-b61d-bec0da43a0e9
- map: AAEG-16-THREE_UX_SURFACES
- map: UXAI-S010-DESIGN_UI_FOR_ASYNC_AGENT_RESULTS
- map: BAAA-03B-TRANSPARENCY_WITHOUT_OVERLOAD

## Output
- design/handoffs/EN-MWLHOZK9WX26/: the chosen artboard's export (PNG, PDF, HTML, zip) and this record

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
