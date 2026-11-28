# UI and spec-driven coverage of the design map

Task RS-MVNHYCNWB8M8, 2026-10-26. **Decision: keep the twelve domains and use `ui` and
`spec-driven` as cross-domain topic tags.** Both tags already exist. Surface existing knowledge
before acquiring more. The operator also requested Claude Design and Refero (skill and MCP)
in UI brainstorming, design, implementation and checks; the proposed integration is below.
This research changes no runtime behavior, credentials, configuration or live corpus.

## Live coverage: observed, with a reproducible definition

Read the configured live map through `readMap` on this date: **17,072 entries**, entry hash
`23718074f5c5356d39d20c3bc1224379f3df8aaa6062f742f6fa21f9757a0d62`.
[inventory.json](design-map-ui-spec-coverage/inventory.json) records all matching codes, paths,
entry hashes, titles, directives, applicability, tags, citation-source identities and asset hashes.
[inventory.mjs](design-map-ui-spec-coverage/inventory.mjs) supplies the exact expressions and counting code.

These are **explicit topical-mention counts**, a reproducible coverage proxy rather than an exhaustive
semantic census. Search title, directive, applies_when and tags, case-insensitively with word boundaries.
UI includes user interfaces/experience, usability, interaction design, accessibility, screen readers,
keyboard navigation and standalone UI/UX. It includes UI architecture, testing and automation as well
as interaction advice; an incidental mention can overcount useful advice. Spec-driven includes
spec-driven/spec-first, BDD/behavior-driven, specification by example, executable specifications,
acceptance criteria/tests, Given-When-Then and living documentation. A protocol's bare
"specification" does not qualify. Deprecated entries are excluded; absent status is retained.
The expressions deliberately do not infer relevance from a book prefix. Relevant entries phrased
without these signals are missed; none of these counts measures usefulness, retrieval recall or source fidelity.

**324 UI matches; 88 spec-driven matches; zero matching both under these expressions.**
The zero overlap is a property of this screen, not a claim that UI and specification work are disjoint.
Each entry counts once per topic and domain. Each distinct tag and cited source counts once per entry;
merged entries can contribute to several source rows, so source and tag totals need not sum to entries.

| Domain | UI | Spec-driven |
| --- | ---: | ---: |
| concurrency | 4 | 0 |
| distributed-coordination | 0 | 0 |
| data-and-storage | 3 | 0 |
| reliability-and-operations | 18 | 2 |
| testing-and-verification | 37 | 39 |
| architecture-and-boundaries | 62 | 3 |
| code-design-and-refactoring | 9 | 0 |
| process-and-delivery | 57 | 23 |
| ai-engineering-and-agents | 39 | 19 |
| interfaces-and-apis | 80 | 0 |
| security | 6 | 0 |
| performance | 9 | 2 |
| **Total** | **324** | **88** |

Only 80/324 UI matches are in interfaces-and-apis; only 23/88 spec-driven matches are in
process-and-delivery. Domain-only routing would discard 244 UI and 65 spec-driven matches.
This is evidence against moving the whole topic into one new domain.

### Tags

| Topic | Existing tags and matching-entry counts |
| --- | --- |
| UI | ux 38; usability 25; ui 22; accessibility 17; prompting 11; prototype 11; context 10; automation 9; latency 8 |
| Spec-driven | acceptance-criteria 18; requirements 16; acceptance-test 14; review 12; metrics 9; tests 9; specification 6; traceability 5; given-when-then 3; spec-driven 1; spec-first 1; bdd 1 |

These are nonexclusive tag counts within the screened topic. The complete distributions (including
non-topic tags) are in `summary.<topic>.tags` in the inventory. Exact canonical tags across the live map
are **ui 22, spec-driven 1, accessibility 17, bdd 1, spec-first 1**. Sparse canonical tags are a
normalization opportunity, not evidence that the underlying material is absent.

### Sources

