---
id: BF-MX35OZ2AC5XX
title: Isolate PM fixtures from the dispatch's inherited state directory
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "PM notebook, snapshot/info and background-mint fixtures pass with an inherited ORBIT_STATE_DIR pointing at a separate sentinel store; they read and write only their fixture stores and leave the sentinel byte-for-byte unchanged. A named subprocess regression fails against the parent."
    check:
      command: "grep -qF 'PM fixtures isolate inherited state' tests/pm-env-isolation.test.mjs && node --test tests/pm-env-isolation.test.mjs tests/pm-mint.test.mjs tests/pm-snapshot.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "Absent or unreadable inherited PM state cannot change fixture results or cause a production-state write. The named failure-mode test proves fixture-local absent-state semantics and no mutation of the parent store."
    check:
      command: "grep -qF 'PM fixtures ignore unavailable parent state' tests/pm-env-isolation.test.mjs && node --test tests/pm-env-isolation.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: tests/pm-mint.test.mjs }
    - { kind: path, ref: tests/pm-snapshot.test.mjs }
    - { kind: path, ref: lib/pm-notebook.mjs }
    - { kind: path, ref: lib/pm-notices.mjs }
    - { kind: fixture, ref: tests/helpers/hermetic-env.mjs }
  outputs:
    - { kind: path, ref: tests/pm-mint.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/pm-snapshot.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/pm-env-isolation.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [tests/pm-mint.test.mjs, tests/pm-snapshot.test.mjs, tests/pm-env-isolation.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
---

Isolate all PM fixture operations from the launcher's state directory. These tests build hermetic child environments but omit explicit env on some in-process notebook/monitor calls, which use process.env.ORBIT_STATE_DIR. Under a headless dispatch they read and write shared runtime PM records instead of only the scratch repository. Preserve production environment semantics; fix the fixtures and add a subprocess regression over an isolated sentinel parent store.

## Evidence and hypothesis

Found while executing BF-MVUYYW0JIX5K's affected tests. tests/pm-snapshot.test.mjs calls writeLastSession/readLastSession without env while collectPmSnapshot uses a hermetic env. lib/pm-notebook.mjs:18-20 defaults to process.env.ORBIT_STATE_DIR. tests/pm-mint.test.mjs passes a fixture env to startMintJob and consumePmNotices but not runMonitor. Three named cases fail under the dispatch environment: pm-snapshot rolls up initiatives (sinceLastPm is null), pm-info inspects config (readLastSession finds another fixture's record), and pm-mint batch --plan --dry-run (no fixture-local notice).

Rechecking all three unchanged still failed under the inherited dispatch environment. Running the same tests through tests/helpers/hermetic-env.mjs passed them all (plus two unrelated cleanup rechecks, 5/5). This supports the missing in-process env boundary hypothesis, rather than a Mirror status regression. Confirm with a subprocess whose ORBIT_STATE_DIR is an isolated sentinel; refute if these operations already receive the fixture env consistently.

The original affected run and unsanitized recheck wrote PM records through the dispatch's shared state path. Earlier contents were not available, so no guessed restoration was attempted. Prevent recurrence; do not edit a live state store during implementation or tests.

## Tests that prove it

Follow the bugfix kind: add the named smallest subprocess regression before changing fixtures, run it on the parent, record the observed failure and hypothesis. Parent state must be a scratch sentinel, never a live ORBIT_STATE_DIR. Run the three cases above under a deliberately inherited sentinel state and verify its bytes remain unchanged; also cover an absent/unreadable parent store. Pass explicit fixture env to all relevant in-process PM calls (or an existing contained test harness) while preserving production defaults. Run affected tests and final-head ci-ok; no full local suite.

This fits EN-MX32L31EQGL5's CI/test flake and backlog stability scope. No prerequisites; backlog/archive search found no matching task.


## Investigation (2026-12-01)

The launched parent a339c03 already includes d397f8c (T-MX37KFS29K3J), which fixed this exact leak before this dispatch. Before changing any existing fixture, `node --test tests/pm-env-isolation.test.mjs` with only the new regression added passed both named tests and both failure-mode subtests. The current-parent failure requirement cannot truthfully be met: the supplied hypothesis is refuted for this parent. The previous task records the actual failing-parent evidence on a175c8fd5c33a3b74454a443f62703d4138f5ffb, including all three reported failures.

Current cause evidence: lib/pm-notebook.mjs:18-20 intentionally selects env.ORBIT_STATE_DIR and defaults to process.env. tests/pm-snapshot.test.mjs:105 and :163 already forward fixture env; tests/pm-mint.test.mjs:24-32 already executes the monitor CLI with fixture env. No production fix remains necessary. All readLastSession/writeLastSession/runMonitor callers in tests/, lib/pm*, and ops/pm* were checked; the remaining default-env calls are production CLI boundaries, not sibling fixture leaks.

## Agent decisions

Agent decision (2026-12-01, yolo): retain the already-landed fixture fixes and consolidate subprocess coverage into tests/pm-env-isolation.test.mjs, adding absent and unreadable parent stores. Why: this closes the remaining coverage gap without changing production semantics or duplicating the expensive wrapper. Alternatives: revert the landed fixes to manufacture a current-parent failure (rejected: falsifies baseline evidence and reintroduces the leak); change production environment defaults (rejected: the defaults are correct for production CLI processes).

The new wrapper inspects the entire scratch parent tree, including exact file bytes and extra entries, without changing process.env. Unreadability uses a directory in place of JSON, deterministic even under root. The absent parent must remain absent; the existing info fixture proves fixture-local absence. The old snapshot wrapper is replaced by the stronger dedicated tests.

Local criterion checks: AC1's exact command passed 13/13 tests; AC2's exact command passed 4/4 tests. AC2 is marked. AC1 remains unmarked because its additional current-parent-failure condition is impossible after the earlier fix; routed product/premise for reconciliation. AC3 stays unset, with CI evidence to be recorded in the PR. No local full suite was run, and no live PM store was inspected or modified. This task remains routed rather than falsely proposed closed.

Affected validation: all 149 tests in the seven additional affected files passed; the PM files passed in the exact criterion runs above. Final affected selection unchanged (nine files); git diff --check passed. No sibling work was found to mint.

## Acceptance reconciliation (2026-12-04)

Operator decision (2026-12-04): accept AC1's parent-failure requirement through the earlier failing-parent evidence recorded by T-MX37KFS29K3J on a175c8fd5c33a3b74454a443f62703d4138f5ffb. That task landed fixture environment isolation at d397f8c before BF-MX35OZ2AC5XX branched from a339c03; PR #104 then landed the consolidated sentinel-isolation and unavailable-parent regressions in tests/pm-env-isolation.test.mjs. A failure on BF-MX35OZ2AC5XX's already-fixed parent is therefore neither required nor claimed. This decision supersedes the earlier premise route and unmarked AC1 disposition; the original criterion and investigation remain as historical evidence.

Revalidation on HEAD: AC1's exact grep-plus-test command passed 28/28 tests; AC2's exact command passed 4/4 tests. AC1 and AC2 are marked done. AC3 remains unset locally; closure is conditional on this reconciliation PR's final-head ci-ok and merge. No production runtime or fixture changes were needed.
