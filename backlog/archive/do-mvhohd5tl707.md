---
id: DO-MVHOHD5TL707
title: "Agent reference hub: how Orbit works, and a building-Orbit quick reference"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md", session: f6779000-9521-4d88-9dea-bc81a6fc7271 }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every repository path, `orbit` subcommand and doc anchor docs/AGENT-REFERENCE.md names exists (tests/operator-docs.test.mjs is extended to extract and resolve them); docs/README.md indexes it under \"Change it\" and \"Run it\"."
    check:
      command: "node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "AGENTS.md links docs/AGENT-REFERENCE.md and stays under 200 lines."
    check:
      command: "grep -q 'docs/AGENT-REFERENCE.md' AGENTS.md && [ \"$(wc -l < AGENTS.md)\" -lt 200 ]"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: docs/AGENT-REFERENCE.md has the sections How Orbit works, Operations, Building Orbit and Where to look next, and How Orbit works covers each named flow; the substance is reviewed in the pull request, not proven by the check (it matches the headings only)."
    check:
      command: "for s in 'How Orbit works' 'Operations' 'Building Orbit' 'Where to look next'; do grep -q \"^## $s\" docs/AGENT-REFERENCE.md || exit 1; done"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
---

Orbit has ~700 KB of per-feature docs but no page on how its flows connect, and AGENTS.md links only
CONFIG.md and ADAPTER.md. Add `docs/AGENT-REFERENCE.md`, the corpus's front door, mostly an index over existing docs:
(1) How Orbit works: one page on dispatch → worktree → brief → PR → ci-ok → close, and how MINT, BRAINSTORM,
EINSTEIN, Socrates, BATCH and PROGRAM relate, each linking its feature doc; (2) Operations: the request → command
table (filled by EN-MVHOHDFNT08E's single source once it lands; until then the three commands); (3) Building Orbit, quick
reference: `orbit test affected`, CI evidence, kind templates, adding a doc to the index, adding a config key, the
scan's generality rules, where things live (link OPS-MENU's file map); (4) Where to look next: PROVIDERS.md (DO-MVHOHDAUL3DS),
the design map and, once built, the project map for "why" (NF-MV8S9JGBZ5OK). Orbit's AGENTS.md gains one line
pointing at it. Never always-loaded.

Minted from the idea note `~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md` (draft D of eight).

## Decisions

- Operator decision (2026-10-21): build the self-referential corpus too, unless there are obvious downsides. It need not be the first point of call, but an agent must have a point of call when it needs one; it should also hold quick-reference material for building Orbit that every agent can find.
- Agent decision (2026-10-21, yolo): the corpus's downsides shape it rather than stop it: it is an index over existing docs plus a few new reference pages (not a restatement), never always-loaded, links live vendor llms.txt indexes and keeps only version-stamped provider facts Orbit relies on, defers history ("why") to the planned project map (NF-MV8S9J43MM98 chain), and is guarded by tests that fail when it names a command, flag or file that does not exist. Alternatives: drop the corpus (rejected: the operator chose to build it unless the downsides are obvious, and these are addressable); an always-loaded full corpus (rejected: arXiv:2602.11988 and the Vercel eval show loaded overviews raise cost without improving success).
- Operator decision (2026-10-21): the operations list and the corpus (how Orbit works, provider reference) reach every session in every adopted project: Claude through the plugin's SessionStart hook in repositories with `.orbit/config.json`, Codex through a global `~/.codex/AGENTS.md` that install.sh writes. The building-Orbit quick reference is pointed to from Orbit's own AGENTS.md only. Considered: Orbit repo first then all (slower to reach the operator's daily sessions); Orbit repo only (misses where the operator mostly works).
