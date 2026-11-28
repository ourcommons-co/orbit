---
id: NF-MV82KA8XI1TE
title: Any Claude or Codex session can search and read the design map through a local MCP server
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map mcp [--dir <folder>]` runs a read-only stdio MCP server with three tools: `search` (query, max up to 20, optional domain; hybrid when the map has current embeddings, else BM25), `get` (an entry code, returning its file), and `directives` (a domain or query and a character budget, through the shared renderer). tests/design-map-mcp.test.mjs starts the server on a fixture map, performs initialize, tools/list and each tool call, and fails without the server."
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A missing or invalid map, an unknown code, an unknown domain, an oversized query and a malformed request each return an MCP error result without crashing the server; the server never writes to the map, opens no network connection, and reads only the map folder. Tests cover each case."
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md names the server as a deployment layer and gives the registration for Claude Code and for Codex, and how the folder is resolved (the project's designMap.dir, then --dir). Where Orbit launches sessions with a restricted server list (brainstorm, Socrates), the docs say whether the map server is included and why."
    check:
      command: grep -q 'design-map mcp' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The map reaches agents today through a pointer line and a short directives snippet in Orbit's own briefs, and
through `orbit design-map search` for an agent that knows to run it. A session that Orbit did not brief (an
interactive Claude or Codex session in any repository) has no way in. A tool the agent can call by name is the
access path both clients support, and it lets the agent pull entries mid-task instead of only at brief time.

Implement JSON-RPC over stdio directly if that keeps Orbit free of a new runtime dependency; the protocol surface
needed is small (initialize, tools/list, tools/call). Reuse ops/design_map.mjs for reading, validation, search and
rendering; do not fork them. Keep responses bounded: a search returns codes, titles, directives and paths, and
`get` returns one entry.

Agent decision (2026-10-14, yolo): an MCP server rather than a skill or a longer brief. Why: it works in sessions Orbit did not launch, in both clients, and on demand. Alternatives: a Claude skill that runs the CLI (rejected: Claude only, and it depends on the agent choosing to load it); a larger brief snippet (rejected: the brief budget is 1,200 characters and briefs only reach dispatched sessions).

Agent decision (2026-10-14, yolo): use a dependency-free newline-delimited stdio adapter with bounded inputs/results and the shared map reader, search and renderer. Why: the three-tool protocol needs no runtime package and preserves the existing read-only retrieval rules. Alternatives: add the MCP SDK (rejected: unnecessary runtime dependency for this protocol surface); wrap CLI subprocess output per call (rejected: duplicates validation and complicates protocol errors).

Agent decision (2026-10-14, yolo): keep the restricted brainstorm and Socrates server lists opt-in, and document registration without changing machine configuration. Why: existing lists are explicit read-only session boundaries and the coordinator owns machine registration. Alternatives: inject the map server into every restricted launch (rejected: silently expands session capabilities); rely only on user-scoped registration (rejected: restricted launches intentionally exclude it).

Agent decision (2026-10-14, yolo): use BM25 through the shared searchMap seam while the concurrent hybrid layer has not landed. Why: origin/main still lacks that layer when search is wired, and the coordinating brief explicitly permits this fallback. Alternatives: duplicate embeddings retrieval in the server (rejected: forks shared search and violates the read-only map boundary); block this task on the other session (rejected: the authorized seam keeps the access feature independently deliverable).

Agent decision (2026-10-15, yolo): retain the dispatch-authorized BM25 fallback after the hybrid CLI layer landed during validation, and track constrained MCP query embedding in NF-MV84M45MC0VH. Why: the CLI provider can execute project-configured shell commands and read metadata-selected external model paths, which does not enforce the MCP's read-only boundary. Alternatives: automatically execute the CLI provider from MCP (rejected: expands filesystem and network capabilities); remove or weaken the MCP boundary (rejected: contradicts AC2).
