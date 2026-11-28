---
id: CH-MVNHYCNPWPAX
title: "Log CLI design-map searches to designMap.log, with the MCP log row shape, and set designMap.log in Orbit config"
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [T-MVNF9L6UL7WG]
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map search` appends one version-1 JSON row per call to the configured `designMap.log` (tool `cli-search`, query, parameters, latency_ms, and top10 with bm25_rank, vector_rank and rerank_score), with a session id shared by the calls of one agent session (an ORBIT_DESIGN_MAP_SESSION variable the brief sets, else one per process). It refuses the same targets the MCP log refuses, warns once and keeps searching when the log is unavailable, and writes nothing when the setting is unset. tests/design-map.test.mjs drives it through the CLI over a fixture map."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md 'Optional query log' says the CLI logs too, with its row shape; Orbit's .orbit/config.json sets designMap.log to a file under .orbit/ that .gitignore covers."
    check:
      command: "grep -q 'cli-search' docs/DESIGN-MAP.md && node -e \"process.exit(require('./.orbit/config.json').designMap.log ? 0 : 1)\""
      expected_exit: 0
  - id: AC3
    done: false
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

From RS-MVNESDUJSCFY (docs/research/design-map-consultation.md), which investigated why dispatched work ignores the
design map and recommended a staged, measured fix.

Stage 0 (instrument). Today only the MCP server writes the query log (ops/design_map_mcp.mjs), while the 2026-10-25
audit found nearly every consultation went through the CLI, and Orbit's own config sets no log. Without this, the
A/B (RS-MVNHYCNU96A6) has no exposure record.

Config safety (BF-MVNDHDIGBEV5): `designMap.log` is already a known key (plugin/lib/config.mjs), so setting it in
Orbit's config cannot stop an installed copy mid-program. No new key is added.

Land after T-MVNF9L6UL7WG (minted at program 2026-10-23-1's project-map stage end, #695): until then, research artifacts
pin ops/design_map.mjs's digest, so any edit to that module fails CI. T-MVNF9LEZUQLE adds the dev-set test to `orbit
test affected` for the same file.

Agent decision (2026-10-25, yolo): share the MCP writer and aggregate multi-map CLI searches into one observation, honoring the supplied session variable with a per-process fallback. Why: this keeps target protections and measurement rows consistent without altering search output. Alternatives: duplicate the MCP writer (rejected: protections could drift); log each map's internal search separately (rejected: one CLI invocation would count as multiple exposures).

Agent decision (2026-10-25, yolo): record T-MVNF9L6UL7WG as a dependency and prepare a draft PR until it lands. Why: the task explicitly requires landing after the digest fix, which is still TODO. Alternatives: change frozen research digests here (rejected: that would falsify provenance); implement the prerequisite in this task (rejected: it is separately scoped work awaiting operator dispatch).
