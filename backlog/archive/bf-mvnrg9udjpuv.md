---
id: BF-MVNRG9UDJPUV
title: Protect generated map build artifacts from query-log targets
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
    text: "Query logging refuses merge-refused.json and .design-map-build.lock in every protected map, including parent-symlink aliases. Across two retrievals, existing report bytes remain exact, an absent build-lock path stays absent, each target warns once, retrieval succeeds and the server exits 0. A safe outside-map target still appends two version-1 rows. The named regression fails before the fix and passes after it."
    check:
      command: "grep -q 'query log protects generated build artifacts' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174d5-3804-70e2-a5b5-b95b0140b8fe, usage: { input: 88489, cache_read: 1670912, output: 9463 } }
---

Found during T-MVNLKV0RRRUN review. The shared writer in `ops/design_map_log.mjs:33-34`
protects a fixed list of map metadata names, but omits `merge-refused.json` and
`.design-map-build.lock`. `ops/design_map_merge.mjs:309-311` owns these artifacts:
the report is JSON consumed by `shorten`, and the build lock is a directory acquired
through `plugin/lib/state.mjs:20-31`.

Confirmed with temporary scratch maps and two calls to `createQueryLogger(file,[dir])`:
an existing `merge-refused.json` containing `{"refused":[]}` gained two observation
rows without warning; an absent `.design-map-build.lock` became a regular file with
two rows, after which `acquireStateLock(file,{retries:0})` refused with `state lock busy`.
This happens even when all served map folders reach the writer, so it is separate
from the MCP caller omission fixed by T-MVNLKV0RRRUN.

Root-cause hypothesis: the protected-name list is incomplete. Confirm with a named
`query log protects generated build artifacts` fixture regression before modifying
production code; refute if another layer refuses either target first. Extend the
shared policy for these known artifacts, keeping best-effort logging, once-only
warnings and unset-log behavior. Audit adjacent generated outputs for siblings and
record any additional scope through found work rather than silently expanding this fix.

Tests that prove it: use the scratch-map fixture in `tests/design-map-mcp.test.mjs`,
`tests/helpers/ops-fixture.mjs`, temporary HOME and `withoutOrbitEnv`. Cover design
and project maps, direct and parent-symlink target paths, exact report bytes after
two `get` requests, no creation of the absent lock, successful response content,
exit 0 and one warning. Add an existing lock directory as a failure case, retaining
its bytes/contents, and a safe outside-map log control. Record parent red and fixed
green evidence in this task. Keep the suite-green check pending until final-head CI.

Agent decision (2026-10-25, yolo): mint this as a separate one-point shared-writer bugfix. Why: a scratch reproduction confirmed report corruption and build-lock obstruction outside the assigned MCP caller fix. Alternatives: expand T-MVNLKV0RRRUN into metadata policy changes (rejected: the shared writer affects both CLI and MCP and needs its own regression); leave only a review note (rejected: confirmed generated-data writes need dispatchable follow-up).

## Reproduction and cause (2026-10-26)

Hypothesis before the fix: `createQueryLogger` canonicalizes direct and parent-symlink
targets correctly, but the fixed metadata list in `ops/design_map_log.mjs:33-34`
omits the merge refusal report and build lock. Two successful retrievals should
therefore append observation rows to either unprotected target. Another layer
refusing those writes would refute this hypothesis.

Parent red: production code unchanged at `904cab2a9981f22ffd23043735d7e8ae5ff7a777`;
only the fixture regression had been added. Ran:
`node --test --test-name-pattern='query log protects generated build artifacts' tests/design-map-mcp.test.mjs`.
Exit 1: eight failing cases (report bytes changed and absent locks created, for
design/project maps and direct/parent-symlink paths); six passing cases (existing
lock directories, unset log and safe outside-map log). Both retrievals returned
exact expected content and each server exited 0 before the artifact assertions.

This confirms the hypothesis: the guard falls through to `appendFileSync` at
`ops/design_map_log.mjs:41`. `ops/design_map_merge.mjs:309-311` acquires the lock as
a directory and writes the report as JSON; `plugin/lib/state.mjs:20-31` cannot
acquire a lock where logging has created a regular file. The fix will extend the
existing shared guard with exactly these two names.

Fixed green: the same named-regression command exits 0 after adding those two names
to the shared policy: all 14 cases pass (15 tests including the parent). Canonical
path handling, once-only warnings, best-effort retrieval and unset-log behavior
are unchanged.

## Design map

Required domains: testing-and-verification, code-design-and-refactoring,
reliability-and-operations (bugfix routing; no overrides or explicit domain tags).
Project query: "Decisions and incidents about query logging overwriting generated
design map metadata in design_map_log and design_map_merge". The MCP connector had
no project map configured, so the repository CLI ran the same query against its
configured project map. No returned applicability matched this path-protection fix;
none found, no gets.

One expected-directive query per design domain:
- testing-and-verification: "Reproduce a file corruption bug with isolated filesystem fixtures and assert exact bytes before and after the fix".
- code-design-and-refactoring: "Fix shared path validation at the common writer with the smallest change that preserves callers".
- reliability-and-operations: "Keep optional logging failures from corrupting generated artifacts or failing successful retrievals".

Each design-map search returned map-validation errors (RFC PROCEDURE directives
must not have a label), so no applicable rows were available; none found, no gets
or rephrased searches. The external corpus was not changed.

## Found work

T-MVOB2KHYX0DE — Protect remaining generated map outputs from query-log targets.
Scratch probes confirmed corruption of trade-off files, merge cache/ledger,
repair report, intake metadata/costs, project source catalog/refresh ledger and
creation of an absent project-refresh lock. These additional names and subtrees
are recorded in the follow-up, not added to this fix. CLI search, multi-map CLI
search and MCP all use the same writer and supply their protected folders.

Agent decision (2026-10-26, yolo): extend the existing shared policy by exactly the two assigned artifact names and mint additional generated-output gaps as T-MVOB2KHYX0DE. Why: parent-red evidence localizes the assigned bug to the shared list, and the brief requires separate found work for siblings. Alternatives: add guards to each caller (rejected: duplicates shared policy); prohibit every path inside a map (rejected: expands behavior beyond the two-artifact scope).

Lesson: none; the violated invariant is captured by the regression and guard.

## Local acceptance evidence

AC1: `grep -q 'query log protects generated build artifacts' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs`
exited 0: 126 tests passed, zero failures. The independent read-only review found
no issues; adjacent generated outputs stay in T-MVOB2KHYX0DE and pre-existing
filesystem replacement races are not changed by this fixed-name extension.

AC2 remains pending final-head CI. No local full suite was run. This task's
proposed closure is conditional on the final PR head's required ci-ok passing
and the pull request merging; the run ID, head SHA and result belong in the PR
body without a separate evidence-only commit.
