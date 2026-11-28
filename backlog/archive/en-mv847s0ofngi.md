---
id: EN-MV847S0OFNGI
title: "Hybrid design-map search answers in under a second: a resident query embedder and compact vector storage"
type: EN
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
    text: "Vectors are stored in a compact binary file (for example little-endian float32, with the existing JSON metadata alongside: version, hash, model, dimension, codes, command_hash, and the binary file's length and checksum), read without parsing a JSON array of numbers; a truncated, mismatched or checksum-failing file makes hybrid search warn once and fall back to BM25, as a stale index does today. tests/design-map.test.mjs covers the round trip and each refusal."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A long-lived caller (the MCP server of NF-MV82KA8XI1TE, or any process using the search module) keeps one embedding child process and the loaded vectors for its lifetime and reuses them across queries, restarting the child once if it dies; a one-shot CLI search is unchanged in behaviour. A test with a stub embedding command proves the child starts once across several queries and that a killed child is restarted."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "Review item: docs/DESIGN-MAP.md records measured latency on the real map before and after (one-shot CLI and resident caller, p50 and p95 over at least twenty queries, CPU, the machine named only by its class), and the index size before and after. The target is p95 under one second for a resident caller."
    check:
      command: grep -q 'resident' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Measured on the operator's laptop on 2026-10-14 against the real map (10,991 entries, all-MiniLM-L6-v2): `orbit
design-map embed` took 3 minutes 50 seconds and wrote an 89 MB `index-embeddings.json`; one `search --hybrid` took
16 seconds of wall time. Most of that is per-query start-up: a fresh Python process importing PyTorch and loading
the model, and Node parsing 89 MB of JSON numbers. An agent that searches the map a few times per task pays a
minute; the MCP server would pay it on every call.

Two fixes, both local and offline: keep the embedder resident in long-lived callers (the model loads once, each
query is one JSON line on the child's stdin), and store vectors as raw float32 (about 17 MB for this map at 384
dimensions, loaded with one read). Keep the one-shot CLI simple; it may stay slow.

Agent decision (2026-10-14, yolo): a resident child process plus binary vectors rather than a vector database or an embedding service. Why: the map is small enough for an exact scan, and the cost is start-up, not search. Alternatives: an approximate-nearest-neighbour index (rejected: the scan is milliseconds; start-up is the cost); a background embedding daemon shared across sessions (rejected: a service to supervise, and a socket other users of the machine could reach).

Agent decision (2026-10-15, delegated execution): preserve legacy JSON reads instead of rewriting the live map. Why: the benchmark converts a scratch copy of its existing vectors, keeping the operator's live index usable. Resident search owns a snapshot until closed; one child restart is allowed, then failures warn once and use BM25. Alternatives: require an immediate live re-embed (rejected: unnecessary mutation and compute); drop version 1 reads (rejected: existing indexes would lose hybrid retrieval until rebuilt).

Agent decision (2026-10-15, delegated execution): enable the explicitly requested MCP hybrid integration through its shared searchMap seam, pinning the saved model to trusted configuration. Why: the configured provider and model cache are trusted runtime assets; OS-level encoder confinement remains NF-MV84M45MC0VH. Query/passage prefix metadata is preserved and checked for the parallel model-selection work. Alternatives: retain BM25-only MCP search (rejected: the dispatch explicitly requires resident hybrid integration); add an OS sandbox here (rejected: platform-specific confinement belongs to the separately scoped follow-up).

Validation: focused design-map/MCP tests passed (113 before the independently tested RFC appendix rebase).
The local full suite completed 1,946 tests with 20 failures: 19 inherited NO_COLOR ANSI failures already tracked
by BF-MV7SME3O93PA, plus a same-line safety annotation failure fixed in this task. All 183 affected Ops tests
pass with NO_COLOR unset, and all six static-safety tests pass. The updated code passed the full macOS suite
and both Linux CI shards in GitHub Actions run 38574795495, verifying AC4 in the normal CI environment.
