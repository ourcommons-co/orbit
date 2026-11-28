# Project knowledge map: the history a model cannot have

[Documentation index](../README.md)

**Status: intake implemented (2026-10-23); served beside the design map, refreshed incrementally and measured (2026-10-24).** [Project-history intake](../DESIGN-MAP.md#project-history-intake) builds sources and typed units through the existing pipeline; [Serving the project map](../DESIGN-MAP.md#serving-the-project-map) covers `search --map`, the MCP `source` filter and the brief pointer; [Keeping the project map current](../DESIGN-MAP.md#keeping-the-project-map-current) covers the refresh. [The value pilot](project-knowledge-value.md) found correct answers rising from 8 to 25 percent with lexical retrieval over closed-book (18 points, 95 percent CI 2 to 33), under its 25-point keep rule; retrieval misses, not reading, are the gap, so consumers keep their current pointers.

## Why

The design-map study ([design-map-measurement.md](design-map-measurement.md)) found that a frontier reviewer given
general design knowledge, distilled from forty well-known books, caught no more planted flaws than one without it
(18 and 18 of 20, adjudicated) and wrote more off-target findings. The books are canonical; a frontier model has
effectively read them. That comparison was provisional, gave one reviewer a rendered profile on 20 one-sentence
planted flaws the plain reviewer already found, and put nothing into an implementer's prompt, so it shows that
general knowledge added nothing measurable there, not that it is noise in every prompt
([design-map-test-validity.md](design-map-test-validity.md) says what it can support).

What a model cannot have is a project's own history: why Orbit chose one design over another, what broke last time
and why, which conventions a reviewer will enforce, what a measurement already showed. That knowledge sits in
places an agent rarely reads in full: 212 archived backlog tasks (149 with recorded agent decisions and their
rejected alternatives, 60 bugfixes with root causes), 340 merged pull requests, 29 research reports, the memory
topics, program and chain logs. An agent that cannot find "we tried that, here is why it failed" repeats it.

The hypothesis: retrieval over a project's own history improves an agent's answers to questions about that
project far more than general knowledge did, because a closed-book model has nothing to fall back on. Unlike the
design-map eval, this has headroom by construction. It is measured before it is relied on.

## What it is

A second map, built per project and kept outside the repository like the design map, with the same tooling:

| Part | Reused from the design map | New |
| --- | --- | --- |
| Sources | segment, distill (provider isolation, usage gate, records) | a `project` source class: archived tasks, merged PR bodies, research reports, memory topics, run logs |
| Units | entry schema, lint, faithfulness audit | kinds `decision` (choice, why, rejected alternatives), `incident` (symptom, cause, fix, guard), `finding` (measured result, denominator, date), `convention` (rule this repository enforces), `gotcha` (a trap and its workaround) |
| Citations | the citation fields | a repository path at a commit, a PR number, or a task ID, checked against the repository |
| Serving | embed, hybrid search, rerank, MCP server, assemble and swap | `--map project` in search and a `source` filter in the MCP tools; one pointer line in briefs |
| Freshness | the build pipeline | incremental distill of tasks closed and PRs merged since the last build |

Entries follow the repository's generality rules: no home folder, person or secret (tests/scan.test.mjs patterns
are applied to the map's entries at lint), and quotations stay within the existing gate.

## How it is measured first

A pre-registered eval with a headroom pilot, as the study's lesson requires: questions an agent would ask about
this project (why is X done this way, what happened when Y was tried, what does Z require), each with an answer a
cited source states, held out from the map by a seeded split. The same pinned model answers each question closed-
book and with the project map's search, in fresh sessions; a judge blind to condition scores against the cited
source. A closed-book pilot on ten questions must show accuracy below 60 percent or the eval stops and says it
cannot show a gain. The keep rule is written before the run.

Delivery effect is measured afterwards from ordinary programs, not a separate arm: when a bug task's root cause was
already recorded in the project map, the bug is counted as "knowledge existed and was not used", which points at
exposure, not content.

## Order

1. The project-history intake (sources, schema, citations, lint, faithfulness checks).
2. Serving beside the design map (search, MCP, the brief pointer).
3. The value eval, run once the map serves.
4. Incremental refresh, so the map follows the backlog and merged work.

The linter-configuration intake (NF-MV7VML6J6AQS) is a natural later source: a project's enforced rules are
exactly the conventions a model cannot know.
