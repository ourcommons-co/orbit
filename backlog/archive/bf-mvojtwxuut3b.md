---
id: BF-MVOJTWXUUT3B
title: Reduce cold project-map retrieval below the MCP client deadline
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named project-map cold retrieval regression reproduces the identified expensive validation or loading path on the parent and passes after its repair. Real MCP search and get over a representative synthetic project map preserve entry content, citations and ranking while avoiding the repeated work. A representative fresh-process combined search finishes below the original 60-second client deadline; record the workload, environment and before/after benchmark. Do not use a larger timeout as the performance fix."
    check:
      command: "grep -q 'project-map cold retrieval:' tests/design-map-mcp.test.mjs && node --test --test-name-pattern='project-map cold retrieval:' tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Fresh loads and get still refuse malformed entries, prohibited project strings and symlinks. Get returns a corrected valid entry after it changes; an existing searcher retains its validated snapshot after on-disk entry/index changes, as current tests require. No stale cache bypasses validation on a fresh load or get, no sensitive match is echoed, and cached state has a bounded lifetime and size."
    check:
      command: "node --test tests/design-map-mcp.test.mjs tests/design-map-project.test.mjs tests/scan.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a175f3-b117-7ee0-9108-295af9fc3836, usage: { input: 212281, cache_read: 5243008, output: 33251 } }
---

Found during the operator-approved live-map recovery on 2026-10-26. After the RFC
repair and both-map registration, a fresh MCP process successfully served both
maps but its first `search` with `source: all` took 68,538.935 ms. Codex's documented
default tool timeout is 60 seconds. Warm project and design searches then took
794.419 ms and 462.523 ms. A project `get` took another 46,210.892 ms, while design
`get` took 5,561.509 ms. The project map had 6,053 valid entries; the design map had
17,072. No lexical fallback or runtime warning occurred. The configured Codex
registration now has a bounded 120-second timeout as an operational mitigation;
that is not a repair of the underlying work cost.

Evidence is in the query-log rows for session
`e0b41170-8c0b-4b93-8915-a7e125d5f2ab` and the external recovery receipt;
the generic adoption report is docs/research/design-map-rfc-procedure-repair.md.
Use fresh, isolated MCP processes to distinguish map construction from resident
query time. Do not needlessly re-embed or spend provider quota to reproduce this.

Root-cause hypothesis to test before fixing: project validation dominates the
first search and every get. `ops/design_map.mjs:124-180` reads and validates every
entry. Project entries call `projectUnitFaults` and `scanText`; the former also
scans serialized unit text. `plugin/lib/generality.mjs:26-49` hashes every word
and every long-name window. `ops/design_map_mcp.mjs` caches searchers but calls
`readMap` again for get. Profile those stages on a synthetic corpus resembling
the live project-entry shape. Confirm only if their measured cost explains the
project/design gap; otherwise investigate the actual dominant stage before
choosing a fix. Do not weaken the generality or map-integrity checks.

Tests that prove it: keep the smallest named parent-failing case beside the MCP
tests, driven through the real stdio entry point with a temporary HOME and map.
Build the representative corpus in a fixture, never vendor operator history.
Use deterministic evidence of the confirmed waste for the regression and a
separate fresh-process benchmark for latency, rather than a tight CI wall-clock
assertion. Pair the happy path with malformed/changed entry, prohibited content,
and symlink controls that still refuse. Preserve the existing reader snapshot
contract and verify bounded cache behavior if the fix introduces a cache.

