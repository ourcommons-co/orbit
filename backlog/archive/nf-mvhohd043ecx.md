---
id: NF-MVHOHD043ECX
title: "A shared orbit-mint skill, delivered to Claude and Codex"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MVHOG0NZN26J]
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md", session: f6779000-9521-4d88-9dea-bc81a6fc7271 }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The SKILL.md parses with `name: orbit-mint` and a description naming the requests it serves; every command, path and template it names exists (the test resolves each); its body names `orbit backlog new` and `orbit backlog lint` and no `ops/backlog_cli.mjs` path."
    check:
      command: "node --test tests/orbit-skills.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`install.sh --check` in a temporary HOME reports the `~/.agents/skills/orbit-mint` link it would write; a real run writes it, a rerun reports ok, and an existing non-Orbit folder there is left alone and reported manual. The plugin manifest or layout exposes the skill to Claude."
    check:
      command: "node --test tests/install.test.mjs tests/orbit-skills.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's MINT section names the `orbit-mint` skill for both providers."
    check:
      command: "grep -q 'orbit-mint' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, and install.sh passes `shellcheck -S warning`."
    check:
      command: "npm test && shellcheck -S warning install.sh"
      expected_exit: 0
---

The judgement inside minting (choose a kind, read its template under `templates/kinds/`, write summary,
acceptance criteria covering the kind's required tags with real checks, tests from "Tests that prove it", points,
depends_on, origin; then `orbit backlog lint`) lives as copied brief prose. Write it once as an Agent Skills
SKILL.md (https://agentskills.io; only the spec's portable frontmatter fields) under one folder in the repo, shipped
to Claude through the plugin's `skills/` and to Codex through `~/.agents/skills/orbit-mint` (a link written by
install.sh, which Codex discovers per https://learn.chatgpt.com/docs/build-skills.md). The skill calls
`orbit backlog` (NF-MVHOG0NZN26J), never an `ops/` path.

Note: DO-MV4DWZQNE2IM removes docs naming a non-existent `/mint-task` and Codex `mint-task` skill; once this lands,
docs/OPS-MENU.md names `orbit-mint` instead.

Minted from the idea note `~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md` (draft C of eight).

## Decisions

- Operator decision (2026-10-21): the approach is a combination aligned with the design map's recommendations: hardcoded paths (each Orbit operation a deterministic `orbit <verb>` command) plus an always-loaded verb table that routes requests to them, plus skills as part of the solution, plus a self-referential knowledge corpus. Considered: skills-first (rejected as the sole vehicle: implicit triggering unreliable, behaviour stays model-dependent); corpus only (does not make agents recognise requests); verb table only over today's ops/ paths (drifts, stays fragile per provider).
- Operator decision (2026-10-21): the first operations list holds three operations: mint a task, identify work (ready / blocked / what unblocks most, handed back as a ranked list since dispatch stays the operator's), and status of my PRs and runs. Landing unlanded work is not in the first list. Considered: also land unlanded work (left out by the operator); a longer list (the design map warns selection degrades as the list grows, BAAA-08A-TOOL_COUNT_DEGRADES_SELECTION).

- Agent decision (2026-10-21, yolo): keep the canonical skill in plugin/skills/orbit-mint, link Codex to it, and render its body into the MINT brief. Why: both providers and the deterministic interview share one authoring source without relying on implicit activation. Alternatives: separate provider copies (rejected: the prose would drift); a root-level skill linked into the plugin (rejected: plugin caching would depend on a target outside its package).
