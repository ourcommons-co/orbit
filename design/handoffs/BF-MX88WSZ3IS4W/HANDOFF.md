---
task: BF-MX88WSZ3IS4W
title: ""
created: 2026-12-04
inputs:
  - kind: doc
    ref: docs/research/seedling-composer.md
  - kind: path
    ref: ops/agents.zsh
output: design/handoffs/BF-MX88WSZ3IS4W/
selected:
  artifact: null
  revision: null
  export: null
  sha256: null
---
# Design handoff for BF-MX88WSZ3IS4W

A scoped design session works from the inputs above and writes only to this folder. It compares two or three alternatives,
then the one chosen is recorded here (artifact, revision and the export's hash) with
`orbit ui-design handoff select --task BF-MX88WSZ3IS4W --artifact <artifact> --revision <revision> --export <file in this folder>`.
Later revisions need a new select; `orbit ui-design handoff check` reports drift when the export changed after selection.
No repository upload, no credential and no screenshot embedded merely to satisfy a format.

## Inputs
- doc: docs/research/seedling-composer.md
- path: ops/agents.zsh

## Output
- design/handoffs/BF-MX88WSZ3IS4W/: the chosen artboard's export (PNG, PDF, HTML, zip) and this record

## UI design evidence
Preflight: `bin/orbit ui-design preflight --provider codex`: refero-skill unavailable, refero-mcp unavailable, claude-design unavailable. Connected Refero tools subsequently succeeded (the preflight does not see this connection).
Map: none applied; docs/DESIGN-MAP.md records the retrieval engine's retirement.
Refero: live style 927152b9-0309-47aa-aeb4-06a4c1b946ef, screen f5a072a1-322b-4ccd-8bca-83eb0e1a54c9, flow 1870, each searched and retrieved.
Design: existing terminal target below; Claude Design artifact/revision/export sha256 pending; handoff check pending.
States: empty, successful wrap, recalled draft, failed prompt, no tty, cancellation and recovery; physical terminal wrap remains zsh-owned.
Comparison: GNU screen fixture at 80 columns shows description plus all 70 characters across two rows; earlier-line edit is description: northX above south. Ghostty comparison pending.
Functional: node --test tests/ops-line-editor-display.test.mjs passes all eight cases; GNU screen render.mjs exits 0 and returns all 70 bytes.
Accessibility: PTY keyboard tests verify earlier-line navigation, redraw, literal labels and refusal return codes. Existing names/contrast unchanged. Resize scenario rendered; zoom and screen reader audit unavailable in this headless session; no WCAG conformance claimed.
Skipped: Claude Design export and Ghostty/screen-reader/zoom comparison have no interactive surface here; this repair reuses the existing terminal UI.

## Existing terminal target

This is a correctness repair of the existing terminal UI, not a new visual direction. The target is the
`wrap-marked` screen in docs/research/seedling-composer.md, with the existing hint placed above it.
Preserve Ops' terminal font, theme, label wording and keys. Use plain label input to one shared renderer.

Reference lock: Warp style 927152b9-0309-47aa-aeb4-06a4c1b946ef supports legible technical prose;
Cofounder screen f5a072a1-322b-4ccd-8bca-83eb0e1a54c9 supports a persistent readable text field;
Grammarly flow 1870 supports entering an editor ready for typing or pasting. Adapt only these principles.
Reject web palettes, typography sizes, surrounding containers and assistant controls: the existing terminal
system and operator's requested scope take precedence.

Observable examples (existing target, no new export revision):
- Empty: complete two-line hint precedes the bold description label.
- Success/responsive: at 80 columns description wraps after character 67, topic after 62; all input returns.
- Recall: a two-line draft remains visible and the earlier-line edit draws immediately beside its text.
- Error/permission: no tty returns 2, failed prompt 1, empty REPLY; callers give their existing recovery guidance.
- Loading: no asynchronous loading UI added; editor starts once its own hint is drawn.
- Accessibility: existing keyboard bindings, focus and contrast; percent labels and drafts stay literal.
- Recovery: existing blank answer, paste and multiline behavior persists.

Preflight reported refero-skill and refero-mcp unavailable, but connected read-only Refero tools succeeded.
The ids above were searched and retrieved live. Claude Design unavailable: no Codex surface; new export pending.
Map: docs/DESIGN-MAP.md says the map and retrieval engine are retired; query was design/map paths in docs.
Skipped: Claude Design export and Ghostty visual comparison require an unavailable interactive surface.
Functional byte traces and terminal rendering are independent evidence; web references prove no accessibility.
