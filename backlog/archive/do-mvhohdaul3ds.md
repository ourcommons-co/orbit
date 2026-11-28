---
id: DO-MVHOHDAUL3DS
title: "Provider reference: Claude Code and Codex, side by side"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [DO-MVHOHD5TL707]
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md", session: f6779000-9521-4d88-9dea-bc81a6fc7271 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Each flag docs/PROVIDERS.md attributes to a launch site appears in that file (tests/operator-docs.test.mjs pairs each claim with a grep of the code)."
    check:
      command: "node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/PROGRAM.md no longer repeats BATCH.md's unit-provider text; both link PROVIDERS.md; the hub links it."
    check:
      command: "grep -q 'PROVIDERS.md' docs/BATCH.md && grep -q 'PROVIDERS.md' docs/PROGRAM.md && grep -q 'PROVIDERS.md' docs/AGENT-REFERENCE.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Every provider fact row carries a \"checked against\" version. Review item for the wording: it is reviewed in the pull request, not proven by the check."
    check:
      command: "grep -q 'checked against' docs/PROVIDERS.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
---

Provider facts are spread over docs/OPS-MENU.md (sandbox table), docs/BATCH.md "Unit providers",
near-duplicate text in docs/PROGRAM.md, docs/SOCRATES.md and docs/EINSTEIN.md, and ~10 launch sites. Add
`docs/PROVIDERS.md`: per provider, the flags Orbit passes and where (file:line), sandbox semantics, what it lacks
(budget cap, asking the operator, hooks, plugin commands), which AGENTS.md guards protect it (Claude plugin hooks
vs git hooks), how it reads AGENTS.md/skills, and the version each fact was checked against; links to the live
indexes https://code.claude.com/docs/llms.txt and https://learn.chatgpt.com/docs/llms.txt rather than copies. The
BATCH and PROGRAM provider sections link to it instead of repeating it; AGENTS.md's guard table says which guards
cover a Codex session. A section on adding a provider lists what a new one must state. The hub (DO-MVHOHD5TL707) links it.

Minted from the idea note `~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md` (draft E of eight).

## Decisions

- Operator decision (2026-10-21): build the self-referential corpus too, unless there are obvious downsides. It need not be the first point of call, but an agent must have a point of call when it needs one; it should also hold quick-reference material for building Orbit that every agent can find.
- Agent decision (2026-10-21, yolo): the corpus's downsides shape it rather than stop it: it is an index over existing docs plus a few new reference pages (not a restatement), never always-loaded, links live vendor llms.txt indexes and keeps only version-stamped provider facts Orbit relies on, defers history ("why") to the planned project map (NF-MV8S9J43MM98 chain), and is guarded by tests that fail when it names a command, flag or file that does not exist. Alternatives: drop the corpus (rejected: the operator chose to build it unless the downsides are obvious, and these are addressable); an always-loaded full corpus (rejected: arXiv:2602.11988 and the Vercel eval show loaded overviews raise cost without improving success).
- Agent decision (2026-10-21, yolo): the launch-site test checks each flag is in the cited file and the row's longest flag lies within 20 lines of the cited line. Why: it catches a stale line number (a mutation to a wrong line fails) without failing on every small edit above a launch; the longest flag avoids generic words like `-p`. Alternatives: an exact line match (rejected: any edit above a launch would break the suite for no real drift); file-only matching (rejected: the doc's file:line claims could drift unnoticed).
- Agent decision (2026-10-21, yolo): each fact row keeps the version it was actually checked against (Claude Code 2.1.306 and codex-cli 0.163.0 for what was re-checked today; codex-cli 0.160.1 or 0.159 and Claude Code 2.1.296 where the fact comes from an earlier recorded observation). Why: stamping unverified rows with today's version would claim a check that did not happen. Alternatives: re-run every earlier probe (rejected: the sandbox probes need scratch launches outside this task's scope); one page-wide version (rejected: AC3 asks for a version per row).
- Agent decision (2026-10-21, yolo): PROGRAM.md's provider section keeps only what a program adds (lane question, snapshot, token-only accounting, Claude-only roles) and links BATCH.md#unit-providers and PROVIDERS.md; BATCH.md keeps its unit contract and links PROVIDERS.md for launch flags and versions. Why: the planning rules belong to BATCH, the launch facts to PROVIDERS, and program accounting to PROGRAM. Alternatives: move the whole BATCH contract into PROVIDERS.md (rejected: the handover, thread publication and time-cap recovery are BATCH semantics, not provider facts); leave PROGRAM's copy (rejected: AC2).
