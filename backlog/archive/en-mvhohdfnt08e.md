---
id: EN-MVHOHDFNT08E
title: "One operations list, in every Claude session of an adopted project"
type: EN
status: DONE
owner: agent
stream: implement
kind: hook
points: 3
depends_on: [NF-MVHOG0NZN26J, NF-MVHOHCVE1WJ5, NF-MVHOHD043ECX, DO-MVHOHD5TL707]
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md", session: f6779000-9521-4d88-9dea-bc81a6fc7271 }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "Run as Claude Code runs it (stdin JSON), the hook emits the list as SessionStart additional context in an adopted fixture repository and nothing in a non-adopted one; malformed input exits 0 without output."
    check:
      command: "node --test tests/hooks.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "The list renders the three operations (mint → `orbit backlog new` + skill `orbit-mint`; identify work → `orbit backlog ready|blockers|unblockers`, handed back ranked, dispatch stays the operator's; status → `orbit status`), each resolving to an existing subcommand, skill or file; the rendered text stays under a stated byte budget."
    check:
      command: "node --test tests/operations-list.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/AGENT-REFERENCE.md's Operations section is rendered from (or checked against) the same source; the plugin description names the hook."
    check:
      command: "node --test tests/operations-list.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, the static-safety checks on the hook's .mjs file included."
    check:
      command: "npm test"
      expected_exit: 0
---

The always-loaded tier (AIE-06B-THREE_MEMORY_TIERS). One source module defines the operations list:
per operation a distinct name, a one-line purpose, example request phrasings, the command (or skill) and an example
call (BRAS-S021, BAAA-05A); a rule "for these requests run the command; do not survey Orbit's code to rediscover the
procedure" (AALM-S025); and a closing pointer to `<ORBIT_HOME>/docs/AGENT-REFERENCE.md` rendered with the machine's
real path at run time (the repository names no home folder). The plugin's SessionStart hook adds it as context only
in a repository with `.orbit/config.json`, as yolo-session.mjs does for yolo rules. A test proves every command,
skill and doc it names exists, so the list cannot drift. EN-MVHOHDKWVPVD renders the same list for Codex.

Minted from the idea note `~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md` (draft F of eight).

## Decisions

- Operator decision (2026-10-21): the problem is that agents re-derive Orbit operations (mint a backlog item, land an unlanded task, identify work) from code each time instead of knowing them instantly, and that Claude and Codex lack a shared understanding, so the operator adjusts per provider; this worsens as providers are added.
- Operator decision (2026-10-21): the approach is a combination aligned with the design map's recommendations: hardcoded paths (each Orbit operation a deterministic `orbit <verb>` command) plus an always-loaded verb table that routes requests to them, plus skills as part of the solution, plus a self-referential knowledge corpus. Considered: skills-first (rejected as the sole vehicle: implicit triggering unreliable, behaviour stays model-dependent); corpus only (does not make agents recognise requests); verb table only over today's ops/ paths (drifts, stays fragile per provider).
- Operator decision (2026-10-21): the operations list and the corpus (how Orbit works, provider reference) reach every session in every adopted project: Claude through the plugin's SessionStart hook in repositories with `.orbit/config.json`, Codex through a global `~/.codex/AGENTS.md` that install.sh writes. The building-Orbit quick reference is pointed to from Orbit's own AGENTS.md only. Considered: Orbit repo first then all (slower to reach the operator's daily sessions); Orbit repo only (misses where the operator mostly works).
- Operator decision (2026-10-21): the first operations list holds three operations: mint a task, identify work (ready / blocked / what unblocks most, handed back as a ranked list since dispatch stays the operator's), and status of my PRs and runs. Landing unlanded work is not in the first list. Considered: also land unlanded work (left out by the operator); a longer list (the design map warns selection degrades as the list grows, BAAA-08A-TOOL_COUNT_DEGRADES_SELECTION).
