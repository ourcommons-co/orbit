---
id: BF-MX35OZ2AC5XX
title: Isolate PM fixtures from the dispatch's inherited state directory
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "PM notebook, snapshot/info and background-mint fixtures pass with an inherited ORBIT_STATE_DIR pointing at a separate sentinel store; they read and write only their fixture stores and leave the sentinel byte-for-byte unchanged. A named subprocess regression fails against the parent."
    check:
      command: "grep -qF 'PM fixtures isolate inherited state' tests/pm-env-isolation.test.mjs && node --test tests/pm-env-isolation.test.mjs tests/pm-mint.test.mjs tests/pm-snapshot.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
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
