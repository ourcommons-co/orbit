---
id: EN-MX4LWR0P734D
title: "Sequential Router chain: multi-provider --provider auto fix, 3 frontier profiles, and benchmark harness"
type: EN
status: TODO
owner: agent
stream: implement
points: 1
depends_on:
  - BF-MX4KRPE43MX2
  - EN-MX4KRPJM16HU
  - EN-MX4KRPQ1Q1OJ
blocked_reason: null
created: 2026-12-01
origin: { by: operator }
acceptance_criteria: []
---

Sequential wrapper initiative for draining the 3-step Router chain with --workers 1: BF-MX4KRPE43MX2 (5 structural --provider auto fixes + 1B/1A/2A) -> EN-MX4KRPJM16HU (add gemini-4-carbon-high, claude-sonnet-5-5, gpt-6.2-astra) -> EN-MX4KRPQ1Q1OJ (reproducible multi-provider benchmark harness). Dependencies serialize all 3 tasks cleanly.

## Members

- [BF-MX4KRPE43MX2](bf-mx4krpe43mx2.md)
- [EN-MX4KRPJM16HU](en-mx4krpjm16hu.md)
- [EN-MX4KRPQ1Q1OJ](en-mx4krpq1q1oj.md)
