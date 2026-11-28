---
id: EN-MVHOHDKWVPVD
title: "The same operations list in Codex's global AGENTS.md"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [EN-MVHOHDFNT08E]
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md", session: f6779000-9521-4d88-9dea-bc81a6fc7271 }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In a temporary HOME, a missing `~/.codex/AGENTS.md` is created with the block; a file with operator text keeps it byte for byte and gains the block; a rerun reports ok; a changed list updates only the block; `--check` writes nothing; an override file is reported manual."
    check:
      command: "node --test tests/install.test.mjs tests/adopt.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md (or docs/README.md's install section if DO-MVHOHDAUL3DS has not landed) names the managed block."
    check:
      command: "grep -rq 'codex/AGENTS.md' docs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes, and install.sh passes `shellcheck -S warning`."
    check:
      command: "npm test && shellcheck -S warning install.sh"
      expected_exit: 0
---

Codex reads `~/.codex/AGENTS.md` for every repository
(https://learn.chatgpt.com/docs/agent-configuration/agents-md.md). install.sh and `orbit update` write EN-MVHOHDFNT08E's
rendered list there as a marked, Orbit-managed block, replacing only that block and never the operator's own text,
headed "in a repository with .orbit/config.json". `--check` reports would/ok without writing. An
`AGENTS.override.md` present is reported manual (Codex would ignore AGENTS.md).

Minted from the idea note `~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md` (draft G of eight).

## Decisions

- Operator decision (2026-10-21): the operations list and the corpus (how Orbit works, provider reference) reach every session in every adopted project: Claude through the plugin's SessionStart hook in repositories with `.orbit/config.json`, Codex through a global `~/.codex/AGENTS.md` that install.sh writes. The building-Orbit quick reference is pointed to from Orbit's own AGENTS.md only. Considered: Orbit repo first then all (slower to reach the operator's daily sessions); Orbit repo only (misses where the operator mostly works).
- Operator decision (2026-10-21): the approach is a combination aligned with the design map's recommendations: hardcoded paths (each Orbit operation a deterministic `orbit <verb>` command) plus an always-loaded verb table that routes requests to them, plus skills as part of the solution, plus a self-referential knowledge corpus. Considered: skills-first (rejected as the sole vehicle: implicit triggering unreliable, behaviour stays model-dependent); corpus only (does not make agents recognise requests); verb table only over today's ops/ paths (drifts, stays fragile per provider).