The source is the citation's `book` identity, not the entry-code prefix. The historical fourth-intake
report's **219 UXAI codes** remain present. But **221 live entries cite ux-for-ai**, across nine domains:
70 ai-engineering-and-agents, 56 process-and-delivery, 53 interfaces-and-apis, 11 testing-and-verification,
10 architecture-and-boundaries, 9 reliability-and-operations, 6 security, 4 data-and-storage, 2 performance.
The 219/221 distinction is prefix ownership versus citation membership, not growth inferred from the old report.
Only 40 of those 221 entries satisfy this UI screen; source-wide material includes product discovery,
teamwork and AI concerns. Likewise, the live map has **352 entries citing spec-driven-ai-engineering**
(47 screened spec matches) and **152 citing designing-ai-interfaces** (11 screened UI matches).
Counting every entry of a topical book as on-topic would be a different and much broader measure.

| Cited source | UI matches | Spec-driven matches |
| --- | ---: | ---: |
| RFC9110 | 2 | 0 |
| RFC9700 | 1 | 0 |
| agentic-architectural-patterns | 3 | 0 |
| agentic-design-patterns | 2 | 0 |
| ai-agent-engineers-guide | 9 | 14 |
| ai-and-software-testing | 8 | 2 |
| ai-assisted-coding | 2 | 0 |
| ai-assisted-programming-planning-coding-testing | 6 | 2 |
| ai-assisted-programming-web-ml | 24 | 0 |
| ai-engineering | 6 | 1 |
| application-security-program-handbook | 3 | 0 |
| beyond-vibe-coding | 11 | 1 |
| building-agentic-ai-systems | 1 | 0 |
| building-ai-agents-rag-knowledge-graphs | 6 | 1 |
| building-applications-with-ai-agents | 8 | 1 |
| building-reliable-ai-systems | 9 | 1 |
| clean-architecture | 17 | 0 |
| code-revealed | 3 | 1 |
| command-line-applications-in-go | 10 | 0 |
| ddia | 6 | 0 |
| designing-ai-interfaces | 11 | 0 |
| engineering-ai-systems | 7 | 1 |
| establishing-sre-foundations | 11 | 0 |
| experimentation-for-engineers | 0 | 1 |
| fundamentals-of-devops-and-software-delivery | 4 | 1 |
| grokking-ai-algorithms | 1 | 0 |
| head-first-design-patterns | 2 | 0 |
| head-first-software-architecture | 4 | 0 |
| java-concurrency-and-parallelism | 1 | 0 |
| java-concurrency-in-practice | 2 | 0 |
| knowledge-graphs-and-llms-in-action | 11 | 0 |
| large-language-models-in-finance | 0 | 2 |
| llm-engineers-handbook | 4 | 0 |
| model-driven-devops | 3 | 1 |
| modern-systems-analysis-and-design | 17 | 2 |
| philosophy-of-software-design | 3 | 0 |
| practical-llm-evaluation-for-production-systems | 5 | 2 |
| pragmatic-programmer | 9 | 0 |
| react-clean-architecture | 5 | 0 |
| refactoring-improving-the-design-of-existing-code | 5 | 0 |
| release-it | 3 | 0 |
| software-architecture-hard-parts | 3 | 1 |
| software-engineering-at-google | 8 | 3 |
| software-testing-with-generative-ai | 8 | 0 |
| spec-driven-ai-engineering | 17 | 47 |
| transforming-data-annotation-with-ai-agents | 1 | 0 |
| unlocking-data-with-generative-ai-and-rag | 6 | 1 |
| ux-for-ai | 40 | 0 |
| vector-databases-for-enterprise-ai | 0 | 1 |
| working-effectively-with-legacy-code | 3 | 1 |

The live reader reported 32 existing PROCEDURE-label faults. They are recorded in the inventory and
already tracked by `T-MVM8EKSDADNQ`; this task neither repairs nor republishes the corpus. It counts
parseable entries while retaining faults. No search success is inferred from reading those files.

## Taxonomy and surfacing decision

