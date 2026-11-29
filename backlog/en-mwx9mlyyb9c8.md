---
id: EN-MWX9MLYYB9C8
title: "Cut what the design-map server's node process holds after a search: the section index, entry bytes and the load's high-water"
type: EN
status: WONTFIX
owner: agent
stream: implement
kind: refactor
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-unchanged
    text: "tests/design-map-mcp.test.mjs (its source-section tests among them), tests/design-map-library-sections.test.mjs and tests/design-map-retrieval.test.mjs pass with none of their existing assertions edited: search rows, source sections, get and directives return what they returned."
    check:
      command: "node --test tests/design-map-mcp.test.mjs tests/design-map-library-sections.test.mjs tests/design-map-retrieval.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: behaviour-unchanged
    text: "Review item, measured on macOS and recorded in the pull request: `node docs/research/harness-memory/design-map-server.mjs --hold 5,300 --heap` on the real maps reports the node server at 600 MB or less by footprint(1) 300 s after the last search (before this change: 1,060 MB, and 1,510 to 1,990 MB in the first minute, on 2026-11-26), and heapUsed after a forced collection at 400 MB or less (before: 701 MB, with 131 MB of arrayBuffers). `node --expose-gc docs/research/harness-memory/design-map-heap.mjs` is rerun and its rows are in the pull request."
    check:
      command: "test -f docs/research/harness-memory/design-map-server.mjs && test -f docs/research/harness-memory/design-map-heap.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC4
    text: "The cut is proven on a synthetic map, in a child process run with --expose-gc, by two tests in tests/design-map-memory.test.mjs, which this task creates: 'a loaded map retains no entry-file bytes after hashing' (the arrayBuffers held after the searcher is built and a collection is forced are under a quarter of the entry files' bytes; today they are about equal) and 'a section search retains less heap than its segment text' (the heap held after one section search and a forced collection is under the segment text's size; today it is about four times it)."
    check:
      command: "grep -q 'a loaded map retains no entry-file bytes after hashing' tests/design-map-memory.test.mjs && grep -q 'a section search retains less heap than its segment text' tests/design-map-memory.test.mjs && node --test tests/design-map-memory.test.mjs"
      expected_exit: 0
      timeout_s: 300
spec:
  inputs:
    - { kind: path, ref: ops/design_map_sections.mjs }
    - { kind: path, ref: ops/design_map.mjs }
    - { kind: path, ref: ops/design_map_mcp.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: ops/design_map_sections.mjs, ac: [AC1, AC2, AC4] }
    - { kind: path, ref: ops/design_map.mjs, ac: [AC1, AC2, AC4] }
    - { kind: path, ref: tests/design-map-memory.test.mjs, ac: [AC4] }
  effects:
    writes: ["ops/design_map_sections.mjs", "ops/design_map.mjs", "ops/design_map_mcp.mjs", "ops/design_map_embeddings.mjs", "ops/design_map_vectors.mjs", "tests/design-map-mcp.test.mjs", "tests/design-map-library-sections.test.mjs", "tests/design-map-memory.test.mjs", "docs/DESIGN-MAP.md"]
    changes: []
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at 43cd7f01)

The sweep (DO-MWXJLF7QVFTQ) found every non-suite check passing with nothing done: AC1 guards existing behaviour
and AC2 checks only that two measurement scripts exist. Nothing proved the cut. AC4 is added to prove it.

- **AC4 fails today** (the test file does not exist) and passes only when less is held. It measures ratios on a
  synthetic map, so it runs anywhere. Build the map from the section fixture in tests/design-map-mcp.test.mjs,
  scaled to a few hundred entries of a few kilobytes, with no embeddings. Measure in a child process started with
  `--expose-gc`, after a forced collection, so the test's own heap does not count.
- **AC1 passes early by design**: it is the refactor's guard that search, sections, get and directives return what
  they returned.
- **AC2 passes early by design**: the footprint on the real maps can be measured only on a machine that has them,
  so it stays a review item recorded in the pull request, and its check shows only that the scripts are present.

