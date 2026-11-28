---
id: BF-MVS0ZBPPVI2E
title: Protect map build inputs and refresh recovery state from query-log targets
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The shared query writer protects distill-missing.json, segments.json and the sources, raw and refresh subtrees (including their directory roots) in every protected map. Direct and parent-symlink targets preserve existing bytes, leave absent paths absent, warn once over two successful retrievals and exit 0; existing directories remain intact and safe/unset logging controls pass. The named regression fails before the fix and passes after it."
    check:
      command: "grep -q 'query log protects map build and refresh state' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1823b-1996-7a53-9fb6-41f1c18420e0, usage: { input: 147928, cache_read: 14733568, output: 39315 } }
---

Found during T-MVOB2KHYX0DE's adjacent-output audit. Its assigned outputs exclude
the pipeline's build inputs and refresh recovery state. These paths are owned by:

- `ops/design_map_build.mjs:50-53` and `ops/design_map_distill.mjs:504-507`:
  default `raw/` and `distill-missing.json`; distill writes segment JSON and `raw/log.jsonl`.
- `ops/design_map_refresh.mjs:49-74,130,149,177-214`: `sources/`, `segments.json`,
  `refresh/snapshot`, `refresh/sources-next`, `refresh/segments-next.json`,
  `refresh/raw-next`, `refresh/publish-next`, `refresh/publication.json` and
  `refresh/publication-prev`. The publication journal and backup drive crash recovery.
- `ops/design_map_project.mjs`: source snapshots include `project-sources.json`
  and `pull-requests.json` under `sources/`.

Scratch reproduction on 2026-10-28 against parent c88d8d64563c130507e8134add6af1a6bb87cbc8:
create a temporary map, seed each of `distill-missing.json`, `segments.json`,
`sources/project-sources.json`, `sources/pull-requests.json`, `raw/log.jsonl`,
`raw/book/segment.json`, `refresh/publication.json`, `refresh/publication-prev/map.json`
and `refresh/publish-next/index.json` with `original bytes\n`. Call
`createQueryLogger(file,[map])` twice with `{version:1}`. Every file gained both
rows without warning. No live map was changed.

Hypothesis: the shared reserved-path policy excludes these owned subtrees and
metadata, allowing appendFileSync to corrupt build inputs, provenance and recovery
state. Confirm with the named regression before production edits; refute if the
current policy already refuses them. Use the shared policy current at dispatch,
without a landing dependency. Reserve only these known roots and descendants,
not arbitrary paths throughout a map. Temporary random staging prefixes are
separate found work BF-MVS0ZC45S1MG.

Tests that prove it: add `query log protects map build and refresh state` beside
the generated-output regression in `tests/design-map-mcp.test.mjs`, with the scratch
fixture, temporary HOME and withoutOrbitEnv. Table-test both served maps, existing
bytes, missing files and directory roots, parent aliases, and existing directory
contents. Send two get requests and assert response content, exit 0 and one warning.
Include outside-map, unreserved-map and unset controls. Record parent red/fixed
green, run affected tests and use final-head CI for suite-green. Consult routed
design guidance after reproduction and hypothesis, before the smallest fix;
record cause and adjacent-output findings.

Agent decision (2026-10-28, yolo): capture build inputs and refresh recovery as a separate two-point bugfix. Why: scratch probes confirm corruption outside the assigned output list. Alternatives: expand T-MVOB2KHYX0DE (rejected: its brief explicitly requires found work for further outputs); ban every map-local log (rejected: it would also forbid safe unreserved paths).

## Reproduction and hypothesis (2026-10-28)

Before production edits, against parent `1d0e6769fd501ec343ced14416255f3553bcb094`,
`node --test --test-name-pattern='query log protects map (build and refresh state|publication staging)' tests/design-map-mcp.test.mjs`
exited 1. Both named regressions failed: 152 existing-file/absent-path leaf cases
failed byte-preservation or absence assertions; 24 existing-directory cases and
14 safe/unset controls passed (192 tests including two failed parents).
All probes used isolated maps and temporary HOME, never a live map.

