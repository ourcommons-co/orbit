---
id: T-MVOB2KHYX0DE
title: Protect remaining generated map outputs from query-log targets
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Query logging preserves generated trade-offs and merged cache subtrees, dropped-by-repair.json, lint-intake.json, lint-costs.jsonl, project-sources.json, refresh-log.jsonl and .project-refresh.lock in every protected map, including parent-symlink aliases. Two retrievals leave existing bytes exact and absent reserved paths absent, warn once and succeed with exit 0. Existing directories remain intact; safe outside-map logs still append two version-1 rows. The named regression fails on the parent and passes with the fix."
    check:
      command: "grep -q 'query log protects remaining generated outputs' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1823b-1996-7a53-9fb6-41f1c18420e0, usage: { input: 93701, cache_read: 3717760, output: 14864 } }
---

Found during BF-MVNRG9UDJPUV's required adjacent-output audit. That task deliberately
adds only merge-refused.json and .design-map-build.lock to the shared query writer's
protected names. Other generated map outputs still accept query-log rows:

- `ops/design_map_merge.mjs:254-286,317-323`: `trade-offs/<domain>.md`,
  `merged/<cluster>.json` and `merged/log.jsonl` (publication and resumable merge state).
- `ops/design_map_assemble.mjs:85`: `dropped-by-repair.json`.
- `ops/design_map_lint.mjs:70,80,117`: `lint-intake.json` and `lint-costs.jsonl`
  (entry ownership and provider cost ledger).
- `ops/design_map_refresh.mjs:109-117,149`: `project-sources.json`,
  `refresh-log.jsonl` and `.project-refresh.lock` (source catalog, ledger, directory lock).

Scratch reproduction on 2026-10-26: for each listed regular file under a temporary
map, write `original bytes\n`, then call `createQueryLogger(file,[dir])` twice with
`{version:1}`. All eight files gained both rows without warning. An absent
`.project-refresh.lock` became a regular file. No live map was modified by the probe.
This is the same missing policy coverage as BF-MVNRG9UDJPUV, across additional owners.
Related T-MVNLKV0RRRUN (archived) fixes the MCP caller's served-map list, not this policy.
No landing dependency: use the current shared policy when dispatched.

Hypothesis: only entries and a fixed list of metadata names are reserved; these
siblings fall through to appendFileSync. Confirm with a named regression before
production edits; refute if another layer already refuses a listed target. Protect
the known subtrees as well as their directory roots so logging cannot create a file
where a generated directory belongs. Inventory temporary staging paths separately
and capture further scope as found work rather than adding a blanket map-directory ban.

Tests that prove it: add `query log protects remaining generated outputs` next to
the build-artifact regression in `tests/design-map-mcp.test.mjs`, using its scratch
map, `adoptFixture`, temporary HOME and `withoutOrbitEnv`. Cover design/project maps,
direct and parent-symlink targets, existing bytes and absent paths, two get requests,
successful response content, exit 0 and exactly one warning. Include existing lock
and subtree directories with unchanged contents as failure cases, and safe logging
and unset-log controls. Record parent red/fixed green, then use final-head CI for AC2.

Agent decision (2026-10-26, yolo): capture these siblings as a separate two-point shared-writer bugfix. Why: scratch probes confirmed additional generated-data corruption outside BF-MVNRG9UDJPUV's two-name scope. Alternatives: expand the assigned fix (rejected: its brief explicitly requires found work for siblings); ignore the additional outputs (rejected: report, ledger and lock corruption is reproducible).

## Reproduction and root cause (2026-10-28)

Parent: `c88d8d64563c130507e8134add6af1a6bb87cbc8`. Before production edits,
`node --test --test-name-pattern='query log protects remaining generated outputs' tests/design-map-mcp.test.mjs`
exited 1. Existing generated-file cases failed `generated output bytes must not change`;
absent cases failed `logging must not create a reserved path`. Direct paths and
parent-symlink aliases failed for both served maps. Existing directories and safe/unset
controls passed. The test uses isolated fixture maps and HOME; no live map was changed.

