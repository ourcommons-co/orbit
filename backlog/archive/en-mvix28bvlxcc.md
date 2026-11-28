---
id: EN-MVIX28BVLXCC
title: MCP search rows carry applies_when, kind and confidence, default to five rows, and the tool text asks for directive-shaped queries
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The MCP `search` tool returns rows of {code, title, directive, applies_when (first clause, at most 160 characters), kind, confidence, path}, defaults `max` to 5, never pads to `max`, and its description tells the agent to phrase the query as the directive it expects and to `get` at most two rows; `directives` with a domain and no query returns the domain's entries ordered by confidence then title within the budget instead of an unqueried BM25 ranking. tests/design-map-mcp.test.mjs asserts the row shape, the default, the description text and the domain ordering."
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's MCP section documents the row fields, the default of five, and the query guidance."
    check:
      command: "grep -q 'applies_when' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 668, cycle_minutes: 15, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

`search` returns {code, title, directive, path} and up to 20 rows; `applies_when`, the field that decides whether a rule fits, and `kind` and `confidence` are only visible after `get` (ops/design_map_mcp.mjs). The sources (docs/research/design-map-rag-lessons.md 4.1, 5.1, 5.2, 5.3) say the discriminator must be in the short form or the reader opens everything, that similar-but-wrong rows push models to confident misuse and more rows degrade even easy tasks (consistent with the measurement study's "injection adds noise"), that oracle answer-shaped queries score far above raw questions so the calling agent should be told to write the directive it expects, and that a browse without a query should be an index, not a ranking. None of this changes retrieval; it changes what the agent sees and asks.

Tests that prove it: tests/design-map-mcp.test.mjs over the two-entry fixture (row shape, default max, description text, directives ordering).

Agent decision (2026-10-22, yolo): guidance in the tool text and row fields first, no query rewriting on the server. Why: zero retrieval cost, and the agent already holds the situation a rewriter would need. Alternatives: server-side LLM query expansion (rejected: latency and cost, and the sources scope it to low-recall cases behind a reranker); keep 20 rows (rejected: measured as noise).
