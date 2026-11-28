---
id: EN-MVNHYCNSGO4K
title: "Kind, type and flow to design-map domain routing: an Orbit default table, a designMap.routing override, and CLI search with --domain and MCP-shaped rows"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [T-MVNF9L6UL7WG]
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A routing module replaces TYPES in lib/design-map-brief.mjs. It returns the required and on-tag domains for a task (kind, then type) or a flow (brainstorm, mint, program, einstein), merging every matching key, with the default table in docs/research/design-map-consultation.md 'Kind to domain routing'. `designMap.routing` in .orbit/config.json overrides per key, validated in plugin/lib/config.mjs against DOMAINS. `orbit design-map search` takes a repeatable `--domain` that filters after full fusion and before the result limit, the order design-map-fusion.md selected and MCP search uses. Its rows carry what MCP rows carry since EN-MVIX28BVLXCC (directive, applies_when, kind, confidence; JSON too). Orbit's own .orbit/config.json does not set designMap.routing. Tests cover the default, an override, an unknown domain, the CLI flag and the row fields."
    check:
      command: node --test tests/design-map-brief.test.mjs tests/design-map.test.mjs tests/config.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md and docs/CONFIG.md describe designMap.routing and search --domain, and the pointer line in a task brief names the routed domains."
    check:
      command: "grep -q 'designMap.routing' docs/CONFIG.md && grep -q 'designMap.routing' docs/DESIGN-MAP.md"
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

Stage 1 (route). No task file carries tags (0 of 485 on 2026-10-25), TYPES maps four types, and since PR #667 domains
change nothing in an ordinary brief; the CLI that agents use has no --domain. This task makes routing live without yet
adding a required step.

Already landed, so not in scope: MCP `search` takes `domain` and returns concise rows (EN-MVIX28BVLXCC, #668), and the
pointer names the project map beside the design map (NF-MV8S9JGBZ5OK, #686). Land after T-MVNF9L6UL7WG (#695): until
then, any edit to ops/design_map.mjs fails CI on the research artifacts' pinned digest.

Config safety (BF-MVNDHDIGBEV5): `designMap.routing` is a nested key, and that bug's proposed fix keeps unknown nested
keys as errors. Setting it in Orbit's own config would therefore stop a running program whose installed copy predates
this change. The default lives in code, so Orbit's config never needs the key. State in the pull request's first
paragraph that the change adds a config key.

Why the CLI rows matter: the 2026-10-25 audit found agents use the CLI, not MCP. The CLI prints only code, domain,
title and path, so an agent cannot apply the 'get only rows whose applies_when fits' rule from the CLI.

Agent decision (2026-10-25, yolo): use qualified routing keys with whole-key replacement, preserve explicit canonical tags, and give Einstein the research route with no fixed required domains. Why: this follows the consultation table while keeping overrides local and investigation topic-driven. Alternatives: retain legacy AR/BF/CH guesses (rejected: the specified table replaces TYPES); infer domains from filenames (rejected: no stable scope classifier is specified).

Agent decision (2026-10-25, yolo): implement inline and hold landing for T-MVNF9L6UL7WG, recording it as a dependency. Why: #695 minted that prerequisite but did not fix the pinned digest assertions. Alternatives: merge despite the prerequisite (rejected: violates the task's landing order and fails CI); fold the digest fix into this task (rejected: separately assigned prerequisite is outside scope).
