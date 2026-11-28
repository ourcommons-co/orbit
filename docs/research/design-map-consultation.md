# Kind-aware design-map consultation

Task RS-MVNESDUJSCFY, 2026-10-25. This note looks at why dispatched work ignores the design map, and designs
consultation that depends on the kind of work. It builds nothing. Each interface it names (a routing key, a CLI flag,
a brief section, a pull-request section, a check) is **proposed** until a follow-on task lands it. Each figure has a
label: **observed** means counted from a record this note names, **inferred** means reasoned from observed facts,
and **proposed** means a target or threshold not yet measured.

## Usage evidence

### Baseline: the 2026-10-25 transcript audit (operator chat)

The task records an audit of the full transcripts of 77 Claude Code sessions on the operator's account, from
2026-10-13 to 2026-10-25, after the map tooling landed. This note restates that audit; it did not redo it.

| Finding | Figure | Label |
| --- | --- | --- |
| Sessions read | 77 | observed (audit) |
| Sessions that consulted the map for ordinary work | 10: 4 brainstorms, 1 program planning, 3 research or analysis, 2 MINT | observed (audit) |
| Sessions building the map itself (their searches were smoke tests) | 4 | observed (audit) |
| Bugfix, enhancement, chore and doc dispatches that consulted it | 0 of about 25 | observed (audit) |
| Sessions whose brief carried the pointer line | 48 | observed (audit) |
| Pointer-carrying sessions that never queried or read the map | about 36 of 48 | observed (audit) |
| Sessions that used the MCP tools | 1 (19 Oct: two `search`, three `get`); every other use was the CLI, `orbit design-map search --hybrid --rerank` looped over 4 to 7 queries, then entry files read directly | observed (audit) |
| Dispatched tasks checked that carried an entry code or map guidance | 2 of 29 | observed (audit) |
| Ordinary consultation from 2026-10-22 onwards | none | observed (audit) |
| Use that followed an explicit ask (the operator naming the corpus, or criteria requiring cited codes) | almost all | observed (audit) |

**What the audit could not see:** Codex sessions (their transcripts are not in the account's Claude history),
headless chain units (`orbit dispatch --headless` and BATCH units, which log to `.orbit/chain/` rather than to an
interactive transcript), the oldest part of two transcripts cut at the page cap, and one transcript it could not
read. The 77 sessions therefore under-count consultation in Codex work and over-represent interactive sessions.

### This note's own measurements (repository-visible)

Each measurement below can be repeated from a checkout with history back to 2026-10-12 (`git fetch
--shallow-since=2026-10-12 origin main`) and the repository's GitHub search.

1. **Entry codes in task files** (observed, 2026-10-25). 314 tasks in `backlog/` and `backlog/archive/` were
   created on or after 2026-10-13. Of those, 31 contain at least one entry-code-shaped string (the
   `CODE_PATTERN` shape in `ops/design_map.mjs`, with an underscore slug). By kind:

   | Kind | Tasks | Carrying a code | Naming the map in words |
   | --- | ---: | ---: | ---: |
   | bugfix | 142 | 1 | 20 |
   | feature | 91 | 19 | 51 |
   | docs | 53 | 10 | 28 |
   | refactor | 15 | 0 | 2 |
   | ops-view | 9 | 0 | 1 |
   | hook | 3 | 1 | 1 |

   Most code-carrying tasks are about the map itself, or came from a MINT or brainstorm where the operator asked
   for codes (inferred, from their titles). By creation date they cluster on 2026-10-14 (9), 2026-10-15 (7) and
   2026-10-21 (11), with one on 2026-10-22 and none after (observed). This matches the audit: the map shows up
   where someone asked for it.
2. **Entry codes in merged work** (observed). 439 first-parent merges reached `main` from 2026-10-13 to 2026-10-25.
   97 came from `feat/<task id>` branches, so their task's kind can be read (34 bugfix, 35 feature, 20 docs, 4
   refactor, 4 ops-view). **None of the 439 merges** has a commit message on its branch that cites an entry code.
   GitHub search for merged pull requests created on or after 2026-10-13 whose body contains `design-map search`
   finds 18, and all 18 build or configure the map (BM25, hybrid, MCP, intake, brief pointer). Body search is
   phrase-based, so this is a floor for mentions of the command, not for consultation.
3. **Domain tags on tasks** (observed). `taskDomains` in `lib/design-map-brief.mjs` reads canonical domains from a
   task's `tags`. **0 of 485** task files have a `tags` field, so domain selection has only ever come from the
   four-entry type default (`TYPES`).
