---
id: BF-MVS2JWMQ107O
title: Protect generated map repair records from query-log targets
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
    text: "The shared query writer protects the repair directory root and all descendants in every protected map, including parent-symlink aliases. Two retrievals preserve existing record and lock-owner bytes, leave absent paths absent, keep directories intact, emit one warning and succeed with exit 0. Safe and unset logging controls pass. The named regression fails before the fix and passes after it."
    check:
      command: "grep -q 'query log protects generated repair records' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while executing BF-MVS0ZBPPVI2E and BF-MVS0ZC45S1MG. Their build/refresh
state and temporary-staging scopes exclude the repair copy's persistent records.

`ops/design_map_repair.mjs:337-352` creates a valid map copy with an owned
`repair/` subtree. It writes `schema.json`, `no-source.json`, `batch-*.json` and
`log.jsonl`; `lockRun` at lines 320-332 owns `.repair.lock/pid` beneath it.
Records drive resume decisions and stats, and the PID controls lock reclamation.
Serving the copy through MCP makes it a protected map, but these paths are not
reserved by the shared query writer.

Scratch reproduction on 2026-10-28, parent
`1d0e6769fd501ec343ced14416255f3553bcb094`: seed each of `repair/log.jsonl`,
`repair/schema.json`, `repair/no-source.json`, `repair/batch-0001.json` and
`repair/.repair.lock/pid` under a temporary map with `original bytes\n`.
Call `createQueryLogger(file,[map])` twice with `{version:1}`. Every file gains
both rows without warning. The scratch tree is removed; no live map is touched.

Hypothesis: the reserved-subtree list omits `repair`, so its owned records and
lock contents reach appendFileSync. Confirm with the named regression before
production edits; refusal and exact byte preservation on the parent would refute
it. Add the known subtree and its root to the current shared policy, without a
blanket map-directory ban. No landing dependency; use the policy at dispatch.

Tests that prove it: add `query log protects generated repair records` alongside
the build/refresh regression in `tests/design-map-mcp.test.mjs`. Use its isolated
map fixture, temporary HOME, adoptFixture and withoutOrbitEnv. Cover both maps,
direct and parent aliases, every record type and lock-owner file, absent paths
and absent directory roots, and unchanged existing directory contents. Assert two
successful get replies, exit 0 and exactly one warning. Include a safe outside-map
log, `repair-queries/` and unset-log controls. Record parent red/fixed green;
consult routed guidance after the hypothesis and before the smallest fix, run
affected tests, and use final-head CI for suite-green. Record the cause and any
new adjacent-output findings without expanding scope.

Agent decision (2026-10-28, yolo): capture persistent repair records as a separate two-point bugfix. Why: the audit and scratch probe confirmed corruption outside both assigned scopes. Alternatives: expand the build/refresh task (rejected: repair has separate resume and lock ownership); dismiss the copy as unserved (rejected: it is a valid map and can be explicitly served).

## Cause (2026-10-29)

Confirmed: `createQueryLogger` in `ops/design_map_log.mjs` reserved the subtrees `entries`, `trade-offs`, `merged`,
`sources`, `raw` and `refresh`, but not `repair`, so a log aimed at a repair record or `.repair.lock/pid` passed the
map check and reached `appendFileSync`. Evidence: on parent `61671e3`, the new `query log protects generated repair
records` test failed in 57 of its 68 cases. Every record file and the lock-owner file gained rows, and every absent
path was created. Existing-directory targets already refused, but only through the regular-file check. The fix adds
`repair` to the shared reserved-subtree list, so the root and every descendant refuse in both maps and through
parent aliases. `repair-queries/` and logs outside the map still work. With the fix, 68/68 pass.

Siblings: none needing a task. `design_map_shorten.mjs` writes `shorten-log.jsonl`/`shorten-refused.json` into a new
raw copy, and `design_map_study.mjs` writes `private/`, `records/` and `profiles/` into a study tree. Neither is a map
root that the query writer serves.