**Proposed convention:** apply `ui` to human-interface design/implementation/testing entries and
`spec-driven` to entries connecting agreed intent, examples, implementation and verification. Keep
`accessibility` as a useful narrower tag. Preserve each entry's existing domain when it expresses its
main engineering concern: UI interaction in interfaces-and-apis, specification workflow in
process-and-delivery, acceptance examples in testing-and-verification, and boundary rules in
architecture-and-boundaries. Do not bulk-tag all entries citing a book or all lexical matches without review.

| Option | Cost and consequence | Decision |
| --- | --- | --- |
| Cross-domain tags | Existing validator accepts nonempty string tags; no enum migration. Review/re-tag entries, then rebuild affected search/embedding assets and evaluate retrieval before any live swap. | Choose |
| Tags only inside interfaces-and-apis/process-and-delivery | Small edit, but excludes most observed coverage and splits identical topics across invisible boundaries. | Reject the restriction |
| New user-interfaces and spec-driven-development domains | Change the canonical enum and the separate distiller enum, schemas/config/routing, fixtures and docs; reclassify and move entries, rebuild assets, test old-client compatibility. Single-domain classification still cannot express a UI acceptance example's two concerns. | Defer |

`plugin/lib/design-map-domains.mjs` is the canonical `DOMAINS` consumed by map validation, MCP schemas,
config validation and routing. `ops/design_map_distill.mjs` also owns a separate twelve-value `DOMAINS`
used in its generated-output schema. A new domain must update both, tests, templates/docs and any
relevant defaults in `lib/design-map-routing.mjs`. Entry paths must match
`entries/<domain>/<CODE>.md`, so reclassification changes content hashes and invalidates built assets.
Older installed readers reject unknown domains; the cost includes a compatibility rollout, not just
adding two strings. **Estimate, not measurement:** a separate feature and corpus migration, versus a
bounded tagging/retrieval experiment. This research makes neither change.

Tags participate in lexical search (`fields` in `ops/design_map.mjs`), but there is **no exact tag
filter** in the current CLI/MCP contract. `taskDomains` accepts canonical domain names from task tags;
adding `ui` to a task today does not automatically route to UI knowledge. A proposed tag selector must
be implemented and evaluated before any brief tells an agent to use it. The existing CLI supports
repeatable `--domain`; MCP search accepts one domain. Neither needs a new domain for topic queries.

**Proposed UI/spec consultation:** first retrieve project decisions and incidents when configured;
then query the design map without a domain restriction using the task's concrete problem plus topic
terms. Inspect directive/applicability and cite only useful entries. Narrow a second query only when
the first is noisy. Never count a query as evidence that advice was followed.

| Work | Initial query language | Existing entries to inspect, not mandatory prescriptions |
| --- | --- | --- |
| UI brainstorming | user interface intake progress output, usability prototype | `AAEG-16-THREE_UX_SURFACES` (interfaces-and-apis) |
| UI implementation/checks | accessible semantic HTML form validation, ui states | `AAPW-04A-SEMANTIC_ACCESSIBLE_HTML_PROMPTING` (interfaces-and-apis; inferred advice, not a standard) |
| Spec planning | spec-driven workflow requirements traceability | `SDAE-01-TEN_STEP_SPEC_WORKFLOW` (process-and-delivery) |
| Acceptance examples | given when then rejection boundary criteria | `SDAE-05-GIVEN_WHEN_THEN_CRITERIA` (testing-and-verification) |

The existing semantic-HTML entry's mockup exception is practitioner guidance, not permission to waive
accessibility requirements. Consult original authoritative clauses for normative claims.

## Closed-book headroom pilot

**Observed: 14/15 correct; stop broad intake in all three strata.** The fifteen questions and itemized
rubrics in [pilot.json](design-map-ui-spec-coverage/pilot.json) were committed as
`ceaad60` before the first answer. Five questions each cover general interaction decisions, WCAG 2.2
detail/exception application, and specification-by-example/BDD. Selection is a convenience sample,
not random sampling of the corpus or a representative estimate of UI competence. Applied questions
avoid the RFC pilot's tiny MUST/SHOULD answer vocabulary, but name the relevant accessibility criteria.