4. **The query log** (observed). Orbit's own `.orbit/config.json` does not set `designMap.log`, so no MCP query
   log has been written for Orbit's work. Even with it set, only the MCP server writes the log
   (`ops/design_map_mcp.mjs`): `orbit design-map search`, the path the audit saw in nearly every session, logs
   nothing. A log switched on as it stands today would record at most the one MCP session in 77 (inferred).
5. **Cost data for the measurement below** (observed). 42 of 448 archived tasks carry `actuals.cost_usd` (10 of
   them bugfixes); these are mostly BATCH units, whose run logs record cost. Ops dispatches record none, so a cost
   comparison needs a collector first (see Measurement).

### Evidence from program 2026-10-23-1's design-map and project-map stages

These landed on 2026-10-24 and 2026-10-25. They change what consultation should ask for.

| Source | Finding | Label | Effect on this plan |
| --- | --- | --- | --- |
| EN-MV8S57WOV4AV (#667) | Ordinary briefs dropped the domain snippet and kept only the pointer, because the critic eval measured injected directives as noise (*corrected 2026-10-29:* that eval gave one reviewer a rendered profile and reached no implementer's brief; the pointer-only brief stands because the snippet has no measured benefit and costs prompt bytes, [design-map-test-validity.md](design-map-test-validity.md)) | observed | A deliberate trade-off: it made the map rarer in briefs. Its own rationale for keeping the pointer was "retrieval on demand costs nothing unless used". The audit shows that on demand meant never, so the plan adds an instructed retrieval and does not reintroduce injection |
| EN-MVIX28BVLXCC (#668) | MCP `search` rows carry `directive`, `applies_when`, `kind` and `confidence`; the default is five rows; `get` only on rows whose applicability fits | observed | The consultation step builds on exactly this. The CLI `search`, which agents actually use, still prints only code, domain, title and path (`ops/design_map.mjs`, `search`), so it needs the same rows |
| docs/research/design-map-lexical.md (RS-MVIX27UPZMT1) | A long-field BM25 variant (`long-0.75`) raises fused dev hit@10 from 0.50 to 0.66 (150 to 198 of 300) | observed, development set | A candidate only, not adopted, and not combined with the others |
| docs/research/design-map-embedding-text.md (RS-MVIX27PJWTAO) | Richer embedding text misses the gate by one query; production text unchanged | observed | none |
| docs/research/design-map-fusion.md (RS-MVIX280KQR8R) | Weighted fusion (BM25 0.3, dense 0.7, k=10) raises fused hit@10 from 0.50 to 0.61. Domain filtering after full fusion is the selected order, and it replenishes to 50 in-domain candidates. No reranker score cutoff | observed, development set | `--domain` on the CLI filters after fusion, as MCP does. No cutoff on the rows the step reads |
| docs/research/design-map-rerank-inputs.md (RS-MVIX286BB6JA) | Five-field reranker input adds 9 hits net (198 against 189). The top-50 window excludes 69 targets. The final choice is pending a BGE-v2-m3 source, routed to the operator | observed; decision pending | Does not block this plan; dispatch-time retrieval measurement uses whatever is production at the time |
| docs/research/design-map-rfc-value.md (RS-MV8S57I9WI22) | Closed-book answers to the RFC questions: 10/10. No headroom, so the gain from retrieval cannot be measured | observed | With the critic eval, the second sign that generic map content adds little over what a frontier model already knows. *Corrected 2026-10-29:* neither test can carry that; a stop at a ceiling measures the questions, and the critic eval had no headroom on its gate, so neither measures the content's value in a design ([design-map-test-validity.md](design-map-test-validity.md)) |
| docs/research/project-knowledge-value.md (RS-MV8S9JQ05ZLW, #688) | Project-map search beats closed-book by 18 points of correct answers (95% CI 2 to 33): decisions 1 to 5 of 8, incidents 0 to 3 of 8, conventions and gotchas no gain. Retrieval is the gap: the source was in the top five for 14 of 40 questions (BM25 only, no embeddings) | observed; keep rule not met (18 < 25, wrong answers +5 points) | The one measured gain is in **this project's own history**. Consultation should lead with the project map, for decisions and incidents |
| RS-MV7VMKP250RA (BLOCKED) | The prospective study of the map's effect: eval run provisional, delivery arms never enrolled; waiting for the operator's adjudication sign-off | observed | It measures **effect**, and its delivery arms never ran. This note's audit and counts measure **use**. The A/B below waits on its closure and reuses its outcome definitions |
| BF-MVNDHDIGBEV5 (TODO) | A config key the installed copy does not know stops the running program's runtime. The proposed fix makes an unknown **top-level** key a warning and keeps unknown **nested** keys as errors | observed | A proposed `designMap.routing` is nested, so the fix would not cover it. Orbit's own config must not set it until every installed copy knows it |

## Why it is not used

The surfaces an agent meets, by path, and what each one says about the map:

| Surface | What it says about the map | Kind of content |
| --- | --- | --- |
| `ops/task_brief.mjs` (Ops and `orbit dispatch` tasks) | One unheaded line between "Tests that prove it" and "Where to work": `Design map: <dir>; search: orbit design-map search [--hybrid --rerank] <terms>. MCP: design-map search (when registered).` It gives no reason, no query and no step, the line is the same for every kind, and nothing checks it. | pointer |
| `lib/design-map-brief.mjs` | Builds that line. `TYPES` maps only AR → architecture-and-boundaries, DB → data-and-storage, BF → reliability-and-operations and CH → process-and-delivery. Since PR #667 (2026-10-24) the selected domains change nothing in an ordinary brief: only `snippet: true`, which the design-map study alone requests, renders directives. | pointer; dead routing |
| `ops/task_brief.mjs` bugfix "How" section, from `templates/kinds/bugfix.md` | Seven steps (reproduce, localise, one hypothesis, fix, regression test, siblings, record the cause), no mention of the map | guidance the task already carries |
| `templates/kinds/` (bugfix, refactor, feature, docs, hook, ops-view) | "Tests that prove it" per kind; no file mentions the map (observed: zero matches in all six) | guidance the task already carries |
| `chain/briefs/AGENT.md` | No mention of the map | none |
| `chain/briefs/BACKLOG-UNIT.md` | "How to do one": investigate, decide the approach (a fixed PR-description shape), tests first, implement, verify, mark. No map step | none |
| `chain/briefs/SUPERVISOR.md` | No mention of the map | none |
| `chain/briefs/PROGRAM.md` and `chain/program_brief.mjs` | The program planner's brief gets the pointer (project map first), except in a study program | pointer |
| `ops/backlog_mint_brief.mjs` (MINT) | Pointer; accepts `--domain` but ignores it for content | pointer |
| `ops/brainstorm_brief.mjs` | Pointer; the MCP server reaches a brainstorm only if `brainstorm.mcpServers` names it (`--strict-mcp-config`) | pointer |
| `ops/einstein_brief.mjs` | Pointer, project map first | pointer |
| MCP registration (`orbit design-map setup`) | User-scope registration for Claude Code and Codex, per machine; the brief says "when registered" and cannot tell whether it is | optional tool |

Guidance a task already carries is fine. The bugfix How section already encodes what the map's testing and
defect-remediation entries would say (reproduce before fixing, one stated hypothesis, look for siblings). An agent
that follows it applies that knowledge without querying anything, and a missing query there shows nothing missing.
The problem is the pointer, which the brief expects the agent to follow but never ties to a step.

Causes, each with its evidence:

1. **The pointer is not a step.** Agents follow numbered procedures: the bugfix How list, BACKLOG-UNIT's "How to
   do one", the kind's "Tests that prove it". The map is in none of them. The pointer sits outside every list,
   unheaded, between two sections the agent does act on. Evidence: about 36 of 48 sessions that carried it never
   queried (audit), while sessions whose criteria demanded entry codes, or whose operator asked, did query. The
   31 code-carrying tasks cluster on the days such asks were made (measurement 1).
2. **Nothing reads the result.** No criterion, PR section, review rule or Claude Approvals row asks what the map
   said. 0 of 439 merges cite a code (measurement 2). An agent weighing tokens against its Definition of Done has
   no reason to spend them on something nobody checks (inferred).
3. **The most numerous work never sees the map.** BATCH units run from `chain/briefs/AGENT.md` and
   `BACKLOG-UNIT.md`, which carry no pointer. `chain/run.mjs` adds map exposure only for a study unit. The audit
   could not see these units, but by construction they get no map content (observed, from the code).
4. **Routing is dead code.** No task carries `tags` (measurement 3), `TYPES` covers four types, bugfix maps only to
   reliability-and-operations, and since PR #667 domains have no effect on an ordinary brief. The CLI `search`,
   which agents actually use, takes no `--domain` (only MCP `search` and `render directives` do), so the pointer
   could not ask for a domain filter even if it knew one.
5. **The pointer is the same for every kind**, so it says nothing about why this task needs the map. It is the one
   line in the brief that does not change with the work (inferred).
6. **Calls cost something, and the cost shows up as an unexplained delay.** A one-shot hybrid CLI search takes 8.1 s
   at p50 and 11.7 s at p95 (docs/DESIGN-MAP.md, resident hybrid measurement), and the audit's pattern runs 4 to 7
   of them. The resident MCP path is fast (0.03 s) but was used once (audit). This weighs against an optional
   step, though it does not by itself explain zero use (inferred).

## Kind to domain routing

### Work classes

Orbit has three keys that could select domains: a task's `kind` (`templates/kinds/`: bugfix, refactor, feature,
docs, hook, ops-view), its `type` (AR, DB, BF, NF, EN, CH, DO, RS), and the **flow** a brief serves (brainstorm,
mint, program planning, Einstein). The operator's classes (bugfix, refactor, feature, brainstorm, data, docs,
research, planning) cut across these three keys: data is the DB type, research is the RS type, and brainstorm and
planning are flows. The proposed table keys on the most specific match: kind first, then type, then flow, with the
domains of every matching key merged.

### Proposed default table

"Required" domains are the ones the consultation step must search. A domain listed under "on tag or scope" is
searched only when the task's tags or files name it. The project map is listed where the work depends on this
repository's own history.

| Class | Key | Required domains | On tag or scope | Project map |
| --- | --- | --- | --- | --- |
| bugfix | kind `bugfix` | testing-and-verification, code-design-and-refactoring, reliability-and-operations | concurrency, data-and-storage, security | yes: incidents and gotchas first |
| refactor | kind `refactor` | code-design-and-refactoring, architecture-and-boundaries, testing-and-verification | performance | yes: decisions |
| feature | kind `feature` | architecture-and-boundaries, interfaces-and-apis, testing-and-verification | process-and-delivery (spec-driven), security | yes |
| hook | kind `hook` | reliability-and-operations, security, ai-engineering-and-agents | (none) | yes |
| ops-view | kind `ops-view` | interfaces-and-apis (the UI gap below applies) | performance | yes |
| data | type `DB` | data-and-storage, performance, distributed-coordination | concurrency | yes |
| docs | kind `docs` | none required: consultation is optional, and `not applicable` is the default record | process-and-delivery | when the doc states history |
| research | type `RS` | none fixed: the brief derives queries from the question, across all domains | (topic) | yes, first |
| brainstorm | flow | architecture-and-boundaries, interfaces-and-apis, process-and-delivery | the topic's domains | yes, first |
| planning | flow (program, mint) | process-and-delivery, architecture-and-boundaries | the stage's domains | yes, first |

These defaults follow the operator's statement of intent (bugfix: defect remediation, testing and refactoring;
feature and brainstorm: systems design, UI and spec-driven development; data: database design and data-intensive
systems). They have not been checked against outcomes: they are **proposed** until the measurement below decides
which ones stay.

