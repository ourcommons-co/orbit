---
id: BF-MVUYYW0JIX5K
title: Read native Mirror session activity before marking a headless dispatch silent
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A live Mirror dispatch with stale run-folder files and fresh activity for its recorded native session stays running and reports that activity time. A named regression fails on the parent. Stale activity still becomes silent; a different session's activity cannot keep this run alive."
    check:
      command: "grep -qF 'Mirror session activity prevents false silence' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "Missing, unreadable or malformed Mirror activity evidence does not crash status or invent fresh activity. Exited runs, reused PIDs and unknown PID probes retain their existing precedence; Claude and Codex status remains unchanged."
    check:
      command: "grep -qF 'Mirror activity failure preserves status evidence' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: fixture, ref: tests/helpers/mirror-activity.mjs }
  outputs:
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/dispatch-headless.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/dispatch_headless.mjs, tests/dispatch-headless.test.mjs, changelog.d/bf-mvuyyw0jix5k.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22e63-3751-7943-bf96-71a3d36f08dc, usage: { input: 50825, cache_read: 1369344, output: 5191 }, context_pct: 13.3 }
---

## Review note (2026-11-27, checked at 086665a8)

Still present. `listRuns` (ops/dispatch_headless.mjs lines 240-243) takes a run's last activity from the newest
file time in its run folder, and `runState` calls a live run silent from that alone. A Mirror turn writes its
activity to Mirror's own store, not the run folder. The reader to use already exists:
`readSessionActivitySync` (lib/mirror-adapter.mjs line 783), whose entries carry a time, keyed by the session the
run records.

Put the two tests beside the status tests in tests/dispatch-headless.test.mjs, using
tests/helpers/mirror-activity.mjs, run-folder files aged with `utimesSync`, and a live pid probe. The checks use
`grep` (not `rg`, which a CI runner may lack) and take up to 900 s: the file ran over three minutes on this
machine. Both fail today. Files this task creates: changelog.d/bf-mvuyyw0jix5k.md.

ops/dispatch_headless.mjs is also written by BF-MWEN52QGNT8O, BF-MWUB8O0GFVBJ, EN-MW3FCC6X1U3C, T-MW30UA9DTRKH and
T-MWY9KF0B9GJ4: no prerequisite among them; whichever lands later merges `origin/main` first.

During CH-MVUG4YU8AOQI's five-unit native Mirror trial on 2026-10-30, the supervising
session reported every active run as `silent` in `orbit dispatch status` even while
Mirror was doing work. Mirror writes intermediate steps to its native state.db;
it emits no provider JSON event stream into the dispatch folder's events.jsonl.

Evidence: ops/dispatch_headless.mjs:listRuns computes files.last solely from the
dispatch directory's direct entries, then runState compares that timestamp with
the silence threshold. The launch record already identifies the Mirror session.
lib/mirror-adapter.mjs reads the native react_session/react_entry store for usage;
docs/PROVIDERS.md describes these records and the missing event stream.

Hypothesis: excluding the recorded session's native activity makes a productive
Mirror turn look idle after the default twenty minutes. Confirm with a fixture
whose dispatch files are old but whose matching session has fresh activity; the
parent must return silent. Refute if fresh matching evidence already reaches
runState. Read activity through the existing native boundary, or use attributable
worktree activity if that is the supported signal; never use a global database
mtime, since another session could refresh it.

## Tests that prove it

- Add the named AC1 regression beside status tests in tests/dispatch-headless.test.mjs,
  with a scratch native store or injected reader, controlled timestamps and a live
  matching PID probe. Keep fresh, stale and unrelated-session cases. Run it against
  the parent before fixing; record the observed failure and confirmed root cause.
- Add AC2 failure cases for absent/corrupt/unreadable records and preserve the
  exited, reused-PID and unknown-probe controls. No real Mirror launch or paid call.
- Consult the routed design map after reproduction and before the fix. Search
  nearby activity readers for siblings, run affected tests, and use final-head
  ci-ok for suite-green. No full local suite.

Related: EN-MVOJ0ATHSDVY wired headless Mirror; CH-MVUG4YU8AOQI supplies the live
observation. Neither is a prerequisite for this independent status fix. The named
checks are absent before implementation, so mint-time checks should fail.

## Implementation evidence (2026-11-30)

Before runtime changes, both named regressions failed against parent 825393d427b264eef5012590e13da2d66d2521ac:
`node --test --test-name-pattern='Mirror session activity prevents false silence|Mirror activity failure preserves status evidence' tests/dispatch-headless.test.mjs` (exit 1, two failures: expected running, actual silent).

Root-cause hypothesis confirmed: ops/dispatch_headless.mjs:240-243 only merges direct dispatch-file mtimes into files.last; runState:204 uses that value to classify silence. Fresh matching react_entry payloads never enter this calculation. The fresh-session fixture confirms it; a passing parent would have refuted it.

Consulted docs/DESIGN-MAP.md after reproduction: retrieval and its ceremony are retired. Current boundary evidence is lib/mirror-adapter.mjs:773 readSessionActivitySync and tests/mirror-progress.test.mjs's session-isolation fixtures.

