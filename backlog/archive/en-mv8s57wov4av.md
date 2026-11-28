---
id: EN-MV8S57WOV4AV
title: Briefs carry the design map's one-line search pointer only, not the directive snippet
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The task, mint, brainstorm and program briefs carry only the design map's one-line pointer (the folder, `orbit design-map search --hybrid --rerank <terms>` when embeddings are current, and the MCP tool when registered), never a block of directives. `designMapBrief` keeps a `snippet: true` option used only by the design-map study's treatment exposure, so the study controls are unchanged. tests/design-map-brief.test.mjs asserts the pointer-only form for ordinary briefs and fails on the parent."
    check:
      command: node --test tests/design-map-brief.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's deployment layers say briefs carry the pointer only, and why: the design-map study found generic directives in every prompt add no catches and more noise (docs/research/design-map-measurement.md)."
    check:
      command: "grep -q 'pointer only' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 1, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 667, cycle_minutes: 48, ci_attempts: 3, first_pass: false, outcome: accepted, refusals: 0 }
---

Briefs for Orbit's own work carry a pointer to the design map plus up to 1,200 characters of domain-selected directives. The design-map study's critic eval (2026-10-15) found that a reviewer given the map caught no more planted flaws than one without it (18 and 18 of 20, adjudicated) while writing more off-target findings (96 against 71 on flawed notes): generic design guidance a frontier model already carries mostly adds noise. The pointer is cheap and lets an agent search when it needs something exact (an RFC rule, later Orbit's own history). The snippet is the part to drop.

Agent decision (2026-10-15, yolo): keep the pointer, drop the snippet from ordinary briefs. Why: retrieval on demand costs nothing unless used; injected directives were measured as noise. Alternatives: remove the map from briefs entirely (rejected: the pointer is how agents learn search exists); keep the snippet until a delivery study (rejected: the registered rule already gives no adoption claim, and the snippet is the measured noise).

Agent decision (2026-10-24, yolo): describe MCP search conditionally as `MCP: design-map search (when registered)` in the ordinary pointer. Why: the shared helper cannot know the active client's registered tools, and the hint leaves registration and study exposure unchanged. Alternatives: infer availability from brainstorm server definitions (rejected: those do not establish registration in ordinary task or program clients); inspect user client configuration during every brief (rejected: provider-specific config still does not establish the active session's tool availability and adds unrelated I/O).

Agent decision (2026-10-24, yolo): compact generated program Entry facts to preserve the existing 16,400-character budget with the MCP pointer. Why: CI and a local reproduction measured 16,436 characters; the added hybrid case measured 16,454. Alternatives: raise the budget (rejected: it weakens the existing bound); omit the MCP hint (rejected: the scoped criterion requires it).