Root-cause hypothesis: both callers already pass all protected map roots and
`canonical()` resolves parent aliases, but `ops/design_map_log.mjs:33-37` omits
these owned paths, so they reach `mkdirSync` and `appendFileSync` at lines 43-44.
The changed bytes and newly created paths confirm the policy gap; unchanged
bytes with refusal on the parent would refute it. Extend only the shared reserved
predicate, retaining its warning-once catch and nonfatal retrieval behavior.

Agent decision (2026-10-28, yolo): execute BF-MVS0ZBPPVI2E and BF-MVS0ZC45S1MG together in one PR with separate named regressions. Why: the operator assigned both here and both extend the same shared predicate. Alternatives: publish two sequential PRs (rejected: duplicates integration and suite runs for the same file); prohibit every map-local log (rejected: forbids safe unreserved paths).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: project — "What broke when query logging targeted map build inputs, refresh recovery journals or publication staging in design_map_log.mjs?"; testing-and-verification — "Prefer regression tests that verify preserved bytes, absent paths and successful retrieval when optional logging targets generated state."; code-design-and-refactoring — "Keep shared path protection in one writer policy when CLI and MCP must reject the same generated files and staging directories."; reliability-and-operations — "Keep optional logging failures isolated from retrieval while refusing writes to recovery state and warning once."
- AIST-S004-GENERATED_UNIT_TEST_ASSERTION_FOCUS: applied: both regressions check fixture bytes, successful retrieval content and stable log-row fields rather than timestamps or random session IDs.
- none found (project map): returned applicability concerned brief generation, intake, render ranking, missing configured maps or study datasets.
- none found (code-design-and-refactoring): returned applicability concerned compiler settings, actor/class abstractions or methods using no instance state.
- none found (reliability-and-operations): returned applicability concerned replay, fan-out fetches, ingestion or missing error logging; this change retains an existing handler.

## Implementation and audit

Extend the shared predicate only: `sources`, `raw` and `refresh` roots/descendants;
`distill-missing.json` and `segments.json`; and the map-root staging prefixes
`.map-stage-`, `.lint-stage-` and `.orbit-write-`. Prefix checks start at the
canonical map root, so unrelated dot directories, lookalike names and outside-map
staging paths remain valid logs. Existing canonicalization and warning-once
handling still apply to both CLI callers and MCP.

The audit checked pipeline defaults, refresh publication/recovery, merge, lint,
project snapshots, repair, shortening, assembly, deduplication, vector publication
and shared atomic writes. Entry-local repair temporaries are under entries;
shortening writes a caller-selected raw copy (protected when under raw), while
assembly/repair-copy staging is beside a separately selected output. Neither
requires a blanket map-directory or outside-map ban.

Found work: BF-MVS2JWMQ107O — Protect generated map repair records from query-log targets.
Scratch probes confirmed two appended rows in repair/log.jsonl, schema.json,
no-source.json, batch-0001.json and .repair.lock/pid. This persistent repair-owned
subtree is separate from the assigned build/refresh and temporary staging paths.

Lesson: none. The violated invariant is captured in the regression tests.

## Local validation

Both AC1 checks passed through one shared run:
`grep -q 'query log protects map build and refresh state' tests/design-map-mcp.test.mjs && grep -q 'query log protects map publication staging' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs`
exited 0: all 446 tests passed, including the two new regressions' 190 leaf cases.
The same named regressions failed on the parent before production edits, as
recorded above. Independent read-only review approved both changes with no findings.

AC2 remains locally unset. This task's closure is proposed, conditional on
final-head ci-ok passing and the pull request merging; CI evidence belongs in
the PR body without an evidence-only commit.

`orbit test affected` selected backlog-lint, design-map-mcp, design-map,
review-inventory and static-safety. The MCP run above and
`node --test tests/backlog-lint.test.mjs tests/design-map.test.mjs tests/review-inventory.test.mjs tests/static-safety.test.mjs`
passed all 735 tests (446 + 289), with exit 0 for both runs.