Agent decision (2026-11-30, yolo): merge decoded matching-session times with dispatch-file times through the existing native reader, preserving file evidence on read failure. Why: reuses the native boundary without changing lifecycle precedence. Alternatives: database mtime (rejected: unrelated sessions refresh it); a second SQLite reader in dispatch (rejected: duplicates the adapter boundary).

The fix merges finite, non-future matching native activity times into files.last; failed native reads preserve file evidence and runState retains exit/PID precedence. The two regressions now pass (2/2). Nearby sibling review: ops/mirror_dispatch.mjs already scopes its watcher through readSessionActivitySync; ops/mirror_progress.mjs tolerates unavailable reads; dispatch completion uses the same session-scoped reader; chain/mirror.mjs reads session usage, not liveness. Further inspection found the completion reader omits env; captured separately as BF-MX35CX6HI1Z2.

Local full-file verification initially reported 74/76 passing: the two DeepSeek refusal cases instead received `the double-dispatch guard could not run: backlog_view: scripts/backlog.sh list --json failed (null)` before the intended refusal. Both cases passed unchanged in the concurrent AC2 full-file run. This is distinct from the reproduced Mirror status defect; no guard was bypassed and no provider-launch behavior was changed.

AC1/AC2 behavior verified: both named regressions pass; all six existing dispatch cases that failed across the broad/standalone runs passed together on unchanged code with `node --test --test-name-pattern='continues its existing worktree|status: a live run is running|DeepSeek refuses (missing key|missing worker home|withdrawn gate|operator home alias)' tests/dispatch-headless.test.mjs` (6/6, exit 0). The two full acceptance commands each returned 74/76, with distinct fixture backlog query failures; the query's five-second SIGKILL is at ops/backlog_view.mjs:131. These full-command failures are retained as local verification limitations, not represented as green full-file runs. All remaining cases passed in those runs. tests/mirror-progress.test.mjs passed 8/8; backlog lint passed. Local AC3 remains unset pending CI.

Final affected selection: 122 files, 3,400 tests executed; 3,389 passed and 11 failed. All 11 cases subsequently passed focused rechecks: six earlier cases passed unchanged, both cleanup deadline cases passed unchanged, and the three PM cases passed under the existing hermetic environment helper. The PM cases failed again with inherited ORBIT_STATE_DIR, confirming a separate fixture environment leak; captured as BF-MX35OZ2AC5XX (2 points, no dependencies, ready). The original PM fixtures wrote through the shared state path; prior contents were unavailable and were not guessed/restored. Found work BF-MX35CX6HI1Z2 separately captures the Mirror completion environment omission. Both found tasks passed lint, ready and mint-time checks. Proposed task closure remains conditional on final-head ci-ok and merge; AC3 is deliberately unmarked locally.

## Continuation verification (2026-12-01)

The new launch owns the worktree lock (matching session id), clearing the earlier ownership blocker without an override. Preserved all existing work and rebased onto origin/main at db37f7970cde41b023e938ccaee3c75485bce9a3 before verification. No runtime changes were needed.

Both exact AC1 and AC2 shell checks passed separately through tests/helpers/hermetic-env.mjs: each ran all 76 dispatch tests, 76 passed, zero failures (610.974 s and 594.349 s). The two named regressions also passed in isolation, and tests/mirror-progress.test.mjs passed 8/8. The hermetic wrapper avoids the already-recorded PM fixture state leak without changing production behavior. Backlog lint passed. AC1/AC2 are marked; proposed DONE remains conditional on final-head ci-ok and merge; AC3 remains unmarked locally.

Final continuation affected run: all 124 selected files completed through the existing hermetic environment helper with test concurrency 4: 3,458 passed, zero failures, zero skips (1,723.500 s). No local full suite was run. The invariant is retained in the named regression tests; no additional documentation or skill is needed.

## CI repair (2026-12-01)

Run 46438824694 failed on head dafc9c89e3e3b86b257e852707d8bce6b3ddec73: tests 174 and 175 report dispatch-file times ending .128Z against expected .129Z at tests/dispatch-headless.test.mjs:540 and :548. Root-cause hypothesis: fractional-second utimesSync inputs lose one millisecond through Linux filesystem conversion, while native timestamps remain exact. Whole-second file timestamps should remove both failures without weakening native activity assertions; failure on those same assertions after that change would refute the hypothesis. The CI log is the pre-fix reproduction; the native-status regressions' parent reproduction remains recorded above.

Agent decision (2026-12-01, yolo): use whole-second timestamps for filesystem writes in the Mirror status fixtures, retaining exact native activity assertions. Why: avoids filesystem precision loss while preserving ordering and freshness checks. Alternatives: compare rounded status outputs (rejected: weakens the status assertion); change the shared native encoder timestamps (rejected: expands scope to unrelated fixtures).

Repair validation: both named regressions pass alone (2/2). Through the existing hermetic environment helper, `node --test tests/dispatch-headless.test.mjs` passes all 76 tests, zero failures/skips (389.592 s); both required grep checks pass. `orbit test affected` selects 124 files; the dispatch file has passed and the remaining selection is running with concurrency 3. Full local suite remains unrun; final-head ci-ok supplies CI evidence in PR #60. The published branch is mergeable and merely behind main, so no history rewrite or base integration is needed under the yolo landing rules. Both existing found-work task files remain unchanged. Proposed DONE is conditional on final-head CI and merge.
