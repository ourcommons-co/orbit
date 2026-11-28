---
id: NF-MV8S56YKIKB1
title: "One command provisions and verifies a machine's design-map retrieval runtime: environment, models, runtime manifest, embeddings and tool-server registration"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map setup --check` reports, for the project's configured map, each part of the local retrieval runtime as ok, missing or stale: the embedding environment (interpreter and Sentence Transformers importable offline), the configured embedding and rerank models present locally, the MCP runtime manifest (exists outside the map, names those models, its commandHash equals commandHash of the configured embed command), the map's embeddings current for the configured model and prefixes, and the `design-map` MCP server registered in Claude Code and in Codex with the configured map folder, the manifest in its environment and an orbit binary that is the installed copy. It changes nothing and exits nonzero when anything is missing or stale. Tests drive it over fixture homes and maps with stub claude and codex binaries."
    check:
      command: node --test tests/design-map-setup.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit design-map setup` (without --check) repairs what --check reported, idempotently and only on the operator's machine: writes or updates the runtime manifest, re-embeds a stale map, and re-registers the MCP server in both clients (removing an old registration by name first; the server name precedes `-e` for claude). It never downloads a model or installs a package without an explicit `--install` flag, never writes inside the map's entries, and prints each action it took. A second run reports nothing to do."
    check:
      command: node --test tests/design-map-setup.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md replaces the manual MCP and runtime steps with the setup command, and says to run it after `orbit update` and after rebuilding the map."
    check:
      command: "grep -q 'design-map setup' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 670, cycle_minutes: 40, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

On 2026-10-15 the design map's retrieval runtime was set up by hand on the operator's machine: a Python 3.13 virtual environment (the system Python had no PyTorch build), the e5 embedding and MiniLM rerank models copied into self-contained folders, a runtime manifest whose commandHash had to be computed from the configured command, embeddings rebuilt, and the `design-map` MCP server registered in Claude Code and Codex. Each step had a trap: `claude mcp add -e` is variadic and swallowed the server name; the server pointed at the dev copy because the installed copy was behind; a stale embedding index silently made briefs fall back to BM25. A new machine, an `orbit update` or a map rebuild would repeat all of it.

The design-map study (docs/research/design-map-measurement.md) found that generic design knowledge pushed into every prompt does not help a frontier reviewer, but on-demand retrieval through the MCP server and hybrid search is cheap and stays: an agent only pays for it when it asks. This makes that path reproducible and checkable.

Agent decision (2026-10-15, yolo): one setup command with a read-only --check mode, rather than a longer manual section in the docs. Why: every step is mechanical and each one failed silently once. Alternatives: keep the manual steps (rejected: they drifted within a day); a doctor that only reports (rejected: the operator would still type the fixes by hand).


Agent decision (2026-10-24, yolo): keep project provider configuration and logical cache identity unchanged, and let only the built-in CLI providers reuse the machine's prepared runtime. Why: setup then serves MCP and ordinary CLI retrieval without machine paths in shared project configuration, while custom providers and other model identities retain their existing behavior. Alternatives: rewrite the project's embed command to a machine-specific wrapper (rejected: changes shared configuration for one machine); require activating the venv and hand-configuring model paths after setup (rejected: repeats the manual setup this command replaces).
