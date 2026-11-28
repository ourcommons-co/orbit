---
id: RS-MVNESDUJSCFY
title: "Agents consult the design map when their work needs it: investigate why dispatched work ignores it and design kind-aware consultation before building anything"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-consultation.md exists with the sections '## Usage evidence', '## Why it is not used', '## Kind to domain routing', '## Brief-time retrieval', '## Consultation step and evidence', '## Measurement', '## Options compared', '## Recommendation' and '## Follow-on tasks'; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/design-map-consultation.md; test -f $f && for s in 'Usage evidence' 'Why it is not used' 'Kind to domain routing' 'Brief-time retrieval' 'Consultation step and evidence' 'Measurement' 'Options compared' 'Recommendation' 'Follow-on tasks'; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "'## Usage evidence' restates the 2026-10-25 transcript audit below as the baseline (sessions read, consulting sessions by work type, pointer-carrying sessions that never queried, the single MCP session) and says what it could not see (Codex sessions, headless chain units, transcripts cut at the page cap). It adds at least one measurement of its own made from repository-visible or locally logged evidence (for example the MCP query log once `designMap.log` is set, or a small set of dispatched runs), and marks every figure observed, inferred or proposed."
    check:
      command: "f=docs/research/design-map-consultation.md; for w in observed inferred proposed Codex 'designMap.log'; do grep -qi \"$w\" $f || exit 1; done"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "'## Why it is not used' traces each surface an agent meets today and what it says about the map, by path: the task brief (ops/task_brief.mjs, lib/design-map-brief.mjs and its TYPES table), the bugfix How section and kind templates (templates/kinds/), the chain briefs (chain/briefs/AGENT.md, chain/briefs/BACKLOG-UNIT.md, chain/briefs/SUPERVISOR.md), the program, mint, brainstorm and Einstein briefs, and the MCP registration. It distinguishes guidance a task already carries from the map (fine) from a pointer the agent was expected to follow (the problem), and states the cause it finds with evidence, not assumption."
    check:
      command: "f=docs/research/design-map-consultation.md; for p in ops/task_brief.mjs lib/design-map-brief.mjs templates/kinds/ chain/briefs/AGENT.md chain/briefs/BACKLOG-UNIT.md chain/briefs/SUPERVISOR.md; do test -e $p && grep -q \"$p\" $f || exit 1; done"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "The four design questions are each answered with at least two options, their costs and the evidence for each: (1) '## Kind to domain routing': which map domains each kind of work must consult (at least bugfix, refactor, feature, brainstorm, data, docs, research and planning), where the table lives (Orbit default plus project override in .orbit/config.json) and the taxonomy gaps found, naming UI and spec-driven development explicitly with whether entries exist and what intake would fill them; (2) '## Brief-time retrieval': whether dispatch should run a task-specific search (BM25 cost versus hybrid cold start, per docs/DESIGN-MAP.md) and include the top entries, and why that differs or not from the per-domain snippet the measurement found noisy (docs/research/design-map-measurement.md); (3) '## Consultation step and evidence': what the brief instructs (when to search, what query, how many `get`s), what the agent records (for example a PR-body 'Design map:' section with applied or not-applicable per code) and what checks it; (4) '## Measurement': an A/B design on real outcomes (reverts, reopened bugs, review findings, cost and tokens), not citation counts, with its decision rule written before any run."
    check:
      command: "f=docs/research/design-map-consultation.md; for w in bugfix refactor feature brainstorm data research UI 'spec-driven' BM25 hybrid 'design-map-measurement.md' 'decision rule' revert; do grep -qi -- \"$w\" $f || exit 1; done"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "'## Recommendation' picks one approach (or a staged one) with its reasons and what would change the call; '## Follow-on tasks' lists the implementation tasks it proposes, each with a one-line scope, and they are minted as TODO tasks in backlog/ whose bodies name RS-MVNESDUJSCFY. No implementation of routing, brief changes or checks lands in this task's pull request."
    check:
      command: "test \"$(grep -l 'RS-MVNESDUJSCFY' backlog/*.md | grep -v rs-mvnesdujscfy.md | wc -l)\" -ge 1"
      expected_exit: 0
  - id: AC6
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) included.
    check:
      command: npm test
      expected_exit: 0
---

The design map was built at real cost (book and RFC intake, faithfulness repair, hybrid search, reranking, an MCP
server, a project map), and agents barely use it. Orbit should call on it intelligently: the work's kind decides which
parts of the map must be consulted, and the agent shows that it did. This task investigates why that does not happen
and designs the fix. It does not build it: explore the options and recommend one before anyone implements.

## Evidence so far (operator chat, 2026-10-25)

A read of the full transcripts of 77 Claude Code sessions on the operator's account (2026-10-13 to 2026-10-25,
after the map tooling landed):

- 10 sessions consulted the map for ordinary work: 4 brainstorms, 1 program planning, 3 research or analysis
  sessions and 2 MINT sessions. 4 more were building the map itself (their searches were smoke tests).
- 0 of about 25 bugfix, enhancement, chore and doc dispatches consulted it.
- 48 sessions carried the brief's pointer line; about 36 of them never queried or read the map.
- Use was almost always the CLI (`orbit design-map search --hybrid --rerank` looped over 4 to 7 queries, then the
  top entry files read directly). The MCP tools were used in one session (19 Oct: two `search` calls, three `get`).
- Use usually followed an explicit ask: the operator asking a brainstorm to "pull up the engineering knowledge
  corpus", or a task whose criteria required citing entry codes. None of the ordinary consultation was from
  2026-10-22 onwards.
- Not visible to the audit: Codex sessions, headless chain units, the oldest part of two transcripts cut at the
  page cap, and one unreadable transcript.

What dispatched agents were given: 27 of the 29 dispatched tasks checked carried no entry code and no map guidance.
The only map content was the one unheaded line `ops/task_brief.mjs` places between "Tests that prove it" and
"Where to work" ("Design map: <dir>; search: orbit design-map search --hybrid --rerank <terms>. MCP: ..."). It names
no reason, query or step, and nothing checks it. Until PR #667 (2026-10-24) briefs also carried a per-domain
directive snippet. `lib/design-map-brief.mjs` maps only four task types to domains (AR, DB, BF to
reliability-and-operations alone, CH). The chain briefs (`chain/briefs/`) do not mention the map, and the CLI `search`
takes no `--domain` (MCP `search` and `render directives` do).

## What the operator wants explored

1. Kind to domain routing. Bug fixing should consult defect remediation, testing and refactoring entries
   (testing-and-verification, code-design-and-refactoring, reliability-and-operations); brainstorms and new features
   systems design, UI and spec-driven development; data work database design and data-intensive systems
   (data-and-storage, performance, distributed-coordination). The taxonomy has no UI or spec-driven-development
   domain: find out whether entries exist and what intake would close the gap.
2. Brief-time retrieval: a task-specific search at dispatch putting the few most relevant entries into the brief,
   weighed against the measurement that found generic per-domain directives added noise.
3. A consultation step with evidence: the brief tells the agent when and what to search, and the agent records each
   entry as applied or not applicable; a check (review, Claude Approvals or lint) can see it.
4. Measurement: turn on the query log and compare outcomes with and without required consultation, so required
   reading is kept only if it earns its tokens.

Keep it general (tests/scan.test.mjs): no project, person or home folder in the note.