The frozen rule stops intake at **at least 4/5 (80%) in each stratum**. Below that permits only a
bounded source-assisted follow-up, not immediate purchase. A missing response makes the pilot
inconclusive. No pooling can hide a weak stratum, and no questions or rubrics changed after answers.

| Stratum | Questions | Correct | Decision |
| --- | --- | ---: | --- |
| General interaction | u1–u5 | 5/5 | Stop intake |
| Accessibility | a1–a5 | 4/5 | Stop intake |
| Specification/BDD | s1–s5 | 5/5 | Stop intake |

Run: `gpt-6.1-sol`, low reasoning, `codex-cli 0.163.0`, fifteen serial fresh ephemeral threads,
2026-10-25 21:20:20–21:22:48 UTC (2026-10-26 locally). Each prompt contained only its question and
closed-book instructions, not the rubric or source URL. Shell, web, MCP, skills/plugins and discovery
were disabled; the worktree/map were denied to model tools. The RFC runner's event parser found zero
tool calls. All original events, answers, prompt hashes, thread IDs and usage are in
[results.json](design-map-ui-spec-coverage/results.json); no question was retried.

The analyst applied every precommitted rubric item and checked for material contradictions, with
per-item booleans and reasons in [judgments.json](design-map-ui-spec-coverage/judgments.json).
Initial scoring was **not blinded**; tests verify evidence consistency and arithmetic, not semantic
correctness. A fresh reviewer checked all fifteen responses and corrected a2: the answer extends
AA's user-movable/user-opened content notes to AAA. The versioned
[2.4.12 criterion](https://www.w3.org/TR/2024/REC-WCAG22-20241212/#focus-not-obscured-enhanced)
has no such exceptions. The analyst confirmed the source and marked a material contradiction,
reducing the initial 15/15 to 14/15 without changing questions, answers or the stopping threshold.
This shows a real normative-detail miss even though the coarse intake gate still stops. It is a
candidate for a future, separately registered standards study, not permission for broad intake. Usage: 300,821 input tokens,
39,680 cached input tokens reported within input usage, 2,041 output tokens, including 23 reasoning
output tokens. Billed cost is unknown (`cost_usd: null`), not zero. Live entry and asset hashes match
before and after and match the inventory. No source-assisted arm, paid intake or tool-value experiment ran.

The result rules out buying more generic material on the strength of these questions. It does not
prove universal knowledge, standards compliance, design skill, or that retrieval never helps. Five
questions per stratum and analyst grading give a coarse gate, not a population estimate. New evidence
of harder/less familiar cases needs a **new preregistration**; do not tune this set to create headroom.

## Sources an intake would need

The following are source **kinds**, not a shopping list or authorization to spend.

- **General interaction design:** task-centered feedback, recovery, navigation, information hierarchy,
  forms and usability evaluation, beyond AI-specific UX. Start with freely readable primary material
  such as [Nielsen Norman Group's heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/).
  Acquire a broader textbook only after a fresh question set demonstrates a gap it can answer.
- **An accessibility standard:** use the versioned [WCAG 2.2 Recommendation](https://www.w3.org/TR/2024/REC-WCAG22-20241212/),
  preserving criterion ID, conformance level, conditions, exceptions and source version. W3C's
  Understanding pages are informative explanations, not extra normative requirements. Read clauses
  directly, as the RFC intake does, rather than asking a model to invent best practices.
- **Specification by example / BDD:** collaborative discovery of rules, concrete boundary examples,
  unresolved questions, executable observable outcomes and maintained specifications. Start with
  [Cucumber's discovery material](https://cucumber.io/docs/bdd/example-mapping/) and
  [executable-specification reference](https://cucumber.io/docs/gherkin/reference/), checked through
  Context7 and the primary docs. A dedicated specification-by-example source is a candidate only if
  it fills a demonstrated gap beyond the existing spec-driven-ai-engineering material.

For a standards intake, freeze source bytes/version and clause locations; separate normative text
from interpretation; preserve exceptions in the unit and test. Check the original clause for every
retained entry and maintain source/entry hashes. The current RFC adapter has RFC-specific metadata and
validation: **do not pass WCAG through it as a fictitious RFC**. A non-RFC standards adapter, if needed,
is proposed follow-up work. No conversion, distillation, embedding or production swap ran here.

**Minted intake task:** `T-MVOC0YDLK2TR` — Gate UI and specification intake on fresh source-assisted evidence
(`backlog/t-mvoc0ydlk2tr.md`, docs, 3 points, depends on this research). It first enforces the pilot's
stop decision, permits a no-intake outcome, and requires a new preregistration before harder questions.
Any source-assisted gain must be demonstrated before a bounded candidate intake is proposed. Paid
acquisition, paid distillation and a live swap remain outside that task's grant.

## Proposed Claude Design and Refero integration

This is an explicit addition requested by the operator, independent of whether textbook retrieval has
headroom. A knowledge pilot does **not** measure visual exploration, contemporary reference quality,
prototype fidelity or either tool's practical value. Those need a workflow trial.

### Verified external surfaces (2026-10-26)

**Refero:** the [official package](https://github.com/referodesign/refero_skill) bundles the design skill
and a read-only MCP connection at `https://api.refero.design/mcp`. Live research uses OAuth and requires
a paid plan; bundled craft references work without an account. Install the official client package
so the skill's references remain alongside it. The [skill](https://github.com/referodesign/refero_skill/blob/master/skills/refero-design/SKILL.md)
guides research of visual styles, concrete screens and multi-step flows, then comparison of the
rendered implementation with the selected direction. These are references to adapt, not proof of
accessibility or a license to copy another product. This session exposes no Refero tools; no authenticated
live query or installation was performed. Package availability is not authentication evidence.

**Claude Design:** [Anthropic's current guide](https://support.claude.com/en/articles/14604416-get-started-with-claude-design)
describes Design artifacts, iteration on a canvas and handoff with Claude Code. The current
[Claude Code command reference](https://code.claude.com/docs/en/commands) documents `/design` for
artboards and `/design-sync` for uploading a React design system. Availability depends on the client,
account, artifact access and provider; `/design` is not a generic callable MCP API for every agent.
The command reference still describes `/design-sync` and `/design-login` as standalone-site paths,
whereas the broader help guide describes the newer artifact experience. Treat this as a capability
probe at implementation time, not a promise that the paths are interchangeable. Anthropic says the
[standalone site closes on December 14, 2026](https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude).
Prefer supported current artifact/handoff capabilities; do not hard-code an undocumented Design MCP
endpoint. No Claude Design connector is exposed in this session and authenticated operation was not tested.

### Routing, evidence and checks (all proposed)

| Stage | Required workflow when configured and authenticated | Reviewable result |
| --- | --- | --- |
| Session preflight | Detect UI scope from an explicit task/topic tag, chosen flow or operator request; distinguish each tool's installed, authenticated, entitled and usable states. Load Refero's skill and discover its actual MCP capabilities. Probe Claude Design on the supported client. | Tool/provider/version and ready, auth-required, unavailable or error status; never record tokens |
| Brainstorming | Retrieve applicable map entries; use Refero styles/screens/flows for the concrete user journey. Compare two or three plausible directions with the project's own design system. Use Claude Design in the authorized design workspace to make inspectable alternatives. | Reference identifiers/links, design rationale, alternatives and a selected artifact/revision |
| Specification | Turn the selected direction into observable examples, including loading, empty, error, success, permission and recovery states, responsive behavior and accessibility constraints. | Requirement-to-state/example matrix tied to the selected design |
| Implementation | Bring the chosen design/handoff into the task worktree, use existing components/tokens, and implement the examples. Reconsult Refero for missing patterns and Claude Design for substantial unresolved visual choices. | Code and rendered screens with traceable design decisions; preserve the selected target through revisions |
| Checks | Compare rendered output with the selected artifact and references at agreed viewports; test keyboard/focus, names/semantics, contrast, resizing and relevant WCAG clauses, plus the functional examples. | Screenshots, test results, documented mismatches and fixes; a tool's visual opinion cannot mark functional/a11y checks passed |
| Handoff | Record useful map codes, Refero references, Claude Design artifact/version, changes from the target, and tool/check status. | Compact UI-design evidence in the task/PR; no screenshots or credentials embedded merely to satisfy a format |

Small UI corrections can reuse the existing locked design and relevant references; generating three new
mockups is not mandatory for every button fix. A session doing no UI work has no tool calls or login prompts.
Functional and accessibility checks require separate evidence from the rendered implementation.
Once configured, UI sessions should use the tools by default and record why a tool was skipped, rather than
carry another optional pointer nobody follows. User choices and the project's design system outrank
vendor-skill defaults. A native or terminal UI needs appropriate patterns, not uncritical web styling.

**Authentication and permissions:** setup happens interactively in the provider/client, including OAuth,
account entitlement and any explicit Design consent. Orbit stores capability/configuration references,
not passwords or OAuth tokens in backlog files, PRs or shared config. A headless session reports
`auth-required` and hands off the login once; it does not retry browser sign-in. An authenticated tool
that fails is `error`, not a successful check. If a task requires a Claude Design artifact or live Refero
research, missing access leaves that output pending; an explicitly accepted local/reference fallback
must be labeled and cannot be reported as use of the service. Independent code/research work can continue.

**The current integration boundary matters:** `ops/brainstorm.mjs` takes configured MCP servers as
`{command,args}` and constructs a strict allowlist for Claude; it cannot simply consume Refero's remote
HTTP manifest. Config and both provider launchers need tested remote-MCP/auth support or a supported
client-plugin path that preserves that allowlist. Its brainstorm MCP contract requires servers to refuse
writes. Refero's read-only research fits that contract; creating a Claude Design artifact/upload does not.
Keep research in the read-only brainstorm, and explicitly hand off creation to a scoped design session
with the existing task authorization covering named inputs/output. Do not silently broaden all brainstorm
permissions or upload a repository wholesale. The implementation must make this handoff seamless and
visible for both Claude-led and Codex-led work; Codex may consume a supported artifact export rather
than pretend to have Claude Code's slash commands.

**Minted integration task:** `T-MVOC0YOFATOA` — Integrate Claude Design and Refero into authenticated UI
workflows (`backlog/t-mvoc0yofatoa.md`, feature, 8 points, depends on this research). It owns capability/auth
preflight, Refero skill and MCP delivery, the Design handoff, scoped UI routing, evidence and tests. It must
recheck the changing vendor surfaces before implementation. A bounded trial should report whether users
can inspect a design before code, whether built states match it, accessibility/functional findings and
latency/usage. This report makes no comparative claim that either tool improves outcomes yet.

## Reproduction and verification

Read-only inventory, with an operator-supplied map path and a fresh output path:

```sh
node docs/research/design-map-ui-spec-coverage/inventory.mjs "$LIVE_MAP" "$NEW_INVENTORY"
node --test tests/design-map-ui-spec-coverage.test.mjs
```

`run-pilot.mjs` is the one-shot evidence runner, reusing the RFC pilot's isolation arguments and event
parser. A new invocation consumes model usage and must use a new preregistration, not tune/retest these
exposed questions. It refuses existing output/scratch. Its positional arguments are live map, fresh
scratch and new result path. Tests bind question/prompt hashes, fresh threads, answers/usage to events,
gate arithmetic, inventory membership/totals, current domain/tag contracts and this report's claims.
The AC1 grep proves presence only; PR review assesses the substantive decision. `orbit test affected`
selects these tests through the added coverage map. Full-suite AC2 remains a final-head `ci-ok` check.