Agent decision (2026-10-26, yolo): restore service with a bounded client timeout and track the measured retrieval cost separately. Why: the repaired maps are valid, but a first combined search exceeds the client default and project get repeats much of that cost. Alternatives: claim the timeout change fixed performance (rejected: warm and get timings show remaining work); remove project validation (rejected: weakens the map's integrity and generality boundary).

## Reproduction and hypothesis

Parent: `ef1c5a426866a1bb70ee2dd45f715f2886603d78`.
`node --test --test-name-pattern='project-map cold retrieval:' tests/design-map-mcp.test.mjs`
fails on the parent: `load 1 hashed identical validation text 96 times`.
The four-entry fixture goes through the real MCP stdio entry point and first
checks search results and the complete returned entry including citations.

Hypothesis before the fix: repeated SHA-256 work in `scanText`, reached twice per
project entry from `readMap` (structured unit and raw Markdown), dominates project
loading. `get` repeats it because it correctly reads current files. Confirmation
requires measured scan cost to explain the project/design load gap; comparable
parsing or indexing cost would refute this hypothesis.

Initial stage profile, 128 synthetic project entries / 298,200 Markdown bytes:
YAML parsing 41.247 ms, projectUnitFaults 273.548 ms, isolated JSON scan 267.361 ms,
raw Markdown scan 221.091 ms, term indexing 10.247 ms. The JSON scan accounts for
almost all projectUnitFaults time. Full fresh-process measurements follow before
choosing and validating the repair.

## Cause and repair

Confirmed: on the representative fresh MCP workload (6,053 project entries,
17,072 design entries), parent project get took 30,259.264 ms versus design get
4,267.002 ms. Repeated SHA-256 candidate computations explain the gap; both scans
remain necessary for decoded fields and raw prose. A scanner scoped to each
readMap now memoizes at most 16,384 hashes of candidates up to 64 characters.
Every current file and every generality/integrity check still runs; no validated
entry result or memo survives a load. Existing searchers keep their snapshot.

Repaired combined cold search: 12,334.890 ms (parent 36,298.301 ms); project get:
7,816.890 ms. Full workload, environment, limits, commands and before/after
evidence: `docs/research/design-map-cold-retrieval.md`. Deterministic local model
doubles exercise hybrid retrieval without inference cost, warnings or fallback;
this is not a claim of live post-installation latency.

The review's additional diverse-corpus control exceeds the memo capacity (52,048
distinct candidates in its first 128 entries), varies prose and citation commits,
and renders full detail bodies. Cold combined search improves 51,247.200 →
26,929.178 ms; project get improves 47,920.514 → 16,952.126 ms. The same report
records its hashes and commands. Review found no blocking correctness or security
issue; 3,000 differential scanner cases matched the parent.

Agent decision (2026-10-26, yolo): memoize pure candidate hashes within each map load. Why: profiling identifies repeated hashing as the dominant avoidable cost while fresh validation remains authoritative. Alternatives: cache parsed or validated entries between requests (rejected: needs invalidation and risks stale acceptance); replace repeated validation with a longer client timeout (rejected: leaves the measured work unchanged).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries (MCP, project first):
- project: "why was project map validation and the readMap searcher snapshot chosen over cached entry reads"
- testing-and-verification: "Prefer deterministic work-count regression tests and separate fresh-process benchmarks when repairing cold retrieval latency"
- code-design-and-refactoring: "Prefer bounded memoization of pure repeated computations over caching mutable validation results"
- reliability-and-operations: "Preserve fresh validation and fail closed when optimizing retrieval caches over mutable files"
- PHCC4DFD7D700432793ACF-S1-STALE_INDEX_REBUILD_IN_MEMORY: applied: scanner memo stays in memory; entry files and existing read-only index behavior remain authoritative.
- BNR-S001-STATIC_BENCHMARK_LIMITATIONS: applied: benchmark report explicitly separates synthetic reader latency from live retrieval/model performance; deterministic regression is separate.
- POSD-09-ELIMINATE_DUPLICATION_CAREFULLY: applied: one scanner implementation serves one-shot scanning and a load-scoped reusable scanner.
- none found (reliability-and-operations): returned applicability concerned HTTP validation errors, AI error states, persistent vector collections, model tool-output wrappers or output destinations, not this synchronous reader optimization.

Found work: none. Sibling readMap callers receive the same repair; no independent
defect was confirmed. Lesson: none; the violated invariant is captured by tests.
