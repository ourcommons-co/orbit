---
id: EN-MXAAA09SGBTJ
title: Frontier Socrates panel skill, moving review pins, quota fallback, and cross-harness skill sync
type: EN
status: TODO
owner: agent
stream: implement
points: 2
depends_on:
  - BF-MXAA9YWXINZK
  - EN-MXAA9Z5OQAJ3
  - EN-MXAA9ZJ5MLGW
  - EN-MXAA9ZWKRYRM
blocked_reason: null
created: 2026-12-05
origin: { by: operator }
acceptance_criteria: []
---

Operator decisions (2026-12-05, ~/orbit-dev-ideas/2026-12-05-socrates-panel-and-skills.md): (1) Track moving frontier review seats via FRONTIER_REVIEW_SEATS across OpenAI (astra-62-high -> astra-high), Anthropic (fable-high -> opus-high with runtime quota/429 fallback), and Google (carbon-sub-high -> carbon-high). (2) Ship portable socrates-panel skill and enforce frontier panel synthesis + per-heading rewrite verification on RS, AR, NF, EN, multi-task wave plans, and high-consequence tasks. (3) Fix orbit update and routed worker-home skill sync and ship portable systematic-debugging skill extending implement-bugfix across all harnesses.

## Members

- [BF-MXAA9YWXINZK](bf-mxaa9ywxinzk.md)
- [EN-MXAA9Z5OQAJ3](en-mxaa9z5oqaj3.md)
- [EN-MXAA9ZJ5MLGW](en-mxaa9zj5mlgw.md)
- [EN-MXAA9ZWKRYRM](en-mxaa9zwkryrm.md)
