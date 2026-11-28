---
id: BF-MVS0ZC45S1MG
title: Protect temporary map publication staging from query-log targets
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
    text: "The shared query writer protects map-local .map-stage-*, .lint-stage-* and .orbit-write-* temporary directories and their descendants in each protected map. Direct and parent-symlink targets preserve staged bytes and leave absent reserved paths absent, warn once over two successful retrievals and exit 0. Existing directories and safe logging controls are unchanged. The named regression fails before the fix and passes after it."
    check:
      command: "grep -q 'query log protects map publication staging' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1823b-1996-7a53-9fb6-41f1c18420e0, usage: { input: 147928, cache_read: 14733568, output: 39315 } }
---

Temporary-path inventory from T-MVOB2KHYX0DE's adjacent-output audit:

- `ops/design_map_merge.mjs:265-295`: `.map-stage-*` under the map contains new
  entries, trade-offs and indexes plus `old-*` rollback data during publication.
- `ops/design_map_lint.mjs:107-119`: `.lint-stage-*` under the map holds entries
  checked before publication.
- `plugin/lib/state.mjs:6-17`: writeAtomic creates `.orbit-write-*` beside the
  destination, writes its basename there and renames it into place. Map-root
  metadata therefore has temporary siblings outside the reserved names.
- Entry-local repair temporaries (`.<entry>.repair-<pid>`) and atomic directories
  beneath entries are already covered by the entries subtree policy.
- `.design-assemble-*`, `.design-repair-*` and `.design-profile-*` are created
  beside an explicitly selected output; they are not inherently map-local.
  Do not extend protection outside the served roots in this task.
- The stable `refresh/` workspace and recovery journal are BF-MVS0ZBPPVI2E.

Scratch reproduction on 2026-10-28 against parent c88d8d64563c130507e8134add6af1a6bb87cbc8:
in a temporary map seed `.map-stage-probe/map.json`,
`.lint-stage-probe/entries/test/TEST.md` and `.orbit-write-probe/map.json` with
`original bytes\n`. Calling `createQueryLogger(file,[map])` twice with `{version:1}`
appends both rows to every file without warning. No live map was changed.

Hypothesis: canonicalization resolves the right map but the reserved predicate
recognizes only fixed published names, so temporary siblings reach appendFileSync
and can later be promoted into live data. Confirm using the named regression
before production edits; refute if current code already refuses them. Extend only
the known map-local staging prefixes, including roots, with a component-aware
match; do not add a blanket map-directory or dotfile ban. No landing dependency:
use the current shared policy when dispatched.

Tests that prove it: add `query log protects map publication staging` next to the
generated-output regression in `tests/design-map-mcp.test.mjs`. Use isolated maps,
temporary HOME, adoptFixture and withoutOrbitEnv. Cover both maps, real and absent
staging roots and files, nested descendants and parent symlink aliases. Verify
exact bytes and directory contents, two successful get replies, exit 0 and one
warning; safe outside-map, unrelated dot-directory and unset controls must pass.
Record parent red/fixed green, consult routed guidance after the hypothesis,
run affected tests and use final-head CI for suite-green. Record the confirmed
cause and any further sibling findings without expanding scope.

Agent decision (2026-10-28, yolo): capture temporary publication paths as a separate two-point bugfix. Why: their generated prefix policy differs from the assigned stable output names and scratch probes confirm corruption. Alternatives: add all dot directories to the current fix (rejected: overly broad and outside its scope); ignore transient files (rejected: corrupted staging can be promoted or needed for rollback).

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
