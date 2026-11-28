---
id: NF-MV7VMKKTYBF4
title: "Briefs carry the design map: a pointer line and a budgeted directives snippet for the task's domains in the brainstorm, mint, task and program-planning briefs when designMap.dir lints, nothing when it does not"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A shared helper (`lib/design-map-brief.mjs`) returns, for a project whose `designMap.dir` exists and holds an `index.json`, a pointer line naming the folder and the search command, and a directives snippet from `ops/design_map.mjs render directives` for the given domains (at most 1,200 characters in total, the snippet's order and budget rule unchanged), and returns nothing when the folder is missing, has no index, or the renderer fails (a one-line note in the log, never a thrown error, never a stale snippet). The brainstorm brief, the mint brief, the task brief and the program-planning brief call it: the brainstorm and mint briefs with the domains a `--domain` flag names (default: none, pointer only); the task brief with domains inferred from the task's `tags` and `type` by a documented table; the program brief with the pointer only (its 16,000-character cap). Tests over fixture projects with and without a map prove each brief's lines and the fallback, and the program-brief length test still passes."
    check:
      command: node --test tests/design-map-brief.test.mjs tests/brainstorm-brief.test.mjs tests/program-brief.test.mjs tests/templates.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's deployment layers 3 and 5 say which briefs carry the pointer and the snippet and how domains are chosen; docs/OPS-MENU.md's BRAINSTORM and MINT sections mention the `--domain` flag; the brief digest baselines in tests/templates.test.mjs are updated by stripping the new lines, as earlier additions were."
    check:
      command: grep -q 'pointer line' docs/DESIGN-MAP.md && grep -q 'design map' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Deployment layers 3 and 5 of the design knowledge base. The pilot's forward probe showed that one pointer line in a
brief shifts a first round's emphasis toward the mechanism behind a flaw (2 of 3 flawed notes, provisional). The
directives renderer (EN-MV7QZUW9UFO5) now ranks and budgets a snippet. What is missing is the wiring: no brief
Orbit renders mentions the map. The rule from the corpus is to retrieve only the relevant content for each turn
(AIE-06A-RERANK_FOR_CONTEXT_FIT, AALM-S012-NARROW_CONTEXT_OVER_STUFFING), so the snippet is small, domain-scoped and
budgeted, and the program brief, which is a cached prefix with a hard cap, gets the pointer alone.

Agent decision (2026-10-14, yolo): a missing or broken map produces no lines rather than an error. Why: the briefs must render for every adopted project, most of which have no map. Alternatives: fail the brief (rejected: breaks projects without a map); render the starter's directives (rejected: generic lines in every brief are the stuffing the corpus warns against).
Agent decision (2026-10-14, yolo): the program brief carries the pointer only. Why: it is a cached prefix under a 16,000-character cap and already within a hundred characters of it. Alternatives: a snippet in the program brief (rejected: the cap); drop the pointer too (rejected: the planner is the turn that most needs to know the map exists).

Agent decision (2026-10-14, yolo): infer task domains from exact canonical tags plus AR → architecture-and-boundaries, DB → data-and-storage, BF → reliability-and-operations and CH → process-and-delivery; other types add no domain. Why: these types identify a useful subject while EN, NF and RS alone do not. Alternatives: map every type to a generic domain (rejected: adds unrelated directives); infer domains from title keywords (rejected: ambiguous and harder to predict).
