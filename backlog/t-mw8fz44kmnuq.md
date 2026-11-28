---
id: T-MW8FZ44KMNUQ
title: Offer design-map source sections with cards, opt-in per project
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-09
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With `designMap.sections` on in a fixture project's config, the design-map MCP `search` tool (ops/design_map_mcp.mjs) returns its cards as today and adds up to two complete source sections for the same query, each marked with its book, file and line range. With the setting off or unset, the response is byte-identical to today's. A named test in tests/design-map-mcp.test.mjs drives both through createHandler over a fixture map with sources, and fails before the change."
    check: { command: "grep -q 'designMap.sections' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs", expected_exit: 0, timeout_s: 120 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Each section is a whole source section (a segment or canonical section, never a line window cut mid-section), retrieved with the same query as the cards. A section that cannot be read, or a project map with no sources, gives the cards alone with one line saying why, never an error. A named test, `an unreadable section falls back to the cards alone`, covers the missing-source case, and the no-match case is covered too."
    check: { command: "grep -q 'an unreadable section falls back to the cards alone' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs", expected_exit: 0, timeout_s: 120 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "When the query log is on (`designMap.log`), each logged search records the characters and estimated tokens the sections added, so the cost the study measured (about +4,300 input tokens per lookup) can be checked in use. A named test, `the query log records the tokens the sections added`, reads the logged row."
    check: { command: "grep -q 'the query log records the tokens the sections added' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs", expected_exit: 0, timeout_s: 120 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md documents `designMap.sections` (what it adds, the token cost, off by default), and a changelog fragment says what the next `orbit update` adds and that it is off unless a project turns it on. Orbit's own .orbit/config.json turns it on, per the operator's decision."
    check: { command: "grep -q 'designMap.sections' docs/CONFIG.md && ls changelog.d/t-mw8fz44kmnuq.md && grep -q '\"sections\"' .orbit/config.json", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run, named in the pull request body, is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1bd98-f75c-70f1-ad8a-7dfa1f142ee9, usage: { input: 89986, cache_read: 2072064, output: 14546 }, context_pct: 43.4 }
---

Adopt cards plus source sections for design-map lookups, as a per-project opt-in. The operator decided this on
2026-11-09 from the design-map depth study's results. The decision, findings, cost and study status are in
docs/research/design-map-depth/adoption.md; read it first.

Operator decision (2026-11-09): "Opt in. Adopt cards + sources." The study stays parked: build the feature, do not
resume scoring, authoring or the S5 confirmation.

What the evidence supports, and so what to build. The studied arm gave five card previews, two full cards and two
complete canonical sections, retrieved independently with the identical question query, with no score cutoff
(docs/research/design-map-depth.md, "Option-B paired results"). That arm scored 59/60 against 56/60 for cards after
review, with no losses. Follow that design as closely as the production map allows. Don't add the research
selector's provisional 0.5 cutoff: docs/research/design-map-depth/section-selection.mjs is research-only, and the
cutoff was never calibrated (closeout, "Experimental selector"). Its non-guidance exclusions (front matter, indexes
and similar) are worth reusing if section retrieval surfaces them.

Where sections come from. Cards already cite exact source lines: `citation.book`, `file` and `lines`, checked against
the map's sources by ops/design_map_sources.mjs. Source text is read by `sourceLines` (ops/design_map_segment.mjs:146),
and the map's segment manifest (`books[].segments` with start, end and prefix) bounds each section. Retrieve sections
over that segment index with the cards' query. If that index cannot serve independent retrieval, expanding each
returned card's citation to its whole originating segment is the fallback: record which one you built, and why, in
the PR. S1 (T-MVVZKNIS2F01, IN_REVIEW) built a private canonical source layer and section index for the study books
on branch `feat/t-mvvzknis2f01-anchored-private-source-library`. Read it with `git show` from your own worktree if it
helps, but this task does not depend on S1, and it ships no private source text.

Cost. About +4,300 input tokens per lookup in the study (+41%), with no latency penalty and negligible retrieval
cost; billed costs were never measured. That is why it is opt-in, and why AC3 logs what each lookup adds.

Keep Orbit general: the setting is off by default, and other projects turn it on in their own config.

Tests that prove it: the criteria above, in tests/design-map-mcp.test.mjs over a fixture map with a sources folder
and a segment manifest: setting off is byte-identical, setting on adds whole sections, plus a missing source, no
match and the logged row.

Agent decision (2026-11-09, yolo): add sections to `search` results when the project opts in, rather than a separate tool an agent must think to call. Why: the studied arm put sections alongside the cards on every lookup, and that is what showed the gain. Alternatives: a separate `sections` tool called on request (rejected: untested, and agents may not call it); turning sections on for every project (rejected: about +4,300 tokens a lookup, and Orbit keeps a new cost opt-in).
Agent decision (2026-11-09, yolo): no dependency on S1. Why: production maps already carry cited sources and a segment manifest, and S1's library holds private study text. Alternatives: depend on S1 landing first (rejected: S1 is parked IN_REVIEW and would block the build); port S1's canonical layer into production (rejected: it ships private source handling into Orbit).

Agent decision (2026-11-09, yolo): independently rank complete source segments with the shared local BM25 engine, retaining card previews in the first MCP text block and adding at most two section blocks. Why: the production segment manifest supplies exact bounds and text for independent retrieval with the same query, without S1 or a new provider; this preserves the existing card response. Alternatives: expand returned card citations (rejected: independent retrieval is available and was the studied design); build a new vector/reranker index for sections (rejected: production has no such index and adding a provider expands the read-only boundary and deployment requirements).

Implementation notes: sections use only each selected map's local `sources/` and `segments.json`, never the manifest's external source path. Recognized non-guidance headings are excluded, with no score cutoff. With both maps selected, two slots interleave by rank; source retrieval has no domain labels. Complete sections that exceed the response budget are omitted, never truncated. Character/token logging counts section headers and payloads, excluding notices. The shared design-map deployment inspected during this task lacked sources and its segment manifest; that deployment will return the documented reason until those local assets are available. No study work was resumed.

Local regression evidence: all four initial feature tests failed before implementation (opt-in sections, missing-source fallback, no-match fallback, logged cost).
