---
id: NF-MV7VML6J6AQS
title: "Project-map intake for a project's linter and static-analysis configuration: one unit per enabled rule, cited by configuration file and line"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [NF-MV7HZXFISUYO]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs distill --class lint <checkout>` finds the project's linter and static-analysis configurations by a documented list of file names (ESLint, Biome, golangci-lint, ruff, clippy, SonarQube rules exports, EditorConfig) and writes one unit per enabled rule without a model turn where the rule's documentation is known (a bundled table of rule id to one-line meaning for the common linters) and with one small turn per unknown rule otherwise: `kind` rule, `domain` code-design-and-refactoring unless the rule plainly belongs elsewhere, `directive` the rule's meaning in the imperative, `check` the linter command that enforces it, `confidence` stated, the citation the configuration file and line, and the code `LINT-<TOOL>-<RULE>`; the units go to the project's own map (`designMap.dir`), never to a shared map. A test over a fixture checkout with two configurations proves the discovery, the table path, the turn path (stub CLI) and the citation."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the `lint` class, the file-name list, the bundled table and why these units are a project's own (they are its non-negotiable boundaries, which a shared map must not carry)."
    check:
      command: grep -q 'class lint' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 669, cycle_minutes: 29, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

The fourth source class (design knowledge-base note, 2026-10-14; docs/research/design-map-build.md): a project's
linter and static-analysis configuration is the exact, non-negotiable boundary of its environment, and an agent that
reads the map should see it beside the design rules. Most rules need no model: their meaning is documented and a table
covers the common linters; the citation is the configuration line that enables the rule. These units belong to the
project's map, not to a shared one, since another project's rules are not boundaries here.

Agent decision (2026-10-14, yolo): a bundled rule table first, a model turn only for unknown rules. Why: a linter rule's meaning is fixed and documented; a model turn per rule would cost more than the table and could drift. Alternatives: a turn per rule (rejected: cost and drift); configurations only, no units (rejected: the agent cannot search a config file by meaning).

Agent decision (2026-10-24, yolo): statically read explicit rule declarations and publish only into a repository-local designMap.dir, refusing unsupported executable syntax and shared/external destinations. Why: this keeps project boundaries searchable without executing project code or contaminating the shared map. Alternatives: execute project linter configs (rejected: arbitrary project side effects); write into any configured external map (rejected: the existing shared retrieval map would acquire project-only rules).
