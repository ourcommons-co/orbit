---
id: T-MVNLKV0RRRUN
title: Protect project-map entries and metadata from MCP query log targets
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With both design and project maps served, configuring the MCP query log to a project-map entry, generated metadata file, or an alias into either refuses the write, warns once, and continues returning successful retrieval results. The named fixture test 'MCP query log protects both served maps' proves protected bytes remain unchanged across two calls and a normal outside-map log still appends two version-1 rows."
    check:
      command: "grep -q 'MCP query log protects both served maps' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172dc-e863-79f2-a09e-3be6cf3ef37f, usage: { input: 69302, cache_read: 1212160, output: 8530 } }
---

Found while implementing CH-MVNHYCNPWPAX. The MCP server serves `projectDir` beside `dir`, but
`createHandler` in `ops/design_map_mcp.mjs` gives its query logger only `dir`. A configured log pointing
to the project's `map.json` or an entry is therefore treated as an ordinary appendable file. The CLI
instrumentation protects every configured map; this pre-existing MCP sibling remains outside its scope.

Root-cause hypothesis: target validation knows only the design map. Confirm by serving two fixture
maps with the log pointing at the project map's metadata, then issuing two `get` requests. The current
writer appends observations to that metadata. Refute the hypothesis if a different protection refuses
the target before writing. Pass both served directories to the shared writer after CH-MVNHYCNPWPAX
lands, or extend the original local writer equivalently if this task lands first; neither is a required
dependency. Preserve discovery-error handling and unset-log behavior.

Tests that prove it: extend `tests/design-map-mcp.test.mjs` using its scratch-map fixture and
`tests/helpers/ops-fixture.mjs`, temporary HOME and `withoutOrbitEnv`. Add the named regression with
project entries, metadata and parent-symlink aliases; assert exact protected bytes, successful response
content, exit 0 and one warning across two requests. Include a safe outside-map target and the existing
design-map refusal cases. Run the new regression against the parent commit before the fix, then after;
record the red/green evidence. A missing/unreadable project map must retain its existing retrieval
diagnostic without turning a logging failure into a server failure.

Agent decision (2026-10-25, yolo): mint this separately as a one-point agent bugfix. Why: the shared-writer work exposed an existing MCP caller that protects only one of its two maps. Alternatives: expand the CLI instrumentation task to fix MCP serving too (rejected: the sibling has its own regression and can land independently); leave the observation only in the PR body (rejected: it would not be available for dispatch).

## Investigation and verification

- Confirmed the hypothesis before changing production code, on parent commit
  `08ff1196b585b57e04492fcf00f2f473de5d2488`. The shared writer has landed.
  `ops/design_map_mcp.mjs:132` passes only `dir` to `createQueryLogger`; the writer
  checks only supplied folders at `ops/design_map_log.mjs:31-34`, then appends at line 41.
- Red command: `node --test --test-name-pattern='MCP query log protects both served maps|MCP logging failure preserves' tests/design-map-mcp.test.mjs`.
  Exit 1: all 16 project-map target cases failed `protected target bytes must not change`
  after two `get` requests, including `map.json`, entries and parent-symlink aliases.
  All 16 design-map target cases, safe outside-map logging, unset logging and both
  missing/unreadable project-map diagnostic cases passed (20 passes, 17 failures
  including the failed parent test).
- Fix: give the shared writer both served directories, omitting an absent project map.
  Path validation stays inside its existing best-effort callback, preserving discovery
  errors, once-only logging warnings and unset-log behavior.
- Green: the same regression command passes after the one-line caller fix (exit 0,
  37 tests passed). Protected bytes and both responses are exact across two requests,
  each refused target emits one warning, and the outside log contains two version-1 rows.
- Sibling search: the CLI callers in `ops/design_map.mjs` and `ops/design_map_maps.mjs`
  already pass all configured map directories. No additional caller omission found.
  Review exposed a separate shared-policy omission: `merge-refused.json` accepts
  appended rows and `.design-map-build.lock` can be created as a log, blocking a build.
  Reproduced both in scratch maps and minted BF-MVNRG9UDJPUV, "Protect generated map
  build artifacts from query-log targets", for follow-up without expanding this fix.
- AC1 passed its exact check (exit 0, 111 tests passed). Final suite-green evidence
  belongs to the PR's final-head `ci-ok`; the local AC2 mark remains unset.

Lesson: none; the violated invariant is covered by the regression test.

Agent decision (2026-10-25, yolo): pass both served directories to the existing shared writer. Why: it already protects multiple maps and canonical parent aliases, so the defect is isolated to the MCP caller. Alternatives: duplicate target validation in MCP (rejected: creates a second protection policy); change shared-writer validation (rejected: it already handles the required targets).