**Weighting after program 2026-10-23-1.** The only measured gain is the project map's, on decisions and incidents.
Generic design content has shown none: the critic eval found no gain, and the RFC pilot had no headroom. So for every
class with a project-map "yes", the step's first and required query is the project map, for decisions and incidents
on the files or area the task touches. The design-map domains above are the second query and carry no stop rule of
their own: `none found` is a full record. The A/B decides whether the design-map half stays.

**A config key that is safe mid-program.** The table's default lives in code. A project that wants an override sets
`designMap.routing`, but Orbit's own `.orbit/config.json` does not set it: the key is nested, so even after
BF-MVNDHDIGBEV5 an installed copy older than the change would refuse the whole config, and stop a running program.

### Where the table lives

| Option | Cost | Evidence |
| --- | --- | --- |
| A. An Orbit default in code (a proposed `lib/design-map-routing.mjs` replacing `TYPES`), overridden per key by a proposed `designMap.routing` object in `.orbit/config.json` | One module, one config key validated in `plugin/lib/config.mjs` (which today accepts only `dir`, `embed`, `rerank`, `log`). Each project merges per key, so it overrides one class without copying the table | Matches how Orbit already layers defaults (`DEFAULT_DESIGN_MAP_EMBED`, `DEFAULT_DESIGN_MAP_RERANK`) and AGENTS.md's rule that a project's needs go in its config |
| B. In each kind template's front matter (`templates/kinds/<kind>.md`, a proposed `design_map:` list), with the config override as in A | The routing sits next to the kind's other rules, but types and flows have no template, so they still need A. A brief section change is a template change, which AGENTS.md says to make one section per PR | Templates already feed briefs (`ops/templates.mjs`), so a template key would reach the bugfix How section without new plumbing |
| C. Config only, no Orbit default | Nothing ships for a project that sets nothing, which repeats today's failure | Measurement 3: when routing is opt-in per task (`tags`), it is never set |

