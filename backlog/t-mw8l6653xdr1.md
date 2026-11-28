---
id: T-MW8L6653XDR1
title: Serve the canonical library's sections from the live design map, kept local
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
    text: "A new command, `orbit design-map library-sections <library dir> --map <map dir>`, writes `segments.json` and a `sources/` folder into the map from a canonical library built by docs/research/design-map-depth/corpus.mjs. Each segment is one whole canonical section, with the book, file, line range, chapter and section that ops/design_map_sections.mjs reads. Books whose library status is `fail` or `unsupported-format` are skipped and listed. A named test, `library sections become map segments the sections search can serve`, builds a fixture library, runs the command, then gets a whole section back through the MCP `search` tool with `designMap.sections` on. It fails before the change."
    check: { command: "grep -q 'library sections become map segments the sections search can serve' tests/design-map-library-sections.test.mjs && node --test tests/design-map-library-sections.test.mjs", expected_exit: 0, timeout_s: 180 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The source text stays on this machine. The command adds `sources/` and `segments.json` to the map clone's `.git/info/exclude` (local, never committed), refuses when either path is already tracked by the map's git, and never stages or commits. A named test, `library sections are never tracked in the map clone`, shows `git status --porcelain` in a fixture map clone is empty after a run, and that a tracked `sources/` is refused."
    check: { command: "grep -q 'library sections are never tracked in the map clone' tests/design-map-library-sections.test.mjs && node --test tests/design-map-library-sections.test.mjs", expected_exit: 0, timeout_s: 180 }
  - id: AC3
    done: true
    text: "On the operator's machine, with the live map and library from `orbit config get designMap.dir` and `~/.local/share/orbit/canonical-library-20261031`: after the command runs, three representative design-map searches return at least one whole source section each. The pull request records the queries, the books the sections came from, and the tokens added per search, as the query log shows them. Local only: CI has neither the map nor the library."
    check: { command: "test -f \"$(orbit config get designMap.dir | tr -d '\"')/segments.json\" && test -d \"$(orbit config get designMap.dir | tr -d '\"')/sources\"", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md says how to give a map its source sections from a canonical library: the command, that the copy is local-only and excluded from git, and what `designMap.sections` then returns. A changelog fragment names the new command."
    check: { command: "grep -q 'library-sections' docs/DESIGN-MAP.md && ls changelog.d/t-mw8l6653xdr1.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run, named in the pull request body, is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1beeb-1f82-7c20-9b96-9837a56568b8, usage: { input: 75925, cache_read: 1664896, output: 12147 }, context_pct: 37.2 }
---

The operator's goal: design-map lookups that bring up real source content, not only card summaries. Most of the
pieces exist, but the last link is missing:

- T-MW8FZ44KMNUQ (#1206) built `designMap.sections`. When it is on, search adds whole sections read from the
  selected map's `segments.json` and `sources/` folder (ops/design_map_sections.mjs). It deliberately ignores source
  roots outside the map.
- The live map (`designMap.dir`, a clone of the shared design-map repository) has cards and indexes but no
  `segments.json` and no `sources/`, because the book sources were never committed there. So today the setting falls
  back to cards alone.
- The book text exists locally as the canonical library built for the design-map depth study:
  `~/.local/share/orbit/canonical-library-20261031`. It is 2.9 GB, holds 233 sources (173 pass, 55
  pass-with-flags, 2 fail, 3 unsupported formats), and has one folder per book under `canonical/` with a section
  index. `manifest.json` lists each source with its format, status, index hash and the `map_codes` of the cards it
  backs. `map-bindings/` maps library sections to card codes. The builder is docs/research/design-map-depth/corpus.mjs
  (`init`, `run`, `bind-map`, `verify`, `privacy`), and docs/research/design-map-depth/README.md documents the layout.

Build the bridge: a command that writes the library's sections into the map in the shape design_map_sections.mjs
already reads. Read that module and `sourceLines` (ops/design_map_segment.mjs:146) first, and match their manifest
fields exactly rather than changing the reader. Keep the book identifiers consistent with the cards' citations
(`citation.book` and `file`) where the library's map-bindings make that possible. That way a card and its section name
the same book.

The source text is private: copyrighted books, plus the study's privacy rules (no corpus upload). The map clone
pushes to a shared GitHub repository. So the copy must stay local and excluded from git (AC2), and the command
writes nothing under Orbit's repository. Each machine that wants sections runs the command against its own library.

Don't resume the study, rescore anything or add a cutoff. This only connects existing text to the existing feature.
Decisions and findings: docs/research/design-map-depth/adoption.md.

Tests that prove it: tests/design-map-library-sections.test.mjs over a small fixture library in corpus.mjs's layout
(two books, one failed) and a fixture map clone: the AC1 round trip through the MCP search with sections on, the AC2
exclusion and refusal, and a failed book skipped and listed.

Agent decision (2026-11-09, yolo): keep the section text local, excluded from the map clone's git, and rebuilt per machine from the library. Why: the books are private and the map clone pushes to a shared repository. Alternatives: commit sources/ to the design-map repository (rejected: uploads copyrighted and private text); let design_map_sections.mjs read the library directly (rejected: it deliberately refuses source roots outside the map, a safety boundary #1206 added).
Agent decision (2026-11-09, yolo): reuse the placeholder ID T-MW8L6653XDR1, which was created in the sources feature's worktree at 12:33 and never committed or filled. Why: its title already named this work, and nothing else refers to it. Alternatives: mint a new ID (rejected: leaves two IDs for one piece of work); leave the placeholder (rejected: it says nothing a dispatched agent could act on).

Coordination (2026-11-09): router PR #1208 (feat/practical-model-routing-integration) edits ops/design_map_distill.mjs
and ops/design_map_repair.mjs. This task should not need either; if it does, wait for #1208 to land first.

Agent decision (2026-11-09, yolo): preserve the citation book alias and give additional editions a source-ID filename when bindings share one destination. Why: the live library has several sources backing the same citation and every passing section must survive the copy. Alternatives: overwrite the earlier edition (rejected: loses canonical sections); refuse all duplicate citation bindings (rejected: prevents serving the existing library).

Local validation: 228 passing or flagged books, 6,201 sections; two failed and three unsupported sources skipped and listed. Three MCP searches returned two complete sections each; query-log additions were 5,859, 5,141 and 4,213 estimated tokens. Exact queries and section book identities are recorded in the pull request. No corpus text or private source paths are published.