The lines the body cites are still where it says: the entry bytes kept for the snapshot's life (ops/design_map.mjs,
`files.push({ path, bytes })`) and the whole-segment text with its index (ops/design_map_sections.mjs).
`tier_hint` is frontier by the review's rule for a complex task. EN-MWX9JP9EST01 and EN-MWX9MLTC7AZK write the same
files (ops/design_map.mjs, ops/design_map_mcp.mjs, tests/design-map-mcp.test.mjs, docs/DESIGN-MAP.md): none is a
prerequisite of another, so they are best run one after another.

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F1 and question Q1). The design-map MCP server's
node process idles at 26 to 28 MB until its first search and then holds 1.0 to 2.0 GB for the life of the session.
Measured on 2026-11-26 (16 GB laptop, 8 cores, load average 4 to 5), with this repository's maps (17,072 design
entries, 6,053 project entries, `designMap.sections: true`), by footprint(1): 1,911 to 1,990 MB 2 s after the first
`source: all` search, 1,510 MB at 60 s, 1,060 MB at 300 s and at 900 s.

## What it holds

`process.memoryUsage()` after a forced collection, in the server itself: heapUsed 701 MB, external 135 MB,
arrayBuffers 131 MB. Split by building each structure alone (`docs/research/harness-memory/design-map-heap.mjs`):

| Structure | Built at | Retained |
|---|---|---|
| Section searcher, design map: 6,201 whole-segment texts and a BM25 term index over them (403,257 terms) | `ops/design_map_sections.mjs:53` | 384 MB of heap (about a quarter text, three quarters index) |
| Section searcher, project map | the same | 51 MB of heap |
| Entries of both maps, with their term indexes | `ops/design_map.mjs:367` and `:369` | about 255 MB of heap |
| Unit vectors of both maps | `ops/design_map_embeddings.mjs:85` | 68 MB of arrayBuffers: the size of the two `index-vectors.f32` files (52.4 and 18.6 MB) |
| Every entry file's bytes, kept in the snapshot's `files[]` after hashing | `ops/design_map.mjs:181` | 62 MB of arrayBuffers |

The rest of the footprint, 300 to 1,100 MB above that live set, is heap the load allocated and V8 has not given
back: heapTotal read 1,414 MB straight after the first search. The load parses `index.json` (31.6 and 18.0 MB) at
least twice for each map (`ops/design_map.mjs:161` and `:288`), stringifies it to check its digest, and reads the
vectors row by row into a second copy before normalising them (`ops/design_map_vectors.mjs:46` to `:49`). Model
output is not part of it: a child's reply is capped at 1 MB (`ops/design_map_resident.mjs:67`).

Also measured: every `get` reads the whole map again (`ops/design_map_mcp.mjs:125`), 4.5 to 4.9 s and about 225 MB of
allocation for the design map on this machine, whose validation record is version 1. That is a deliberate fresh
read; say in the pull request whether a single-entry read can meet the same guarantee.

## What to change

The agent chooses with the two probes as its evidence; in rough order of what they recover:

1. The section term index: build postings in typed arrays or load a prebuilt one, and keep the segment text as
   bytes read on demand, since a search returns at most two sections.
2. Drop `files[].bytes` from a resident snapshot once the hash is taken; `get` already reads the map afresh.
3. Cut the load's transient copies, so the high-water sits nearer the live set.

Behaviour must not change: the same rows, sections, notices and refusals, and a source that changed under the
server is still refused ('source changed; restart the server to refresh sections').

## Out of scope

The Python children (EN-MWX9JP9EST01, EN-MWX9MLTC7AZK). Releasing the whole snapshot on idle: reloading it cost about
20 s of the 38.6 to 50.8 s first search, so measure before proposing it.

## Tests that prove it

The existing suites named in AC1, unedited. Add a named case beside 'designMap.sections opt-in preserves card bytes and adds two complete independently
retrieved source sections' in tests/design-map-mcp.test.mjs for whichever structure changes shape, asserting the returned sections byte for byte
against the source, and one failure mode: a source file replaced after the snapshot is still refused.

## Checks that pass before the work

Both non-suite checks pass before the work (`orbit backlog lint --run-checks`, 2026-11-26), and rightly: AC1 is a
refactor's promise that the existing tests pass unedited, and AC2's command proves only that the probes are there.
AC2's figures are the review item: run both probes on the real maps and put their rows in the pull request.
