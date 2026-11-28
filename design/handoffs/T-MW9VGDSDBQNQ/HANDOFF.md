---
task: T-MW9VGDSDBQNQ
title: Routed dispatch choice
created: 2026-11-09
inputs:
  - kind: existing
    ref: ops/agents.zsh#_engine_preview
output: design/handoffs/T-MW9VGDSDBQNQ/
selected:
  artifact: existing-orbit-terminal-chooser
  revision: routed-choice-v1
  export: chooser.html
  sha256: 9fa7cc3750b0e01edeec11c1157ee66b22bf26b80b55b6cb1194622f42690e97
---
# Design handoff for T-MW9VGDSDBQNQ: Routed dispatch choice

A scoped design session works from the inputs above and writes only to this folder. It compares two or three alternatives,
then the one chosen is recorded here (artifact, revision and the export's hash) with
`orbit ui-design handoff select --task T-MW9VGDSDBQNQ --artifact <artifact> --revision <revision> --export <file in this folder>`.
Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.
No repository upload, no credential and no screenshot embedded merely to satisfy a format.

## Inputs
- existing: ops/agents.zsh#_engine_preview

## Output
- design/handoffs/T-MW9VGDSDBQNQ/: the chosen artboard's export (PNG, PDF, HTML, zip) and this record

## UI design evidence
Preflight: local inventory reported Refero and Claude Design unavailable in Codex. The connected Refero tool was available and the read-only search succeeded; no installation was needed.
Map: no applicable entry from the query “terminal model chooser recommended automatic dispatch”; preserve Orbit's native terminal pattern.
Refero: Raycast model selector screens 31cefffa-4ec7-45ca-a7a8-7039f81a19db and 77c117fd-3d56-450a-986d-fca5502971d2; fal model selector bf74f915-1263-40f7-87e7-82ba47055c7e. Adapt the compact choice label plus explanatory detail; no web styling is imported.
Design: existing Orbit chooser, routed-choice-v1, chooser.html. This is a local terminal specification, not a Claude Design artifact. The user's requested label and existing product pattern are the build target.
States: recommendation includes model and effort; timeout or missing inputs show recommendation unavailable; inactive activation refuses selection; cancellation and handout refusal launch nothing. Dispatch revalidates changes after preview. Explicit choices remain present.
Comparison: shell fixture captures the actual chooser rows and tests the selected path against the textual target. No terminal layout, colors, key bindings or preview dimensions changed.
Functional: node --test tests/router-dispatch-choice.test.mjs: 3 passed. Affected selection plus scan: 1487 passed initially; eight process-scan/cache timeouts passed serial rechecks (13 cases). Coverage inventory was corrected and final documentation/inventory checks passed (104 tests).
Accessibility: existing fzf keyboard/focus behavior retained; Enter selects and Escape cancels; unknown state is text, not color alone. Existing terminal resize and clipping rules retained. No browser WCAG audit is claimed.
Skipped: new Claude Design alternatives, because this adds a choice to the user's existing terminal chooser rather than replacing its visual design.

## Decisions

- Keep the existing terminal palette and layout: Orbit's product pattern is the primary reference.
- Put the recommended model in the label: explicit user request; keep execution details in the preview.
- Keep the explicit provider rows: users can still choose the existing interactive behavior.
- Use an unpaid, bounded preview: browsing a menu must not authorize paid advice or task execution.
