---
id: EN-MWX9MLTC7AZK
title: Serve both maps from one embedder and one reranker in a design-map server
type: EN
status: WONTFIX
owner: agent
stream: implement
kind: refactor
points: 3
depends_on: [EN-MWX9JP9EST01]
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-unchanged
    text: "tests/design-map-mcp.test.mjs passes with none of its existing assertions edited, and has the test 'source all starts one embedder and one reranker for both maps': over stub provider commands that record each start, a `source: all` hybrid reranked search of a design map and a project map built with the same embedding model and the same reranker starts each stub once, and returns the rows two separate pairs returned. A project map embedded with a different model still gets its own embedder, and the test says so."
    check:
      command: "grep -q 'source all starts one embedder and one reranker for both maps' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-unchanged
    text: "Review item, measured on macOS and recorded in the pull request: `node docs/research/harness-memory/design-map-server.mjs --hold 5` on the real maps lists one embed.py and one rerank.py in its sample 5 s after the last search, about 775 MB by footprint(1) (before this change: two of each, 1,542 MB, on 2026-11-26), and its cold `search 1` row is faster than before (38.6 to 50.8 s)."
    check:
      command: "test -f docs/research/harness-memory/design-map-server.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/design_map.mjs }
    - { kind: path, ref: ops/design_map_mcp.mjs }
    - { kind: path, ref: ops/design_map_resident.mjs, from: EN-MWX9JP9EST01 }
    - { kind: path, ref: ops/design_map_confined.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: ops/design_map_mcp.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/design-map-mcp.test.mjs, ac: [AC1] }
  effects:
    writes: ["ops/design_map.mjs", "ops/design_map_mcp.mjs", "ops/design_map_resident.mjs", "ops/design_map_rerank.mjs", "tests/design-map-mcp.test.mjs", "docs/DESIGN-MAP.md"]
    changes: []
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F1 and question Q5). A design-map MCP server that
serves a project map beside the design map starts two embedders and two rerankers, and both pairs load the same two
models. Measured on 2026-11-26 (16 GB laptop, 8 cores, load average about 4), by footprint(1) after one
`source: all` search: embedders 351 and 337 MB, rerankers 424 and 430 MB, 1,542 MB in all. One pair is about 775 MB.

## Root cause

- `ops/design_map_mcp.mjs:171` `searcher:label=>searchers[label]??=createMapSearcher(...)` builds one searcher for
  each map, and `ops/design_map.mjs:397` and `ops/design_map.mjs:405` give every searcher its own
  `createResidentEmbedder` and `createResidentReranker`.
- Nothing in a child is specific to a map. A request carries its model name (`ops/design_map_resident.mjs:16`,
  `encodeRequest=text=>({model,text})`), the children refuse a second model (`ops/design_map_embed.py:26`,
  `ops/design_map_rerank.py:29`), and the confined launch grants the child the interpreter, the model and the adapter
  and never the map (`ops/design_map_confined.mjs:92`; line 94 refuses a grant that contains the map).
- Both maps on the measured machine were embedded with the same model and share the one reranker the runtime
  manifest names, so the second pair is a duplicate.

## What to change

Give the server one worker for each distinct launch (model, adapter and policy), shared by the searchers that ask
for it, and closed when the last of them closes. Two maps embedded with different models keep two embedders; that
is the case the test must name. Queries stay serialised through the worker's existing queue, so a `source: all`
search sends its two embeddings one after the other as it does now. The saving is one pair: about 775 MB while the
children are resident, and about 8 s of the 18.3 s a cold `source: all` search spends loading models twice.

## Out of scope

Sharing across sessions, which EN-MV847S0OFNGI rejected ("a service to supervise, and a socket other users of the
machine could reach"). This stays inside one server process.

## Tests that prove it

The stub provider commands of tests/design-map-mcp.test.mjs, each appending a line to a file when it starts, counted
by the test. The existing fallback tests ('failed confined inference falls back and subsequent lexical/get requests
succeed', 'a degraded confined searcher reports its fallback in every search result, not only once on stderr') must
pass unedited: a shared worker that dies degrades both maps, and each map's notice still names its own map.

## Checks that pass before the work

AC2's check passes before the work (`orbit backlog lint --run-checks`, 2026-11-26): it proves only that the probe is
there and the suite still passes. The footprint and the cold-search time are a review item, measured on the real
maps and recorded in the pull request, since no command can assert them on a machine without the maps. AC1 fails
until its named test exists.
