---
id: NF-MVIX28HAS241
title: "Design-map hygiene: a near-duplicate pass marking deprecated and duplicate_of, and a query log"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MVJE171USKR6, NF-MVIX27FWBWQC]
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map dedup --dir <map> [--threshold 0.92] [--apply]` lists candidate pairs in the same domain whose embedded-text cosine is at least the threshold, auto-merges only when the two directives also share at least 80 percent of their tokens, and otherwise writes the pair to a review file; `--apply` sets `status: deprecated` and `duplicate_of: <code>` on the loser (the entry with the lower confidence, then the later code) and never deletes a file; `search`, `directives` and the brief snippet exclude deprecated entries and `get` still returns them. Tests over a fixture with one exact duplicate, one near pair and one unrelated pair prove the three outcomes."
    check:
      command: node --test tests/design-map-dedup.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The MCP server appends one JSON line per `search`, `directives` and `get` call to a log file named by `designMap.log` (off when unset): the query or code, parameters, the top-10 codes with each leg's rank and the rerank score, latency, and the session id, so later `get` calls can be joined to the search that produced them. A test proves the line shape and that nothing is written when the setting is absent."
    check:
      command: node --test tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents `dedup` (its thresholds, the review file, that losers are deprecated and linked, never deleted) and the query log and its setting."
    check:
      command: "grep -q 'design-map dedup' docs/DESIGN-MAP.md && grep -q 'designMap.log' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 5, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 671, cycle_minutes: 29, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Split on 2026-10-22: the trust and lifecycle fields (`generated`, `verified`, `status`, `stale_after`, `duplicate_of`, their lint and the tier shown by `get`) are NF-MVJE171USKR6, which this task depends on; this task keeps the duplicate pass and the query log.

Batches are distilled and merged separately, so a rule the live map already holds can arrive again: the batch-4 probe (docs/research/design-map-build-batch4.md) found 2.3 percent of sampled units at cosine 0.92 or above against the live map, with the pairs at that threshold being the same rule. Entries carry `confidence` and a citation but nothing says who produced them, whether the faithfulness repair confirmed them, or whether they are current, and the MCP server keeps no record of what agents ask. The Open Knowledge Format spec (docs/research/design-map-rag-lessons.md 7.1, 7.2, 7.4, 7.5) makes provenance, trust tier and lifecycle answerable from front matter without storing a score, keeps deprecated concepts for links rather than deleting them, and the vector-database and GraphRAG sources make the query log the basis of every later tuning decision and of a benchmark from real queries (8.3).

Tests that prove it: tests/design-map-dedup.test.mjs over a fixture with known pairs; lint cases in tests/design-map.test.mjs; the log shape in tests/design-map-mcp.test.mjs with a temporary log path.

Agent decision (2026-10-22, yolo): deprecate and link duplicates, never delete; auto-merge needs lexical as well as vector evidence. Why: the probe's 0.90 to 0.92 band held related-but-distinct rules, and the entity-resolution sources warn that near-identical strings can be different things. Alternatives: delete the loser (rejected: breaks citations and the frozen evaluations' codes); merge on cosine alone (rejected: no evidence for the merge).

Agent decision (2026-10-24, yolo): use unique lowercase Unicode directive-token Jaccard overlap at 0.80, compare only current existing embeddings, and review pairs whose preferred winner already retired in this pass. Why: this keeps the lexical gate conservative and prevents transitive similarity from merging distinct rules. Alternatives: overlap divided by the smaller token set (rejected: a short subset can erase extra conditions); collapse connected similarity groups (rejected: the final winner need not satisfy either threshold against each loser).

Agent decision (2026-10-24, yolo): identify query-log calls by a random server-session ID and JSON-RPC request ID, and carry designMap.log into setup's registrations as an explicit --log argument. Why: stdio supplies a server lifetime and request IDs while explicit --dir must retain its configuration bypass. Alternatives: discover project config with every explicit directory (rejected: breaks standalone and read-only discovery guarantees); assume a client conversation ID is always available (rejected: stdio clients do not supply one consistently).
