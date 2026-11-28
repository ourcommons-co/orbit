---
id: RS-MVHOHDPSJ53A
title: "Routing eval: does each provider pick the Orbit command for a plain request?"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [EN-MVHOHDFNT08E, EN-MVHOHDKWVPVD]
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md", session: f6779000-9521-4d88-9dea-bc81a6fc7271 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/operations-routing.md pre-registers phrasings, conditions, scoring, keep rule and models before any run; the substance is reviewed in the pull request, not proven by the check (it matches the heading only)."
    check:
      command: "grep -q '^## Pre-registered' docs/research/operations-routing.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/operations-routing.md records per-request results per provider and condition, cost, deviations and the decision, and says when to rerun (a model or provider change); the substance is reviewed in the pull request, not proven by the check (it matches the headings only)."
    check:
      command: "grep -q '^## Results' docs/research/operations-routing.md && grep -q '^## Decision' docs/research/operations-routing.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
---

The design map says to test selection repeatedly and retest per model (BAAA-05A, BRAS-S005). Pre-register,
then run: for each operation, at least five operator phrasings; each sent to a fresh headless Claude session and a
fresh `codex exec` session in a fixture adopted project, with the list and without it (baseline); scored blind on
(1) the first Orbit command run is the right one, (2) no survey of Orbit's code (reading `ops/`, `bin/` or `chain/`
source) before it. Keep rule written first (e.g. with-list correct ≥ 90% per provider, and the gap between providers
≤ 10 points). Paid model turns, under the provider headroom gate; the report records cost.

Minted from the idea note `~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md` (draft H of eight).

## Decisions

- Operator decision (2026-10-21): the problem is that agents re-derive Orbit operations (mint a backlog item, land an unlanded task, identify work) from code each time instead of knowing them instantly, and that Claude and Codex lack a shared understanding, so the operator adjusts per provider; this worsens as providers are added.
- Operator decision (2026-10-21): the approach is a combination aligned with the design map's recommendations: hardcoded paths (each Orbit operation a deterministic `orbit <verb>` command) plus an always-loaded verb table that routes requests to them, plus skills as part of the solution, plus a self-referential knowledge corpus. Considered: skills-first (rejected as the sole vehicle: implicit triggering unreliable, behaviour stays model-dependent); corpus only (does not make agents recognise requests); verb table only over today's ops/ paths (drifts, stays fragile per provider).
- Operator decision (2026-10-21): mint the eight-task cut as proposed: A `orbit backlog <verb>` (feature, 2), B `orbit status` (feature, 3), C a shared `orbit-mint` skill for Claude and Codex (feature, 3, after A), D the agent reference hub with how-Orbit-works and the building-Orbit quick reference (docs, 3), E the provider reference (docs, 3, after D), F one operations list injected into every Claude session in adopted repositories (hook, 3, after A, B, C, D), G the same list in Codex's global `~/.codex/AGENTS.md` through install.sh (feature, 2, after F), H a pre-registered routing eval per provider, with paid model turns (research, 3, after F and G). Considered: drop the eval (rejected); Socrates first (not taken).
