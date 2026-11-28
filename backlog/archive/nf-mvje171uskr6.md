---
id: NF-MVJE171USKR6
title: "Design-map entries carry OKF-style generated, verified, status, stale_after and duplicate_of fields, linted, with the trust tier shown by get"
type: NF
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
    text: "Entries accept optional front matter `generated: {by, at}`, `verified: [{by, at}]` (a bare `{by, at}` mapping is read as a one-element list), `status: draft|stable|deprecated` (absent means stable), `stale_after` (an ISO 8601 instant) and `duplicate_of` (an entry code); `orbit design-map lint` validates their shapes, the actor convention (`human:<id>`, `process:<id>`, `<producer>/<version>`) and that `duplicate_of` names a code in the map, and still accepts an entry with none of them. Tests in tests/design-map.test.mjs cover a valid set, a bare `verified` mapping, a bad actor string, a bad status, a `duplicate_of` that names no entry, and an entry without the fields."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit design-map distill` writes `generated: {by: distill/<model>, at}` on every unit it produces, the merge carries it into the entry (the canonical unit's value, with `by: merge/<model>` when a turn merged several), and MCP `get` prints the derived trust tier (unverified, machine-confirmed, human-reviewed) and `status` after the entry; `search` and `directives` leave out entries whose status is deprecated. The stub-provider distill and merge tests prove the field round-trips; tests/design-map-mcp.test.mjs proves the tier line and the exclusion."
    check:
      command: node --test tests/design-map.test.mjs tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's Unit format table lists the five optional fields with their OKF origin and the trust-tier rule, and says that the faithfulness repair appends a `verified` event (NF-MV8S573UJCY5) and the duplicate pass sets `status` and `duplicate_of` (NF-MVIX28HAS241)."
    check:
      command: "grep -q 'stale_after' docs/DESIGN-MAP.md && grep -q 'duplicate_of' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

Entries carry `confidence` and citations but nothing says who produced an entry, whether the faithfulness repair confirmed it, or whether it is still current, so a reader cannot tell a repaired entry from an unrepaired one. The Open Knowledge Format spec (docs/research/design-map-rag-lessons.md 7.2) makes provenance, trust tier and lifecycle answerable from front matter without storing a score: `generated` and `verified` are kept distinct because who wrote a concept need not be who confirmed it, the tier is derived at read time, and deprecated concepts stay for links.

This is the schema half of NF-MVIX28HAS241, split out on 2026-10-22 so it can land before the repair port (NF-MV8S573UJCY5): the port writes a `verified` event as it repairs, and the overnight run over the remaining 5,500 original entries then records the tier as a by-product instead of needing a back-fill. The dedup pass and the query log stay in NF-MVIX28HAS241, which now depends on this task.

Tests that prove it: lint cases in tests/design-map.test.mjs over fixture entries with each field valid and invalid; the stub-provider distill and merge tests for the `generated` round-trip; tests/design-map-mcp.test.mjs for the tier line and the deprecated exclusion.

Agent decision (2026-10-22, yolo): split the fields out of the hygiene task rather than dispatch the whole 5-point task first. Why: the repair port needs only the fields, and the dedup pass needs the port's output to be worth running. Alternatives: dispatch NF-MVIX28HAS241 whole before the port (rejected: three unrelated deliverables delay the overnight run); have the port add the fields itself (rejected: schema and lint belong with the map's format, not with one writer).

Agent decision (2026-10-22, yolo): a turn that merges several units keeps the canonical unit's `generated.at` and only replaces `by` with `merge/<model>`, and a canonical unit without `generated` (raw from before this change) gets none. Why: the merge re-derives entries from its cached results on every rebuild, so a fresh merge timestamp would change entry bytes and the map hash on each run. Alternatives: stamp the merge time as `at` (rejected: rebuilds stop being byte-stable); invent `generated` for older raw units (rejected: it would claim a provenance nobody recorded).
Agent decision (2026-10-22, yolo): leave deprecated entries out at the shared search seam (`searchMap`, the resident searcher) and in `renderDirectives`, so CLI search, CLI `render directives` and the brief drop them too, not only MCP. Why: MCP search goes through the same seam, and filtering after the result cap would return fewer hits than asked for. Alternatives: filter only inside the MCP adapter (rejected: short result pages after the cap); keep deprecated entries in CLI search (rejected: two rules for the same map).