Root-cause hypothesis: the shared writer canonicalizes targets and both map roots,
but its reserved-path predicate omits the named outputs. The unchanged
`ops/design_map_log.mjs:33-34` reserves only entries and specific metadata names;
these targets reach `appendFileSync` at line 41. MCP already supplies both map roots
at `ops/design_map_mcp.mjs:137`. The observed byte changes and created files confirm
the policy gap; refusal with unchanged bytes on the parent would have refuted it.
Extending this predicate, retaining canonicalization and the warning-once catch,
should preserve retrieval while refusing writes before directory creation.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries (project first, then one per domain; all used hybrid/rerank and this session's prescribed ID):

- Project: "What broke when query logging targeted generated map files in design_map_log.mjs?"
- Testing: "Prefer regression tests that verify exact file bytes and successful retrieval when optional query logging targets reserved generated outputs."
- Code design: "Prefer a small shared path policy change over caller-specific checks when CLI and MCP logging must protect the same generated outputs."
- Reliability: "Keep optional query logging failures isolated from retrieval while refusing writes to generated data and warning once."

Read four fitting entries, within the two-per-domain limit:

- PHC17B6540B40F036019E4-S1-AFFECTED_SUITE_271_PASS: applied: affected local tests are separate from final-head CI suite evidence.
- AIST-S004-GENERATED_UNIT_TEST_ASSERTION_FOCUS: applied: the MCP regression checks exact fixture bytes, replies and stable row fields, not incidental timestamps or session IDs.
- POSD-10-MASKING_VS_AGGREGATION_PLACEMENT: applied: extend the existing shared writer predicate inside its warning-once error handler; no caller-specific catches.
- SDAE-07-ERROR_HANDLING_MATRIX: applied: explicit existing-file, missing-path and directory cases assert preservation, one diagnostic and successful retrieval.

## Implementation and found work

The shared predicate now reserves `trade-offs` and `merged`, including roots and
all descendants, and the six additional named files/lock. Canonicalization,
best-effort failure handling and both CLI/MCP callers remain in place. The safe
map-local control (`trade-offs-queries/merged.jsonl`) proves this is not a blanket
map-directory ban or an overbroad prefix match.

The adjacent-output audit checked both CLI callers, MCP, merge, assemble, lint,
refresh, distill, repair and shared atomic writes. Scratch probes confirmed two
additional groups, recorded with reproduction, ownership, tests and criteria:

- BF-MVS0ZBPPVI2E — Protect map build inputs and refresh recovery state from query-log targets.
- BF-MVS0ZC45S1MG — Protect temporary map publication staging from query-log targets.

Temporary inventory: map-local `.map-stage-*`, `.lint-stage-*` and `.orbit-write-*`
are in the staging follow-up; the stable `refresh/` workspace is in the build-state
follow-up. Entry-local repair/atomic temporaries are already under protected
`entries/`. Assemble, repair-copy and profile staging live beside their chosen
output, not inherently inside a served map; no outside-map ban is proposed.

Agent decision (2026-10-28, yolo): extend only the assigned names and known subtrees in the shared writer, with two separate found-work tasks for additional owned outputs. Why: the regression confirms missing policy coverage and the brief bounds this fix. Alternatives: add per-caller checks (rejected: duplicates shared policy and risks CLI/MCP drift); forbid all map-local query logs (rejected: would prohibit safe unreserved paths).

Lesson: none. The violated invariant is captured by the regression; no separate memory lesson qualifies.

## Validation

- Parent red: 104 failing leaf cases plus the failed parent test; 15 passing
  directory/control cases, exit 1 (120 tests total).
- Fixed green: `grep -q 'query log protects remaining generated outputs' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs`
  exited 0, 254 tests passed. This includes the named regression's 119 leaf cases.
- Independent read-only review approved the scoped predicate and regression with
  no findings. The additional build and staging paths remain the two found-work
  tasks above; unchanged filesystem races were not part of this predicate change.
- `orbit test affected` selected backlog-lint, design-map-mcp, design-map,
  review-inventory and static-safety. The MCP run above and
  `node --test tests/backlog-lint.test.mjs tests/design-map.test.mjs tests/review-inventory.test.mjs tests/static-safety.test.mjs`
  passed all 540 tests (254 + 286), with exit 0 for both runs.
- AC2 remains locally unset: final-head `ci-ok` evidence belongs in the PR body.
  This archive move proposes closure, accepted only after final-head CI passes
  and the pull request merges.
