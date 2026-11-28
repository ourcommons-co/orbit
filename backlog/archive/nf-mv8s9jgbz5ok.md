---
id: NF-MV8S9JGBZ5OK
title: "Serve the project map beside the design map: search and MCP tools by source, and one brief pointer"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MV8S9J43MM98, NF-MV8S578P1Q6G]
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A project configures its project map beside its design map (for example `designMap.project.dir`); `orbit design-map search --map project|design|all` searches one or both with hybrid ranking and rerank, labelling each result with its map; the MCP server's `search` and `get` tools accept a `source` of `project`, `design` or `all` (default all) and return the label. Tests cover both maps, each filter and a missing project map falling back to the design map alone."
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Briefs carry one pointer line naming both maps and the search command (no injected entries), and the Einstein brief and the program planner's brief name the project map first, since investigating and planning are where history matters most. tests/design-map-brief.test.mjs asserts the pointer and that no entry text is injected."
    check:
      command: node --test tests/design-map-brief.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents serving the project map, the source filter and the pointer."
    check:
      command: "grep -q 'project map' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-project-map-0-1, unit: 2, model: "claude-fable-5-1[1m]", harness: claude, reason: "capability: high-complexity design across several modules, the operator's engine rule (Fable for design)", pr: 686, cost_usd: 15.69, cycle_minutes: 60, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Second step of the project knowledge map (docs/research/project-knowledge-map.md): serve the built project map through the same retrieval stack as the design map, on demand. The design-map study found injected guidance is noise; retrieval only when an agent asks costs nothing otherwise. Investigation and planning sessions (Einstein, the program planner) are where 'we tried that, here is why it failed' matters most, so their briefs name the project map first.

Agent decision (2026-10-15, yolo): one search surface with a source filter, rather than a second MCP server. Why: agents learn one tool, and ranking can mix sources when asked for all. Alternatives: a separate project-map server (rejected: two registrations per client and two runtime manifests); fold project entries into the design map (rejected: different refresh cadence, and the design map's evaluations pin its hash).

Agent decision (2026-10-24, yolo): the project map is configured as `projectMap.dir`, the key the intake (NF-MV8S9J43MM98) already reads, not a new `designMap.project.dir`. Why: one key for building and serving, and `plugin/lib/config.mjs` already validates and resolves it. Alternatives: `designMap.project.dir` as the task's example (rejected: two keys for one folder, and the intake would have to read both); a `designMap.maps` list (rejected: the two maps differ in refresh cadence and pinned hashes, so a generic list buys nothing yet).

Agent decision (2026-10-24, yolo): `search` labels rows only when `--map` is given; the MCP tools always label. Why: existing callers and tests parse the design-only text columns and JSON shape, and an explicit `--map` is where a label means something. Alternatives: always add the label column (rejected: breaks `^CODE` parsing in the retrieval benchmark and tests); never label text output (rejected: an agent reading two maps cannot tell a decision from a design rule).

Agent decision (2026-10-24, yolo): the two-map pointer advertises `--hybrid --rerank` only when both maps have current embeddings; rows from two maps interleave by rank unless every row has a cross-encoder score. Why: the pointed-at command must run without a fallback warning, and BM25 or fused scores are per corpus while reranker scores compare. Alternatives: advertise from the design map alone (rejected: every project-map search would warn); fuse the two lists by reciprocal rank (rejected: with disjoint codes it reduces to the same interleave with a misleading `score`).

Agent decision (2026-10-24, yolo): Orbit's own `.orbit/config.json` does not name a `projectMap.dir` in this unit. Why: the first intake lives in a dated folder under the operator's home, and a configured folder missing on a machine would log a line in every brief until it exists; docs/DESIGN-MAP.md "Orbit's own map" says how to swap it into a stable folder and name it. Alternatives: name the dated intake folder (rejected: machine-specific and superseded by the refresh task); name a stable folder now (rejected: nothing is there yet, so briefs would log on every dispatch).

Agent decision (2026-10-24, yolo): the MCP `directives` tool stays on the design map. Why: the task names `search` and `get`, and directive snippets are the design-map study's exposure surface, which keeps the project map out of both arms. Alternatives: add `source` to directives too (rejected: the study's exposure accounting would change); drop the tool (rejected: out of scope).

## Implementation record

- `orbit design-map search --map project|design|all` (ops/design_map_maps.mjs: `selectMaps`, `fuseMapHits`, `mapsMain`, the entry `orbit design-map` now runs; ops/design_map.mjs is byte-unchanged because docs/research/design-map-dev artifacts pin its digest); MCP `search`/`get` take `source` and return `map`, `mcp --project-dir`, setup registers it (ops/design_map_mcp.mjs, ops/design_map_setup.mjs); the pointer names both maps and `--map all` (lib/design-map-brief.mjs), project first in chain/program_brief.mjs and the Einstein brief's new `## Maps` section (ops/einstein_brief.mjs); brainstorm carries `projectMap` (ops/brainstorm.mjs, ops/brainstorm_brief.mjs). docs/DESIGN-MAP.md "Serving the project map"; docs/research/project-knowledge-map.md, docs/AGENT-REFERENCE.md and docs/EINSTEIN.md updated.
- Local checks: tests/design-map-mcp.test.mjs 73/73, tests/design-map-brief.test.mjs 15/15, `grep 'project map' docs/DESIGN-MAP.md`; the twelve affected test files 578/578. AC4 (suite-green) is the PR's `ci-ok`.
