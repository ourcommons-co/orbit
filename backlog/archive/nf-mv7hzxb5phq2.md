---
id: NF-MV7HZXB5PHQ2
title: "Design map tooling: ops/design_map.mjs with lint, list, search, hash, split and the profile and directives renderers, designMap.dir, docs/DESIGN-MAP.md and a generic starter"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs` (also `orbit design-map`) reads the map folder `designMap.dir` names in `.orbit/config.json` (default `.orbit/design-map`, or `--dir`) and offers: `lint` (every `entries/<domain>/<CODE>.md` has front matter with `code` equal to its file name, `title`, `kind` from the fixed list, `domain` from the fixed taxonomy, a non-empty `directive` and `check`, and at least one citation with `book`, `file`, `chapter` and a two-integer `lines` range; duplicate codes and unknown kinds or domains are refused, one line per fault, exit 1); `list --json` (every entry's front matter plus its path); `hash` (a SHA-256 over the sorted entry files, printed and written to `map.json`); `split --seed <n> --held-out <pct>` (a deterministic held-out code list written to `map.json`); `search <terms>` (lexical over title, tags, directive and domain, ranked by matched terms, printing code, domain, title and path); `render profile --out <dir> [--domain <d>]` (a Socrates profile folder: `practices.md` with one numbered question per directive and its check, `examples/` from entries' anti-patterns, `profile.json` with the example cap and no provider or model); `render directives --domain <d> --max <n>` (the top n directives with their codes, as a system-prompt snippet). tests/design-map.test.mjs runs each command as a child process over a fixture map of at least six entries in a scratch folder and a temporary HOME, asserts output and exit codes, and fails without the module."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the unit format (the front matter fields: code, title, kind, domain, source_form, directive, rationale, problem, applies_when, does_not_apply_when, trade_off, check, anti_pattern, tags, confidence, citations), the folder layout (`entries/<domain>/<CODE>.md`, `trade-offs/`, `index.json`, `map.json`), the citation code `<BOOK>-<CHAPTER>-<SLUG>` and its citation object, `designMap.dir`, every command above, and the deployment layers in cost order (the folder read by agents and sandboxes, `render profile`, `render directives`, `search`, the brief pointer line; a vector store or an MCP server only on a measured need). docs/CONFIG.md names `designMap.dir`; docs/SOCRATES.md names `render profile` as a way to make a profile; docs/README.md lists the new page."
    check:
      command: grep -q 'designMap' docs/CONFIG.md && grep -q 'render profile' docs/DESIGN-MAP.md && grep -q 'DESIGN-MAP' docs/README.md && grep -q 'render profile' docs/SOCRATES.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`templates/design-map/` holds a generic starter of at least six entries in the unit format, generalised from the pilot's twelve (tests/fixtures/design-map-pilot/entries) with no project, person or book name, one per domain where the pilot covers it, and `lint` passes on it; docs/DESIGN-MAP.md says how a project copies the starter into its map folder."
    check:
      command: node ops/design_map.mjs lint --dir templates/design-map
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The design map is a folder of atomic design knowledge: rules, patterns, trade-offs, anti-patterns, mechanisms,
smells, definitions and heuristics, one Markdown entry each with YAML front matter and a citation back to the
source at its lines. The pilot NF-MV66KDY2QYDS (docs/research/design-map-pilot.md) hand-wrote twelve entries from
Orbit's own record and rendered them as an architect Socrates profile, and its first real use (the critique of the
program speed design on 2026-10-14) changed that design in eight places. The operator then decided to build the
whole map from the converted book library, regardless of the pilot's gate, as content outside Orbit; Orbit ships
the format and the tools. This task is the pilot's parked DM-1 widened: the format, the command and the docs, plus
a generic starter so an adopting project begins with a map that lints.

The unit schema every tool reads and writes: `code` (readable, `<BOOK>-<CHAPTER>-<SLUG>`, for example
`PODS-26-LEASE_TTL_RENEWAL`; a book without printed chapters uses a segment index, `CA-S004-...`), `title`,
`kind` (rule, pattern, trade-off, anti-pattern, mechanism, smell, definition, heuristic), `domain` (concurrency,
distributed-coordination, data-and-storage, reliability-and-operations, testing-and-verification,
architecture-and-boundaries, code-design-and-refactoring, process-and-delivery, ai-engineering-and-agents,
interfaces-and-apis, security, performance), `source_form` (prose, pattern-section, summary-list, red-flag, tip,
checklist, table, worked-example, figure), `directive` (imperative, at most 40 words), `rationale`, `problem` (a
pattern's forces, else empty), `applies_when`, `does_not_apply_when`, `trade_off`, `check` (observable, testable
or reviewable), `anti_pattern`, `tags`, `confidence` (stated or inferred), `citations` (one or more of `book`,
`file`, `chapter`, `section`, `lines`). The entry's sections repeat the long fields for a reader.

Not in scope: the distillation and merge pipelines (NF-MV7HZXFISUYO, NF-MV7HZXJX16CC), the operator's build and
its report (DO-MV7HZXODYTXT), a vector store, an MCP server, any book-derived content in Orbit.

Agent decision (2026-10-14, yolo): the map lives outside Orbit in the folder `designMap.dir` names, as Markdown entries with YAML front matter under `entries/<domain>/`, trade-off matrices under `trade-offs/`, and a generated `index.json`; Orbit ships the format, the command, the docs and a generic starter. Why: AGENTS.md keeps Orbit general and the entries derive from the operator's books; Markdown is what every agent and sandbox already reads, and the index is the dataset a vector database would ingest the day one is justified. Alternatives: entries committed in Orbit (rejected: book-derived content in a general tool); a vector database as the canonical store (rejected: a service and an embedding model ahead of a measured need, and the files are the truth either way).
Agent decision (2026-10-14, yolo): one unit schema for every source, with `check` and `directive` mandatory. Why: a unit must stand alone and be actionable, and a check is what Orbit's criteria and critics consume. Alternatives: free-text chunks (rejected: not atomic, not citable); the book's own prose as the unit (rejected: verbose prose dilutes attention, the pilot's and the blueprint's point).
Agent decision (2026-10-14, yolo): the citation code is readable and derivable, with the full citation object beside it. Why: an agent can derive meaning from the code and a person can open the source at the lines; a database id can do neither. Alternatives: uuids (rejected: meaningless to a reader); page numbers (rejected: the conversions have none, lines are what exist).

Implementation evidence (2026-10-14): all six commands are exercised against scratch entries; the shipped starter has nine generic entries. The initial eight child-process cases failed without the CLI and passed after implementation. Independent review found dangling metadata symlinks bypassing existsSync: two additional regressions failed before an lstat preflight and now pass, preserving both the link and sibling metadata. Ten map tests, config/docs/scan integration checks, starter lint and shellcheck pass. Whole-suite evidence is recorded separately at the final branch gate.

Final verification (2026-10-14): `env -u NO_COLOR npm test` passed all 1795 tests at normal concurrency, with no skips (507.8 seconds). An earlier full run exposed a missing review-inventory registration for the new design-map module, now corrected, and the pre-existing MERGE QUEUE stale-row failure tracked by BF-MV4Z6C15JNX9; that case passed unchanged in isolation and in the final full run. No assertions, waits or concurrency limits were weakened.