Recommend **A**, with B possible later for kind-specific wording. Domain names are validated against `DOMAINS`
(`ops/design_map.mjs`), exactly as `designMapBrief` validates them now.

### Taxonomy gaps

`DOMAINS` has twelve values and neither a UI domain nor a spec-driven-development domain.

- **UI.** The fourth intake (2026-10-22, docs/research/design-map-build-batch4.md) distilled a UX-for-AI-products
  book (code `UXAI`, 219 entries), filed under interfaces-and-apis (observed). That domain also holds API design,
  so a UI query filtered to it competes with API entries, and the UX entries cover AI product experience, not
  general interface design, accessibility or front-end state (inferred, from the book's scope line). Entries
  exist, but there is no general UI coverage and no UI domain. Intake that would close the gap: a general
  interaction-design text, an accessibility standard (WCAG, read the way the RFC intake reads a standard), and a
  front-end architecture text. Options: (i) a new `user-interfaces` domain, which changes `DOMAINS`, lint, the MCP
  schema and every map's re-split; (ii) keep interfaces-and-apis and filter with a `ui` tag, which costs no schema
  change but needs the tag set at intake and a tag filter in search. Recommend (ii) until UI entries outnumber the
  API ones; then (i).
- **Spec-driven development.** The same intake's AI-era developer-habits book (`BVC`, 217 entries) covers review,
  specification and verification under process-and-delivery (observed). The RFC intake brings protocol
  specifications, which are about the protocols, not about developing from specifications. No source covers
  specification by example, behaviour-driven development or executable specifications (inferred from the source
  tables of both build notes). Intake that would close the gap: one specification-by-example or BDD text and one
  on requirements as executable acceptance criteria. Orbit's own acceptance-criteria and kind-template practice
  could also enter through the project map, which already distils this repository's decisions. Keep it under
  process-and-delivery with a `spec-driven` tag, as for UI.

## Brief-time retrieval

Should dispatch run a search for the task and put its top entries in the brief?

| Option | Cost | Quality evidence |
| --- | --- | --- |
| R0. No retrieval at dispatch; the brief carries the routed domains and a query recipe, and the agent searches | Nothing at dispatch; agent time and tokens per query | The agent can phrase queries from what it learns while reproducing a bug, which a dispatch-time query from the title cannot (inferred) |
| R1. BM25 at dispatch: query from title, summary and criteria, filtered to the routed domains, top 3 codes and directives | In-process with persisted postings (`index-terms.json`), no model; well under a second on the live map (inferred from the design: no measurement of the brief path exists, and a follow-on measures it) | Real-map development run: BM25 hit@1 0.13, hit@10 0.28, MRR 0.18 (docs/research/design-map-dev.md, observed). The top 3 would usually miss the target |
| R2. Hybrid with rerank at dispatch | Creating a hybrid session took 3.04 s and its first query 3.73 s more, against a 2.53 s brief (docs/DESIGN-MAP.md, observed, single local run); a one-shot CLI hybrid search takes 8.1 s at p50 | Fused e5 plus MiniLM rerank: hit@1 0.35, hit@10 0.63, MRR 0.45 (design-map-dev.md, observed) |
| R3. R2 through a resident MCP server, if one is running at dispatch | 0.03 s per query once warm; Ops dispatch has no resident server today, so it would need one started and kept | Same as R2 |

**How this differs from the snippet the measurement found noisy.** The study in design-map-measurement.md tested a
static per-domain snippet: directives ranked by stated confidence, then citing-book count, with no regard to the
task. It tested that snippet in a critic eval (Socrates on planted-flaw notes), not in delivery. The map arm found
more irrelevant findings (96 against 71) and no net gain (18/20 in each arm, observed, provisional). A
task-specific top 3 is a different intervention: it is chosen for this task, and it reaches an implementer rather
than a critic. That study's evidence therefore neither supports nor rules out R1 to R3. It does warn that
injected directives that miss the task make the agent spend attention on them. R1's quality figures suggest its
top 3 would often miss (inferred).

Program 2026-10-23-1 adds two points. First, ranking may improve: the lexical and fusion candidates each lift fused
dev hit@10 to 0.61 to 0.66, but neither is adopted and their combination is unmeasured. Second, retrieval is the
binding constraint: in the project-map pilot the model used its source whenever search returned it, but BM25 found
it only 14 times in 40. Any injection decision therefore follows a retrieval improvement; it does not come before
one.

Recommendation: **R0 now.** Measure R1's dispatch cost and top-3 relevance on a fixed sample of real tasks before
adding injection. Revisit R2 or R3 only if that sample shows R0's agents miss entries a dispatch-time search would
have found.

## Consultation step and evidence

### What the brief instructs (proposed)

A kind-gated section, `## Design map (a <kind>)`, placed inside the procedure the agent already follows. Two
placement options:

| Option | Cost | Evidence |
| --- | --- | --- |
| S1. A numbered step inside the existing procedure: bugfix How after step 3 (the root-cause hypothesis, before the fix); BACKLOG-UNIT "How to do one" step 2 (deciding the approach) for every kind; the task brief right after "Tests that prove it" | Touches one template section and one chain brief section; per AGENTS.md, one brief section per PR | Cause 1: agents act on numbered steps and skip unheaded lines |
| S2. A separate section after the criteria, with its own numbered list | One new section in `ops/task_brief.mjs`; chain units need the same text | Keeps templates unchanged, but repeats the pointer's position outside the procedure |

Recommend **S1**. The step says:

1. **When:** after reproducing and stating the hypothesis (bugfix), or before writing the approach (feature,
   refactor, data, hook, ops-view). Docs: only when the doc states design rationale.
2. **What query:** first, the project map: one or two queries for decisions and incidents on the files or area
   touched ("why was X chosen over Y", "what broke when X changed"). That is where the project-knowledge pilot
   measured a gain. Then one query per required design domain, phrased as the directive you expect ("Prefer X
   over Y when Z") from the hypothesis or approach. Use `orbit design-map search --map project` and
   `orbit design-map search --domain <d> ...` (the CLI `--domain` flag and MCP-shaped rows are follow-ons), or MCP
   `search` with `source` and `domain`.
3. **How many `get`s:** at most two per domain and at most four in all, only for rows whose `applies_when` fits,
   following the MCP tool's own guidance.
4. **Stop rule:** if nothing fits, record `none found` with the queries and move on. Leave it there, and do not
   search again with rephrased queries.

### What the agent records (proposed)

A `## Design map` section in the pull-request body. The BACKLOG-UNIT approach draft already lives in that body:

```text
## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "reproduce a reported failure before changing code"; "prefer narrow fix over refactor in a bugfix"
- <CODE>: applied: <where, one line>
- <CODE>: not applicable: <why, one line>
- none found (project map): "<query>"
```

### What checks it

| Option | Cost | What it can see |
| --- | --- | --- |
| C1. A CI lint over the PR body: the section exists when the task's class requires it, each line has a known verdict, each code matches `CODE_PATTERN` | Small; runs where PR bodies are already read (the CI attempts collector) | Format only. CI cannot resolve codes: the map lives outside the repository (`designMap.dir` is `~/orbit-design-map-live` in Orbit's config), so CI cannot tell an invented code from a real one |
| C2. A local check the agent runs before opening the PR (a proposed `orbit design-map check-pr`), resolving each code against the configured maps | Needs the map on the machine, which a dispatch has by definition | Existence of each code, and that `applied` entries come from a required domain |
| C3. Review: Claude Code Review or Claude Approvals reads the section against the diff | Reviewer tokens; no new code | Whether `applied` is true of the diff; the only option that judges substance |
| C4. The query log joined to the session | Needs the log on for MCP and CLI both (measurement 4) | Whether the searches happened at all |

Recommend **C1 plus C2** to start, with C4 on for measurement. Add C3 only if the A/B below keeps the step:
asking review to judge an unproven step adds review noise, the same way the snippet did.

## Measurement

Citation counts measure compliance, not value: an agent made to cite will cite. The test is whether required
consultation improves delivery enough to pay its tokens.

### Design (proposed, registered here before any run)

- **Prerequisites:** RS-MV7VMKP250RA closed by the operator's adjudication sign-off, with its delivery arm either
  dropped or ordered before or after this study (the two cannot share a program); query logging on for the CLI and MCP (`designMap.log` set in the project config); per-task
  cost and tokens recorded for Ops and headless dispatches as BATCH units already record them; the routing table;
  and the consultation step added as a new exposure in the existing study tooling (`ops/design_map_study.mjs`,
  NF-MV8141ZZ99FM), which already freezes the pairs, launches each arm, records each exposure and denies reads.
  No second arm switch is built.
- **Units:** the eligible units of the next program enrolled through `orbit design-map study`, up to 60 (the
  study's `--size`), of kinds bugfix, refactor, feature, hook and ops-view, plus type DB. Exclude work on the map,
  the study, the brief or the measurement itself, and record each exclusion in the roster before assignment.
  Ops dispatches stay out: the study enrols program units only.
- **Arms:** A, the study's control (no map in the prompt, map reads denied); B, the routed consultation step with
  the PR-body record and checks C1 and C2. Assignment uses the study's own `assign` (kind key, points, unit ID,
  adjacent pairs, lower SHA-256 of `[seed, program, unit ID]` to B) with seed 20261025, frozen before the first
  launch. A is stricter than today's pointer-only brief. That widens the contrast, and the report must say so.
- **Primary outcome:** a defect within 14 days of merge: a revert of the task's merge, or a later bugfix task
  whose body names the task id (the measurement study's citation rule, reused).
- **Secondary outcomes:** red-circle review findings on the PR (Claude Code Review), first-pass CI share, CI
  attempts, tokens and cost per task, wall time; the query log's searches and `get`s per task (exposure check only).

### Decision rule (written before any run)

1. **Keep the step required** only if all hold: B's defect share is at most two thirds of A's, with A having at
   least 3 defect events (fewer means inconclusive, not a pass); B's median red-circle findings per PR are no
   higher than A's; B's median tokens per task are at most 1.15 × A's.
2. **Keep it optional** (in the brief, not checked) if the defect share is not worse in B, findings are lower, and
   cost is within 1.15 ×.
3. **Remove the step** (back to the pointer) if B's defect share or findings are higher, or B's cost is above
   1.15 × with no defect gain.
4. Fewer than 25 merged units per arm with complete records: **inconclusive**. Report everything; do not extend
   the cohort to obtain a pass.

Like the earlier study, this is an operational keep or remove rule, not a powered significance test: about 30 per
arm detects only large effects. Per-kind results are reported, not used to keep the step for one kind on its own,
because a cohort split into kinds is too small to support that.

## Options compared

| Approach | What ships | Cost | Risk | Evidence for |
| --- | --- | --- | --- | --- |
| 1. Status quo: pointer only | nothing | none | Unused map; the build cost stays sunk | none for value |
| 2. Pointer plus routing: domains named per class in the pointer line | routing table, CLI `--domain` | small | Still not a step, so cause 1 remains | Cause 4 only |
| 3. Routing plus a required step plus a PR record plus format and local checks (R0, S1, C1, C2) | routing, `--domain`, brief and unit-brief step, PR lint, local check, logging | moderate; tokens per task rise | Compliance theatre if nothing measures value | Causes 1 to 4; the audit's explicit asks worked |
| 4. Approach 3 plus dispatch-time BM25 injection (R1) | adds R1 | dispatch time; brief length | The snippet's noise problem returns with BM25's weak top 3 | design-map-dev.md BM25 figures argue against it |
| 5. Approach 3 plus hybrid injection (R2 or R3) | adds a resident or cold-start hybrid search at dispatch | seconds per dispatch, or a resident server to manage | Latency in interactive dispatch | Best measured ranking, but cold start |
| 6. Remove the pointer entirely | delete one line | none | Gives up before trying a real step | The critic study's null result (but it measured a snippet, not a step) |

## Recommendation

**Staged approach 3, measured before it becomes a rule.**

1. **Stage 0, instrument:** log CLI searches as well as MCP calls, set `designMap.log` in Orbit's config, and
   record cost and tokens for Ops and headless dispatches. Without this, no later stage can be judged.
2. **Stage 1, route:** the default routing table plus a `designMap.routing` override, and CLI `search --domain`.
   Close the dead `tags`/`TYPES` path.
3. **Stage 2, step and record:** the S1 step in the bugfix How section, the task brief and BACKLOG-UNIT (which
   also gives BATCH units the map for the first time), the PR-body record, and checks C1 and C2. Add it to the
   existing study tooling as a consultation exposure, and run the A/B under the decision rule above.
4. **Stage 3, depending on the result:** keep, make optional or remove, as the rule says. Run the R1 relevance
   sample in parallel, and add injection only if R0 agents are shown to miss entries it would have found.
5. **Taxonomy:** UI and spec-driven intake runs alongside, as tags first.

Two refinements follow from program 2026-10-23-1. The step leads with the project map, for decisions and incidents,
which is the only content with a measured gain; the generic design-map query is secondary and on trial in the A/B.
Retrieval quality comes before injection: one follow-on measures the landed tuning candidates in combination,
across both maps.

Reasons: the evidence says the pointer fails because it is neither a step nor checked (causes 1 and 2), and the
one thing that has worked is an explicit, checkable ask (audit; measurement 1). Approach 3 is the smallest change
that turns the ask into a step. Injection (4, 5) is rejected for now, because the one measurement of injected
directives found noise and BM25's top 3 is mostly wrong. (*Corrected 2026-10-29:* that measurement gave a reviewer a
rendered profile, not an implementer's brief; the rejection stands on BM25's top 3, on injection having no measured
benefit and on instructed retrieval being cheaper to test first:
[design-map-test-validity.md](design-map-test-validity.md).) Removal (6) is premature, because no one has yet
measured a real step.

**What would change the call:**

- If stage 0's logs show agents searching unprompted once routing names their domains, stage 2's required step
  may be unnecessary: test approach 2 alone first.
- If the A/B finds no defect gain at higher cost, remove the step and consider removing the pointer (approach 6).
- If the R1 sample shows BM25's top 3 relevant for most tasks, or a resident server becomes available at
  dispatch, revisit injection.
- If project-map retrieval, once improved by the retrieval follow-on, still misses the pilot's keep rule, the
  step's required half shrinks to the decisions and incidents it measured a gain on, and nothing more.
- If Codex sessions, invisible to the audit, turn out to consult the map already, the causes above are
  Claude-specific and the fix may belong in the Claude brief alone.

## Follow-on tasks

Checked against the running program, 2026-10-23-1 (its plan in batches/2026-10-23-1/PROGRAM.md, its stage reports
and its open project-map stage-end PR #695), and against the open backlog, so that nothing here duplicates work:

- **Its design-map stage is finished** (report-design-map.md, ten of ten units). It landed the pointer-only brief
  (#667), concise MCP rows with domain browsing (#668), the lint intake (#669), provisioning (#670), the hygiene pass
  (#671) and five retrieval measurements (#672 to #676). None of these routes by kind, adds a step, or records or
  checks consultation. The follow-ons build on them and repeat none of them.
- **Its project-map stage** served the project map beside the design map (#686), refreshed it (#687) and
  pre-registered its pilot (#688). The routing table's project-map column relies on that serving and adds no
  serving work. The remaining stages (`project-map-2`, the chained-program design; `aristotle`) do not touch
  consultation. Aristotle's brief takes the pointer line as an input, and nothing proposed here changes that line's
  form for flows outside the table.
- **RS-MV7VMKP250RA** (open) measured a static snippet plus a map review profile, and its delivery arms never ran.
  The A/B below measures a different treatment with the same tooling and the same outcome definitions. The two
  cannot share a program; the operator orders them.
- **T-MVNF9L6UL7WG and T-MVNF9LEZUQLE** (minted in #695): until the first lands, any edit to
  `ops/design_map.mjs` fails CI on the research artifacts' pinned digest. The logging and routing follow-ons edit
  that module, so they land after it.
- **NF-MV8N8UDDCJGF** (sandboxing a Claude study unit's shell reads) hardens the study's control arm. The A/B
  inherits that fix and does not repeat it.

Minted as TODO in `backlog/`, each naming RS-MVNESDUJSCFY:

| Task | Stage | Scope |
| --- | --- | --- |
| CH-MVNHYCNPWPAX | 0 | Log CLI `orbit design-map search` calls to `designMap.log` with the MCP log's row shape, and set `designMap.log` in Orbit's own config. |
| CH-MVNHYCNRJOTS | 0 | Record cost and tokens for Ops-dispatched and headless tasks in `actuals`, as BATCH units already do, so the A/B can compare cost. |
| EN-MVNHYCNSGO4K | 1 | The default kind/type/flow to domain routing table, replacing `TYPES`, with a per-key `designMap.routing` override (which Orbit's own config does not set), plus a repeatable post-fusion `--domain` and MCP-shaped rows for CLI `search`. |
| RS-MVNG4HEFDNUH | 1 | Measure the landed lexical, fusion and reranker candidates in combination, on the design-map dev set and the project-map questions, and adopt what passes. |
| EN-MVNHYCNSJOKR | 2 | The kind-gated consultation step (S1) in the bugfix How section, `ops/task_brief.mjs` and `chain/briefs/BACKLOG-UNIT.md`, one brief section per PR, with the PR-body `## Design map` record and a consultation exposure in the existing study tooling. |
| EN-MVNHYCNTKWAA | 2 | Checks C1 (CI lint of the PR-body section's format, for classes that require it) and C2 (a local command that resolves recorded codes against the configured maps). |
| RS-MVNHYCNU96A6 | 2–3 | Run the A/B registered in this note's Measurement section and apply its decision rule. |
| RS-MVNHYCNVVTMR | 3 | Measure dispatch-time BM25 cost and top-3 relevance (R1) on a fixed sample of real tasks, against what R0 agents found. |
| RS-MVNHYCNWB8M8 | — | UI and spec-driven-development coverage: choose tag or domain, name the intake sources, and run the intake. |
