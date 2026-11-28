---
id: DO-MV8PXAKBYIK7
title: Document keeping an outside design map as its own git repository, cloned and pointed at on each machine
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/DESIGN-MAP.md's folder and configuration section has a recipe for a map kept outside the repository on several machines: make the map folder its own git repository (as the memory folder is), clone it on each machine, point `designMap.dir` at it with an absolute or `~/` path, run `orbit design-map lint` there and, where hybrid search is wanted, the local embeddings recipe again on that machine; it says which generated files (the term index, the embedding manifest and the vector file) are rebuilt per machine or committed, and why Orbit distributes the format and tools but never map content. Every command it names exists in ops/design_map.mjs."
    check:
      command: grep -q 'its own git repository' docs/DESIGN-MAP.md && grep -q 'design-map lint' docs/DESIGN-MAP.md && grep -q "lint" ops/design_map.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-docs-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 649, cycle_minutes: 17, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

The operator asked how customisable the knowledge corpus is, whether it lives outside the repository, and how
it reaches other Orbit deployments. The answers are in docs/DESIGN-MAP.md but spread out: the map lives where
`designMap.dir` points (default `.orbit/design-map` inside the repository, so it travels with the clone); a map
kept outside, as Orbit's own book-derived map is, travels nowhere by itself, because Orbit ships the format,
lint, search, embeddings, the MCP server and a generic starter under templates/design-map, never content. What
is missing is the one recipe an adopter needs for an outside map on a second machine. The memory folder already
uses the same shape (its own git repository, docs/MEMORY.md), so the recipe can point at that precedent.

Keep it general: no project, person or home folder (tests/scan.test.mjs); `~/` paths only as placeholders.
